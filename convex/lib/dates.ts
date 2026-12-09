import { Temporal } from '@js-temporal/polyfill';
import { ConvexError } from 'convex/values';
export const zone = 'America/Sao_Paulo';
export function today() {
  return Temporal.Instant.fromEpochMilliseconds(Date.now()).toZonedDateTimeISO(zone).toPlainDate();
}
export function dateRange(startDate: string, endDate: string, allowPast = false) {
  const parse = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw new ConvexError('Use dates in YYYY-MM-DD format.');
    try {
      return Temporal.PlainDate.from(value);
    } catch {
      throw new ConvexError('Enter a valid calendar date.');
    }
  };
  const start = parse(startDate),
    end = parse(endDate),
    now = today();
  if (!allowPast && startDate < now.toString()) throw new ConvexError('The start date has passed.');
  if (endDate < startDate) throw new ConvexError('The end date precedes the start.');
  if (endDate > start.add({ days: 29 }).toString())
    throw new ConvexError('Choose a maximum of 30 days.');
  if (endDate > now.add({ days: 90 }).toString())
    throw new ConvexError('Choose dates within the next 90 days.');
  return {
    startAt: start.toZonedDateTime(zone).epochMilliseconds,
    endExclusiveAt: end.add({ days: 1 }).toZonedDateTime(zone).epochMilliseconds,
  };
}
export function earliestOverlap(start: string) {
  return Temporal.PlainDate.from(start).subtract({ days: 29 }).toString();
}
