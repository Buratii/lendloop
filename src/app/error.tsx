'use client';

import { Button } from '@/features/shared/components/button';
import Link from 'next/link';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-12">
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        Unable to load this page
      </h1>
      <p className="my-2 break-words">Check your connection or sign in again.</p>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button onClick={reset}>Try again</Button>
        <Link className="text-accent underline underline-offset-4" href="/sign-in">
          Sign in
        </Link>
      </div>
    </main>
  );
}
