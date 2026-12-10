# LendLoop

Borrow what you need. Lend what you don’t.

A neighborhood tool-lending board built with Next.js, Clerk, Convex, and n8n.

## Current status

The lending core covers verified profiles, listings, date-range requests, approval, return and moderation. Convex records notification events with loan changes. The first n8n workflow verifies signed dispatches and claims a delivery lease. Email delivery and overdue reminders follow in stage 4.

## Local development

Use WSL Ubuntu 24.04 and run the commands inside the Linux checkout:

```bash
nvm install
nvm use
corepack enable
pnpm install --frozen-lockfile
pnpm test
```

### Connect a development board

1. Create a Clerk development application and activate its Convex integration. Copy its issuer URL and enable the identity claims for display name, email and verified email in the Convex token. The issuer must match the development instance used by the browser. See the [Convex and Clerk setup](https://docs.convex.dev/auth/clerk).
2. Copy `.env.example` to `.env.local` and fill in the Clerk publishable and secret keys. Start `pnpm exec convex dev` and select a development deployment. The CLI writes the deployment name and public Convex URL into `.env.local`.
3. In the **Convex development deployment's environment settings**, set `CLERK_JWT_ISSUER_DOMAIN` to the issuer URL from step 1. Keep the CLI running until the functions are ready.
4. In a second terminal run `pnpm dev` and open <http://localhost:3000>. Use separate browser profiles for the lender and borrower. Publish a tool, request it, then return to the lender session to approve the request and later confirm its return.

| Setting                           | Location       | Purpose                                                             |
| --------------------------------- | -------------- | ------------------------------------------------------------------- |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | Next.js        | Select the Clerk application                                        |
| CLERK_SECRET_KEY                  | Next.js server | Authenticate server-side Clerk operations                           |
| NEXT_PUBLIC_CONVEX_URL            | Next.js        | Connect the browser to the development deployment                   |
| CONVEX_DEPLOYMENT                 | Local CLI      | Select the deployment for the watcher and CLI commands              |
| CLERK_JWT_ISSUER_DOMAIN           | Convex         | Verify the issuer of tokens with the Convex audience                |
| BOOTSTRAP_ADMIN_SUBJECT           | Convex         | Identify the Clerk subject eligible for internal admin provisioning |

To create a moderator, sign in once with the intended account, set `BOOTSTRAP_ADMIN_SUBJECT` on the same deployment to its exact Clerk user ID, then run `pnpm exec convex run users:provisionAdmin '{}'` from an authenticated developer CLI. Use a distinct ordinary account to check participant-only access. Local tests use isolated identities and need no accounts.

## Browser tests

Install Chromium once, then run the frontend smoke suite.

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

On Linux, add `--with-deps` to the install command if Chromium reports missing system libraries. Playwright builds and starts Next.js on port 3100. The default suite deliberately disables Clerk and Convex to check the public page, keyboard navigation, and unavailable states without service credentials. CI runs this suite.

Once the Clerk and Convex development services are configured, run `E2E_LIVE=1 pnpm test:e2e` to check the Clerk form and the redirect from the protected catalog. The live suite expects email sign-in to be enabled and exercises the signed-out path.

## n8n integration

The first workflow verifies a signed outbox event and claims it for processing. See the [n8n setup and dispatch instructions](n8n/README.md).

## Commands

| Command         | Purpose                                        |
| --------------- | ---------------------------------------------- |
| `pnpm dev`      | Start the development server                   |
| `pnpm test`     | Run isolated backend rule and permission tests |
| `pnpm test:e2e` | Run browser smoke tests with Playwright        |
| `pnpm check`    | Check formatting, lint rules, and TypeScript   |
| `pnpm lint:fix` | Apply safe ESLint fixes                        |
| `pnpm format`   | Format maintained source and documentation     |
| `pnpm build`    | Produce the production build                   |
| `pnpm start`    | Serve the production build                     |

ESLint uses Next.js Core Web Vitals and TypeScript rules. Prettier handles formatting separately, with conflicting ESLint formatting rules disabled. TypeScript uses strict mode and checked indexed access. The lint command fails on warnings. A Husky pre-commit hook runs lint-staged on staged files; CI runs the full checks and production build.

## Project organization

`src/app` contains the Next.js entry points. Routes delegate to feature modules for tools, loans, authentication and moderation under `src/features`. See the [feature architecture conventions](docs/development.md#feature-architecture-conventions) for naming, module boundaries and shared code.

Use Tailwind utilities in components. `src/app/globals.css` contains the Tailwind import, shared theme, and application-wide defaults. Convex owns authorization and lending rules under `convex/`. Exported workflows live under `n8n/workflows/`.

## Development process

BMad Core Tools and Method are installed as project-local Codex skills in `.agents/skills`. `skills-lock.json` records their sources. Runtime configuration lives in `_bmad/`, and the [initiative and story register](_bmad-output/initiative-lendloop/initiative-lendloop.md) track the six delivery stages.

Follow the [development workflow](docs/development.md): define acceptance criteria, review the design, implement one story, verify it, and review the diff. Framework installation does not establish that a story or code review has been completed.

## Architecture

The [reviewed system design](docs/system-design.md) covers the intended data model, authorization, loan lifecycle, signed integration, retries, idempotency, testing, and delivery sequence.

Dates use America/Sao_Paulo. Pending requests leave dates available. Approval reserves the inclusive range. Archiving hides the listing and preserves approved loans for return.
