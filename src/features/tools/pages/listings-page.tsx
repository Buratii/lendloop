'use client';

import { Button } from '@/features/shared/components/button';
import { useMutation, usePaginatedQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import type { FormEvent } from 'react';
import { api } from '@convex/_generated/api';
import { categories, conditions } from '@convex/lib/fields';
import { zone } from '@convex/lib/dates';
import { useCalendarDay } from '@/features/shared/hooks/use-calendar-day';
import { useActionFeedback } from '@/features/shared/hooks/use-action-feedback';
import { FeedbackMessage } from '@/features/shared/components/feedback-message';
import { PaginationControls } from '@/features/shared/components/pagination-controls';

import { ArchiveToolConfirmation } from '../components/archive-tool-confirmation';

type Listing = FunctionReturnType<typeof api.tools.mine>['page'][number];

function ListingFields({ tool }: { tool?: Listing }) {
  const create = useMutation(api.tools.create),
    edit = useMutation(api.tools.edit);
  const { busy, run, message } = useActionFeedback();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form);
    const category = categories.find((value) => value === data.get('category')),
      condition = conditions.find((value) => value === data.get('condition'));
    if (!category || !condition) return;
    const fields = {
      name: String(data.get('name')),
      description: String(data.get('description')),
      category,
      condition,
    };
    void run(
      async () => {
        if (tool) await edit({ ...fields, toolId: tool._id });
        else {
          await create(fields);
          form.reset();
        }
      },
      tool ? 'Changes saved.' : 'Listing created.',
    );
  }
  return (
    <form className="grid max-w-xl gap-4 pt-3" onSubmit={submit}>
      <label className="grid gap-1.5 font-semibold">
        Tool name
        <input
          className="w-full min-w-0 rounded border border-teal-900/50 bg-white p-2 font-normal text-ink"
          name="name"
          defaultValue={tool?.name}
          required
        />
      </label>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] items-end gap-3">
        <label className="grid gap-1.5 font-semibold">
          Category
          <select
            className="w-full min-w-0 rounded border border-teal-900/50 bg-white p-2 font-normal text-ink"
            name="category"
            defaultValue={tool?.category}
            required
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 font-semibold">
          Condition
          <select
            className="w-full min-w-0 rounded border border-teal-900/50 bg-white p-2 font-normal text-ink"
            name="condition"
            defaultValue={tool?.condition}
            required
          >
            {conditions.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="grid gap-1.5 font-semibold">
        Description
        <textarea
          className="w-full min-w-0 rounded border border-teal-900/50 bg-white p-2 font-normal text-ink min-h-20"
          name="description"
          defaultValue={tool?.description}
          required
        />
      </label>
      <Button className="justify-self-start" disabled={busy}>
        {tool ? 'Save changes' : 'Create listing'}
      </Button>
      <FeedbackMessage message={message} />
    </form>
  );
}

export function Listings() {
  const listings = usePaginatedQuery(
    api.tools.mine,
    { asOfDay: useCalendarDay(zone) },
    { initialNumItems: 20 },
  );
  return (
    <>
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        My listings
      </h1>
      <details className="my-2.5 rounded-md bg-tint p-4">
        <summary className="cursor-pointer font-semibold text-accent">List a tool</summary>
        <ListingFields />
      </details>
      <ul className="my-4">
        {listings.results.map((tool) => (
          <li className="border-b border-line py-5" key={tool._id}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="my-1 text-2xl font-bold tracking-tight break-words">{tool.name}</h2>
              <span className="rounded-md bg-tint px-2 py-0.5 text-sm font-semibold text-green-900 capitalize">
                {tool.archived ? 'Archived' : tool.availability}
              </span>
            </div>
            <p className="my-2 break-words">
              {tool.category} · {tool.condition}
            </p>
            <p className="my-2 break-words">{tool.description}</p>
            {!tool.archived && (
              <>
                <details className="my-2.5">
                  <summary className="cursor-pointer font-semibold text-accent">
                    Edit listing
                  </summary>
                  <ListingFields tool={tool} />
                </details>
                <ArchiveToolConfirmation tool={tool} />
              </>
            )}
          </li>
        ))}
      </ul>
      {listings.status === 'Exhausted' && !listings.results.length && (
        <p className="my-2 break-words">You haven’t listed any tools yet.</p>
      )}
      <PaginationControls {...listings} />
    </>
  );
}
