import { SignUp } from '@clerk/nextjs';
import { Suspense } from 'react';
import { boardConfigured } from '@/features/auth/config';
import { Unavailable } from '@/features/auth/components/unavailable';

export default function SignUpPage() {
  if (!boardConfigured) return <Unavailable />;
  return (
    <main className="grid justify-center px-3 py-8">
      <Suspense fallback={<p role="status">Loading sign-up…</p>}>
        <SignUp />
      </Suspense>
    </main>
  );
}
