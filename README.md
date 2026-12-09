# LendLoop

Borrow what you need. Lend what you don’t.

A neighborhood tool-lending board built with Next.js, Clerk, Convex, and n8n.

## Current status

The repository currently contains the application foundation and the completed stage 1 planning baseline. Authentication, lending features, Convex functions, and n8n workflows are not implemented yet. The landing page is a temporary shell.

## Local development

Use WSL Ubuntu 24.04 and run the commands inside the Linux checkout:

```bash
cd /home/burati/Documents/github/lendloop
nvm install
nvm use
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:3000>. Node.js is pinned in `.nvmrc`; pnpm is pinned in `package.json`. Run all tooling in WSL rather than mixing Windows and Linux installations. This foundation does not require service credentials or environment variables. Corepack uses the pinned package manager version.

## Commands

| Command         | Purpose                                      |
| --------------- | -------------------------------------------- |
| `pnpm dev`      | Start the development server                 |
| `pnpm check`    | Check formatting, lint rules, and TypeScript |
| `pnpm lint:fix` | Apply safe ESLint fixes                      |
| `pnpm format`   | Format maintained source and documentation   |
| `pnpm build`    | Produce the production build                 |
| `pnpm start`    | Serve the production build                   |

ESLint uses Next.js Core Web Vitals and TypeScript rules. Prettier handles formatting separately, with conflicting ESLint formatting rules disabled. TypeScript uses strict mode and checked indexed access. The lint command fails on warnings. A Husky pre-commit hook runs lint-staged on staged files; CI runs the full checks and production build.

## Project organization

`src/app` contains App Router entry points. Add shared components under `src/components`, domain UI under `src/features`, and client utilities under `src/lib` as their first consumers are implemented. Convex will own backend rules under `convex/`; exported workflows will live under `n8n/workflows/`. Avoid empty modules, placeholder services, and unused abstractions.

## Development process

BMad Core Tools and Method are installed as project-local Codex skills in `.agents/skills`. `skills-lock.json` records their sources. Runtime configuration lives in `_bmad/`, and the [initiative and story register](_bmad-output/initiative-lendloop/initiative-lendloop.md) track the six delivery stages.

Follow the [development workflow](docs/development.md): define acceptance criteria, review the design, implement one story, verify it, and review the diff. Framework installation does not establish that a story or code review has been completed.

## Architecture

The [reviewed system design](docs/system-design.md) covers the intended data model, authorization, loan lifecycle, signed integration, retries, idempotency, testing, and delivery sequence.

Setup for Clerk, Convex, n8n, environment variables, workflow imports, and production considerations will be documented alongside the corresponding implementation.
