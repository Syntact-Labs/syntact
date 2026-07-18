---
id: task.113.review.1
title: "Task Review Report: task.113 — Universal per-run + per-stage token consumption ledger"
type: review
task-ref: task.113.universal-token-consumption-ledger.md
reviewed: 2026-07-14
review-depth: thorough
---

# Task Review Report: task.113 — Universal per-run + per-stage token consumption ledger

> **Implementation Status**: ✅ All 4 Important recommendations implemented — 2026-07-14. Optional items (effort
> estimate, Phase-2 append-only) noted, not applied. Status promoted Planned → Ready for Development.

**Reviewed:** 2026-07-14
**Review Depth:** Thorough (full codebase cross-reference)
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

task.113 is a well-structured, unusually accurate task: nearly every file path, line number, symbol, and idiom
it cites was verified against the live codebase and found correct. The core idea — one shared, crash-safe
funnel that every live entrypoint hits, writing a central committed JSONL plus per-stage detail — is sound and
fully additive. The one architecturally significant issue is that **Phase 1 rebuilds per-stage token capture
that task.73 already provides**; the real gap is *durability*, not *capture*. Two Phase 3 wiring details are
also inaccurate (eval-matrix is not a direct entrypoint; the repo guard heuristic is brittle).

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** NEEDS REVISION (light — refinements, not blockers)

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report.

### Q2 — Phase 1 overlap with task.73 per-stage capture
- **Decision:** **Reuse task.73, don't rebuild.**
- **Impact:** Phase 1 is reframed to *derive* the per-stage series from the existing `state.stageEvents[].tokensTotal`
  (captured at 46 `withStageEvent` sites) via the existing `stageTokenDeltas()`. The proposed new primitive
  (`snapshotStageTokens`, `RUN_STAGE_TOKENS_KEY`, `StageTokenSnapshot`, `readStageTokens`, `volatile.perStageTokens`)
  is dropped. This removes the "single emission point" problem, the resume-double-count risk (already solved by
  task.73), and a whole module of new code.

### Q3 — eval-matrix as a 4th entrypoint
- **Decision:** **Drop from funnel.**
- **Impact:** eval-matrix spawns `dogfood-cycle.ts` as a child per cell; the child already records the row.
  eval-matrix is removed from the entrypoint list and the `entrypoint` enum. The funnel wires three real
  entrypoints: `run-e2e-live`, `dogfood-cycle`, `pipeline`.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview → Progress Tracking).
- Filename convention correct: `task.113.universal-token-consumption-ledger.md` (dots as separators, hyphens
  within the name). Plan co-located as `task.113.plan.*.md`.
- OKF frontmatter conformant: `type: task` present, `description` present, `tags` a valid YAML list,
  `status: planned` (valid per registry-sync vocabulary).
- No `[TBD]`/`[TODO]`/placeholder markers.

### Important
- **No tracker linkage.** Frontmatter has no `github_issue:` (platform is GitHub for this repo). Flagged per
  Step 2.5 — offer tracker sync or leave unlinked (see Step 8.5 prompt).

### Optional
- **No `estimated_effort_hours`.** PM tooling (GitHub Projects v2 Estimate) will show this as unestimated.
  Rubric estimate ≈ 10–14h (5 phases, ~16 files, Medium risk). Non-blocking.

---

## 2. Technical Accuracy

**Status:** ACCURATE (one framing inaccuracy)
**Hallucinations Detected:** 0

Everything cross-referenced checked out:

