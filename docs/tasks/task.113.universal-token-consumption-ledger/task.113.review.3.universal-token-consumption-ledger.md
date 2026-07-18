# Task Review Report: Task 113 — Universal per-run + per-stage token consumption ledger

**Reviewed:** 2026-07-14
**Review Depth:** Standard (pipeline review — validate-and-apply)
**Task Status:** planned (frontmatter) / Ready for Development (body)
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 113 is a well-scoped, thoroughly-authored observability task with two prior human authoring reviews (review.1, review.2) whose recommendations are all implemented. This pipeline review (review.3) verified every concrete code claim against the live codebase via two parallel pre-pass agents: **all 8 existing-code claims confirmed** (file, symbol, and line) with **zero hallucinations**, and the codebase scan confirms **no duplicate work** — every proposed net-new artifact is absent and every modification target exists untouched.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 0 (autonomous pipeline run; design questions settled by review.1/review.2)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Pre-pass Verification (2 parallel Explore agents)

**Agent B — Architecture alignment: `aligned`.** All claims confirmed:

| Claim | Verdict | Evidence |
|---|---|---|
| `usage-accounting.ts` — `recordRunTokenUsage`/`readRunTokenUsage`, key `pipelineTokenUsage`, `RunTokenUsage` shape | ✅ confirmed | `src/mastra/pipeline/agents/usage-accounting.ts` L18-26, L52, L66, L105; strip-safe |
| `commit-step.ts:225` calls `upsertTokenCostLedger` → `docs/development/token-cost-ledger.md` | ✅ confirmed | `commit-step.ts:17,223,225` |
| task.73 `withStageEvent`/`stageEvents[].tokensTotal` + `stageTokenDeltas`; consumed by `live-report.ts:646` | ✅ confirmed | `stage-events.ts:72,128`; `live-report.ts:42,248,646` |
| `live-trend.ts` `appendLiveTrendRow` → `live-trend.jsonl`; called by `dogfood-cycle.ts` | ✅ confirmed | `live-trend.ts:30,194`; `dogfood-cycle.ts:35,142` |
| `token-cost-ledger.ts` (task.60) `LedgerRecord`/`upsertTokenCostLedger`/`renderLedger`, `:data:v1` block | ✅ confirmed | `token-cost-ledger.ts:47,55,100,153` |
| `dev-record.ts` `buildDevAgentRecord`/`DevAgentRecordData`/`DocHeadings` (story vs task headings) | ✅ confirmed | `dev-record.ts:13,16,27,52,161,264` |
| entrypoints exist; `eval-matrix` drives via `spawnSync(dogfood-cycle)` | ✅ confirmed | `eval-matrix.ts:106,118` |
| `formatRunTokenUsage(state.tokenUsage)` used by `pipeline.ts` | ✅ confirmed | `usage-accounting.ts:110`; `pipeline.ts:35,312` |

Strip-safe placement of the two new `src/mastra/evals/` modules is consistent with the existing `@mastra/core`-free convention there (`live-trend.ts`, `live-report.ts`, etc.).

**Agent C — Implementation status: `not-started`.** No source duplicates any proposed artifact; all grep hits for `recordLiveRunTokens`, `token-ledger.jsonl`, `token-run-ledger`, `tokenSummary`, `writeCentralLedger`, `writeDevRecordTokens` are confined to the task's own planning docs and the roadmap. `token-cost-ledger.ts` is at `:data:v1` (no v2/perStage); `dev-record.ts` has no token references. Safe to proceed.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Overview, Motivation (Current Problems + Benefits), Technical Background (Current + Target architecture), Scope (In/Out), Breaking Changes, Implementation Plan (6 phases with per-phase risk + files + checkboxes), Files Summary (Modify/Add/Tests/Data), Testing Strategy (Unit/Integration/Live), Success Criteria (Functional/Quality/Migration), Risk Assessment (4 risks + 1 retired, each with probability·impact·mitigation), Rollback Plan (immediate/partial/forward), Progress Tracking, and a linked detailed plan file. No unfilled placeholders.

**OKF frontmatter:** `type: task` present; `description` present; `tags` a valid YAML list; `github_issue: 440` present and verified OPEN. Compliant.

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

Every technical reference maps to real code (see pre-pass table). Reuse-over-rebuild decision (Phase 1 derives per-stage from the existing task.73 `stageEvents`, no second counter) is sound and explicitly retires the resume double-count risk.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Six phases, each with explicit files, concrete change checkboxes, and a risk level. Phase boundaries are clean (capture-reuse → central writer → shared funnel + entrypoints → in-repo enrichment → durable report → dev-record block). The high-risk phase (3, missing-entrypoint / double-count) has a matching mitigation (single funnel + idempotent-by-runId + assertion spec + grep audit). The two non-obvious design decisions are called out inline: `eval-matrix` deliberately NOT wired (covered transitively), and the Phase-6 guard uses a **distinct** `writeDevRecordTokens`/`isBaselineComparedDoc` signal (not `writeCentralLedger`, whose axis inverts for dogfood vs external runs).

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (1 Important)

- ⚠️ **Important — status field mismatch**: frontmatter `status: planned` but body `**Status:** Ready for Development`. Resolution: promote the frontmatter to `Ready for Development` (Step 9 of this pipeline review). No content change needed elsewhere — the body, both prior review banners, and issue #440 all already treat the task as review-complete.

Testing strategy covers the null-gap regression explicitly (inject mid-run failure → assert `partial: true` row) and the double-append case (idempotent-by-runId). Success criteria are all measurable checkboxes.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risks are well-calibrated: HIGH (missing entrypoint/double-count) with a concrete funnel+idempotency mitigation; MEDIUM (external-repo central write) resolved by an explicit `writeCentralLedger` flag rather than a brittle `git rev-parse` basename sniff; LOW (JSONL growth, non-deterministic Phase-6 numbers) with sensible deferral/guarding. Rollback is genuinely low-cost — the core artifacts are net-new and additive, and the funnel calls are `finally`/no-throw. 💡 **Optional**: the plan could name the exact env var for the "feature-flag/no-op `recordLiveRunTokens`" partial-rollback path, but this is a nicety, not a gap.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. Align frontmatter `status:` with the body → `Ready for Development` (applied via Step 9 promotion).

### Consider (Optional) — 1
1. Name the env guard for the partial-rollback no-op of `recordLiveRunTokens`.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 8/10 (status field mismatch)
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues, all code claims verified, no duplicate work.

**Justification:** A rigorously-specified, additive observability task whose design was already hardened by two prior reviews; the single Important finding is a one-line status-field alignment handled by the promotion step.

---

## Next Steps

Task is ready for implementation. Proceed with `/develop` phase by phase (1→6), checking off Progress Tracking as each phase lands, running the null-gap regression integration test, and verifying the Success Criteria before the QA gate.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline, Step 2)
- **Review Date:** 2026-07-14
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.113.universal-token-consumption-ledger/task.113.universal-token-consumption-ledger.md
- **Pre-pass agents:** architecture-alignment (aligned), codebase-scan (not-started)
- **Prior reviews:** review.1 (4 Important, implemented), review.2 (2 Important, implemented)
