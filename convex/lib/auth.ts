import { ConvexError } from 'convex/values';
import type { QueryCtx } from '../_generated/server';
export async function identity(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity?.issuer || !identity.subject || !identity.tokenIdentifier)
    throw new ConvexError('Sign in to continue.');
  return identity;
}
export async function requireUser(ctx: QueryCtx) {
  const claims = await identity(ctx);
  const user = await ctx.db
    .query('users')
    .withIndex('identity', (q) => q.eq('tokenIdentifier', claims.tokenIdentifier))
    .unique();
  if (!user) throw new ConvexError('Set up your neighbor profile first.');
  return user;
}
export async function requireAdmin(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  if (user.role !== 'admin') throw new ConvexError('Administrator access required.');
  return user;
}
