---
title: Verify identity, projections and authorization
type: feature
ticket: 7
status: done
risk: high
context:
  - docs/system-design.md
  - _bmad-output/initiative-lendloop/prd-lendloop/prd-lendloop.md
---

## Acceptance evidence

**Traces:** CAP-1, CAP-2, CAP-3, OKR-1, INV-1, INV-2, INV-3, INV-4, INV-6, INV-9.

Review the authentication provider, subject-keyed profiles and registered functions in `convex/users.ts`, `convex/tools.ts`, `convex/loans.ts` and `convex/lib/auth.ts`. Check each caller-supplied document ID against the ownership or role boundary it belongs to. The one public moderation mutation receiving a user ID uses that value as the target and requires administrator authorization before looking it up. A loan request resolves the tool from its ID, then derives the borrower from authentication and the lender from the listing. Keep the frontend guard as a navigation aid.

`tests/lending.test.ts` exercises anonymous, incomplete and unregistered contexts, participant-only loan detail and scoped lists, administrator reads, exact public listing and admin profile fields, owner-only writes and privileged actions. Confirmed that the existing backend guards enforce these boundaries. Incomplete-identity cases exercise the application's identity guard with the test SDK. A live JWT verifier is outside those local tests. Git ignores the environment files and permits the example template.

`pnpm check` and `pnpm test` passed with 15 backend scenarios.
