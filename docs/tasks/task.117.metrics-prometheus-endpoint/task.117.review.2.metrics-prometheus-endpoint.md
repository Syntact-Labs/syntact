# Task Review Report: Task 117 — Wire a GET /metrics Prometheus endpoint

**Reviewed:** 2026-07-16
**Review Depth:** Standard (pipeline-invoked, validate-and-promote)
**Task Status:** Planned → In Progress (promoted; see §Status note)
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Second review pass, invoked by the `develop-task` pipeline to validate and promote the task before implementation. Review.1 (2026-07-16, 9/10) already applied all recommendations; this pass independently re-verified the task's load-bearing technical claims against the live codebase via a read-only Explore subagent. **All 8 claims CONFIRMED** — the task is accurate, not yet implemented, and ready to develop.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡
**User Clarifications:** 0 (pipeline mode — autonomous)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Codebase Verification (pre-pass)

A read-only Explore agent verified each load-bearing claim. Result: `implementation_status: not-implemented`; all confirmed:

| # | Claim | Verdict | Evidence |
|---|-------|---------|----------|
| 1 | `state.startedAt` declared but never written via `setState` | CONFIRMED | `pipeline-state.ts:268` declares it; all non-test `startedAt:` writes are `ensureReportForStory` args, never state writes; only reads at `develop-loop-body-step.ts:306` / `qa-loop-body-step.ts:717` |
| 2 | Factory wires a single `onFinish`/`onError` pair for every terminal | CONFIRMED | `create-develop-pipeline.ts:114-123` composed pair, passed `:151`; `workflowIdFor` `:103-104` |
| 3 | `createCleanupHooks`/`createReportFinalisationHooks` `{onFinish,onError}` shape + requestContext token read | CONFIRMED | `cleanup.ts:141`, `:185`, token read `:203-205` |
| 4 | `registerApiRoute` from `@mastra/core/server`; `ServerConfig.apiRoutes`; `requiresAuth` defaults true | CONFIRMED | `dist/server/index.d.ts:51`/`:38-39`, `types.d.ts:196` |
| 5 | `src/mastra/index.ts` has no `server:` key / no metrics registry | CONFIRMED | `index.ts:49` constructor, no server key |
| 6 | `parse-repo-url-step` seeds `runBudget` at `:56` (the `startedAt` site) | CONFIRMED | `parse-repo-url-step.ts:44-58` |
| 7 | None of the 3 new files exist yet | CONFIRMED | `run-metrics.ts`, `metrics-hooks.ts`, `metrics-route.ts` absent; `src/mastra/server/` dir absent |
| 8 | `elapsedSinceStart` (NaN on absent), `classifyRunOutcome`, `NON_ACCEPT_TERMINAL_REASONS` exist | CONFIRMED | `usage-accounting.ts:216`, `run-outcome.ts:91`/`:26` |

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Overview, Motivation (Problems/Benefits), Technical Background (Current/Target + Mermaid), Scope (In/Out), Breaking Changes, Implementation Plan (5 phases), Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References, Notes. Frontmatter OKF-conformant: `type: task` ✅, `description` ✅, `tags` list ✅, `github_issue: 447` ✅. Filename `task.117.metrics-prometheus-endpoint.md` uses correct DOT separators. Body carries `**GitHub Issue**: [#447](…)` cross-reference. No placeholders/TBDs.

---

## 2. Technical Accuracy

**Status:** ACCURATE — Hallucinations Detected: 0

Every technical claim traces to verified code (see pre-pass table). The Mastra route API is cited from `.d.ts` files, not assumed. Zero-dependency posture (hand-written exposition, no `prom-client`) is a deliberate design choice that dissolves §6's coupling objection. The §2 exponent-notation and `requiresAuth: false` clarifications pre-empt likely reviewer "fixes".

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Five phases, each with Risk Level, explicit Files (with exact paths), checkboxed Changes, and Dependencies. Phase ordering is sound (Phase 1 pure registry → Phase 2 startedAt → Phase 3 hook depends on 1+2 → Phase 4 route depends on 1 → Phase 5 docs depends on 1-4). `estimated_effort_hours: 16` present. The nullable-histogram-input contract (Phase 1) and its Phase 3 origin points are explicitly paired.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview ↔ Files Summary (13 files) ↔ per-phase file lists align exactly. Testing Strategy covers unit, harness (with the `@mastra/core` strip-types rationale), contract (literal metric-name assertions), manual (live `curl` path capture), and regression. All 21 success criteria are measurable. The `null`-vs-`0` skip semantics are consistently stated across Phase 1, Phase 3, testing, and success criteria.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Seven risks (1 High: process-locality; 4 Medium: `PIPELINE_MAX_DURATION_MS` revival, resumed-run duration, mounted-path, `server:` perturbation; 2 Low), each with Probability/Impact/Mitigation/Rollback. Rollback plan tiers immediate (<1h, unset env var / revert additive merge) / partial / forward-fix appropriately. The §5.1 dormant→live behavioural change is surfaced prominently, not buried.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 0
None.

### Consider (Optional) — 1
1. Phase 4 mounts the route and §5/§6 note the path must be verified live (`mastra dev` → `curl`) before the docs record it. This is already correctly captured as a task action (§Manual Verification + Risk 4) — no document change needed; flagged only so the implementer treats the observed path, not `/metrics`, as authoritative for §6.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10 (all claims independently verified)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical/important issues, all load-bearing claims verified against live code.

**Justification:** The task is precise, accurate, and self-consistent; the one optional item is already a planned in-task verification step, not a document defect.

---

## Status Note

Per the develop-task pipeline, the task is promoted for development. The frontmatter `status:` field is set to **`in progress`** (not the literal "Ready for Development") because syntact's `registry-sync` accepts only `planned | in progress | accepted | cancelled | deferred` — "Ready for Development" would fail `sync-registry --check`. `in progress` is registry-valid, matches the board state set in Step 1, and the pipeline's Step 2 post-review table treats "In Progress" as *proceed*.

---

## Review Metadata

- **Reviewer:** develop-task pipeline (review-task, Step 2)
- **Review Date:** 2026-07-16
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.117.metrics-prometheus-endpoint/task.117.metrics-prometheus-endpoint.md`
- **Codebase verification:** 1 read-only Explore subagent, 8/8 claims CONFIRMED
- **Prior review:** `task.117.review.1.metrics-prometheus-endpoint.md` (9/10, recommendations implemented)
