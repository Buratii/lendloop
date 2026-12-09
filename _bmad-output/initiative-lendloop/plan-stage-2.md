---
title: Secure neighborhood lending lifecycle
type: feature
created: '2026-12-08'
status: done
review: quick
review_source: pinned
lenses_ran: [quick]
baseline_revision: d3476eed8a313b9652e2afb4c4f8b278de9e970c
route: full
route_source: auto
risk: high
context:
  - _bmad-output/initiative-lendloop/tickets/tickets.toml
  - docs/system-design.md
  - docs/development.md
---

<frozen-after-approval>

## Intent

**Traces:** CAP-1, CAP-2, CAP-3, OKR-1. Implement stage 2, stories 1–6, from the existing Next.js shell through real Clerk authentication, typed Convex operations, and working lending screens. The public home must continue working as a build without credentials.

## Boundaries & Constraints

**Always:** INV-1–7, INV-9 and INV-12. Derive identity and permissions in Convex. Keep display projections explicit, calendar arithmetic local to America/Sao_Paulo, and state changes and per-recipient outbox records atomic. Use the actual Next.js routes in the design. Basic accessible UI is part of the core.

**Never:** Send live notifications, provision external accounts, expose credentials, or implement later delivery stages in this change.

## I/O & Edge-Case Matrix

| Story | Input | Observable outcome |
| --- | --- | --- |
| 1 | Same verified identity signs in twice | One profile, default ordinary and untrusted, existing grants preserved. Anonymous calls and supplied authority fields rejected. |
| 2 | Owner edits a listing and another user browses it | Own validated fields saved, authenticated filters and status work, public output contains only name and category. Cross-owner editing fails. |
| 3 | Two borrowers request inclusive dates | Pending requests coexist and notify the owner via outbox. Reject invalid ranges, horizon, capacity, archived tools and self-borrow. Identical retry returns one request. |
| 4 | Approvals overlap, touch an inclusive endpoint or follow an overdue loan | One reservation per occupied day. Decline overlapping pending requests with a reason. Allow adjacent dates. Reject expired and overdue-blocked approvals. |
| 5 | Return and archive requests repeat | Only the owner returns on or after start. Archive cancels pending and preserves approved loans. Emit a single event per transition. |
| 6 | Ordinary, trusted and admin users call moderation operations | Only the admin can moderate others, list all loans or grant/revoke badges. Record audit entries and show trusted status. |

</frozen-after-approval>

## Code Map

The current application has only a server layout and public landing page. The test harness and backend start here. The CI already verifies formatting, lint, strict TypeScript and production build. Node and pnpm are pinned. Keep generated Convex code under convex/_generated. Use the installed SDK integration and pin exact dependency versions. Dependencies for Clerk, Convex, Temporal and convex-test/Vitest are being installed by the primary agent.

## Tasks & Acceptance

1. Add server auth configuration, users schema, verified profile upsert, provider boundary, sign-in paths and protected board. Refresh verified email without exposing it. Document service variables with placeholders.
2. Implement schema, validators and indexed reads for listings and loans in convex/. Add transactional transitions, role checks, audit and outbox records. Tests should invoke actual registered Convex functions with multiple identities.
3. Build catalog, My listings, My requests, Incoming requests and moderation routes under src/app with real backend data. Provide feedback for loading, empty, denial and mutation errors.
4. Wire tests into CI and document reproducible setup, including internal admin provisioning. Do not require secrets for unit tests or builds.
5. Verify each numbered matrix row against a corresponding ticket. Record story progress with evidence in each story plan under the initiative tickets folder. Keep hosted auth smoke tests distinct from local function tests.

## Design Notes

Use a typed generated API throughout. Keep public and authenticated query shapes separate. The conflict decision, automatic declines, audit metadata and event inserts share the originating mutation. Use bounded reads and pagination for user and admin lists. The authenticated demo needs a configured Clerk application and Convex deployment.

## Verification

Run pnpm test, pnpm check and pnpm build. When service credentials are available verify sign-in and return navigation with a real session. Report external verification separately if credentials are absent.

## Implementation Notes

- Stage 2 implements verified profiles, listing management, date-range requests, approval, decline, return, archiving and moderation. Transactional outbox events are persisted for the later automation stage.
- The user confirmed Tailwind and feature-based organization. Route entry points delegate to feature pages under src/features. Features create subdirectories as needed. Convex remains the source of authorization and lending rules.
- pnpm check and all 11 backend tests passed. The Next.js production build passed with Tailwind. The schema and functions deployed to an isolated local Convex instance with a test issuer.
- Playwright verified that the configured development Clerk instance renders sign-in and redirects anonymous catalog visitors. A manual authenticated trial registered a listing, a borrow request, and its approval. The read-only Convex check confirmed the loan state, approval audit entry and both queued notification events. A follow-up read confirmed that the lender returned PowerDrill at version 3, with one matching audit entry and one queued event for the borrower.


## Plan Change Log

## Review Triage Log

The quick review reported four findings. Invalid date ranges now show feedback in the catalog and reset to today when the selected period expires. Future approved reservations display a warning while a prior loan is overdue. The listing and loan subscriptions refresh when the neighborhood date changes. Each stage 2 story now records its acceptance evidence.
