# Task Review Report: Task 105 — In-run cost/rate controls & observability metric contract (Re-review)

**Reviewed:** 2026-07-13
**Review Depth:** Standard (develop-task pipeline Step 2, with 2 parallel pre-pass Explore agents)
**Task Status:** Planned
**Overall Assessment:** EXCELLENT
**Prior review:** `task.105.review.1.in-run-cost-controls-metric-contract.md` (2026-07-11, GOOD post-revision, READY TO IMPLEMENT) — this re-review confirms that verdict and adds live code-anchor verification.

---

## Executive Summary

Task 105 is a well-scoped, implementation-ready technical task delivering roadmap Track A items A9 (in-run cost cap) + A10 (observability metric contract). This pipeline re-review dispatched two read-only pre-pass agents that verified **every** technical anchor the task cites (`usage-accounting.ts`, `run-outcome.ts`, `pipeline-state.ts`, the loop-body checkpoints, `stage-events.ts`, `index.ts`) against the real code — symbols, paths, and mechanism all match. The critical `infra-error` non-interactive preserve-return characterization (the shape the budget kill must mirror, and the exact hazard review.1 corrected) is confirmed accurate. The only drift is line-number staleness in a few large step files, which the task itself explicitly hedges ("re-verify at implementation"). All five deliverables are confirmed unimplemented; the `docs/deployment/` scaffolding exists with a reserved (unlinked) index row for the contract doc.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 6 💡 (all line-number staleness in cited anchors)

**User Clarifications:** 0 (autonomous pipeline run — no blocking ambiguities surfaced)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Pre-pass Findings

### Pre-pass B — Architecture alignment: `aligned`

All cited symbols and paths exist and match the task's description:
- `usage-accounting.ts`: `RunTokenUsage` (L18), `readRunTokenUsage` (L105), `recordRunTokenUsage`, `formatRunTokenUsage`/`formatRunTokenCost`, `RUN_TOKEN_USAGE_KEY = 'pipelineTokenUsage'` (L52) — **exact**.
- `run-outcome.ts`: `NON_ACCEPT_TERMINAL_REASONS` (L26), `INFRA_ERROR_TERMINAL_REASON = 'infra-error'` (L43), `classifyRunOutcome` (L77) branching infra-error first (L89) — **exact**.
- `pipeline-state.ts`: `terminalReason` enum includes `'infra-error'` (L78) with the run-outcome sync contract documented; `startedAt` ISO field (L261) — **exact**.
- `stage-events.ts`: `stageEventSchema.tokensTotal` — **exact**. Loop caps `MAX_ITER=5` / `MAX_QA_CYCLES=5` — **exact**.
- **Critical characterization confirmed:** `infra-error` is a non-interactive preserve-RETURN (via `withStepInfraBoundary`, qa-loop-body-step.ts L585-596), distinct from the interactive `onHaltAt → suspendOnHalt` loop-cap path. This is exactly the shape the budget kill must mirror — the task describes it accurately, including the NB warning not to mirror the loop-cap suspend path.

### Pre-pass C — Implementation status: `not-implemented`

All five deliverables are absent from production code (as expected for a to-build task):
1. `isRunOverBudget` predicate — absent (only the eval/harness-only `diffRunReport`/`BudgetCeilings` shape precedent exists in `src/mastra/evals/run-report-diff.ts`).
2. `PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS` — absent (only the harness-only `E2E_LIVE_MAX_*` precedent in `run-e2e-live.ts`).
3. `budget-exceeded` terminal reason — absent (enum currently: `completed, deny, abort, halt, non-acceptance, concerns-unfixable, infra-error`; adding it requires editing `pipeline-state.ts` + `run-outcome.ts` + the sync spec).
4. `docs/deployment/observability-metrics-contract.md` — absent; `docs/deployment/` exists with `index.md`, `deployment-contract.md`, `model-provider-contract.md`, `storage-state-contract.md`. `index.md` already reserves a row for this doc as **plain text (not a link)** — the task should create the file and convert that row to a real link.
5. `/metrics` route / Prometheus exposition — absent anywhere in src/scripts.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan across 3 phases, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References). Frontmatter conforms to OKF: `type: task`, `description`, `status: planned`, `github_issue: 402`. Filename follows `task.{id}.{name}.md` dot convention. No unfilled placeholders. 14-item Success Criteria table present.

---

## 2. Technical Accuracy

