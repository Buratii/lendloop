import { ConvexError } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx, MutationCtx } from '../_generated/server';
import { earliestOverlap } from './dates';

export async function pendingForTool(ctx: QueryCtx, toolId: Id<'tools'>) {
  return ctx.db
    .query('loans')
    .withIndex('toolStatusStart', (q) => q.eq('toolId', toolId).eq('status', 'pending'))
    .take(50);
}
export async function overdue(ctx: QueryCtx, toolId: Id<'tools'>) {
  return ctx.db
    .query('loans')
    .withIndex('toolStatusEnd', (q) =>
      q.eq('toolId', toolId).eq('status', 'approved').lte('endExclusiveAt', Date.now()),
    )
    .first();
}
export async function overlapping(ctx: QueryCtx, toolId: Id<'tools'>, start: string, end: string) {
  const earliest = earliestOverlap(start);
  // At most one approved start per calendar day across this 59-day window.
  const candidates = await ctx.db
    .query('loans')
    .withIndex('toolStatusStart', (q) =>
      q
        .eq('toolId', toolId)
        .eq('status', 'approved')
        .gte('startDate', earliest)
        .lte('startDate', end),
    )
    .take(60);
  return candidates.find((loan) => loan.endDate >= start);
}
export async function emit(ctx: MutationCtx, loan: Doc<'loans'>) {
  const recipientId = loan.status === 'pending' ? loan.lenderId : loan.borrowerId;
  await ctx.db.insert('automationEvents', {
    eventId: [loan._id, loan.version, recipientId].join('/'),
    loanId: loan._id,
    loanVersion: loan.version,
    type: loan.status,
    recipientId,
    payloadVersion: 1,
    status: 'pending',
    attempts: 0,
    nextAttemptAt: Date.now(),
  });
}
export async function transition(
  ctx: MutationCtx,
  loan: Doc<'loans'>,
  status: Exclude<Doc<'loans'>['status'], 'pending'>,
  actorId: Id<'users'>,
  reason?: string,
) {
  const patch = {
    status,
    version: loan.version + 1,
    reason,
    ...(status === 'returned' ? { returnedAt: Date.now(), returnedBy: actorId } : {}),
  };
  await ctx.db.patch('loans', loan._id, patch);
  await emit(ctx, { ...loan, ...patch });
  await ctx.db.insert('auditEntries', {
    actorId,
    target: loan._id,
    action: status,
    at: Date.now(),
  });
}
export async function ownedLoan(ctx: QueryCtx, loanId: Id<'loans'>, ownerId: Id<'users'>) {
  const loan = await ctx.db.get('loans', loanId);
  if (!loan || loan.lenderId !== ownerId)
    throw new ConvexError('Only the listing owner can manage this loan.');
  return loan;
}
