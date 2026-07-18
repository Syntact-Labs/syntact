---
id: task.108.plan
title: "Implementation Plan: Debug-seam & auxiliary-agent retry hardening cleanup"
type: plan
task-ref: task.108.debug-seam-aux-retry-cleanup.md
---

# Implementation Plan: Debug-seam & auxiliary-agent retry hardening cleanup

## Overview

Two independent, low-risk hardening edits, both from production-roadmap Track A item **A12**
(hardening for **RAPP-546 / T10**):

1. Gate the live `QA_LEDGER_DEBUG_DIR` debug seam (task.99 SC4) behind an explicit debug flag so
   it is inert by default in a production build.
2. Wrap the two un-retried develop-loop auxiliary agent calls (`surfaceMapAgent` stale-plan
   re-map, `loopAuditAgent` stall-detection) in `withTransportRetry`, matching the QA loop's
   auxiliary agents (task.96 parity).

Neither phase changes default-path behaviour. They can be implemented and reviewed independently.

## Verified call sites (grep/Read confirmed 2026-07-11)

| Symbol | File | Line | Current form |
| --- | --- | --- | --- |
| `QA_LEDGER_DEBUG_DIR` env read | `src/mastra/pipeline/loops/qa-loop-body-step.ts` | 1207 | `const ledgerDebugDir = process.env.QA_LEDGER_DEBUG_DIR;` |
| judge-preamble capture block | `src/mastra/pipeline/loops/qa-loop-body-step.ts` | 1208–1219 | `if (ledgerDebugDir) { mkdirSync…; writeFileSync(judge-preamble.cycle-${cycleNum}.txt…) }` (best-effort, error-swallowing) |
| `surfaceMapAgent` iter-1 call (already resilient — do NOT touch) | `src/mastra/pipeline/loops/develop-loop-body-step.ts` | 262 | `await generateStructuredResilient(() => surfaceMapAgent.generate(…), 'develop/surfaceMapAgent', …)` |
| `surfaceMapAgent` **stale-plan re-map** (un-retried) | `src/mastra/pipeline/loops/develop-loop-body-step.ts` | 291 | `const reMap = await surfaceMapAgent.generate(…);` then `recordAgentResultUsage(requestContext, reMap)` (298) |
| `loopAuditAgent` **stall-detection** (un-retried) | `src/mastra/pipeline/loops/develop-loop-body-step.ts` | 476 | `const auditResult = await loopAuditAgent.generate(…)` inside `try { … } catch { auditObj = null; }` (475–496); `recordAgentResultUsage` (484) |
| `withTransportRetry` (wrapper to apply) | `src/mastra/pipeline/agents/require-agent-object.ts` | 357 | `export async function withTransportRetry<T>(…)` |
| `generateStructuredResilient` (QA-loop aux pattern) | `src/mastra/pipeline/agents/require-agent-object.ts` | 410 | composes `generateStructured` with `withTransportRetry` |
| QA-loop aux agents already resilient | `src/mastra/pipeline/loops/qa-loop-body-step.ts` | 1062 (qaCodeReview), 1133 (traceabilityMapper), 1383 (testTriage) | all via `generateStructuredResilient` |

Existing import in `develop-loop-body-step.ts` (lines 31–33):
`import { generateStructuredResilient } from '../agents/require-agent-object';` — add
`withTransportRetry` to this same import.

## Phase-by-Phase Implementation Guide

### Phase 1 — Gate the debug-dir seam (`qa-loop-body-step.ts`) · Risk: Low

**Step 1.1 — Grep before gating (Open Question 1).**
Run `grep -rn QA_LEDGER_DEBUG_DIR src/ test/ scripts/ docs/testing/` and confirm no test, harness,
or dogfood script depends on the bare env read being unconditional. Known consumers are the task.99
live-oscillation harness and `docs/testing/task.99-live-oscillation-2026-07-10.md` — the gating
design must keep that capture workflow usable.

**Step 1.2 — Choose the debug-flag mechanism (Open Question 2).**
Pick the smallest change that makes the hook inert-by-default in production without breaking
task.99. Options: (a) a second env gate (a `SYNTACT_DEBUG`-style var that must ALSO be set);
(b) an `NODE_ENV !== 'production'` guard; (c) a build-time constant. Confirm against existing
repo convention for debug/env gating before implementing.

