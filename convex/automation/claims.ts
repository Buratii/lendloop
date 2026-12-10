import { v } from 'convex/values';
import { internalMutation } from '../_generated/server';
import type { MutationCtx } from '../_generated/server';
import { fresh, signingWindowMs } from './signatures';
import type { Receipt } from './signatures';

const receiptValidator = v.object({ keyId: v.string(), timestamp: v.number(), nonce: v.string() });
const leaseMs = 60_000;

function lookupReceipt(ctx: MutationCtx, direction: 'workflow' | 'dispatch', receipt: Receipt) {
  return ctx.db
    .query('integrationReceipts')
    .withIndex('by_direction_keyId_nonce', (q) =>
      q.eq('direction', direction).eq('keyId', receipt.keyId).eq('nonce', receipt.nonce),
    )
    .unique();
}

export const claimEvent = internalMutation({
  args: {
    eventId: v.string(),
    recipientId: v.string(),
    template: v.string(),
    transportReceipt: receiptValidator,
    ingressReceipt: receiptValidator,
    leaseToken: v.string(),
  },
  returns: v.union(
    v.object({
      status: v.literal('granted'),
      deliveryKey: v.string(),
      leaseToken: v.string(),
      expiresAt: v.number(),
    }),
    v.object({
      status: v.union(
        v.literal('replayed'),
        v.literal('expired'),
        v.literal('ineligible'),
        v.literal('busy'),
        v.literal('complete'),
      ),
    }),
  ),
  handler: async (
    ctx,
    { eventId, recipientId, template, transportReceipt, ingressReceipt, leaseToken },
  ) => {
    const now = Date.now();
    if (!fresh(transportReceipt.timestamp, now) || !fresh(ingressReceipt.timestamp, now))
      return { status: 'expired' as const };
    const transport = await lookupReceipt(ctx, 'workflow', transportReceipt);
    const ingress = await lookupReceipt(ctx, 'dispatch', ingressReceipt);
    if (transport || ingress) return { status: 'replayed' as const };

    await ctx.db.insert('integrationReceipts', {
      direction: 'workflow',
      keyId: transportReceipt.keyId,
      nonce: transportReceipt.nonce,
      expiresAt: transportReceipt.timestamp * 1000 + signingWindowMs,
    });
    await ctx.db.insert('integrationReceipts', {
      direction: 'dispatch',
      keyId: ingressReceipt.keyId,
      nonce: ingressReceipt.nonce,
      expiresAt: ingressReceipt.timestamp * 1000 + signingWindowMs,
    });

    const event = await ctx.db
      .query('automationEvents')
      .withIndex('event', (q) => q.eq('eventId', eventId))
      .unique();
    if (!event || event.recipientId !== recipientId || event.type !== template)
      return { status: 'ineligible' as const };
    if (event.status === 'succeeded') return { status: 'complete' as const };
    if (event.nextAttemptAt > now) return { status: 'ineligible' as const };
    if (event.status === 'processing' && (event.leaseUntil ?? 0) > now)
      return { status: 'busy' as const };

    const expiresAt = now + leaseMs;
    await ctx.db.patch('automationEvents', event._id, {
      status: 'processing',
      attempts: event.attempts + 1,
      leaseToken,
      leaseUntil: expiresAt,
    });
    return { status: 'granted' as const, deliveryKey: event.eventId, leaseToken, expiresAt };
  },
});

export const purgeReceipts = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const expired = await ctx.db
      .query('integrationReceipts')
      .withIndex('by_expiresAt', (q) => q.lt('expiresAt', Date.now()))
      .take(256);
    for (const receipt of expired) await ctx.db.delete('integrationReceipts', receipt._id);
    return null;
  },
});
