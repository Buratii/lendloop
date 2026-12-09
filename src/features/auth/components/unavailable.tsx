import Link from 'next/link';

export function Unavailable() {
  return (
    <main className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-12">
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        Board unavailable
      </h1>
      <p className="my-2 break-words">Sign-in and lending are currently unavailable.</p>
      <Link className="text-accent underline underline-offset-4" href="/">
        Return to LendLoop
      </Link>
    </main>
  );
}
