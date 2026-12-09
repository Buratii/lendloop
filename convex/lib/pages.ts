import type { PaginationOptions } from 'convex/server';
import { ConvexError } from 'convex/values';
export function bounded(options: PaginationOptions) {
  if (!Number.isInteger(options.numItems) || options.numItems < 1 || options.numItems > 50)
    throw new ConvexError('Request between 1 and 50 items per page.');
  return { ...options, maximumRowsRead: 50, maximumBytesRead: 1024 * 1024 };
}
