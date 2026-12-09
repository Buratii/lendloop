'use client';

import { Button } from '@/features/shared/components/button';
import { usePaginatedQuery, useQuery } from 'convex/react';
import { useState, type FormEvent } from 'react';
import { api } from '@convex/_generated/api';
import { dateRange } from '@convex/lib/dates';
import { categories } from '@convex/lib/fields';
import { zone } from '@convex/lib/dates';
import { useCalendarDay } from '@/features/shared/hooks/use-calendar-day';
import { errorMessage } from '@/features/shared/hooks/use-action-feedback';
import { PaginationControls } from '@/features/shared/components/pagination-controls';

import { RequestTool } from '../components/request-tool';

export function Catalog() {
  const day = useCalendarDay(zone);
  const me = useQuery(api.users.me, {});
  const [category, setCategory] = useState<(typeof categories)[number]>();
  const [selected, setSelected] = useState<{ startDate: string; endDate: string }>();
  const dates = selected && selected.startDate >= day ? selected : { startDate: day, endDate: day };
  const [invalid, setInvalid] = useState('');
  const catalog = usePaginatedQuery(
    api.tools.catalog,
    { ...dates, asOfDay: day, ...(category ? { category } : {}) },
    { initialNumItems: 20 },
  );
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const startDate = String(form.get('startDate')),
      endDate = String(form.get('endDate'));
    try {
      dateRange(startDate, endDate);
    } catch (error) {
      setInvalid(errorMessage(error));
      return;
    }
    setInvalid('');
    setSelected({ startDate, endDate });
    setCategory(categories.find((c) => c === form.get('category')));
  }
  return (
    <>
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        Tool catalog
      </h1>
      <form
        onSubmit={apply}
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] items-end gap-3 rounded-md bg-tint p-4"
      >
        <label className="grid gap-1.5 font-semibold">
          Category
          <select
            className="w-full min-w-0 rounded border border-teal-900/50 bg-white p-2 font-normal text-ink"
            name="category"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 font-semibold">
          Start date
          <input
            className="w-full min-w-0 rounded border border-teal-900/50 bg-white p-2 font-normal text-ink"
            type="date"
            name="startDate"
            key={'s' + day}
            min={day}
            defaultValue={dates.startDate}
            required
          />
        </label>
        <label className="grid gap-1.5 font-semibold">
          End date
          <input
            className="w-full min-w-0 rounded border border-teal-900/50 bg-white p-2 font-normal text-ink"
            type="date"
            name="endDate"
            key={'e' + day}
            min={day}
            defaultValue={dates.endDate}
            required
          />
        </label>
        <Button>Apply filters</Button>
      </form>
      {invalid && (
        <p className="my-2 break-words" role="alert">
          {invalid}
        </p>
      )}
      <p className="my-2 break-words">
        Request dates: {dates.startDate} through {dates.endDate}, inclusive.
      </p>
      <ul className="my-4">
        {catalog.results.map((tool) => (
          <RequestTool key={tool._id} tool={tool} {...dates} own={me?._id === tool.ownerId} />
        ))}
      </ul>
      {catalog.status === 'Exhausted' && !catalog.results.length && (
        <p className="my-2 break-words">No listings match these filters.</p>
      )}
      <PaginationControls {...catalog} />
    </>
  );
}
