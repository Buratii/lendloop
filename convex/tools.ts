import { paginationOptsValidator, paginationResultValidator } from 'convex/server';
import { v, ConvexError } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { query, mutation, type QueryCtx } from './_generated/server';
import { requireUser, requireAdmin } from './lib/auth';
import { listingFields, listingView, category } from './lib/fields';
import { today, dateRange } from './lib/dates';
import { overdue, overlapping, pendingForTool, transition } from './lib/reservations';
import { bounded } from './lib/pages';
function clean(fields: Pick<Doc<'tools'>, 'name' | 'category' | 'condition' | 'description'>) {
  const name = fields.name.trim(),
    description = fields.description.trim();
  if (!name || name.length > 100 || !description || description.length > 1000)
    throw new ConvexError(
      'Enter a name of 1–100 characters and a description of 1–1000 characters.',
    );
  return { name, category: fields.category, condition: fields.condition, description };
}
async function availability(ctx: QueryCtx, toolId: Id<'tools'>, start: string, end: string) {
  if (await overdue(ctx, toolId)) return 'overdue' as const;
  const reservation = await overlapping(ctx, toolId, start, end);
  if (!reservation) return 'available' as const;
  return reservation.startAt <= Date.now() ? ('borrowed' as const) : ('reserved' as const);
}
async function project(ctx: QueryCtx, tool: Doc<'tools'>, start: string, end: string) {
  const owner = await ctx.db.get('users', tool.ownerId);
  return {
    _id: tool._id,
    name: tool.name,
    category: tool.category,
    description: tool.description,
    condition: tool.condition,
    ownerId: tool.ownerId,
    ownerName: owner?.displayName ?? 'Neighbor',
    trusted: owner?.trusted ?? false,
    archived: tool.archivedAt !== undefined,
    availability: await availability(ctx, tool._id, start, end),
  };
}
const paging = { paginationOpts: paginationOptsValidator };
export const publicCatalog = query({
  args: { ...paging, asOfDay: v.optional(v.string()) },
  returns: paginationResultValidator(v.object({ name: v.string(), category })),
  handler: async (ctx, { paginationOpts }) => {
    const result = await ctx.db
      .query('tools')
      .withIndex('visibleCategory', (q) => q.eq('archivedAt', undefined))
      .paginate(bounded(paginationOpts));
    const day = today().toString();
    const page = [];
    for (const tool of result.page) {
      if ((await availability(ctx, tool._id, day, day)) === 'available')
        page.push({ name: tool.name, category: tool.category });
    }
    return { ...result, page };
  },
});
export const catalog = query({
  args: {
    ...paging,
    category: v.optional(category),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    asOfDay: v.optional(v.string()),
  },
  returns: paginationResultValidator(listingView),
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const day = today().toString(),
      start = args.startDate ?? day,
      end = args.endDate ?? start;
    dateRange(start, end, true);
    const result = await ctx.db
      .query('tools')
      .withIndex('visibleCategory', (q) => {
        const active = q.eq('archivedAt', undefined);
        return args.category ? active.eq('category', args.category) : active;
      })
      .paginate(bounded(args.paginationOpts));
    return {
      ...result,
      page: await Promise.all(result.page.map((tool) => project(ctx, tool, start, end))),
    };
  },
});
export const mine = query({
  args: { ...paging, asOfDay: v.optional(v.string()) },
  returns: paginationResultValidator(listingView),
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireUser(ctx);
    const result = await ctx.db
      .query('tools')
      .withIndex('owner', (q) => q.eq('ownerId', user._id))
      .order('desc')
      .paginate(bounded(paginationOpts));
    const day = today().toString();
    return {
      ...result,
      page: await Promise.all(result.page.map((tool) => project(ctx, tool, day, day))),
    };
  },
});
export const moderation = query({
  args: { ...paging, asOfDay: v.optional(v.string()) },
  returns: paginationResultValidator(listingView),
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db.query('tools').order('desc').paginate(bounded(paginationOpts));
    const day = today().toString();
    return {
      ...result,
      page: await Promise.all(result.page.map((tool) => project(ctx, tool, day, day))),
    };
  },
});
export const create = mutation({
  args: listingFields,
  returns: v.id('tools'),
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    return ctx.db.insert('tools', { ...clean(args), ownerId: owner._id, updatedAt: Date.now() });
  },
});
export const edit = mutation({
  args: { toolId: v.id('tools'), ...listingFields },
  returns: v.null(),
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    const tool = await ctx.db.get('tools', args.toolId);
    if (!tool || tool.ownerId !== owner._id)
      throw new ConvexError('Only the owner can edit this listing.');
    if (tool.archivedAt !== undefined) throw new ConvexError('This listing is archived.');
    await ctx.db.patch('tools', tool._id, { ...clean(args), updatedAt: Date.now() });
    return null;
  },
});
export const archive = mutation({
  args: { toolId: v.id('tools') },
  returns: v.null(),
  handler: async (ctx, { toolId }) => {
    const actor = await requireUser(ctx);
    const tool = await ctx.db.get('tools', toolId);
    if (!tool || (tool.ownerId !== actor._id && actor.role !== 'admin'))
      throw new ConvexError('Only the owner or an administrator can archive this listing.');
    if (tool.archivedAt !== undefined) return null;
    await ctx.db.patch('tools', toolId, { archivedAt: Date.now(), updatedAt: Date.now() });
    for (const loan of await pendingForTool(ctx, toolId))
      await transition(ctx, loan, 'cancelled', actor._id, 'Listing archived.');
    await ctx.db.insert('auditEntries', {
      actorId: actor._id,
      target: toolId,
      action: 'archive',
      at: Date.now(),
    });
    return null;
  },
});
