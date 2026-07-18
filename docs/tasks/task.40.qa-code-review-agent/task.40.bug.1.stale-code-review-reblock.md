# Bug Report: Task 40 — Stale code-review findings re-block across qa-fix cycles

**Task**: [task.40.qa-code-review-agent.md](./task.40.qa-code-review-agent.md)
**Bug ID**: TASK-40-BUG-1
**Severity**: HIGH
**Priority**: P1
**Status**: Closed (verified 2026-06-25 — gate.2 PASS; CR3 regression proves convergence)
**Found By**: QA Engineer (adversarial diff review — the very lens this task adds)
**Date Found**: 2026-06-25

## Developer Fix Cycle — Iteration 1

**Date**: 2026-06-25

**Root Cause**: The code-review cache-reuse condition was copied verbatim from the document-anchored `traceabilityMapperAgent` pattern, but code review is **diff-anchored** — the diff changes after each qa-fix. The post-judge blocking append read `codeReviewOut` (initialized from cached `state.lastCodeReview`) regardless of whether the agent re-ran against the current cycle's diff.

**Fix Description**: Gated the deterministic blocking append on a new `codeReviewRanThisCycle` flag (set `true` only inside the successful agent-run branch). The cached summary still informs the judge preamble on cycles ≥2 (cost optimization preserved), but only **fresh** findings — produced against this cycle's diff — can gate. On a cache-reuse cycle the gate stays quiet, so a fixed bug never re-blocks.

**Files Modified**:
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — `codeReviewRanThisCycle` flag + guarded blocking append.
- `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` — CR3 multi-cycle regression scenario (qa-fix writes a unique file per cycle; asserts code review runs once, qa-fix runs once, loop converges to PASS).

**Verification for QA**: Run `npm run harness` — CR3 (`Code-Review Gate REL-1 regression`) proves the cached finding does not re-block (1 code-review run, 1 qa-fix cycle, PASS exit). Pre-fix this would churn to the 5-cycle cap.

## Description

In the QA-loop code-review wiring (`qa-loop-body-step.ts`), the agent run is cached across cycles with the condition `(cycleNum === 1 || !codeReviewContext)`, copied from the `traceabilityMapperAgent` pattern. The mapper analyzes the **work-item document**, which is stable across qa-fix cycles, so caching is safe there. **Code review analyzes the change DIFF**, which changes every time qa-fix commits an edit — so the cached findings become stale on the next cycle.

The post-judge opt-in blocking append reads `codeReviewOut` (initialized from `state.lastCodeReview`) regardless of whether the agent actually re-ran this cycle.

## Steps to Reproduce

1. A task/story doc sets `dod-json` `deterministicConstraints.codeReviewBlocking: true`.
2. Cycle 1: `qaCodeReviewAgent` finds a `bug` / `confidence:high` finding → `mapCodeReviewToTopIssues` appends `CR-1-1` to `gate.top_issues` → `isQaGateExit` is false → routes to qa-fix.
3. qa-fix fixes the bug and commits (the diff now changes).
4. Cycle 2: the code-review block is skipped (`cycleNum===2` and `codeReviewContext` is non-empty), so the agent does NOT re-review the fixed diff. `codeReviewOut` still holds cycle-1's `lastCodeReview`.
5. The blocking append re-appends the **already-fixed** finding as `CR-2-1` → `top_issues` non-empty → routes to qa-fix again.

## Expected Behavior

After a code-review bug is fixed by qa-fix, the next cycle must NOT re-block on the stale finding — the opt-in blocking loop should converge (exit clean once the gate, judge, and deterministic gates are satisfied).

## Actual Behavior

The opt-in blocking loop re-blocks the fixed bug every cycle, churning qa-fix until the 5-cycle cap (or a Step 8b "unfixable" HALT when qa-fix produces no new diff). The opt-in blocking deliverable does not converge.

## Impact

- **Scope-limited**: only docs that opt into `codeReviewBlocking: true`. The default advisory path is byte-correct and unaffected.
- For opt-in docs, a successfully-fixed code-review bug still blocks → wasted qa-fix cycles / false non-convergence of a headline deliverable.

## Recommendation

The deterministic blocking gate must act only on **fresh** evidence — findings produced against the **current cycle's diff**. Add a `codeReviewRanThisCycle` flag set `true` only inside the successful-run branch, and require it in the blocking-append guard:

```ts
if (crPolicy.codeReviewBlocking && codeReviewRanThisCycle && codeReviewOut) { … }
```

On cycles that reuse the cache (no agent run), the cached summary still informs the judge preamble (advisory), but the deterministic gate stays quiet — so a fixed bug never re-blocks. Add a multi-cycle full-spine harness regression scenario (qa-fix makes a real diff each cycle) asserting the loop converges with exactly one qa-fix cycle and one code-review run.
