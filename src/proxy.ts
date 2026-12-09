export { protectBoard as proxy } from '@/features/auth/middleware/protect-board';

export const config = {
  matcher: ['/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ico|woff2?)).*)'],
};