**Status:** ACCURATE — 0 hallucinations detected

No invented libraries, no wrong paths, no renamed/nonexistent symbols, no described seam that doesn't exist. The task reuses existing plumbing (`readRunTokenUsage`, `state.tokenUsage`, `state.startedAt`, `stageEvents.tokensTotal`) rather than inventing new accounting, matching the codebase.

### Optional (line-number staleness — non-blocking)

The task hedges all line refs with "verified at time of writing; re-verify at implementation". The develop phase re-verifies anchors, so these are informational only:
- `finalise-step.ts:342` cited as a `state.tokenUsage` stamp — actual stamps at L233/L389/L454 (L342 is a comment).
- `commit-step.ts:248` cited as a stamp — actual stamps at L140/L295.
- `qa-loop-body-step.ts:1817` cited as a stamp — actual stamp at L1838.
- `index.ts:111-121` for the Observability block — actual span ~L100-110; `PinoLogger` at L92 not L103.
- `develop-loop-body-step.ts` MAX_ITER checkpoint — guard at L235.
- `qa-loop-body-step.ts` MAX_QA_CYCLES checkpoint — cycle guard at L672, `suspendOnHalt` at L517.

**Recommendation:** none required. Left as-is; the develop step re-verifies. Not auto-applied (Optional severity).

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Three phases with explicit files and checkbox changes, each risk-rated (Medium/Low/Low). Files Summary enumerates 7 core files + 2 test files + 2 doc updates. Dependencies are clear (Phase 1 predicate → checkpoint wiring → terminal; Phase 2/3 doc + exporter). A co-located plan file (`task.105.plan.in-run-cost-controls-metric-contract.md`) provides the detailed guide. Changes are specific (e.g. "Add a pure `isRunOverBudget` predicate ... mirroring the `qa-loop-check.ts` predicate style").

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Files Summary, Testing Strategy, and Success Criteria all align. Testing Strategy covers the predicate truth table (under/at/over/unset/empty), ceiling resolution (env override / absent / malformed), terminal classification (INCONCLUSIVE, not accepted, not non-accept), harness suspend/resume round-trip, and regression-detector neutrality — mirroring task.96's proven assertions. Out-of-scope is explicit (no MAX_ITER/MAX_QA_CYCLES change, no intra-call wedge bounding, no baked ceiling number, no dashboards/alert YAML). No internal contradictions.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Two Medium risks (too-low deployer ceiling kills healthy runs; check fires on wrong path/resume) each with probability×impact, mitigation, and rollback. Three Low risks. Rollback plan has immediate (unset env — no code deploy), partial (keep Phase 1, revert Phase 2/3), and forward-fix tiers with clear triggers. The ship-uncapped-by-default stance means the default path is provably behaviour-preserving, which substantially de-risks the change.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 0
_None._

### Consider (Optional) — 6
1. During develop, correct the six stale line references (§2) — the task already flags these as re-verify-at-implementation.
2. When authoring `observability-metrics-contract.md`, convert the plain-text row in `docs/deployment/index.md` to a real markdown link (pre-pass C).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Technical Accuracy: 9/10 (perfect symbols/paths; −1 for stale line refs)
- Implementation Clarity: 9/10
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical/important issues, all anchors verified.

**Justification:** The task accurately maps to real code, reuses existing plumbing, models the new terminal on a proven precedent (task.96 `infra-error`), and ships inert-by-default so the default path is behaviour-preserving.

---

## Next Steps

Task is ready for implementation. Developer should:
1. Follow the 3-phase plan (predicate → checkpoint wiring → terminal; metrics contract; exporter ADR-note).
2. Re-verify the six line references (§2) against current code at implementation time.
3. Convert the `docs/deployment/index.md` contract row to a link when authoring the doc.
4. Run the truth-table + classification unit tests and the suspend/resume harness after Phase 1.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline, autonomous)
- **Review Date:** 2026-07-13
- **Review Depth:** Standard + 2 pre-pass Explore agents
- **Task File:** docs/tasks/task.105.in-run-cost-controls-metric-contract/task.105.in-run-cost-controls-metric-contract.md
- **Architecture Docs Consulted:** docs/architecture/concepts/coding-standards.md; live code anchors verified in src/mastra/pipeline/*
- **Pre-pass Agents:** B (architecture alignment → aligned), C (already-implemented → not-implemented)
