---
title: Verify reservation races and bounded operations
type: feature
ticket: 8
status: done
risk: high
context:
  - docs/system-design.md
  - _bmad-output/initiative-lendloop/prd-lendloop/prd-lendloop.md
---

## Acceptance evidence

**Traces:** CAP-2, OKR-1, INV-5, INV-7, INV-12.

`tests/lending.test.ts` checks that overlapping approvals produce one approved loan and one decline, and that adjacent dates can both be approved. The midnight boundary test uses the São Paulo calendar and confirms overdue blocking and recovery after return.

The archive race starts with 49 pending requests and submits the last available request concurrently with archival. If the request runs first, all 50 are cancelled. If archival runs first, the request is rejected and the existing 49 are cancelled. Both cases preserve one request event and one cancellation event per stored loan. Pagination reads the full set without duplicates and rejects a page larger than 50. These checks run against an isolated Convex test database.

`pnpm check` and `pnpm test` passed with 15 backend scenarios.
