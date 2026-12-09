import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:3100';
const live = process.env.E2E_LIVE === '1';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: live ? '**/*.live.spec.ts' : '**/*.smoke.spec.ts',
  forbidOnly: Boolean(process.env.CI),
  use: { ...devices['Desktop Chrome'], baseURL },
  webServer: {
    command: 'pnpm build && pnpm start --hostname localhost --port 3100',
    url: baseURL,
    timeout: 120_000,
    env: live
      ? {}
      : {
          NEXT_PUBLIC_CONVEX_URL: '',
          NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: '',
          CLERK_SECRET_KEY: '',
        },
  },
});
