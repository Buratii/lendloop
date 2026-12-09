# LendLoop system design and delivery plan

LendLoop is a neighborhood tool board where authenticated neighbors lend tools, request date ranges, and manage returns. Convex owns authorization and business state; n8n runs notifications and daily overdue reminders. The first delivery covers every assignment requirement, sends real email in the demo and records mock deliveries during local development and tests, and includes recent automation activity on each loan.

This is the implementation baseline reviewed during stage 1. Repository: https://github.com/Buratii/lendloop. Working checkout: `/home/burati/Documents/github/lendloop` in WSL Ubuntu 24.04. Product copy, source identifiers, README, and technical documentation will be in English.

## Scope and product decisions

| Area          | First delivery                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| Public home   | LendLoop branding, tagline, available tools with name and category only, Clerk sign-in CTA             |
| Catalog       | Signed-in tool catalog, category filter, availability, trusted badge, request date range               |
| Listings      | Create, edit, archive own tools; name, category, condition, description                                |
| Requests      | My requests and incoming requests; approve, decline, record return                                     |
| Admin         | Archive any listing, view all loans, grant or revoke Trusted Lender                                    |
| Automation    | Request/status notifications, daily overdue reminders, shared error workflow                           |
| Reliability   | Signed requests, replay protection, persistent delivery state, bounded retries, idempotent write-backs |
| Activity      | Participants see notification and reminder timestamps and failures on their loan                       |
| Documentation | Setup, env inventory, workflow import, security, architecture, production note, demo script            |

No maps, geographic matching, payments, deposits, chat, image upload, ratings, organizations, or multi-neighborhood tenancy in this delivery. A single fictional neighborhood is sufficient. Trusted Lender is a badge, never an authorization role. No custom REST CRUD layer: the app uses typed Convex queries and mutations.

Use Next.js App Router and TypeScript, Clerk authentication, managed Convex, and self-hosted n8n through Docker Compose. Use one repository, one Next.js application, and one package manager (pnpm). Tailwind and a small set of accessible UI primitives are sufficient; avoid building a component library. Pin compatible stable dependency versions and the n8n image at implementation time, and commit the lockfile. No infrastructure deployment is required during planning.

## Architecture and trust boundaries

```mermaid
flowchart LR
    V[Visitor or neighbor] --> N[Next.js App Router]
    N --> C[Clerk sign-in]
    N -->|Typed calls with Clerk JWT| X[Convex queries and mutations]
    C -.->|Identity validation| X
    X --> D[(Convex database)]
    X -->|Atomic outbox plus scheduling| A[Convex internal action]
    A -->|HTTPS signed webhook| W[n8n notification workflow]
    S[n8n daily schedule] -->|Signed HTTP read| H[Convex integration HTTP actions]
    S -->|Claim then deliver then report| H
    W -->|Signed claim delivery and result| H
    H -->|Internal queries and mutations| D
    W --> E[n8n error workflow]
    S --> E
```

