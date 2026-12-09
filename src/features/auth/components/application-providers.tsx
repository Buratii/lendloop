import { ClerkProvider } from '@clerk/nextjs';
import type { ReactNode } from 'react';
import { boardConfigured } from '../config';

export function ApplicationProviders({ children }: { children: ReactNode }) {
  if (!boardConfigured) return children;

  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/tools"
      signUpFallbackRedirectUrl="/tools"
    >
      {children}
    </ClerkProvider>
  );
}
