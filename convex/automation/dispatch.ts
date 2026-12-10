import { ConvexError, v } from 'convex/values';
import { internal } from '../_generated/api';
import { internalAction, internalQuery } from '../_generated/server';
import { status } from '../lib/fields';
import { sign, signingKey } from './signatures';

const envelope = v.object({
  schemaVersion: v.literal(1),
  eventId: v.string(),
  loanId: v.id('loans'),
  loanVersion: v.number(),
  type: status,
  recipientId: v.id('users'),
  template: status,
  parameters: v.object({ toolName: v.string(), startDate: v.string(), endDate: v.string() }),
});

export const loadEnvelope = internalQuery({
  args: { eventId: v.string() },
  returns: v.union(v.null(), envelope),
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db
      .query('automationEvents')
      .withIndex('event', (q) => q.eq('eventId', eventId))
      .unique();
    if (!event) return null;
    const loan = await ctx.db.get('loans', event.loanId);
    if (!loan) return null;
    return {
      schemaVersion: 1 as const,
      eventId: event.eventId,
      loanId: event.loanId,
      loanVersion: event.loanVersion,
      type: event.type,
      recipientId: event.recipientId,
      template: event.type,
      parameters: {
        toolName: loan.toolNameSnapshot,
        startDate: loan.startDate,
        endDate: loan.endDate,
      },
    };
  },
});

const outcome = v.union(
  v.literal('granted'),
  v.literal('busy'),
  v.literal('complete'),
  v.literal('ineligible'),
);
type Outcome = 'granted' | 'busy' | 'complete' | 'ineligible';

export const dispatch = internalAction({
  args: { eventId: v.string() },
  returns: outcome,
  handler: async (ctx, { eventId }): Promise<Outcome> => {
    const key = signingKey(
      process.env.CONVEX_TO_N8N_HMAC_KEY_ID,
      process.env.CONVEX_TO_N8N_HMAC_SECRET,
    );
    const configuredUrl = process.env.N8N_EVENT_WEBHOOK_URL;
    if (!key || !configuredUrl)
      throw new ConvexError('The n8n event integration is not configured.');
    const url = new URL(configuredUrl);
    if (url.protocol !== 'https:' || url.href !== url.origin + '/webhook/lendloop-events')
      throw new ConvexError('Configure the HTTPS n8n event webhook URL.');

    const payload = await ctx.runQuery(internal.automation.dispatch.loadEnvelope, { eventId });
    if (!payload) throw new ConvexError('Automation event not found.');
    const body = new TextEncoder().encode(JSON.stringify(payload));
    const headers = await sign(key, 'POST', url.pathname, body);
    const response = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/octet-stream' },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status !== 200) throw new ConvexError('The n8n webhook rejected this dispatch.');
    const result: unknown = await response.json();
    if (
      !result ||
      typeof result !== 'object' ||
      Array.isArray(result) ||
      Object.keys(result).length !== 1 ||
      !('status' in result) ||
      !isOutcome(result.status)
    )
      throw new ConvexError('The n8n webhook returned an invalid outcome.');
    return result.status;
  },
});

function isOutcome(value: unknown): value is Outcome {
  return value === 'granted' || value === 'busy' || value === 'complete' || value === 'ineligible';
}
