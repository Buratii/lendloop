'use client';

import { Button } from '@/features/shared/components/button';
import Link from 'next/link';

export default function LoanError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        Loan unavailable
      </h1>
      <p className="my-2 break-words">
        Check that the link is correct and that you are signed in with an account that can view this
        loan.
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button onClick={reset}>Try again</Button>
        <Link className="text-accent underline underline-offset-4" href="/my-requests">
          My requests
        </Link>
      </div>
    </>
  );
}
