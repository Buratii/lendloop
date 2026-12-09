import { paginationOptsValidator, paginationResultValidator } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { mutation, query, type QueryCtx } from './_generated/server';
import { loanView } from './lib/fields';
import { dateRange } from './lib/dates';
import { requireUser, requireAdmin } from './lib/auth';
import { bounded } from './lib/pages';
import {
  emit,
  overdue,
  overlapping,
  ownedLoan,
  pendingForTool,
  transition,
} from './lib/reservations';
const loanArgs = { loanId: v.id('loans') };
export const request = mutation({
  args: {
    toolId: v.id('tools'),
    startDate: v.string(),
    endDate: v.string(),
    clientRequestKey: v.string(),
  },
  returns: v.id('loans'),
  handler: async (ctx, { toolId, startDate, endDate, clientRequestKey }) => {
    const borrower = await requireUser(ctx);
    if (!clientRequestKey.trim() || clientRequestKey.length > 128)
      throw new ConvexError('Invalid request key.');
    const retry = await ctx.db
      .query('loans')
      .withIndex('borrowerKey', (q) =>
        q.eq('borrowerId', borrower._id).eq('clientRequestKey', clientRequestKey),
      )
      .unique();
    if (retry) {
      if (retry.toolId === toolId && retry.startDate === startDate && retry.endDate === endDate)
        return retry._id;
      throw new ConvexError(
        'This request key was already used for different dates or a different listing.',
      );
    }
    const tool = await ctx.db.get('tools', toolId);
    if (!tool || tool.archivedAt !== undefined) throw new ConvexError('This tool is unavailable.');
    if (tool.ownerId === borrower._id) throw new ConvexError('You cannot borrow your own tool.');
    const instants = dateRange(startDate, endDate);
    const pending = await pendingForTool(ctx, toolId);
    if (
      pending.some(
        (loan) =>
          loan.borrowerId === borrower._id &&
          loan.startDate === startDate &&
          loan.endDate === endDate,
      )
    )
      throw new ConvexError('You already have a pending request for those dates.');
    if (pending.length >= 50)
      throw new ConvexError('This tool has reached its pending request limit.');
    const loanId = await ctx.db.insert('loans', {
      toolId,
      toolNameSnapshot: tool.name,
      lenderId: tool.ownerId,
      borrowerId: borrower._id,
      startDate,
      endDate,
      ...instants,
      clientRequestKey,
      status: 'pending',
      version: 1,
    });
    const loan = await ctx.db.get('loans', loanId);
    if (!loan) throw new Error('Request insert failed.');
    await emit(ctx, loan);
    return loanId;
  },
});
export const approve = mutation({
  args: loanArgs,
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const actor = await requireUser(ctx),
      loan = await ownedLoan(ctx, loanId, actor._id);
    if (loan.status === 'approved') return null;
    if (loan.status !== 'pending') throw new ConvexError('Only pending requests can be approved.');
    const tool = await ctx.db.get('tools', loan.toolId);
    if (!tool || tool.archivedAt !== undefined) throw new ConvexError('This listing is archived.');
    dateRange(loan.startDate, loan.endDate);
    if (await overdue(ctx, loan.toolId))
      throw new ConvexError('An overdue loan must be returned first.');
    if (await overlapping(ctx, loan.toolId, loan.startDate, loan.endDate))
      throw new ConvexError('Those dates are already reserved.');
    await transition(ctx, loan, 'approved', actor._id);
    for (const other of await pendingForTool(ctx, loan.toolId)) {
      if (other.startAt < loan.endExclusiveAt && loan.startAt < other.endExclusiveAt)
        await transition(
          ctx,
          other,
          'declined',
          actor._id,
          'Date conflict with an approved reservation.',
        );
    }
    return null;
  },
});
export const decline = mutation({
  args: loanArgs,
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const actor = await requireUser(ctx),
      loan = await ownedLoan(ctx, loanId, actor._id);
    if (loan.status === 'declined') return null;
    if (loan.status !== 'pending') throw new ConvexError('Only pending requests can be declined.');
    await transition(ctx, loan, 'declined', actor._id, 'Declined by the listing owner.');
    return null;
  },
});
export const returnLoan = mutation({
  args: loanArgs,
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const actor = await requireUser(ctx),
      loan = await ownedLoan(ctx, loanId, actor._id);
    if (loan.status === 'returned') return null;
    if (loan.status !== 'approved' || loan.startAt > Date.now())
      throw new ConvexError('Only an approved loan that has started can be returned.');
    await transition(ctx, loan, 'returned', actor._id);
    return null;
  },
});
async function project(ctx: QueryCtx, loan: Doc<'loans'>) {
  const [lender, borrower] = await Promise.all([
    ctx.db.get('users', loan.lenderId),
    ctx.db.get('users', loan.borrowerId),
  ]);
  const {
    _id,
    toolId,
    toolNameSnapshot,
    lenderId,
    borrowerId,
    startDate,
    endDate,
    status,
    reason,
    returnedAt,
  } = loan;
  return {
    _id,
    toolId,
    toolNameSnapshot,
    lenderId,
    borrowerId,
    lenderName: lender?.displayName ?? 'Neighbor',
    borrowerName: borrower?.displayName ?? 'Neighbor',
    startDate,
    endDate,
    status,
    reason,
    returnedAt,
    previousLoanOverdue:
      status === 'approved' &&
      loan.endExclusiveAt > Date.now() &&
      Boolean(await overdue(ctx, toolId)),
  };
}
export const detail = query({
  args: { ...loanArgs, asOfDay: v.optional(v.string()) },
  returns: loanView,
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx),
      loan = await ctx.db.get('loans', loanId);
    if (
      !loan ||
      (user.role !== 'admin' && loan.borrowerId !== user._id && loan.lenderId !== user._id)
    )
      throw new ConvexError('This loan is unavailable.');
    return project(ctx, loan);
  },
});
const paging = { paginationOpts: paginationOptsValidator, asOfDay: v.optional(v.string()) };
const pageType = paginationResultValidator(loanView);
export const mine = query({
  args: paging,
  returns: pageType,
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireUser(ctx);
    const result = await ctx.db
      .query('loans')
      .withIndex('borrower', (q) => q.eq('borrowerId', user._id))
      .order('desc')
      .paginate(bounded(paginationOpts));
    return { ...result, page: await Promise.all(result.page.map((loan) => project(ctx, loan))) };
  },
});
export const incoming = query({
  args: paging,
  returns: pageType,
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireUser(ctx);
    const result = await ctx.db
      .query('loans')
      .withIndex('lender', (q) => q.eq('lenderId', user._id))
      .order('desc')
      .paginate(bounded(paginationOpts));
    return { ...result, page: await Promise.all(result.page.map((loan) => project(ctx, loan))) };
  },
});
export const all = query({
  args: paging,
  returns: pageType,
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db.query('loans').order('desc').paginate(bounded(paginationOpts));
    return { ...result, page: await Promise.all(result.page.map((loan) => project(ctx, loan))) };
  },
});
