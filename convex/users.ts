import { paginationOptsValidator, paginationResultValidator } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { internalMutation, mutation, query } from './_generated/server';
import { identity, requireAdmin, requireUser } from './lib/auth';
import { profileFields } from './lib/fields';
import { bounded } from './lib/pages';
const profile = v.object(profileFields);
function view({ _id, displayName, role, trusted }: Doc<'users'>) {
  return { _id, displayName, role, trusted };
}
export const upsert = mutation({
  args: {},
  returns: v.id('users'),
  handler: async (ctx) => {
    const claims = await identity(ctx);
    const existing = await ctx.db
      .query('users')
      .withIndex('identity', (q) => q.eq('tokenIdentifier', claims.tokenIdentifier))
      .unique();
    const displayName = (claims.name?.trim() || claims.nickname?.trim() || 'Neighbor').slice(
      0,
      100,
    );
    const verifiedEmail = claims.emailVerified === true ? claims.email : undefined;
    if (existing) {
      if (existing.verifiedEmail !== verifiedEmail || existing.displayName !== displayName)
        await ctx.db.patch('users', existing._id, {
          displayName,
          verifiedEmail,
          updatedAt: Date.now(),
        });
      return existing._id;
    }
    return ctx.db.insert('users', {
      displayName,
      verifiedEmail,
      role: 'user',
      trusted: false,
      tokenIdentifier: claims.tokenIdentifier,
      issuer: claims.issuer,
      subject: claims.subject,
      updatedAt: Date.now(),
    });
  },
});
export const me = query({
  args: {},
  returns: profile,
  handler: async (ctx) => view(await requireUser(ctx)),
});
export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(profile),
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db.query('users').paginate(bounded(paginationOpts));
    return { ...result, page: result.page.map(view) };
  },
});
export const provisionAdmin = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN;
    const subject = process.env.BOOTSTRAP_ADMIN_SUBJECT;
    if (!issuer || !subject)
      throw new ConvexError('Configure the Clerk issuer and bootstrap admin subject first.');
    const user = await ctx.db
      .query('users')
      .withIndex('issuerSubject', (q) => q.eq('issuer', issuer).eq('subject', subject))
      .unique();
    if (!user) throw new ConvexError('Sign in once with the configured account first.');
    if (user.role !== 'admin') {
      await ctx.db.patch('users', user._id, { role: 'admin', updatedAt: Date.now() });
      await ctx.db.insert('auditEntries', {
        target: user._id,
        action: 'provision_admin',
        at: Date.now(),
      });
    }
    return null;
  },
});
export const setTrusted = mutation({
  args: { userId: v.id('users'), trusted: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, trusted }) => {
    const admin = await requireAdmin(ctx);
    const target = await ctx.db.get('users', userId);
    if (!target) throw new ConvexError('Neighbor not found.');
    if (target.trusted !== trusted) {
      await ctx.db.patch('users', userId, { trusted, updatedAt: Date.now() });
      await ctx.db.insert('auditEntries', {
        actorId: admin._id,
        target: userId,
        action: trusted ? 'grant_trusted' : 'revoke_trusted',
        at: Date.now(),
      });
    }
    return null;
  },
});