**Step 1.3 — Gate the capture block.**
Wrap the entry condition of the `if (ledgerDebugDir)` block (lines 1208–1219) so it only runs when
BOTH the explicit debug flag is on AND `ledgerDebugDir` is set — e.g.
`if (isDebugBuild() && ledgerDebugDir) { … }`. Keep the block best-effort and error-swallowing;
keep the task.99 comment (SC4) and update it to note the added flag. The production default
(flag off) stays byte-equivalent to "env unset".

### Phase 2 — Wrap the two auxiliary agent calls (`develop-loop-body-step.ts`) · Risk: Low

**Step 2.1 — Add the import.**
Add `withTransportRetry` to the existing `require-agent-object` import (lines 31–33), alongside
`generateStructuredResilient`.

**Step 2.2 — Wrap the `surfaceMapAgent` stale-plan re-map (line 291).**
These calls are direct `.generate()` whose results are consumed OUTSIDE `generateStructured`, so
use `withTransportRetry` directly (NOT `generateStructuredResilient`). Change:

```ts
const reMap = await withTransportRetry(
  () =>
    surfaceMapAgent.generate(
      `Plan stale — re-map. Directory listing:\n${dirListing}\n\nAcceptance Criteria:\n${acSection}`,
      withToolCallRepair({
        requestContext,
        structuredOutput: jsonStructuredOutput(surfaceMapOutputSchema),
      }),
    ),
  { label: 'develop/surfaceMapAgent-remap' },
);
recordAgentResultUsage(requestContext, reMap);
```

Preserve the `recordAgentResultUsage(requestContext, reMap)` accounting (line 298) and the
`errorStrategy:'warn'` behaviour of `jsonStructuredOutput`. (Confirm the exact `withTransportRetry`
options object shape against its signature at `require-agent-object.ts:357` — pass a `label`;
reuse the default bounds.)

**Step 2.3 — Wrap the `loopAuditAgent` call (line 476).**
Inside the existing `try { … } catch { auditObj = null; }` block, wrap only the `.generate()`
thunk:

```ts
const auditResult = await withTransportRetry(
  () =>
    loopAuditAgent.generate(
      auditPrompt,
      withToolCallRepair({
        requestContext,
        structuredOutput: jsonStructuredOutput(loopAuditOutputSchema),
      }),
    ),
  { label: 'develop/loopAuditAgent' },
);
recordAgentResultUsage(requestContext, auditResult);
```

Leave the manual `extractJsonObject(auditResult.text)` fallback (lines 488–493), the
`recordAgentResultUsage` call (484), and the deterministic inline-count fallback (from line 498)
exactly as-is. The `catch` still degrades to `auditObj = null` after retries are exhausted.

## Testing Approach

- **Phase 1 gating:** with the debug flag OFF, assert the capture block does not write even when
  `QA_LEDGER_DEBUG_DIR` is set; with the flag ON, assert the task.99 preamble file is written.
  If the QA-loop step cannot load under the type-strip runner, extract a small
  `shouldCaptureLedgerDebug(flag, dir)` predicate and unit-test that.
- **Phase 2 parity:** drive each wrapped seam with a fake agent whose `.generate()` throws a
  classified transport error once then resolves; assert exactly one retry then success, and that a
  non-transport error propagates without retry — mirroring the QA-loop aux agents. Prefer testing
  `withTransportRetry` directly (type-strip-safe) since `@mastra/core` agent objects don't load
  under `node --experimental-strip-types`.
- **Regression:** `npm run typecheck`, lint, and the loop-body suites stay green; default path
  byte-unchanged. Optional `--kind all` dogfood run confirms no new fallbacks on the happy path.

## Key Patterns and References

- **Retry wrapper:** `src/mastra/pipeline/agents/require-agent-object.ts` — `withTransportRetry`
  (line 357) and `generateStructuredResilient` (line 410). Mirror the QA-loop aux-agent usage in
  `qa-loop-body-step.ts` (lines 1062 / 1133 / 1383), but apply `withTransportRetry` directly
  because the develop-loop results are consumed outside `generateStructured`.
- **Roadmap:** `docs/production/production-roadmap.md` — Track A item **A12** (§4), residual seams
  (§2 item 7). "Answers: hardening for RAPP-546" (T10 validation gate).
- **Related tasks:** task.96 (pipeline transport-error resilience — the wrapper this task extends
  for parity); task.99 (QA-loop ledger multi-cycle verification — introduced the
  `QA_LEDGER_DEBUG_DIR` seam under SC4).
- **Type-strip test constraint:** `@mastra/core` + workflow steps don't load under
  `node --experimental-strip-types`; extract a type-strip-safe helper to unit-test step logic.
