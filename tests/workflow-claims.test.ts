// @vitest-environment edge-runtime
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from '../convex/_generated/api';
import type { Doc } from '../convex/_generated/dataModel';
import { maxBodyBytes, sign, verify } from '../convex/automation/signatures';
import schema from '../convex/schema';

const modules = {
  '../convex/_generated/api.ts': () => import('../convex/_generated/api'),
  '../convex/http.ts': () => import('../convex/http'),
  '../convex/automation/claims.ts': () => import('../convex/automation/claims'),
  '../convex/automation/dispatch.ts': () => import('../convex/automation/dispatch'),
  '../convex/users.ts': () => import('../convex/users'),
  '../convex/tools.ts': () => import('../convex/tools'),
  '../convex/loans.ts': () => import('../convex/loans'),
};
const ingressKey = { id: 'dispatch-test', secret: 'a'.repeat(32) };
const workflowKey = { id: 'workflow-test', secret: 'b'.repeat(32) };
const path = '/integrations/v1/claim';
const now = new Date('2026-12-08T18:00:00Z').valueOf();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  vi.stubEnv('CONVEX_TO_N8N_HMAC_KEY_ID', ingressKey.id);
  vi.stubEnv('CONVEX_TO_N8N_HMAC_SECRET', ingressKey.secret);
  vi.stubEnv('N8N_TO_CONVEX_HMAC_KEY_ID', workflowKey.id);
  vi.stubEnv('N8N_TO_CONVEX_HMAC_SECRET', workflowKey.secret);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function fixture() {
  const t = convexTest(schema, modules);
  const lender = t.withIdentity({ subject: 'lender' });
  const borrower = t.withIdentity({ subject: 'borrower' });
  await lender.mutation(api.users.upsert, {});
  await borrower.mutation(api.users.upsert, {});
  const toolId = await lender.mutation(api.tools.create, {
    name: 'Furadeira café',
    category: 'Power tools',
    condition: 'Good',
    description: 'A listing description stays in Convex.',
  });
  const loanId = await borrower.mutation(api.loans.request, {
    toolId,
    startDate: '2026-12-08',
    endDate: '2026-12-08',
    clientRequestKey: 'workflow-fixture',
  });
  const event = await t.run((ctx) => ctx.db.query('automationEvents').first());
  if (!event) throw new Error('Expected a queued event');
  return { t, loanId, event };
}

function claimBody(
  event: Pick<Doc<'automationEvents'>, 'eventId' | 'recipientId' | 'type'>,
  nonce = crypto.randomUUID(),
  timestamp = Date.now() / 1000,
) {
  return JSON.stringify({
    eventId: event.eventId,
    recipientId: event.recipientId,
    template: event.type,
    ingressReceipt: { keyId: ingressKey.id, timestamp, nonce },
  });
}

async function request(body: string, timestamp = Date.now(), target = path) {
  const headers = await sign(
    workflowKey,
    'POST',
    target,
    new TextEncoder().encode(body),
    timestamp,
  );
  return { method: 'POST', headers, body };
}

