'use client';

import { useQuery } from 'convex/react';
import type { Id } from '@convex/_generated/dataModel';
import { api } from '@convex/_generated/api';
import { zone } from '@convex/lib/dates';
import { useCalendarDay } from '@/features/shared/hooks/use-calendar-day';
import { LoanRow } from './loan-row';

export function LoanDetails({ loanId }: { loanId: Id<'loans'> }) {
  const day = useCalendarDay(zone);
  const loan = useQuery(api.loans.detail, { loanId, asOfDay: day });
  const me = useQuery(api.users.me, {});
  if (loan === undefined)
    return (
      <p className="my-2 break-words" role="status">
        Loading loan…
      </p>
    );
  if (!loan) return <p className="my-2 break-words">Loan unavailable.</p>;
  return (
    <>
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        Loan details
      </h1>
      <LoanRow loan={loan} day={day} incoming={loan.lenderId === me?._id} detail />
    </>
  );
}