Next.js renders the interface and hosts Clerk UI. Route protection improves navigation, but every sensitive Convex query and mutation independently authenticates and authorizes the caller. Convex validates Clerk tokens through its supported integration. Browser-supplied owner IDs, roles, recipient IDs, and status transitions are never trusted. See [Convex and Clerk](https://docs.convex.dev/auth/clerk) and [authentication in Convex functions](https://docs.convex.dev/auth/functions-auth).

Domain mutations write business state and an outbox event in the same transaction, then schedule an internal delivery action. HTTP calls happen in actions, outside database transactions. Convex scheduling from a mutation is atomic; scheduled actions require explicit retry handling. The outbox and a small periodic recovery job cover action failures and expired leases. This recovery job does not replace n8n's daily reminder schedule. See [scheduled functions](https://docs.convex.dev/scheduling/scheduled-functions).

## UX and routes

| Route                     | Experience                                                                    |
| ------------------------- | ----------------------------------------------------------------------------- |
| `/`                       | Public hero, tagline, name/category list, “Sign in to lend or borrow”         |
| `/sign-in` and `/sign-up` | Clerk components and return navigation                                        |
| `/tools`                  | Authenticated catalog, category chips/select, date range, availability badges |
| `/my-listings`            | Own listings, create/edit form, archive confirmation                          |
| `/my-requests`            | Borrower's requests and loans, dates, state, return history                   |
| `/incoming-requests`      | Lender's requests and loans, approve/decline/return actions                   |
| `/loans/[id]`             | Participant details and recent automation activity                            |
| `/admin`                  | Listings moderation, all loans, Trusted Lender management                     |

Use a restrained layout with clear typography, one primary accent, responsive cards or tables, and readable status labels. Include loading, empty, permission-denied, unavailable, and retryable-error states. Disable repeated submissions while a request is pending, but enforce correctness on the backend. Availability is informational until approval; show conflicts with a useful message and refresh the catalog.

Public query responses explicitly project `{ name, category }`; they never serialize a full tool or user document and hide fields in the UI. Signed-in catalog responses also use explicit projections and exclude private user data. Activity is visible to the two participants and admins only.

## Domain rules and state machine

Use one `loans` collection for requests and approved loans. This avoids synchronizing separate request and loan records.

```mermaid
stateDiagram-v2
    [*] --> pending: borrower requests
    pending --> approved: owner approves
    pending --> declined: owner declines
    pending --> cancelled: listing archived
    approved --> returned: tool owner confirms return
```

`cancelled` is a small supporting state for pending requests cancelled by listing archival. Only archival cancels a pending request. Approved loans cannot be cancelled in the initial scope. Admin access does not implicitly grant approval or return permissions on someone else's behalf. Recording a return is restricted to the tool owner once the start date has arrived and is audited with actor and timestamp; a two-step physical handoff would be a production improvement.

1. A user cannot borrow their own tool. Tool name, category, condition, and description have explicit enum/length validators and are rendered as plain text.
2. Requests use inclusive calendar dates in the neighborhood timezone, configured as `America/Sao_Paulo`. Internally, derive a start instant and an exclusive end instant at local midnight after the last day. Store UTC instants plus original calendar dates. Do not add a fixed 24 hours to derive local dates.
3. Start date cannot be in the past; end date cannot precede start. Same-day requests and approvals are allowed until the local start day ends. Limits are 30 calendar days per loan and 90 days advance booking. Approval revalidates that the request has not expired.
4. Pending requests do not reserve inventory. Multiple neighbors may request overlapping dates. An exact duplicate pending request from the same borrower is rejected; a client request key also makes retries idempotent.
5. Approval checks tool ownership, tool visibility, request state, dates, and all relevant approved reservations in one Convex mutation. Overlap is `existing.start < requested.endExclusive && requested.start < existing.endExclusive`. Approval also declines each overlapping pending request with a recorded reason in the same transaction. Concurrent approvals must result in only one overlapping approval.
6. An unreturned loan past its end blocks new approvals until it is returned. Existing future reservations remain visible with an availability warning; the app cannot guarantee physical handoff after a late return.
7. `overdue` is derived from `status === approved && endExclusive <= now`, not a mutable state. `reserved`, `borrowed`, and `available` are also derived for the selected range or current date. The UI refreshes time-based indicators at boundaries; time passing alone does not write database state.
8. Archiving a listing removes it from discovery and prevents new requests. It cancels pending requests with a reason and preserves approved loans, returns, and audit history. Archive plus pending-request changes are transactional within a bounded per-tool request limit; cap pending requests per tool at 50 on insert and inspect approved intervals using the 30-day maximum duration to bound the overlap search. Check overdue loans separately by tool, status and end time.
9. Tool ownership is immutable. Editing descriptive fields does not change reservations. Loan records retain a tool-name snapshot for history.
10. Terminal transitions are immutable. A repeated identical transition returns the current result without emitting another event; a conflicting transition fails.

## Data model and indexes

| Collection            | Main fields                                                                                                                                       | Main indexes                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `users`               | identity key from verified issuer/subject, display name, private verified email for delivery, role `user/admin`, trusted flag, timestamps         | identity key                                                                                              |
| `tools`               | ownerId, name, category, condition, description, archivedAt, timestamps                                                                           | owner; archive/category                                                                                   |
| `loans`               | toolId, lenderId, borrowerId, toolNameSnapshot, startDate, endDate, startAt, endExclusiveAt, status, version, return actor/time, clientRequestKey | tool/status/end; tool/status/start; lender/status; borrower/status; status/end; borrower/clientRequestKey |
| `automationEvents`    | eventId, loanId, loanVersion, type, recipientId, payloadVersion, delivery status, attempts, nextAttemptAt, leaseUntil, lastErrorCode, completedAt | eventId; status/nextAttemptAt; loan/time                                                                  |
| `reminderDeliveries`  | loanId, businessDate, recipientId, idempotencyKey, status, attempt/lease info, deliveredAt, runId                                                 | idempotencyKey; loan/date; status/lease                                                                   |
| `mockNotifications`   | deliveryKey, recipientId, loanId, template, minimal template parameters, createdAt                                                                | deliveryKey; recipient/time                                                                               |
| `integrationReceipts` | keyId, nonce, requestHash, expiresAt                                                                                                              | keyId/nonce; expiry                                                                                       |
| `automationRuns`      | workflow name, runId, started/completed time, counts, last error code, heartbeat                                                                  | workflow/time; runId                                                                                      |

Convex indexes are not SQL unique constraints. Enforce identity, delivery-key, nonce, and request-key uniqueness through indexed lookups and inserts in the same mutation. Bound lists, paginate loan/admin/history queries, and use indexes rather than scanning whole collections. Role changes, listing moderation, and trusted-badge changes also receive audit entries; use a compact `auditEntries` collection with actor, target, action, time, and safe metadata.

First authenticated access upserts the local profile from verified identity claims. New users always receive `user`. The initial admin is provisioned through an internal operation with an explicit Clerk subject configured by the developer; no public endpoint accepts a role. Later role changes remain internal in this scope. No Clerk webhook is necessary for the initial minimal profile; user deletion synchronization belongs in the production note.

## Authorization matrix

| Operation                              | Anonymous | User                 | Admin                                        |
| -------------------------------------- | --------- | -------------------- | -------------------------------------------- |
| Public available tool names/categories | Yes       | Yes                  | Yes                                          |
| Full catalog                           | No        | Yes, safe projection | Yes                                          |
| Create listing                         | No        | Own identity         | Own identity                                 |
| Edit listing                           | No        | Owner                | Owner                                        |
| Archive listing                        | No        | Owner                | Any listing                                  |
| Create request                         | No        | Non-owner borrower   | Same rule                                    |
| Approve or decline                     | No        | Tool owner           | Tool owner                                   |
| Mark returned                          | No        | Tool owner           | Own tool only                                |
| Read loan and its activity             | No        | Participant          | Any loan                                     |
| Set Trusted Lender                     | No        | No                   | Yes                                          |
| Set admin role                         | No        | No                   | Internal provisioning only                   |
| Integration endpoints                  | No        | No                   | Separate service signature, no browser roles |

Use shared `requireUser`, `requireAdmin`, and participant/owner checks inside every relevant function, with argument and return validation. Integration HTTP actions verify service signatures and invoke internal functions scoped to automation operations. Possessing an integration key must not allow listing edits, role assignment, or arbitrary loan transitions.

## Notification workflow

1. Creating or changing a request writes one event per intended recipient in the same domain transaction. Recipient routing: new request to lender; approval/decline to borrower; return to borrower. Archive cancellation notifies the affected borrower.
2. From stage 2 onward, persist the event with the domain change. Enable dispatch and scheduling in stage 4 and drain eligible pending events then. An internal action signs a minimal event envelope and POSTs it to the active n8n production webhook. Envelope fields: schema version, eventId, loanId, loanVersion, event type, opaque recipientId, template, and only required parameters such as tool name and dates. Do not send email, Clerk tokens, descriptions, complete users, or complete database rows.
3. The n8n Webhook uses raw body mode. Verify signature and timestamp before interpreting domain data or performing side effects. Invalid authentication returns 401; malformed valid payloads return 400. Use an explicit Respond to Webhook node so success is not acknowledged before verification and processing.
4. n8n claims the delivery through a signed Convex endpoint. Convex validates the event exists, recipient and template match authoritative data, and grants a short processing lease. Completed deliveries return an idempotent no-op; active leases return busy.
5. For the demo, n8n sends email to the authoritative recipient. Use a configured SMTP sender through n8n. Resolve the verified email from a private profile field refreshed at sign-in. A missing address fails visibly. In local and test mode, n8n invokes the signed mock delivery endpoint using `eventId + recipientId + channel` as its delivery key. The endpoint records one mock notification transactionally. This is the assignment's logged mock channel, with n8n deciding and orchestrating the notification step.
6. n8n writes delivery status back through a signed endpoint, then returns success. A transport 2xx is tracked separately from confirmed notification completion. If completion is missing, workers follow the channel-specific retry rules.

Keep per-loan events ordered by loan version during dispatch; do not let a retry of an older state notification overwrite newer activity. Store each event separately. The mock sink guarantees one persisted notification per delivery key; do not claim universal exactly-once delivery for external email.

## Daily overdue workflow

1. n8n Schedule Trigger runs daily in the configured neighborhood timezone. Run at 09:00 local time.
2. It makes a signed GET to `/integrations/v1/overdue` on the Convex HTTP actions host, using bounded pages and a stable run cutoff. Response fields are limited to loanId, opaque borrowerId, tool name, due date, and server-derived reminder key/date.
3. For each candidate, n8n calls a signed POST claim endpoint. Convex rechecks that the loan is still approved and overdue, computes `overdue:{loanId}:{businessDate}`, and atomically acquires a lease. This prevents parallel executions from sending the same daily reminder.
4. For email, recheck eligibility immediately before provider submission and record the outcome. The provider call and the return transaction can race. In local mode n8n calls the same idempotent mock delivery sink. The sink checks eligibility again and records either the notification or a skipped result. A return already committed before that delivery prevents the reminder; a later return cannot retract a notification already delivered.
5. n8n posts the reminder result. Convex updates the existing delivery record, accepts repeated identical results, and never changes a completed success back to pending or failed. A retry after a lost response finds the existing mock delivery.
6. The workflow records run totals and completion. Failures for individual loans are collected and reported after processing the remaining items. Exhausted failures cause an explicit workflow error so the shared error workflow runs.

The daily run also records a heartbeat. Missing completion or a stale heartbeat becomes visible to the admin on the next activity check; production monitoring should alert outside n8n so a stopped scheduler is detected.

## Signed integration protocol

Use HTTPS and two independent random secrets, one per direction: `CONVEX_TO_N8N_HMAC_SECRET` and `N8N_TO_CONVEX_HMAC_SECRET`. Include a protocol version and key ID for future rotation. Headers contain timestamp, nonce/request ID, key ID, and signature. Sign a precisely defined UTF-8 string containing version, timestamp, nonce, uppercase method, exact path plus query, and SHA-256 of the exact raw request bytes. GET uses the hash of an empty body. Validate header formats, a five-minute clock window, expected algorithm/key ID, and signature length; compare MAC bytes in constant time.

Do not parse and reserialize JSON before verification. Record authenticated nonces transactionally at Convex; business write-backs use separate stable idempotency keys. Reject reuse of a nonce with different content. n8n ingress validates freshness and HMAC, then uses the Convex claim operation as the persistent replay/duplicate gate before any notification; do not use workflow static data as a concurrent lock. Each legitimate retry gets a fresh transport timestamp/nonce and keeps its original business key. Use authenticated TLS and strict response schemas for service responses.

### Version 1 wire contract

Send `X-LL-Version: 1`, `X-LL-Key-Id`, `X-LL-Timestamp` (Unix seconds), `X-LL-Nonce` (UUID) and `X-LL-Signature` (lowercase hex HMAC-SHA256). Join version, timestamp, nonce, uppercase method, exact request target and lowercase hex body digest with LF and no trailing LF. Use TLS and validate response schemas. Reject repeated authenticated nonces with 409, including identical requests. Keep receipts until the signed timestamp plus five minutes has passed. The n8n claim forwards the original authenticated key ID, timestamp and nonce for atomic consumption in Convex alongside the claim.

| Method and path               | Input                                                                | Successful result                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST /webhook/lendloop-events | Versioned event envelope described above                             | Accepted event ID and outcome                                                                                                                                    |
| GET /integrations/v1/overdue  | Optional opaque cursor bound to server cutoff and business date      | At most 50 candidates and next cursor                                                                                                                            |
| POST /integrations/v1/claim   | Event ID and ingress receipt, or candidate loan ID and business date | Granted with delivery key, lease token and expiry, or busy, complete or ineligible                                                                               |
| POST /integrations/v1/prepare | Delivery key and current lease token                                 | Recheck recipient and eligibility. For SMTP atomically mark submitting and return verified address and template data once. For mock return minimal template data |
| POST /integrations/v1/mock    | Delivery key and lease token                                         | One local delivery or skipped reminder after eligibility check                                                                                                   |
| POST /integrations/v1/result  | Delivery key, lease token, outcome, optional safe error code         | Persist outcome or acknowledge identical completed result                                                                                                        |
| POST /integrations/v1/runs    | Workflow, run ID, phase, counters, optional safe error code          | Upsert run progress or failure by workflow and run ID                                                                                                            |

Every operation validates version, body size (16 KiB), field types and allowed values. Use 400 for malformed input, 401 for invalid signatures, 409 for stale leases or conflicting results and 413 for oversized requests. Active leases fence concurrent workers. Configure execution retention to prevent email addresses and delivery parameters from being stored in n8n run logs.

Self-hosted n8n keeps HMAC secrets in environment variables and provider credentials in n8n's encrypted credential store. Exported JSON contains references/expressions only, never literal secrets. If a Code node performs HMAC, allow only the Node `crypto` built-in and deliberately configure secret access for the pinned runner setup; do not enable arbitrary modules or broad filesystem access. Prove raw-body handling, runner secret access, and signing in the first stage 4 integration story. See [Webhook raw body configuration](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) and [Code node module restrictions](https://docs.n8n.io/hosting/configuration/configuration-examples/modules-in-code-node/).

## Retries and failure visibility

Persist status as `pending`, `processing`, `succeeded`, `failed`, or `skipped`, with attempt count, lease, timestamps, and a sanitized error code. For idempotent integration calls, retry network failures, timeouts, HTTP 429, and 5xx with bounded backoff and jitter; proposed dispatch delays are 10 seconds, 1 minute, 5 minutes, and 15 minutes. Honor Retry-After where applicable. Authentication/schema errors fail visibly without repeated retries. Expired leases are recoverable before email submission or for idempotent mock operations.

Use short node-level retries for signed calls; regenerate transport signatures on each retry. Avoid multiplying long retry loops in both Convex and n8n. Convex owns event redispatch; n8n owns processing of a claimed delivery and reports its outcome. For SMTP, persist submission time and lease token on the delivery before submission. A timeout or worker loss after this marker yields a visible uncertain outcome requiring operator reconciliation. Record this as failed with the sanitized code SMTP_OUTCOME_UNKNOWN. Never automatically resend that attempt. Retry only definite pre-acceptance failures.

The shared third workflow starts with Error Trigger, stores workflow/run identifiers and sanitized failure summaries through a signed endpoint, and leaves a visible failed execution if its own reporting fails. Never use Continue On Fail without collecting and surfacing the failure. Keep execution logs with limited retention and redact secrets and unnecessary payloads. n8n supports shared error workflows through workflow settings; see [error handling](https://docs.n8n.io/flow-logic/error-handling/).

## Local topology and environment inventory

Run Next.js and the Convex dev CLI in WSL. Run n8n in Docker with a named persistent volume, fixed image version, timezone, and an externally supplied encryption key. SQLite is sufficient for the take-home's single n8n instance; PostgreSQL is a production change. Bind the editor to localhost. Commit Compose configuration and example variables only.

Managed Convex cannot reach WSL localhost. Use a temporary HTTPS tunnel restricted to the production webhook path for Convex-to-n8n delivery. Expose only the intended webhook path where possible, keep editor access private, and use the production webhook URL after activation. A hosted Convex HTTP endpoint is directly reachable from the n8n container; no inbound tunnel is needed for that direction. Document tunnel URL changes and setup order.

| Location              | Configuration                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js local env     | Clerk publishable key, Clerk server secret if needed by SDK, public Convex deployment URL, Clerk routes                                                                 |
| Convex deployment env | Clerk issuer, n8n webhook URL, both directional HMAC keys and key IDs, bootstrap admin subject, neighborhood timezone                                                   |
| n8n env/credentials   | Both directional HMAC keys and key IDs, Convex HTTP base URL, timezone, encryption key, SMTP credentials, sender, delivery mode, restricted crypto/runner configuration |
| Developer tooling     | Convex deployment configuration generated by CLI; local authentication files outside Git                                                                                |

Only keys designed for the browser use a `NEXT_PUBLIC_` prefix. Never expose HMAC keys, Clerk server keys, n8n encryption keys, or deployment credentials. `.env.example` contains placeholders. README explains where to configure each value and how to recreate n8n credentials after importing JSON.

## Proposed repository structure

```text
src/app/                 App Router routes and layouts
src/components/          Shared UI and forms
src/features/            Tools, loans, admin, automation views
src/lib/                 Client utilities and formatting
convex/schema.ts         Collections and indexes
convex/auth.config.ts    Clerk issuer configuration
convex/users.ts          Profile and role queries
convex/tools.ts          Catalog and listing functions
convex/loans.ts          Request and loan transitions
convex/automation/       Outbox, dispatch, claims, results, mock sink
convex/lib/              Authorization, dates, validation, signing helpers
convex/http.ts           Signed integration routes
n8n/workflows/           Notification, overdue, and error JSON exports
n8n/README.md            Import, credentials, activation, demo failures
tests/                   Domain, authorization, protocol, browser checks
docs/                    Design, decisions, demo, production note
docker-compose.yml       Local n8n service
.env.example             Safe configuration inventory
README.md                Setup and reviewer entry point
```

Keep domain checks in Convex and avoid sharing server-only signing or authorization code into browser bundles. Export workflow JSON only after inspecting it for credentials, pinned sample payloads, personal data, and environment-specific URLs.

## Acceptance and verification

| Risk or requirement        | Evidence                                                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Public data exposure       | Anonymous query returns only name/category; direct private queries fail                                                                |
| Ownership and RBAC         | Two users plus admin call backend functions directly; cross-user edits, loan reads, approval, trusted changes, and role injection fail |
| Reservation races          | Concurrent overlapping approvals produce one success; adjacent non-overlapping ranges both succeed                                     |
| State correctness          | Self-borrow, invalid dates, expired approvals, repeated transitions, archives, and overdue blocks verified                             |
| Integration authentication | Wrong key, tampered body/path, expired timestamp, replayed nonce, and malformed headers rejected                                       |
| Duplicate handling         | Duplicate webhook, parallel daily run, lost delivery response, and duplicate write-back produce one mock notification per key          |
| Failure recovery           | n8n unavailable does not roll back the loan; retry/backoff recovers; exhausted failures and missing completion are visible             |
| Return race                | Return before the final eligibility check skips delivery. Test and document the SMTP race after that check                             |
| Workflow portability       | Import all three JSON exports into a clean n8n instance, bind secrets, activate, run both workflows                                    |
| UX                         | Responsive keyboard-accessible smoke test through listing, request, approval, return, and admin flow                                   |
| Build and secrets          | Typecheck, lint, production build, and repository/workflow secret inspection pass                                                      |

Use focused domain and authorization tests with Convex's testing utilities, protocol tests for raw bytes and signing, and a small Playwright smoke suite. Test real n8n import and execution rather than relying solely on snapshots of workflow JSON. Use a controlled overdue fixture through an internal development-only seed operation; no public time override or seed endpoint. README provides reproducible steps and expected results.

## Delivery stages

| Stage | Scope                               | Exit evidence                                                                                                |
| ----- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1     | Planning and architecture with BMad | Requirements assigned to stories, decisions recorded, architecture reviewed against assignment and journeys  |
| 2     | Core with security                  | Clerk and Convex flows for listings, loans and moderation work with server-side authorization and rule tests |
| 3     | Security review and hardening       | Direct unauthorized operations and conflicting reservations are rejected under concurrent use                |
| 4     | Reliable automations                | Signed workflows recover from failures, deduplicate deliveries and expose uncertain outcomes                 |
| 5     | Experience refinement               | Responsive, accessible journeys show interaction states and recent automation history                        |
| 6     | Validation and delivery             | A second person can configure a clean instance, import workflows and reproduce the demo                      |

## Submission and interview walkthrough

README should lead with a screenshot or concise product description, stack, setup prerequisites, env table, n8n import/activation, and commands. Then explain authorization, dates and overlap, data minimization, delivery guarantees, retries, testing, and production changes. Link the design and workflow docs rather than repeating every detail. Include exact demo-user creation and admin provisioning instructions without real credentials.

Suggested walkthrough: open public home and inspect its limited data; sign in as lender and list a tool; request as borrower; verify the email sent by n8n; approve as lender; demonstrate overlapping approval rejection; inspect loan activity; run an overdue fixture; repeat the workflow and show one reminder; return the loan and show reminders stop; inspect admin controls; demonstrate a bad signature and a visible failed run.

## Production changes

Use managed HTTPS ingress and a stable webhook URL, private n8n administration, PostgreSQL and backup/restore for n8n, separate dev/production Clerk and Convex deployments, secret rotation, and least-privilege credentials. Verify the email provider’s idempotency and reconciliation guarantees before enabling automated retries after an ambiguous outcome. Add external monitoring for dispatch backlog, failed runs, stale scheduler heartbeat, and endpoint authentication failures.

Add rate limits and abuse controls, pagination/load validation, user deletion synchronization and privacy retention rules, audit access controls, CI deployment gates, and tested backups. Consider explicit pickup/return confirmation and handling future bookings affected by late returns. Increase the simple per-tool request limit only with a design for bounded transactional reservation checks. Keep the initial single-neighborhood assumptions documented before introducing tenancy or geography.
