import { SignIn } from '@clerk/nextjs';
import { Suspense } from 'react';
import { boardConfigured } from '@/features/auth/config';
import { Unavailable } from '@/features/auth/components/unavailable';

export default function SignInPage() {
  if (!boardConfigured) return <Unavailable />;
  return (
    <main className="grid justify-center px-3 py-8">
      <Suspense fallback={<p role="status">Loading sign-in…</p>}>
        <SignIn />
      </Suspense>
    </main>
  );
}
