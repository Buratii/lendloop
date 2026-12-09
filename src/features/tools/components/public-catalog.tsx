'use client';

import { usePaginatedQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { PaginationControls } from '@/features/shared/components/pagination-controls';
import { zone } from '@convex/lib/dates';
import { useCalendarDay } from '@/features/shared/hooks/use-calendar-day';

export function PublicCatalog() {
  const catalog = usePaginatedQuery(
    api.tools.publicCatalog,
    { asOfDay: useCalendarDay(zone) },
    { initialNumItems: 20 },
  );
  return (
    <>
      {catalog.results.length > 0 && (
        <ul className="my-4">
          {catalog.results.map((tool, index) => (
            <li
              className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line py-5"
              key={index}
            >
              <strong className="text-lg">{tool.name}</strong>
              <span>{tool.category}</span>
            </li>
          ))}
        </ul>
      )}
      {catalog.status === 'Exhausted' && !catalog.results.length && (
        <p className="my-2 break-words">No tools available today.</p>
      )}
      <PaginationControls {...catalog} />
    </>
  );
}
