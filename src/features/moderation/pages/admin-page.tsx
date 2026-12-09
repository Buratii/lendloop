'use client';

import { Button } from '@/features/shared/components/button';
import type { FunctionReturnType } from 'convex/server';
import { useQuery, usePaginatedQuery, useMutation } from 'convex/react';
import { api } from '@convex/_generated/api';
import { zone } from '@convex/lib/dates';
import { useCalendarDay } from '@/features/shared/hooks/use-calendar-day';
import { useActionFeedback } from '@/features/shared/hooks/use-action-feedback';
import { FeedbackMessage } from '@/features/shared/components/feedback-message';
import { PaginationControls } from '@/features/shared/components/pagination-controls';
import { ArchiveToolConfirmation } from '@/features/tools/components/archive-tool-confirmation';
import { LoanList } from '@/features/loans/components/loan-list';

type Neighbor = FunctionReturnType<typeof api.users.list>['page'][number];
function BadgeControl({ neighbor }: { neighbor: Neighbor }) {
  const setTrusted = useMutation(api.users.setTrusted);
  const { busy, run, message } = useActionFeedback();
  return (
    <li className="border-b border-line py-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <strong>{neighbor.displayName}</strong>
        {neighbor.trusted && (
          <span className="ml-2 rounded-md bg-tint px-2 py-0.5 text-sm font-semibold text-green-900">
            Trusted Lender
          </span>
        )}
      </div>
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() =>
          void run(
            () => setTrusted({ userId: neighbor._id, trusted: !neighbor.trusted }),
            'Badge updated.',
          )
        }
      >
        {neighbor.trusted ? 'Revoke' : 'Grant'} Trusted Lender
      </Button>
      <FeedbackMessage message={message} />
    </li>
  );
}

function Moderation() {
  const listings = usePaginatedQuery(
    api.tools.moderation,
    { asOfDay: useCalendarDay(zone) },
    { initialNumItems: 20 },
  );
  const users = usePaginatedQuery(api.users.list, {}, { initialNumItems: 20 });
  return (
    <>
      <section className="my-8">
        <h2 className="my-1 text-2xl font-bold tracking-tight break-words">Listings</h2>
        <ul className="my-4">
          {listings.results.map((tool) => (
            <li className="border-b border-line py-5" key={tool._id}>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <strong>{tool.name}</strong>
                <span>{tool.ownerName}</span>
              </div>
              {tool.archived ? (
                <p className="my-2 break-words">Archived</p>
              ) : (
                <ArchiveToolConfirmation tool={tool} />
              )}
            </li>
          ))}
        </ul>
        {listings.status === 'Exhausted' && !listings.results.length && (
          <p className="my-2 break-words">No listings yet.</p>
        )}
        <PaginationControls {...listings} />
      </section>
      <section className="my-8">
        <h2 className="my-1 text-2xl font-bold tracking-tight break-words">All loans</h2>
        <LoanList scope="all" />
      </section>
      <section className="my-8">
        <h2 className="my-1 text-2xl font-bold tracking-tight break-words">Trusted Lenders</h2>
        <ul className="my-4">
          {users.results.map((neighbor) => (
            <BadgeControl key={neighbor._id} neighbor={neighbor} />
          ))}
        </ul>
        {users.status === 'Exhausted' && !users.results.length && (
          <p className="my-2 break-words">No neighbor profiles yet.</p>
        )}
        <PaginationControls {...users} />
      </section>
    </>
  );
}

export function Admin() {
  const me = useQuery(api.users.me, {});
  return (
    <>
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">Moderation</h1>
      {me === undefined ? (
        <p className="my-2 break-words" role="status">
          Checking access…
        </p>
      ) : me.role === 'admin' ? (
        <Moderation />
      ) : (
        <p className="my-2 break-words">Only neighborhood administrators can open moderation.</p>
      )}
    </>
  );
}
