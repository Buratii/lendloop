---
title: LendLoop product requirements
template: prd
label: Initiative PRD
version: 1.5.0
status: complete
created: 2026-12-08
updated: 2026-12-08
sources:
  - assignment-scope.md
  - ../../../docs/system-design.md
  - ../../../docs/development.md
companions:
  - assignment-scope.md
---

# LendLoop product requirements

## Table of Contents

- [Problem and users](#problem-and-users)
- [OKRs](#okrs)
- [Scope and non-goals](#scope-and-non-goals)
- [Invariants](#invariants)
- [Shared nouns and seams](#shared-nouns-and-seams)
- [Journeys](#journeys)
- [Capabilities Matrix](#capabilities-matrix)
- [Epic map](#epic-map)
- [Deferred decisions and risks](#deferred-decisions-and-risks)

## Problem and users

Neighbors need to discover tools, request dates, and coordinate lending without losing track of approvals or returns. LendLoop supports that lifecycle and automates notifications and overdue reminders.

The candidate and technical reviewers use this document to agree on delivery scope before feature implementation. The [assignment inventory](assignment-scope.md) defines employer obligations. The [reviewed architecture](../../../docs/system-design.md) defines the implementation contracts.

Visitors discover available tool names and categories. Signed-in neighbors can act as lenders, borrowers, or both. Admins moderate listings and assign a Trusted Lender badge.

The repository contains a validated Next.js foundation. Authentication, backend domain logic, and automations are not implemented. The goal is a complete, explainable take-home delivered efficiently, with no reduction in required quality.

## OKRs

Delivery is judged through working user journeys, security evidence, automation reliability, and reproducible setup. Production adoption metrics do not apply to this fictional take-home.

Use the good target for planning. Stretch items are optional.

| ID | Objective and measure | Passable floor | Good target | Excellent stretch | Evidence and timing | Epics |
| --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | A neighbor can complete the lending lifecycle | All mandatory journeys work | Journeys also handle conflicts and clear recovery states | Public demo deployment with polished walkthrough | Two-user plus admin demo and automated checks before submission | E01, E02, E03 |
| OKR-2 | Automation delivers useful results without hiding failures | Both workflows run with signed calls and idempotent write-backs | Real email plus local mock, activity history, and retry/race evidence | Provider reconciliation and external outage alerts | n8n executions, delivery records, fault-injection checks before submission | E04, E05 |
| OKR-3 | A reviewer can reproduce and explain the system | Documented source and workflow exports | Clean setup reproduces the documented demonstration | Hosted demo plus recorded walkthrough | Clean installation and workflow import before submission | E01–E05 |

Security failures, secret disclosure, or duplicate reminder records hold delivery regardless of visual polish. No production uptime or latency target is claimed without a deployment and measurements.

## Scope and non-goals

Include every mandatory assignment item and the automation-activity bonus. Use English for the product and repository artifacts. Communication with the candidate remains in Portuguese.

Confirmed product choices:

- Use real email for the demonstration and an auditable mock mode for local development and tests.
- Only the tool owner confirms a return.
- Book dates by whole calendar days. Both selected dates are inclusive in one neighborhood timezone.
- Pending requests do not reserve a tool. Approval reserves the dates and automatically declines conflicting pending requests with a reason.
- Deleting a listing archives the tool, cancels pending requests, and preserves approved loans and their history.
- An overdue, unreturned tool blocks new approvals. Existing approved future reservations remain visible with a warning.

Do not add photos, chat, maps, payments, or ratings: the assignment does not request these features. Do not add multi-neighborhood tenancy or a permission-management product. Additional features require an explicit scope decision.

The six delivery stages are planning, core with security, security review, automations, UX refinement, and final validation. Security, basic UI, and relevant tests accompany each feature.

## Invariants

- **INV-1 — Backend authorization:** The Convex backend shall enforce actor permissions for each protected operation.
- **INV-2 — Public minimization:** The public catalog shall expose available tool names and categories without owner details.
- **INV-3 — User ownership:** The backend shall restrict users to their listings and requests involving their lending or borrowing.
- **INV-4 — Admin boundaries:** The backend shall restrict cross-owner listing removal, all-loan access, and Trusted Lender assignment to admins.
- **INV-5 — Reservation integrity:** The backend shall reject approval of overlapping reservations for the same tool.
- **INV-6 — Owner-confirmed return:** The backend shall restrict return confirmation to the tool owner.
- **INV-7 — Daily date semantics:** The system shall interpret inclusive booking dates using one configured neighborhood timezone.
- **INV-8 — Integration authentication:** The receiving service shall verify each integration request signature before performing a side effect.
- **INV-9 — Secret isolation:** The repository shall exclude live credentials and integration secrets.
- **INV-10 — Idempotent processing:** The backend shall prevent duplicate delivery records and reminder records when integration operations repeat.
- **INV-11 — Visible failures:** IF automation retries are exhausted, THEN the system shall expose the failed operation for investigation.
- **INV-12 — Historical preservation:** WHEN a listing is archived, the system shall preserve approved loans and their history.

## Shared nouns and seams

| Noun | Meaning | Major states | Record owner |
| --- | --- | --- | --- |
| Identity | Verified signed-in subject | Signed out or signed in | Clerk |
| Neighbor profile | Application user, role, and trusted badge | User or admin; trusted or untrusted | Convex |
| Tool | One physical item offered by one lender | Listed or archived | Convex |
| Borrow request and loan | One date-range agreement between borrower and lender | Pending, approved, declined, returned; cancellation for archival | Convex |
| Notification event | A committed request change that requires communication | Pending, processing, succeeded, failed | Convex; n8n executes |
| Reminder delivery | An overdue reminder for one loan and neighborhood date | Pending, processing, succeeded, failed, skipped | Convex; n8n executes |
| Automation activity | Safe delivery and failure history visible on a loan | Recorded events | Convex |

The reviewed architecture defines collections, indexes, endpoints and transition contracts.

| Seam | Data crossing the boundary | Responsibility |
| --- | --- | --- |
| Interface to Clerk | Authentication interaction | Clerk establishes identity |
| Interface to Convex | Typed operations and verified identity token | Convex authorizes business actions |
| Convex to n8n | Signed event and necessary notification fields | n8n validates and orchestrates delivery |
| n8n to Convex | Signed overdue reads, claims, and results | Convex protects data and write-back integrity |
| n8n to email provider | Only fields required to deliver a notification | Provider delivery; mock mode substitutes a safe test sink |

```mermaid
flowchart LR
    UI[Next.js interface] --> Clerk[Clerk identity]
    UI --> Convex[Convex permissions and loan state]
    Convex -->|Signed events| n8n[n8n workflows]
    n8n -->|Signed reads and write-backs| Convex
    n8n --> Email[Email provider or local mock]
```

## Journeys

These journeys structure the assignment flows and the candidate's confirmed policies; they do not introduce new actors or commercial goals.

- **UJ-1 — Discover and join:** A visitor sees available tool names and categories, then signs in through Clerk to participate. E01 owns the journey.
- **UJ-2 — Publish a tool:** A signed-in neighbor creates and manages their listing, then sees the tool in the authenticated catalog. E01 owns the journey.
- **UJ-3 — Borrow and return:** A borrower requests dates. The lender approves or declines. Only the lender confirms the return. E02 owns the lifecycle; E04 reports changes.
- **UJ-4 — Moderate the board:** An admin removes a listing, views loans, or marks a lender as trusted. E03 owns moderation.
- **UJ-5 — Resolve an overdue loan:** n8n detects an overdue loan, reminds the borrower, and records the result. Return confirmation prevents later eligible reminders. E05 owns reminders.

## Capabilities Matrix

Capability IDs group requirements across the six delivery stages.

| ID | Capability | Owning Epics | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Public discovery, identity, and listing management | E01 | OKR-1, OKR-3 |
| CAP-2 | Authorized date-range lending lifecycle | E02 | OKR-1, OKR-3 |
| CAP-3 | Moderation and Trusted Lender recognition | E03 | OKR-1, OKR-3 |
| CAP-4 | Request-change notifications and activity | E04 | OKR-2, OKR-3 |
| CAP-5 | Daily overdue reminders and failure visibility | E05 | OKR-2, OKR-3 |

## Epic map

These are product capabilities, not replacements for the six delivery stages. Each includes backend permissions, usable UI, relevant tests, and documentation.

### E01: Discover and publish tools

Owns CAP-1. Visitors discover tools, and authenticated neighbors manage their listings. A two-user demo proves public privacy and owner-only editing. Moves OKR-1 and OKR-3. Starts from the validated Next.js foundation.

Saved for this epic: Clerk and Convex integration; public name/category projection; listing fields; category filtering; My listings.

### E02: Request, approve, and return tools

Owns CAP-2. Borrowers request days, and lenders control approval and return. A concurrency check proves that overlapping approvals cannot both succeed. Moves OKR-1 and OKR-3. Depends on E01 identities and tools.

Saved for this epic: My requests; Incoming requests; owner-confirmed returns; conflicting requests automatically declined; archival preserves approved commitments; overdue tools block new approvals.

### E03: Moderate listings and recognize lenders

Owns CAP-3. Admins remove listings, inspect all loans, and assign Trusted Lender. Direct backend checks prove the additional powers are unavailable to ordinary users. Moves OKR-1 and OKR-3. Depends on E01 and E02 records.

Saved for this epic: admin provisioning stays outside public role assignment; Trusted Lender is a badge rather than a role.

### E04: Notify participants about request changes

Owns CAP-4. n8n receives signed events and sends relevant email or local mock notifications. Repeated delivery attempts preserve idempotent records and visible outcomes. Moves OKR-2 and OKR-3. Depends on E02 event boundaries.

Saved for this epic: real email plus local mock; minimal recipient fields; automation activity; independent failed-run handling.

### E05: Remind borrowers about overdue tools

Owns CAP-5. A daily n8n workflow queries overdue loans and reports reminder results. Duplicate executions and interrupted write-backs do not create duplicate reminder records. Moves OKR-2 and OKR-3. Depends on E02 loan dates and E04 integration patterns.

Saved for this epic: daily schedule; signed Convex HTTP endpoint; owner-confirmed return recheck; shared error workflow; safe recent activity.

Stage 2 begins with identity and tool ownership.

## Deferred decisions and risks

Planning defaults adopted for the first delivery (2026-12-08). Revisit through the affected story if the demonstration environment changes.

| Decision | Baseline and reason |
| --- | --- |
| OQ-1 | Use the six stage exits for delivery. CAP-1 through CAP-5 group assignment coverage. Optional stretch goals do not gate completion. |
| OQ-2 | Interpret inclusive dates in America/Sao_Paulo. Run reminders at 09:00 neighborhood time so eligibility and the daily key share a calendar. |
| OQ-3 | Archive cancels pending requests. Omit discretionary borrower cancellation to keep the lifecycle within the assignment. |
| OQ-4 | Use authenticated SMTP with a verified sender for demo email and a persisted mock sink locally. Supply credentials during stage 4. |
| OQ-5 | Allow requests and approval through the local start day. Overdue begins at midnight following the inclusive end date for an approved, unreturned loan. |
| OQ-6 | Retry definite transient failures. An ambiguous SMTP submission requires reconciliation before any resend to prevent duplicate reminders. |
| OQ-7 | Limit duration to 30 days, booking horizon to 90 days and pending requests to 50 per tool. These bounds keep approval and archival transactional. |
| OQ-8 | Run n8n in local Docker with webhook-only HTTPS ingress to support callbacks from managed Convex. Keep the editor private. |

Risks spanning the initiative:

- Scope drift: preserve the assignment inventory and separate employer requirements from candidate choices.
- Repeated notifications: record a stable business delivery key and distinguish provider acceptance from confirmed processing.
- Stale availability: enforce approval checks in Convex, not only catalog labels.
- Integration setup delays: verify signed network connectivity before expanding automation implementation.
- Premature specification: preserve unresolved policy questions and refine each epic before story implementation.