| Claim | Verified |
|---|---|
| `usage-accounting.ts`: `RunTokenUsage`, `RUN_TOKEN_USAGE_KEY='pipelineTokenUsage'`, `recordRunTokenUsage`, `readRunTokenUsage`, `callsWithoutUsage`, `UsageStore` | ✅ all present |
| `usage-accounting.spec.ts` exists (Phase 1 "extend if present") | ✅ exists |
| `live-trend.ts`: `appendLiveTrendRow`, idempotent-by-`runId`, `@mastra/core`-free | ✅ exact |
| `token-cost-ledger.ts`: `upsertTokenCostLedger`, `parseLedger`, `renderLedger`, `<!-- token-cost-ledger:data:v1`, `LedgerRecord` | ✅ exact |
| `commit-step.ts:225` `upsertTokenCostLedger` call site | ✅ line 225 |
| `pipeline.ts:307-312` `classifyRunOutcome` + `formatRunTokenUsage(state.tokenUsage)` | ✅ lines 307/312 |
| `live-report.ts:492` `aggregateByModel`; per-stage `avgTokenDelta` | ✅ line 492 |
| `run-report.ts` volatile block, `stageEvents`, `tokenUsageDetail`, `modelTiers`, `gateReason` | ✅ present |
| 3 null `live-trend.jsonl` rows, runIds `d38229bd…`, `9866d1e9…`, `6f70658d…` | ✅ exact, at lines 28/46/48 |
| All 6 entrypoint / target files exist | ✅ |

### Important
- **§3 "Current architecture" understates existing per-stage capture.** The doc says *"`run-report.ts` carries
  a stage sequence but **not** a per-stage token series."* This is inaccurate: `RunReport.volatile.stageEvents[]`
  already carries `tokensTotal` (cumulative per-stage total, written at 46 `withStageEvent` sites), and
  `stageTokenDeltas()` already derives the ordered delta series — which `live-report.ts:646` already consumes to
  produce per-stage `avgTokenDelta`. The genuine gap is **durability** (that series lives only in the gitignored
  `.e2e/archive` reports), which §2 problem #3 states correctly. Reword §3 so capture is credited to task.73 and
  the gap is scoped to durability + central-commit.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (Phase 1 & 3 refinements needed)

### Important
- **Phase 1 reinvents task.73 (per Q2 → reuse).** As written, Phase 1 builds `snapshotStageTokens(store, stage)`
  on the `UsageStore`/`requestContext`, a new `RUN_STAGE_TOKENS_KEY`, `StageTokenSnapshot`, `readStageTokens`, and
  `volatile.perStageTokens`. This duplicates `state.stageEvents[].tokensTotal` + `stageTokenDeltas()` +
  `volatile.stageEvents`. Two concrete problems with the as-written approach:
  - The plan tells the implementer to "add a single call at *the* existing stage-event emission point." There is
    **no single point** — there are **46 `withStageEvent` call sites** across 14 files. Capture already happens
    there.
  - Token totals live on `requestContext` (the `UsageStore`); the stage-boundary write happens on `state` (via
    `withStageEvent`). A new snapshot keyed on `requestContext` is a *different seam* from where stages are
    actually recorded, inviting drift between two per-stage series.
  - **Resolution (Q2):** derive `perStage` from `readStageTokens`-equivalent = `stageTokenDeltas(state.stageEvents)`
    when building the ledger row. Delete the new-primitive bullets from Phase 1; keep only "surface the derived
    series into the ledger row and (optionally) the report."

