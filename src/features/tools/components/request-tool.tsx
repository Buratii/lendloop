'use client';

import { Button } from '@/features/shared/components/button';
import { useMutation } from 'convex/react';
import { useRef, useState } from 'react';
import type { FunctionReturnType } from 'convex/server';
import { api } from '@convex/_generated/api';
import { useActionFeedback } from '@/features/shared/hooks/use-action-feedback';
import { FeedbackMessage } from '@/features/shared/components/feedback-message';

type Tool = FunctionReturnType<typeof api.tools.catalog>['page'][number];

export function RequestTool({
  tool,
  startDate,
  endDate,
  own,
}: {
  tool: Tool;
  startDate: string;
  endDate: string;
  own: boolean;
}) {
  const request = useMutation(api.loans.request);
  const { busy, run, message } = useActionFeedback();
  const requestKey = useRef({ range: '', key: '' });
  const [sent, setSent] = useState('');
  const range = startDate + '/' + endDate;
  function submit() {
    if (requestKey.current.range !== range)
      requestKey.current = { range, key: crypto.randomUUID() };
    void run(async () => {
      await request({
        toolId: tool._id,
        startDate,
        endDate,
        clientRequestKey: requestKey.current.key,
      });
      setSent(range);
    }, 'Request sent. Follow it in My requests.');
  }
  return (
    <li className="border-b border-line py-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="my-1 text-2xl font-bold tracking-tight break-words">{tool.name}</h2>
        <span className="rounded-md bg-tint px-2 py-0.5 text-sm font-semibold text-green-900 capitalize">
          {tool.availability}
        </span>
      </div>
      <p className="my-2 break-words">
        {tool.category} · {tool.condition}
      </p>
      <p className="my-2 break-words">{tool.description}</p>
      <p className="my-2 break-words">
        Lender: {tool.ownerName}
        {tool.trusted && (
          <strong className="ml-2 rounded-md bg-tint px-2 py-0.5 text-sm font-semibold text-green-900">
            Trusted Lender
          </strong>
        )}
      </p>
      {tool.availability === 'overdue' && (
        <p className="my-2 break-words">
          A previous loan is overdue. Approval must wait for its return.
        </p>
      )}
      {own ? (
        <p className="my-2 break-words">Your listing</p>
      ) : (
        <Button
          disabled={busy || sent === range || tool.availability !== 'available'}
          onClick={submit}
        >
          {sent === range ? 'Requested' : 'Request these dates'}
        </Button>
      )}
      <FeedbackMessage message={message} />
    </li>
  );
}
