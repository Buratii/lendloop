import 'server-only';

export const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
export const boardConfigured = Boolean(
  convexUrl && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);
