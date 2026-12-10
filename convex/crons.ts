import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.interval(
  'purge expired integration receipts',
  { minutes: 1 },
  internal.automation.claims.purgeReceipts,
);
export default crons;
