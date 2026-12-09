import { Suspense, type ReactNode } from 'react';
import { boardConfigured, convexUrl } from '@/features/auth/config';
import { Board } from '@/features/auth/components/board';
import { BoardDataProvider } from '@/features/auth/components/board-data-provider';
import { Unavailable } from '@/features/auth/components/unavailable';

export default function BoardLayout({ children }: { children: ReactNode }) {
  if (!boardConfigured || !convexUrl) return <Unavailable />;

  return (
    <Suspense fallback={<p role="status">Loading the lending board…</p>}>
      <BoardDataProvider url={convexUrl} authenticated>
        <Board>{children}</Board>
      </BoardDataProvider>
    </Suspense>
  );
}
