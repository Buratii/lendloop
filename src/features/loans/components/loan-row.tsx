'use client';

import { Button } from '@/features/shared/components/button';
import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import Link from 'next/link';
import { api } from '@convex/_generated/api';
import { useActionFeedback } from '@/features/shared/hooks/use-action-feedback';
import { FeedbackMessage } from '@/features/shared/components/feedback-message';

type Loan = FunctionReturnType<typeof api.loans.mine>['page'][number];

export function LoanRow({
  loan,
  day,
  incoming = false,
  detail = false,
}: {
  loan: Loan;
  day: string;
  incoming?: boolean;
  detail?: boolean;
}) {
  const approve = useMutation(api.loans.approve),
    decline = useMutation(api.loans.decline),
    returnLoan = useMutation(api.loans.returnLoan);
  const { busy, run, message } = useActionFeedback();
  const args = { loanId: loan._id };
  const overdue = loan.status === 'approved' && loan.endDate < day;
  return (
    <article className="border-b border-line py-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="my-1 text-2xl font-bold tracking-tight break-words">
          {detail ? (
            loan.toolNameSnapshot
          ) : (
            <Link className="text-accent underline underline-offset-4" href={'/loans/' + loan._id}>
              {loan.toolNameSnapshot}
            </Link>
          )}
        </h2>
        <span className="rounded-md bg-tint px-2 py-0.5 text-sm font-semibold text-green-900 capitalize">
          {overdue ? 'Overdue' : loan.status}
        </span>
      </div>
      <p className="my-2 break-words">
        {loan.startDate} through {loan.endDate}
      </p>
      <dl className="my-3 flex flex-wrap gap-x-8 gap-y-3">
        <div>
          <dt className="font-semibold">Borrower</dt>
          <dd>{loan.borrowerName}</dd>
        </div>
        <div>
          <dt className="font-semibold">Lender</dt>
          <dd>{loan.lenderName}</dd>
        </div>
      </dl>
      {loan.previousLoanOverdue && (
        <p className="my-2 break-words">
          A previous loan for this tool is overdue. Your reservation is still active.
        </p>
      )}
      {loan.reason && <p className="my-2 break-words">{loan.reason}</p>}
      {loan.returnedAt !== undefined && (
        <p className="my-2 break-words">
          Returned{' '}
          {new Intl.DateTimeFormat('en', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'America/Sao_Paulo',
          }).format(loan.returnedAt)}{' '}
          (São Paulo)
        </p>
      )}
      {incoming && loan.status === 'pending' && (
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            disabled={busy || loan.startDate < day}
            onClick={() => void run(() => approve(args), 'Request approved.')}
          >
            Approve
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => decline(args), 'Request declined.')}
          >
            Decline
          </Button>
          {loan.startDate < day && (
            <p className="my-2 break-words">These request dates have expired.</p>
          )}
        </div>
      )}
      {incoming && loan.status === 'approved' && loan.startDate <= day && (
        <Button
          disabled={busy}
          onClick={() => void run(() => returnLoan(args), 'Return recorded.')}
        >
          Confirm return
        </Button>
      )}
      <FeedbackMessage message={message} />
    </article>
  );
}
