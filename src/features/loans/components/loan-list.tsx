'use client';

import { usePaginatedQuery } from 'convex/react';
import { PaginationControls } from '@/features/shared/components/pagination-controls';
import { api } from '@convex/_generated/api';
import { zone } from '@convex/lib/dates';
import { useCalendarDay } from '@/features/shared/hooks/use-calendar-day';
import { LoanRow } from './loan-row';

export function LoanList({ scope }: { scope: 'mine' | 'incoming' | 'all' }) {
  const day = useCalendarDay(zone);
  const list = usePaginatedQuery(api.loans[scope], { asOfDay: day }, { initialNumItems: 20 });
  return (
    <>
      <ul className="my-4">
        {list.results.map((loan) => (
          <li key={loan._id}>
            <LoanRow loan={loan} day={day} incoming={scope === 'incoming'} />
          </li>
        ))}
      </ul>
      {list.status === 'Exhausted' && !list.results.length && (
        <p className="my-2 break-words">
          {scope === 'incoming'
            ? 'No one has requested your tools yet.'
            : scope === 'mine'
              ? 'You haven’t requested a tool yet.'
              : 'No loans have been requested.'}
        </p>
      )}
      <PaginationControls {...list} />
    </>
  );
}
