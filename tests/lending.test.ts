// @vitest-environment edge-runtime
import { convexTest, type TestConvex } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import schema from '../convex/schema';

// The paths match the deployed function names; each test starts with its own database.
const modules = {
  '../convex/_generated/api.ts': () => import('../convex/_generated/api'),
  '../convex/users.ts': () => import('../convex/users'),
  '../convex/tools.ts': () => import('../convex/tools'),
  '../convex/loans.ts': () => import('../convex/loans'),
};
const issuer = 'https://clerk.example.test';
const page = { paginationOpts: { numItems: 20, cursor: null } };
const tool = {
  name: 'Pruning shears',
  category: 'Garden',
  condition: 'Good',
  description: 'Sharp blades and a locking handle.',
} as const;
const today = '2026-06-10';
const tomorrow = '2026-06-11';

function asNeighbor(t: TestConvex<typeof schema>, subject: string, emailVerified = true) {
  return t.withIdentity({
    issuer,
    subject,
    name: subject,
    email: subject + '@example.test',
    emailVerified,
  });
}

async function fixture() {
  const t = convexTest(schema, modules);
  const owner = asNeighbor(t, 'owner');
  const borrower = asNeighbor(t, 'borrower');
  const neighbor = asNeighbor(t, 'neighbor');
  for (const person of [owner, borrower, neighbor]) await person.mutation(api.users.upsert, {});
  const toolId = await owner.mutation(api.tools.create, tool);
  return { t, owner, borrower, neighbor, toolId };
}

function request(toolId: Id<'tools'>, startDate = today, endDate = startDate, key = 'request-one') {
  return { toolId, startDate, endDate, clientRequestKey: key };
}

function events(t: TestConvex<typeof schema>) {
  return t.run((ctx) => ctx.db.query('automationEvents').collect());
}

