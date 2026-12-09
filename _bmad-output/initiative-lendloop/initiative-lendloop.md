---
type: initiative
title: LendLoop
refined: true
sources: [_bmad-output/initiative-lendloop/prd-lendloop/prd-lendloop.md]
companions: [docs/system-design.md]
---

# LendLoop delivery

## Outcome

Neighbors can discover tools, borrow them for inclusive calendar dates and return them with a traceable notification history. A reviewer can reproduce these journeys from a clean checkout.

## OKRs

| ID | Objective and measure | Passable floor | Good target | Excellent stretch | Evidence and timing | Epics |
| --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | A neighbor can complete the lending lifecycle | All mandatory journeys work | Journeys also handle conflicts and clear recovery states | Public demo deployment with polished walkthrough | Two-user plus admin demo and automated checks before submission | E01, E02, E03 |
| OKR-2 | Automation delivers useful results without hiding failures | Both workflows run with signed calls and idempotent write-backs | Real email plus local mock, activity history, and retry/race evidence | Provider reconciliation and external outage alerts | n8n executions, delivery records, fault-injection checks before submission | E04, E05 |
| OKR-3 | A reviewer can reproduce and explain the system | Documented source and workflow exports | Clean setup reproduces the documented demonstration | Hosted demo plus recorded walkthrough | Clean installation and workflow import before submission | E01–E05 |

## Capabilities

| ID | Capability | Owning Epics | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Public discovery, identity, and listing management | E01 | OKR-1, OKR-3 |
| CAP-2 | Authorized date-range lending lifecycle | E02 | OKR-1, OKR-3 |
| CAP-3 | Moderation and Trusted Lender recognition | E03 | OKR-1, OKR-3 |
| CAP-4 | Request-change notifications and activity | E04 | OKR-2, OKR-3 |
| CAP-5 | Daily overdue reminders and failure visibility | E05 | OKR-2, OKR-3 |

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

## Done when

Use the stage exits in the [architecture](../../docs/system-design.md#delivery-stages). The [story register](tickets/tickets.toml) contains dependencies and observable acceptance criteria for every entry.

| Stage | Board ID | Story |
| --- | --- | --- |
| 2 | 1 | Establish a verified neighbor profile |
| 2 | 2 | Discover tools and manage listings |
| 2 | 3 | Request an inclusive date range |
| 2 | 4 | Resolve pending requests without overlapping reservations |
| 2 | 5 | Confirm returns and archive listings |
| 2 | 6 | Moderate the neighborhood board |
| 3 | 7 | Verify identity, projections and authorization |
| 3 | 8 | Verify reservation races and bounded operations |
| 4 | 9 | Authenticate workflow traffic and claim deliveries |
| 4 | 10 | Deliver request and status notifications |
| 4 | 11 | Send daily overdue reminders and expose failed runs |
| 5 | 12 | Refine responsive lending journeys and loan activity |
| 6 | 13 | Reproduce the complete delivery from a clean checkout |

## Stage 1 architecture review

Reviewed on 2026-12-08 against the assignment, five user journeys and twelve invariants. The review traced the actor, authoritative record, permitted transition and observable outcome for each journey.

| Finding | Resolution in the design | Verification story |
| --- | --- | --- |
| Cancellation and return permissions disagreed across routes, matrix and state diagram. | Archive cancels pending requests. Only the tool owner confirms return. Admin moderation preserves approved loans. | 5–7 |
| Concurrent approvals and archiving could read unbounded history. | Bound pending requests and loan duration, index active and overdue reservations, and commit transitions with their events. | 4, 8 |
| An opaque event recipient gave the email workflow no authorized destination. | Release the private verified address only to the worker preparing a claimed SMTP delivery. | 9–10 |
| A lost SMTP response leaves acceptance uncertain even after lease expiry. | Fence submission, record uncertain outcomes and reconcile before resending. Keep the mock sink transactional. | 10–11 |
| The local development host cannot receive callbacks from the managed deployment unaided. | Use webhook-only HTTPS ingress and exercise both signed directions during stage 4. | 9, 13 |

The stage 1 evidence is the reviewed design and the dependency-ordered story register. Runtime authorization, transaction races, SMTP delivery and clean installation have verification stories in their respective stages.
