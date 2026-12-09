'use client';

import { Button } from '@/features/shared/components/button';
export function PaginationControls({
  status,
  loadMore,
}: {
  status: 'LoadingFirstPage' | 'CanLoadMore' | 'LoadingMore' | 'Exhausted';
  loadMore: (count: number) => void;
}) {
  if (status === 'LoadingFirstPage' || status === 'LoadingMore')
    return (
      <p className="my-2 break-words" role="status">
        Loading…
      </p>
    );
  if (status === 'CanLoadMore')
    return (
      <Button variant="secondary" onClick={() => loadMore(20)}>
        Show more
      </Button>
    );
  return null;
}