- **Phase 3 eval-matrix is not a direct entrypoint (per Q3 → drop).** `eval-matrix.ts` drives runs via
  `spawnSync(dogfood-cycle.ts)` per cell (`spawnCycleForCell`) and only *reads* the latest report to build a
  scorecard. The spawned child is the recorder. With runId-idempotent append, a parent `entrypoint:'eval-matrix'`
  row would be a no-op, so that enum value would never actually be written. Remove eval-matrix from the entrypoint
  list (Phase 3, Files Summary #11, Scope, Success Criteria) and from the `entrypoint` enum; note it is covered
  transitively.

- **Phase 3 `isInsideSyntactRepo()` guard is brittle.** The plan suggests `git rev-parse --show-toplevel` basename
  `=== 'syntact'` or "presence of `docs/testing/`". Basename matching breaks for forks, renamed clones, and the
  dogfood clone; a `docs/testing/` sniff is coincidental. There is an existing `repoRoot(requestContext)` seam, but
  it returns the *target* working dir (FR21), not a "this is the framework repo" signal. Prefer an **explicit signal
  the entrypoint already holds** (the runner/cycle know they are self-hosting syntact; the production `pipeline.ts`
  knows its target is external) — pass an explicit `writeCentralLedger: boolean` into `recordLiveRunTokens` rather
  than sniffing the filesystem.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary, Scope, Success Criteria, and Progress Tracking are internally aligned (modulo the eval-matrix
  removal above, which must be applied consistently across all four locations).
- Testing Strategy is strong: the injected pre-commit-failure → `partial:true` row is the correct direct
  regression test for the 3-null gap; the no-double-append-when-cycle-wraps-runner assertion is the right guard.
- Breaking Changes section is accurate (all additive; the `:data:v1`→`v2` tolerant-parser plan is sound and
  matches `token-cost-ledger.ts`'s existing tolerant `parseLedger`).

### Optional
- **Phase 2 partial→final "replace" diverges from the append-only idiom.** `live-trend.ts` is purely
  append-idempotent (never rewrites a line). Phase 2 proposes that a later non-partial row *replace* an existing
  partial row for the same `runId` (read-existing, rewrite-or-append). In-place JSONL rewriting is more complex and
  riskier than append. Consider the simpler alternative: **append-only**, and let the *reader* (Phase 5 report)
  prefer the non-partial row per `runId`. If replacement is kept, its own idempotency/concurrency spec is needed.
  Worth an explicit design note either way.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk table is realistic and honest (missing-entrypoint = High; resume double-count = Medium; external-repo
  central write = Medium; JSONL growth = Low with the 53-row precedent). Note that the Q2 decision (reuse task.73)
  **retires the resume-double-count risk** — task.73's per-stage capture is already resume-safe — so that Medium
  row can be downgraded/removed.
- Rollback plan is thorough: net-new additive files, `finally`/best-effort no-throw funnel, `:data:v2`→`v1`
  fallback via tolerant parser, forward-fix policy for cosmetic deltas. Good.

---

## Summary of Recommendations

### Should Fix (Important) — 4

1. **Reframe Phase 1 to reuse task.73** — derive `perStage` from `stageTokenDeltas(state.stageEvents)`; delete the
   `snapshotStageTokens`/`RUN_STAGE_TOKENS_KEY`/`StageTokenSnapshot`/`readStageTokens`/`volatile.perStageTokens`
   bullets. _(Q2)_
2. **Correct §3** — credit per-stage capture to task.73 (`stageEvents[].tokensTotal` + `stageTokenDeltas`); scope
   the gap to durability, not capture.
3. **Drop eval-matrix from the funnel** across Phase 3, Files Summary #11, Scope, Success Criteria, and the
   `entrypoint` enum; note transitive coverage via the spawned `dogfood-cycle`. _(Q3)_
4. **Replace the brittle repo-basename guard** with an explicit `writeCentralLedger` flag passed by each entrypoint.

### Consider (Optional) — 3

1. Prefer append-only in Phase 2; move partial-vs-final preference to the reader (or spec the replace path).
2. Add `estimated_effort_hours` (~10–14h) to frontmatter.
3. Link a GitHub issue (Step 2.5).

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 9/10
- Technical Accuracy: 9/10 (one framing inaccuracy)
- Implementation Clarity: 7/10 (Phase 1 over-scoped, Phase 3 wiring off)
- Consistency: 8/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High (after the four refinements).

**Recommendation:** ⚠️ **NEEDS REVISION** — light. No blockers; the fixes *reduce* scope (Phase 1 shrinks, one
entrypoint drops) and improve correctness by reusing proven task.73 machinery.

---

## Next Steps

1. Apply the four Important revisions (all decided above).
2. Optionally link a GitHub issue and set `estimated_effort_hours`.
3. Promote to Ready for Development and run `/develop-task docs/tasks/task.113.universal-token-consumption-ledger/task.113.universal-token-consumption-ledger.md`.

---

## Review Metadata

- **Reviewer:** Claude (review-task, thorough)
- **Review Date:** 2026-07-14
- **Task File:** docs/tasks/task.113.universal-token-consumption-ledger/task.113.universal-token-consumption-ledger.md
- **Sources cross-referenced:** usage-accounting.ts, live-trend.ts, token-cost-ledger.ts, commit-step.ts,
  pipeline.ts, live-report.ts, run-report.ts, stage-events.ts, eval-matrix.ts, run-e2e-live.ts, dogfood-cycle.ts,
  live-trend.jsonl
</content>
</invoke>
