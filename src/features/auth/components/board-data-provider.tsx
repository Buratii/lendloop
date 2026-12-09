'use client';

import { useAuth } from '@clerk/nextjs';
import { ConvexProvider, ConvexReactClient } from 'convex/react';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { useState, type ReactNode } from 'react';

const browserClients = new Map<string, ConvexReactClient>();

function getClient(url: string, authenticated: boolean) {
  if (typeof window === 'undefined') return new ConvexReactClient(url);

  // Keep the public catalog's connection separate from authenticated subscriptions.
  const key = `${authenticated}:${url}`;
  const existing = browserClients.get(key);
  if (existing) return existing;

  const client = new ConvexReactClient(url);
  browserClients.set(key, client);
  return client;
}

export function BoardDataProvider({
  children,
  url,
  authenticated,
}: {
  children: ReactNode;
  url: string;
  authenticated: boolean;
}) {
  const [client] = useState(() => getClient(url, authenticated));
  if (!authenticated) return <ConvexProvider client={client}>{children}</ConvexProvider>;
  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuth}>
      {children}
    </ConvexProviderWithClerk>
  );
}
