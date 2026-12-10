---
title: Authenticate workflow traffic and claim deliveries
type: feature
ticket: 9
status: built
baseline_revision: 887332c38e075dac2299b60ae50ba82fd9b68426
route: full
route_source: auto
risk: high
review: quick
context:
  - docs/system-design.md
  - _bmad-output/initiative-lendloop/prd-lendloop/prd-lendloop.md
---

## Intent

**Traces:** CAP-4, OKR-2, INV-8, INV-9, INV-10.

Accept a Convex event in n8n, verify raw bytes, then claim it through an authenticated Convex HTTP action. Bind the claim to an existing outbox event. Atomically record both nonces and give one worker a time-limited lease. Keep dispatch explicit and internal until the subsequent delivery workflow is ready.

## Acceptance

| ID | Scenario | Expected result |
| --- | --- | --- |
| INV-8 | Valid v1 event and signed claim | The response identifies a granted lease. |
| INV-8 | Invalid signature, changed bytes or target, expired timestamp | The receiver rejects the request before state changes. |
| INV-9 | Import the workflow and configure a development instance | Workflow exports contain configuration references and no credentials. |
| INV-10 | Repeat a nonce or claim concurrently | A replay is rejected and fresh concurrent claims receive at most one lease. |

## Tasks

- Convex defines the v1 signing utilities, bounded HTTP claim parser, indexed receipts and atomic lease mutation.
- The internal dispatch action projects a single outbox event and signs the exact bytes sent to the configured webhook.
- The versioned n8n export verifies the request, sends the reverse signed claim and returns the outcome. Document local setup and the HTTPS boundary.
- Run protocol and lease tests, typecheck, and a local round trip through the imported workflow.

## Design notes

Use independent keys, a five-minute timestamp window, a 16 KiB body cap, Web Crypto on Convex and timing-safe Node crypto on n8n. Store replay receipts by direction, key ID and nonce. Retries on this stage are explicit and use new transport nonces. Leases expire and can be reclaimed by a new authenticated attempt. The signer refuses redirects and uses HTTPS. The workflow does not send mail or schedule overdue reminders.

## Review

The claim now compares its recipient and template with the authoritative event before a lease can be granted. The dispatcher requires HTTP 200 and exactly one recognized outcome field. Signature verification preserves an empty query delimiter when the received URL includes one.

## Verification

- Imported and published the workflow in n8n 3.4.5 using the checked-in Docker Compose stack. Nginx accepted the ingress configuration.
- Dispatched a fixture event through HTTPS with a local test CA into n8n and back to an isolated Convex deployment. The first dispatch returned `granted`. The second returned `busy`. Convex stored one attempt and one active lease.
- The Convex tests cover signatures, request size, expiration, nonce replays, mismatched event data, concurrent claims, lease recovery and receipt cleanup.
- `pnpm check`, `pnpm test` (27 tests), and `pnpm test:e2e` (8 tests) passed. The Playwright run included the production build.
