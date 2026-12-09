import Link from 'next/link';
import { Suspense } from 'react';
import { convexUrl } from '@/features/auth/config';
import { BoardDataProvider } from '@/features/auth/components/board-data-provider';
import { PublicCatalog } from '@/features/tools/components/public-catalog';

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl px-5 pt-6 pb-20 sm:px-12">
      <header className="border-b-3 border-accent py-12 sm:pt-24">
        <h1 className="text-6xl leading-none font-extrabold tracking-tighter break-words sm:text-8xl">
          LendLoop
        </h1>
        <p className="mt-4 mb-7 text-xl break-words sm:text-2xl">
          Borrow what you need. Lend what you don’t.
        </p>
        <Link
          className="inline-block rounded-md border border-accent bg-accent px-4 py-2 font-semibold text-white"
          href="/sign-in"
        >
          Sign in to lend or borrow
        </Link>
      </header>
      <section className="my-8">
        <h2 className="my-1 text-2xl font-bold tracking-tight break-words">Available tools</h2>
        {convexUrl ? (
          <Suspense fallback={<p role="status">Loading available tools…</p>}>
            <BoardDataProvider url={convexUrl} authenticated={false}>
              <PublicCatalog />
            </BoardDataProvider>
          </Suspense>
        ) : (
          <p className="my-2 break-words">The live catalog is currently unavailable.</p>
        )}
      </section>
    </main>
  );
}
