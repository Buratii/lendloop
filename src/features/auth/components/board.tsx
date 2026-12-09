'use client';

import { Button } from '@/features/shared/components/button';
import { UserButton, useAuth } from '@clerk/nextjs';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@convex/_generated/api';
import { errorMessage } from '@/features/shared/hooks/use-action-feedback';

const destinations = [
  ['/tools', 'Catalog'],
  ['/my-listings', 'My listings'],
  ['/my-requests', 'My requests'],
  ['/incoming-requests', 'Incoming requests'],
] as const;

function Navigation() {
  const me = useQuery(api.users.me, {});
  const path = usePathname();
  const links =
    me?.role === 'admin' ? [...destinations, ['/admin', 'Moderation'] as const] : destinations;
  return (
    <header>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link className="text-3xl font-extrabold tracking-tighter text-ink" href="/">
          LendLoop
        </Link>
        <UserButton />
      </div>
      <nav
        aria-label="Board"
        className="flex flex-wrap gap-x-5 gap-y-1 border-y border-line py-2.5"
      >
        {links.map(([href, title]) => (
          <Link
            className="block py-1 text-accent underline underline-offset-4 aria-[current=page]:font-bold aria-[current=page]:decoration-2"
            aria-current={path === href ? 'page' : undefined}
            key={href}
            href={href}
          >
            {title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function ProfileGate({ children }: { children: ReactNode }) {
  const upsert = useMutation(api.users.upsert);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    upsert({}).then(
      () => {
        if (active) setReady(true);
      },
      (e) => {
        if (active) setError(errorMessage(e));
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, upsert]);
  if (error)
    return (
      <main className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-12">
        <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
          Unable to open your profile
        </h1>
        <p className="my-2 break-words" role="alert">
          {error}
        </p>
        <Button
          onClick={() => {
            setError('');
            setAttempt((a) => a + 1);
          }}
        >
          Try again
        </Button>
      </main>
    );
  if (!ready)
    return (
      <main className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-12" role="status">
        Opening your profile…
      </main>
    );
  return (
    <div className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-12">
      <Navigation />
      <main>{children}</main>
    </div>
  );
}

export function Board({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { sessionId } = useAuth();
  if (isLoading)
    return (
      <main className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-12" role="status">
        Checking sign-in…
      </main>
    );
  if (!isAuthenticated)
    return (
      <main className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-12">
        <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
          Sign-in required
        </h1>
        <p className="my-2 break-words">Your session could not open the lending board.</p>
        <Link className="text-accent underline underline-offset-4" href="/sign-in">
          Sign in
        </Link>
      </main>
    );
  return <ProfileGate key={sessionId}>{children}</ProfileGate>;
}