describe('authenticated workflow claims', () => {
  it('preserves an empty query delimiter in the signed target', async () => {
    const body = new TextEncoder().encode('{}');
    const headers = await sign(workflowKey, 'POST', path, body);
    const withQuery = new Request('https://example.test' + path + '?', { method: 'POST', headers });
    expect(await verify(withQuery, body, workflowKey)).toBeNull();
  });

  it('refuses to lease an event with a different recipient or template', async () => {
    const { t, event } = await fixture();
    const others = await t.run((ctx) => ctx.db.query('users').take(2));
    const other = others.find((user) => user._id !== event.recipientId);
    if (!other) throw new Error('Expected another user');
    for (const mismatch of [{ recipientId: other._id }, { type: 'approved' as const }]) {
      const response = await t.fetch(path, await request(claimBody({ ...event, ...mismatch })));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: 'ineligible' });
    }
    expect(await t.run((ctx) => ctx.db.get(event._id))).toMatchObject({
      status: 'pending',
      attempts: 0,
    });
    const correct = await t.fetch(path, await request(claimBody(event)));
    expect(await correct.json()).toMatchObject({ status: 'granted' });
  });

  it('rejects unsigned, modified, expired and oversized requests without writing database state', async () => {
    const { t, event } = await fixture();
    const body = claimBody(event);
    const signed = await request(body);
    const responses = await Promise.all([
      t.fetch(path, { method: 'POST', body }),
      t.fetch(path, { ...signed, body: body + ' ' }),
      t.fetch(path + '?unexpected=1', signed),
      t.fetch(path, await request(body, now - 301_000)),
      t.fetch(path, await request(claimBody(event, crypto.randomUUID(), now / 1000 - 301))),
      t.fetch(path, await request('x'.repeat(maxBodyBytes + 1))),
      t.fetch(path, await request('invalid JSON')),
    ]);
    expect(responses.map((response) => response.status)).toEqual([
      401, 401, 401, 401, 401, 413, 400,
    ]);
    expect(await t.run((ctx) => ctx.db.query('integrationReceipts').take(1))).toEqual([]);
    expect(await t.run((ctx) => ctx.db.get(event._id))).toMatchObject({
      status: 'pending',
      attempts: 0,
    });
  });

  it('consumes both nonces and grants one lease across concurrent fresh claims', async () => {
    const { t, event } = await fixture();
    const body = claimBody(event);
    const original = await request(body);
    const competing = await request(claimBody(event));
    const responses = await Promise.all([t.fetch(path, original), t.fetch(path, competing)]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const results = await Promise.all(responses.map((response) => response.json()));
    expect(results).toEqual(
      expect.arrayContaining([
        { status: 'busy' },
        {
          status: 'granted',
          deliveryKey: event.eventId,
          leaseToken: expect.any(String),
          expiresAt: expect.any(Number),
        },
      ]),
    );
    expect((await t.fetch(path, original)).status).toBe(409);
    expect((await t.fetch(path, await request(body))).status).toBe(409);
    const granted = results.find((result) => result.status === 'granted');
    expect(granted.expiresAt).toBeGreaterThanOrEqual(now + 60_000);
    expect(granted.expiresAt).toBeLessThan(now + 61_000);
    expect(await t.run((ctx) => ctx.db.get(event._id))).toMatchObject({
      status: 'processing',
      attempts: 1,
      leaseUntil: granted.expiresAt,
      leaseToken: granted.leaseToken,
    });
  });

  it('reclaims an expired lease and purges only stale transport receipts', async () => {
    const { t, event } = await fixture();
    const initial = await t.fetch(path, await request(claimBody(event)));
    expect(await initial.json()).toMatchObject({ status: 'granted' });
    vi.setSystemTime(now + 301_000);
    const replay = await t.fetch(path, await request(claimBody(event)));
    expect(await replay.json()).toMatchObject({ status: 'granted' });
    await t.mutation(internal.automation.claims.purgeReceipts, {});
    const receipts = await t.run((ctx) => ctx.db.query('integrationReceipts').take(5));
    expect(receipts).toHaveLength(2);
    expect(receipts.every((receipt) => receipt.expiresAt >= Date.now())).toBe(true);
    expect(await t.run((ctx) => ctx.db.get(event._id))).toMatchObject({ attempts: 2 });
  });

  it('projects only the information needed to dispatch the queued event', async () => {
    const { t, loanId, event } = await fixture();
    expect(
      await t.query(internal.automation.dispatch.loadEnvelope, { eventId: event.eventId }),
    ).toEqual({
      schemaVersion: 1,
      eventId: event.eventId,
      loanId,
      loanVersion: 1,
      type: 'pending',
      recipientId: event.recipientId,
      template: 'pending',
      parameters: { toolName: 'Furadeira café', startDate: '2026-12-08', endDate: '2026-12-08' },
    });
  });
});
