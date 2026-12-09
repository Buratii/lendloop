# LendLoop development workflow

Use BMad to organize reasoning and review, with executable quality checks providing technical evidence. Keep communication in Portuguese and repository artifacts in English.

## Planning before features

Reconcile the assignment with the draft system design before creating implementation stories. Produce requirements and acceptance criteria, resolve loan dates, approval conflicts, archive behavior, return permissions, and notification-channel decisions, then validate the architecture and break delivery into small stories. Include the automation-activity bonus.

The foundation task sets up tooling only. No domain workflow is considered implemented or reviewed by this task. Do not start autonomous build workflows until the planning artifacts and stories are ready.

## Per story

1. Identify the requirement, acceptance criteria, affected trust boundaries, and verification steps.
2. Implement the smallest coherent change following the architecture and existing conventions.
3. Add meaningful tests for business rules, authorization, integration security, concurrency, or reliability when those behaviors are introduced.
4. Run `pnpm check` and `pnpm build`, plus the tests relevant to the story.
5. Review the diff using the installed BMad review workflow. Resolve findings or record concrete tradeoffs with evidence.
6. Update setup instructions, architecture decisions, and the story status. Commit only when requested or authorized by the active task.

## Foundation acceptance criteria

- The App Router application runs without external service accounts.
- TypeScript strict checking, ESLint, and Prettier have explicit commands.
- Versions and the dependency lockfile make installations reproducible.
- Editor settings and LF line endings are consistent between Windows and WSL.
- Staged files are checked before a normal commit; CI runs full checks and a production build.
- The official BMad Method is available locally, with configuration and planning locations documented.
- No authentication, domain schema, lending operations, or exported automation workflows are prematurely implemented.

## Conventions

- Use English identifiers, UI copy, comments, and technical documentation.
- Prefer Server Components by default; introduce client boundaries where interaction requires them.
- Keep authorization and loan transitions in Convex functions, with identity derived from verified authentication.
- Keep integration secrets server-side and exclude local environment files from Git.
- Use explicit projections for public data and validate external inputs.
- Avoid speculative abstractions, unused directories, and tests that only mirror implementation details.

The initial CI has no test step because application behavior does not exist yet. Introduce domain/security tests with backend stories and browser tests with real user flows; do not substitute an empty passing test command.
