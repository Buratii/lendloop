import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';

const protectedRoute = createRouteMatcher([
  '/tools(.*)',
  '/my-listings(.*)',
  '/my-requests(.*)',
  '/incoming-requests(.*)',
  '/loans(.*)',
  '/admin(.*)',
]);
const withClerk = clerkMiddleware(
  async (auth, req) => {
    if (protectedRoute(req)) await auth.protect();
  },
  { signInUrl: '/sign-in', signUpUrl: '/sign-up' },
);

export function protectBoard(request: NextRequest, event: NextFetchEvent) {
  if (
    !process.env.CLERK_SECRET_KEY ||
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    !process.env.NEXT_PUBLIC_CONVEX_URL
  )
    return NextResponse.next();
  return withClerk(request, event);
}