beforeEach(() => {
  vi.stubEnv('CLERK_JWT_ISSUER_DOMAIN', issuer);
  vi.stubEnv('BOOTSTRAP_ADMIN_SUBJECT', 'moderator');
  vi.useFakeTimers({ toFake: ['Date'] });
  // June 11 in UTC, still June 10 in São Paulo.
  vi.setSystemTime(new Date('2026-06-11T02:59:59.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('verified profiles and listing discovery', () => {
  it('refreshes one profile, preserves grants, and only stores a verified address', async () => {
    const t = convexTest(schema, modules);
    const admin = asNeighbor(t, 'moderator');
    await admin.mutation(api.users.upsert, {});
    const first = await admin.query(api.users.me, {});
    expect(first).toMatchObject({ role: 'user', trusted: false });
    expect(first).not.toHaveProperty('verifiedEmail');

    await t.mutation(internal.users.provisionAdmin, {});
    const profile = await t.run((ctx) => ctx.db.query('users').unique());
    if (!profile) throw new Error('Missing profile');
    await admin.mutation(api.users.setTrusted, { userId: profile._id, trusted: true });
    const newSession = t.withIdentity({
      issuer,
      subject: 'moderator',
      email: 'fresh@example.test',
      emailVerified: true,
    });
    await newSession.mutation(api.users.upsert, {});
    const refreshed = await t.run((ctx) => ctx.db.query('users').unique());
    expect(refreshed).toMatchObject({
      _id: profile._id,
      verifiedEmail: 'fresh@example.test',
      role: 'admin',
      trusted: true,
    });
    await asNeighbor(t, 'moderator', false).mutation(api.users.upsert, {});
    expect(await t.run((ctx) => ctx.db.query('users').unique())).not.toHaveProperty(
      'verifiedEmail',
    );
  });

  it('requires an identity and rejects client authority fields at the function boundary', async () => {
    const { t, owner, borrower, toolId } = await fixture();
    await expect(t.query(api.tools.catalog, page)).rejects.toThrow();
    await expect(t.mutation(api.users.upsert, {})).rejects.toThrow();
    await expect(t.mutation(api.loans.request, request(toolId))).rejects.toThrow();
    // Extra properties model untyped browser callers hitting the registered validators.
    const profileWithRole = { role: 'admin' };
    await expect(
      borrower.mutation(api.users.upsert, profileWithRole as unknown as Record<string, never>),
    ).rejects.toThrow();
    const injectedOwner = { ...tool, ownerId: (await owner.query(api.users.me, {}))?._id };
    await expect(borrower.mutation(api.tools.create, injectedOwner)).rejects.toThrow();
  });

  it('denies protected queries for anonymous, incomplete and unregistered identities', async () => {
    const { t, borrower, toolId } = await fixture();
    const loanId = await borrower.mutation(api.loans.request, request(toolId));
    const incomplete = t.withIdentity({ issuer, subject: '' });
    const unregistered = asNeighbor(t, 'unregistered');
    for (const actor of [t, incomplete, unregistered]) {
      await expect(actor.query(api.users.me, {})).rejects.toThrow();
      await expect(actor.query(api.tools.mine, page)).rejects.toThrow();
      await expect(actor.query(api.loans.detail, { loanId })).rejects.toThrow();
      await expect(actor.query(api.loans.incoming, page)).rejects.toThrow();
    }
    expect(await t.query(api.tools.publicCatalog, page)).toMatchObject({
      page: [{ name: tool.name, category: tool.category }],
    });
  });

  it('scopes loan details and lists to participants while protecting profile fields', async () => {
    const { t, owner, borrower, neighbor, toolId } = await fixture();
    const moderator = asNeighbor(t, 'moderator');
    await moderator.mutation(api.users.upsert, {});
    await t.mutation(internal.users.provisionAdmin, {});

    const loanId = await borrower.mutation(api.loans.request, request(toolId));
    const otherLoanId = await neighbor.mutation(api.loans.request, request(toolId));
    await expect(neighbor.query(api.loans.detail, { loanId })).rejects.toThrow();
    await expect(borrower.query(api.loans.detail, { loanId: otherLoanId })).rejects.toThrow();
    await expect(neighbor.query(api.loans.all, page)).rejects.toThrow();
    await expect(neighbor.query(api.users.list, page)).rejects.toThrow();

    for (const actor of [borrower, owner, moderator]) {
      const detail = await actor.query(api.loans.detail, { loanId });
      expect(detail).toMatchObject({ _id: loanId, status: 'pending' });
      expect(detail).not.toHaveProperty('clientRequestKey');
      expect(detail).not.toHaveProperty('verifiedEmail');
    }
    expect((await borrower.query(api.loans.mine, page)).page.map((loan) => loan._id)).toEqual([
      loanId,
    ]);
    expect((await owner.query(api.loans.incoming, page)).page.map((loan) => loan._id)).toEqual(
      expect.arrayContaining([loanId, otherLoanId]),
    );
    const directory = await moderator.query(api.users.list, page);
    expect(directory.page).toHaveLength(4);
    for (const profile of directory.page)
      expect(Object.keys(profile).sort()).toEqual(['_id', 'displayName', 'role', 'trusted']);
  });

  it('limits public fields, validates listing edits, and filters the authenticated catalog', async () => {
    const { t, owner, borrower, toolId } = await fixture();
    await expect(
      borrower.mutation(api.tools.edit, { ...tool, toolId, name: 'Changed' }),
    ).rejects.toThrow();
    for (const fields of [
      { name: ' ' },
      { name: 'x'.repeat(1000) },
      { description: 'x'.repeat(10000) },
    ]) {
      await expect(
        owner.mutation(api.tools.edit, { ...tool, ...fields, toolId }),
      ).rejects.toThrow();
    }
    await owner.mutation(api.tools.edit, { ...tool, toolId, name: 'Garden shears' });
    await owner.mutation(api.tools.create, {
      ...tool,
      name: 'Power drill',
      category: 'Power tools',
    });
    const publicList = await t.query(api.tools.publicCatalog, page);
    expect(publicList.page).toEqual(
      expect.arrayContaining([
        { name: 'Garden shears', category: 'Garden' },
        { name: 'Power drill', category: 'Power tools' },
      ]),
    );
    const firstPage = await t.query(api.tools.publicCatalog, {
      paginationOpts: { numItems: 1, cursor: null },
    });
    const nextPage = await t.query(api.tools.publicCatalog, {
      paginationOpts: { numItems: 1, cursor: firstPage.continueCursor },
    });
    expect(firstPage.page).toHaveLength(1);
    expect(nextPage.page).toHaveLength(1);
    expect(nextPage.page).not.toEqual(firstPage.page);
    await expect(
      t.query(api.tools.publicCatalog, { paginationOpts: { numItems: 51, cursor: null } }),
    ).rejects.toThrow();
    const result = await borrower.query(api.tools.catalog, { ...page, category: 'Garden' });
    expect(result.page).toHaveLength(1);
    expect(result.page[0]).toMatchObject({ name: 'Garden shears', availability: 'available' });
    expect(result.page[0]).not.toHaveProperty('verifiedEmail');
    expect((await borrower.query(api.tools.catalog, { ...page, category: 'Other' })).page).toEqual(
      [],
    );
    expect((await borrower.query(api.tools.mine, page)).page).toEqual([]);
  });
});

describe('pending requests and reservations', () => {
  it('preserves pending availability and idempotency with one event per owner notification', async () => {
    const { t, owner, borrower, neighbor, toolId } = await fixture();
    const args = request(toolId);
    const id = await borrower.mutation(api.loans.request, args);
    expect(await borrower.mutation(api.loans.request, args)).toBe(id);
    await expect(
      borrower.mutation(api.loans.request, { ...args, clientRequestKey: 'another-key' }),
    ).rejects.toThrow();
    await expect(
      borrower.mutation(api.loans.request, { ...args, endDate: tomorrow }),
    ).rejects.toThrow();
    await neighbor.mutation(api.loans.request, args);
    expect((await borrower.query(api.loans.mine, page)).page).toHaveLength(1);
    expect((await owner.query(api.loans.incoming, page)).page).toHaveLength(2);
    expect((await owner.query(api.tools.catalog, page)).page[0]?.availability).toBe('available');
    const ownerId = (await owner.query(api.users.me, {}))?._id;
    const outbox = await events(t);
    expect(outbox).toHaveLength(2);
    for (const event of outbox)
      expect(event).toMatchObject({ type: 'pending', recipientId: ownerId });
  });

  it('rejects own, archived, past, reversed, excessive and invalid calendar ranges', async () => {
    const { t, owner, borrower, toolId } = await fixture();
    await expect(owner.mutation(api.loans.request, request(toolId))).rejects.toThrow();
    for (const [start, end] of [
      ['2026-06-09', '2026-06-10'],
      [tomorrow, today],
      [today, '2026-07-10'],
      ['2026-09-10', '2026-09-10'],
      ['2026-06-31', '2026-06-31'],
    ] as const) {
      await expect(
        borrower.mutation(api.loans.request, request(toolId, start, end)),
      ).rejects.toThrow();
    }
    await owner.mutation(api.tools.archive, { toolId });
    await expect(borrower.mutation(api.loans.request, request(toolId))).rejects.toThrow();
    expect(await events(t)).toEqual([]);
  });

  it('allows 50 pending requests, recovers an identical retry at capacity, and rejects the 51st', async () => {
    const { t, owner, borrower, toolId } = await fixture();
    const first = request(toolId);
    const id = await borrower.mutation(api.loans.request, first);
    for (let n = 1; n < 50; n++) {
      const person = asNeighbor(t, 'person-' + n);
      await person.mutation(api.users.upsert, {});
      await person.mutation(api.loans.request, request(toolId));
    }
    expect(await borrower.mutation(api.loans.request, first)).toBe(id);
    await expect(
      borrower.mutation(api.loans.request, request(toolId, tomorrow, tomorrow, 'extra')),
    ).rejects.toThrow();
    expect(await events(t)).toHaveLength(50);
    await owner.mutation(api.tools.archive, { toolId });
    expect((await events(t)).filter((event) => event.type === 'cancelled')).toHaveLength(50);
  });

  it.each(['request', 'archive'] as const)(
    'keeps loans and events consistent when %s starts first at the pending limit',
    async (first) => {
      const { t, owner, borrower, toolId } = await fixture();
      for (let n = 0; n < 49; n++) {
        const person = asNeighbor(t, 'waitlist-' + n);
        await person.mutation(api.users.upsert, {});
        await person.mutation(api.loans.request, request(toolId));
      }
      const firstPage = await owner.query(api.loans.incoming, page);
      const secondPage = await owner.query(api.loans.incoming, {
        paginationOpts: { numItems: 50, cursor: firstPage.continueCursor },
      });
      const listedIds = [...firstPage.page, ...secondPage.page].map((loan) => loan._id);
      expect(firstPage.page).toHaveLength(20);
      expect(secondPage.isDone).toBe(true);
      expect(listedIds).toHaveLength(49);
      expect(new Set(listedIds).size).toBe(49);
      await expect(
        owner.query(api.loans.incoming, { paginationOpts: { numItems: 51, cursor: null } }),
      ).rejects.toThrow();

      const requestLast = () => borrower.mutation(api.loans.request, request(toolId));
      const archive = () => owner.mutation(api.tools.archive, { toolId });
      const [requestResult, archiveResult] =
        first === 'request'
          ? await Promise.allSettled([requestLast(), archive()])
          : (await Promise.allSettled([archive(), requestLast()])).reverse();
      expect(archiveResult?.status).toBe('fulfilled');
      expect(requestResult?.status).toBe(first === 'request' ? 'fulfilled' : 'rejected');

      const stored = await t.run((ctx) => ctx.db.query('loans').collect());
      expect(stored).toHaveLength(first === 'request' ? 50 : 49);
      expect(stored.every((loan) => loan.status === 'cancelled')).toBe(true);
      const outbox = await events(t);
      expect(outbox).toHaveLength(stored.length * 2);
      for (const loan of stored) {
        expect(
          outbox.filter((event) => event.loanId === loan._id).map((event) => event.type),
        ).toEqual(['pending', 'cancelled']);
      }
      expect((await t.query(api.tools.publicCatalog, page)).page).toEqual([]);
    },
  );

  it('resolves competing approvals at an inclusive endpoint and preserves an adjacent reservation', async () => {
    const { t, owner, borrower, neighbor, toolId } = await fixture();
    const a = await borrower.mutation(api.loans.request, request(toolId, today, '2026-06-12'));
    const b = await neighbor.mutation(
      api.loans.request,
      request(toolId, '2026-06-12', '2026-06-12'),
    );
    const adjacent = await borrower.mutation(
      api.loans.request,
      request(toolId, '2026-06-13', '2026-06-13', 'adjacent'),
    );
    await expect(neighbor.mutation(api.loans.approve, { loanId: a })).rejects.toThrow();
    const results = await Promise.allSettled(
      [a, b].map((loanId) => owner.mutation(api.loans.approve, { loanId })),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const pair = await t.run(async (ctx) => [await ctx.db.get(a), await ctx.db.get(b)]);
    const winner = pair.find((row) => row?.status === 'approved');
    const loser = pair.find((row) => row?.status === 'declined');
    expect(loser?.reason).toBeTruthy();
    if (!winner || !loser) throw new Error('Expected one winner and one conflict decline');
    await owner.mutation(api.loans.approve, { loanId: winner._id });
    await owner.mutation(api.loans.approve, { loanId: adjacent });
    const selected = await borrower.query(api.tools.catalog, {
      ...page,
      startDate: '2026-06-13',
      endDate: '2026-06-13',
    });
    expect(selected.page[0]?.availability).toBe('reserved');
    const outbox = await events(t);
    expect(outbox).toHaveLength(6);
    expect(outbox).toContainEqual(
      expect.objectContaining({
        loanId: loser._id,
        type: 'declined',
        recipientId: loser.borrowerId,
      }),
    );
    expect(outbox).toContainEqual(
      expect.objectContaining({
        loanId: winner._id,
        type: 'approved',
        recipientId: winner.borrowerId,
      }),
    );
  });

  it('revalidates requests at local midnight and blocks new approvals until an overdue tool is returned', async () => {
    const { t, owner, borrower, neighbor, toolId } = await fixture();
    const expiredTool = await owner.mutation(api.tools.create, { ...tool, name: 'Spade' });
    const expired = await borrower.mutation(
      api.loans.request,
      request(expiredTool, today, today, 'spade'),
    );
    const current = await borrower.mutation(api.loans.request, request(toolId));
    const next = await neighbor.mutation(api.loans.request, request(toolId, tomorrow));
    const future = await borrower.mutation(
      api.loans.request,
      request(toolId, '2026-06-12', '2026-06-12', 'future'),
    );
    await owner.mutation(api.loans.approve, { loanId: current });
    await owner.mutation(api.loans.approve, { loanId: future });
    expect(
      (await owner.query(api.tools.catalog, page)).page.find((row) => row.name === tool.name)
        ?.availability,
    ).toBe('borrowed');
    const publicList = await t.query(api.tools.publicCatalog, page);
    expect(publicList.page).not.toContainEqual({ name: tool.name, category: tool.category });
    vi.setSystemTime(new Date('2026-06-11T03:00:00.000Z'));
    await expect(owner.mutation(api.loans.approve, { loanId: expired })).rejects.toThrow();
    await expect(owner.mutation(api.loans.approve, { loanId: next })).rejects.toThrow();
    expect(
      (await owner.query(api.tools.catalog, page)).page.find((row) => row.name === tool.name)
        ?.availability,
    ).toBe('overdue');
    expect(await borrower.query(api.loans.detail, { loanId: future })).toMatchObject({
      status: 'approved',
      previousLoanOverdue: true,
    });
    await owner.mutation(api.loans.returnLoan, { loanId: current });
    expect(await borrower.query(api.loans.detail, { loanId: future })).toMatchObject({
      previousLoanOverdue: false,
    });
    await owner.mutation(api.loans.approve, { loanId: next });
  });
});

describe('returns, archives and moderation', () => {
  it('archives pending requests once and preserves approved loans for owner-only return', async () => {
    const { t, owner, borrower, neighbor, toolId } = await fixture();
    const approved = await borrower.mutation(api.loans.request, request(toolId, tomorrow));
    const pending = await neighbor.mutation(api.loans.request, request(toolId));
    await owner.mutation(api.loans.approve, { loanId: approved });
    await expect(owner.mutation(api.loans.returnLoan, { loanId: approved })).rejects.toThrow();
    await owner.mutation(api.tools.archive, { toolId });
    await owner.mutation(api.tools.archive, { toolId });
    expect((await t.query(api.tools.publicCatalog, page)).page).toEqual([]);
    expect((await borrower.query(api.tools.catalog, page)).page).toEqual([]);
    expect(await t.run((ctx) => ctx.db.get(pending))).toMatchObject({
      status: 'cancelled',
      reason: expect.any(String),
    });
    expect(await t.run((ctx) => ctx.db.get(approved))).toMatchObject({ status: 'approved' });
    vi.setSystemTime(new Date('2026-06-11T03:00:00.000Z'));
    await expect(borrower.mutation(api.loans.returnLoan, { loanId: approved })).rejects.toThrow();
    await owner.mutation(api.loans.returnLoan, { loanId: approved });
    await owner.mutation(api.loans.returnLoan, { loanId: approved });
    await expect(owner.mutation(api.loans.decline, { loanId: approved })).rejects.toThrow();
    expect(await t.run((ctx) => ctx.db.get(approved))).toMatchObject({
      returnedAt: Date.now(),
      returnedBy: (await owner.query(api.users.me, {}))._id,
    });
    const outbox = await events(t);
    expect(outbox.map((event) => event.type).sort()).toEqual([
      'approved',
      'cancelled',
      'pending',
      'pending',
      'returned',
    ]);
    expect(outbox.find((event) => event.type === 'cancelled')?.recipientId).toBe(
      (await neighbor.query(api.users.me, {}))?._id,
    );
    expect(outbox.find((event) => event.type === 'returned')?.recipientId).toBe(
      (await borrower.query(api.users.me, {}))?._id,
    );
  });

  it('declines once and rejects a subsequent conflicting approval', async () => {
    const { t, owner, borrower, neighbor, toolId } = await fixture();
    const loanId = await borrower.mutation(api.loans.request, request(toolId));
    await expect(neighbor.mutation(api.loans.decline, { loanId })).rejects.toThrow();
    await owner.mutation(api.loans.decline, { loanId });
    await owner.mutation(api.loans.decline, { loanId });
    await expect(owner.mutation(api.loans.approve, { loanId })).rejects.toThrow();
    expect((await events(t)).map((event) => event.type).sort()).toEqual(['declined', 'pending']);
  });

  it('restricts moderation to admins, records the actions, and keeps trusted lenders ordinary', async () => {
    const { t, owner, borrower, toolId } = await fixture();
    const moderator = asNeighbor(t, 'moderator');
    await moderator.mutation(api.users.upsert, {});
    await t.mutation(internal.users.provisionAdmin, {});
    const profile = await owner.query(api.users.me, {});
    if (!profile) throw new Error('Expected owner');
    const borrowerTool = await borrower.mutation(api.tools.create, { ...tool, name: 'Rake' });
    const loanId = await borrower.mutation(api.loans.request, request(toolId));
    const denyModeration = async () => {
      await expect(owner.mutation(api.tools.archive, { toolId: borrowerTool })).rejects.toThrow();
      await expect(owner.query(api.loans.all, page)).rejects.toThrow();
      await expect(
        owner.mutation(api.users.setTrusted, { userId: profile._id, trusted: true }),
      ).rejects.toThrow();
    };
    await denyModeration();
    await moderator.mutation(api.users.setTrusted, { userId: profile._id, trusted: true });
    await denyModeration();
    expect(await owner.query(api.users.me, {})).toMatchObject({ role: 'user', trusted: true });
    const visible = await borrower.query(api.tools.catalog, page);
    expect(visible.page.find((row) => row.name === tool.name)?.trusted).toBe(true);
    expect((await moderator.query(api.loans.all, page)).page).toHaveLength(1);
    await expect(moderator.mutation(api.loans.approve, { loanId })).rejects.toThrow();
    await moderator.mutation(api.users.setTrusted, { userId: profile._id, trusted: false });
    await moderator.mutation(api.tools.archive, { toolId: borrowerTool });
    expect((await borrower.query(api.tools.catalog, page)).page.map((row) => row.name)).toEqual([
      tool.name,
    ]);
    expect(await owner.query(api.users.me, {})).toMatchObject({ trusted: false });
    const entries = await t.run((ctx) => ctx.db.query('auditEntries').collect());
    const adminId = (await moderator.query(api.users.me, {}))._id;
    for (const [action, target] of [
      ['grant_trusted', profile._id],
      ['revoke_trusted', profile._id],
      ['archive', borrowerTool],
    ]) {
      expect(entries).toContainEqual(expect.objectContaining({ actorId: adminId, target, action }));
    }
    expect(entries).toContainEqual(
      expect.objectContaining({ target: adminId, action: 'provision_admin' }),
    );
  });
});
