'use client';

import { ConvexError } from 'convex/values';
import { useRef, useState } from 'react';

export function errorMessage(error: unknown) {
  return error instanceof ConvexError && typeof error.data === 'string'
    ? error.data
    : 'The action failed. Check your connection and try again.';
}

export function useActionFeedback() {
  const working = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(action: () => Promise<unknown>, success: string) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setMessage('');
    try {
      await action();
      setMessage(success);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    message,
  };
}
