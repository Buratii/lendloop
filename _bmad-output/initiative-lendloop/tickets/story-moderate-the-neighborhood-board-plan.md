---
title: Moderate the neighborhood board
type: feature
ticket: 6
status: done
risk: medium
baseline_revision: d3476eed8a313b9652e2afb4c4f8b278de9e970c
context:
  - docs/system-design.md
  - _bmad-output/initiative-lendloop/prd-lendloop/prd-lendloop.md
---

## Acceptance evidence

**Traces:** CAP-3, INV-1, INV-4, INV-12, OKR-1

The moderation tests prove only an admin can inspect all loans, archive another listing or grant a badge. They also check the audit history and that the Trusted Lender badge grants no role privileges.

The [stage 2 implementation record](../plan-stage-2.md) contains the shared review and verification results.
