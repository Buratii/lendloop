'use client';

import { Button } from '@/features/shared/components/button';
import { useMutation } from 'convex/react';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useActionFeedback } from '@/features/shared/hooks/use-action-feedback';
import { FeedbackMessage } from '@/features/shared/components/feedback-message';

export function ArchiveToolConfirmation({ tool }: { tool: { _id: Id<'tools'>; name: string } }) {
  const archive = useMutation(api.tools.archive);
  const { busy, run, message } = useActionFeedback();
  return (
    <details className="my-2.5">
      <summary className="cursor-pointer font-semibold text-accent">Archive listing</summary>
      <p className="my-2 break-words">
        Archive {tool.name}? Pending requests will be cancelled. Approved loans can still be
        returned.
      </p>
      <Button
        disabled={busy}
        onClick={() => void run(() => archive({ toolId: tool._id }), 'Listing archived.')}
      >
        Confirm archive
      </Button>
      <FeedbackMessage message={message} />
    </details>
  );
}
