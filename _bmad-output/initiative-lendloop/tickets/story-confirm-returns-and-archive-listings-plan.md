---
title: Confirm returns and archive listings
type: feature
ticket: 5
status: done
risk: medium
baseline_revision: d3476eed8a313b9652e2afb4c4f8b278de9e970c
context:
  - docs/system-design.md
  - _bmad-output/initiative-lendloop/prd-lendloop/prd-lendloop.md
---

## Acceptance evidence

**Traces:** CAP-1, CAP-2, INV-3, INV-6, INV-12, OKR-1

The archive and return tests prove owner-only return, archive cancellation once, preservation of approved loans and one outbox event per transition.

The [stage 2 implementation record](../plan-stage-2.md) contains the shared review and verification results.

A read-only check of the development deployment confirmed the manual PowerDrill return at 2026-12-08 23:47:17 -03. The stored loan is returned at version 3. The lender recorded the return, with one matching audit entry and one queued event for the borrower.
