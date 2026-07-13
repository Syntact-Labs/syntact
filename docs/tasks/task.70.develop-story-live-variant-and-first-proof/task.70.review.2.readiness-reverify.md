---
type: task-review
task: task.70
review_number: 2
reviewed: 2026-07-02
review_depth: standard
github_issue: 333
---

# Task Review Report: Task 70 — develop-story live variant + first live-accept proof (re-verify)

**Reviewed:** 2026-07-02
**Review Depth:** Standard (re-verification of review.1 fixes)
**Task Status:** Planned → Ready for Development (promoted this pass)
**Overall Assessment:** GOOD — READY TO IMPLEMENT

> **Context:** This is the second review pass, run automatically by the `develop-task` pipeline (Step 2)
> because the task was still `Planned`. `review.1.live-runner-drift-and-pr-target-field.md` found 0 Critical
> / 4 Important technical-accuracy drifts and applied all fixes; this pass re-verifies those fixes against
> the live codebase and confirms no already-built deliverables, then promotes the task for development.

---

## Executive Summary

The revised task.70 doc is technically accurate and implementation-ready. Two parallel Explore agents
verified (a) every line-number citation and technical claim in the revised doc against the actual code, and
(b) whether any deliverable is already built. Result: the four prior review.1 drifts are all fixed
(`alignment: aligned`, `remaining_inaccuracies: none`), and none of the seven deliverables exist yet
(`implementation_status: not-implemented`) — greenfield, no duplicate-effort risk.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 2 💡 (both applied this pass)

**User Clarifications:** 0 (autonomous pipeline re-review; prior clarifications in review.1)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## 1. Verification of review.1 Fixes (Technical Accuracy)

**Status:** PASS — `alignment: aligned`, 0 remaining inaccuracies.

| review.1 finding | Fix in revised doc | Codebase re-verification |
|---|---|---|
| **I-1** §3/Phase 1 understated the runner refactor | Rewritten to describe the real refactor (no `buildInput` import, no CLI parsing, hardcoded constants/baseline) | ✅ Confirmed: `run-e2e-live.ts` has no `buildInput` import (imports :29–45) and no arg parsing; `developTaskInputSchema.parse({… taskRef …})` :217–223; `getWorkflow('developTaskWorkflow')` :229; `SCENARIO`/`WORK_ITEM_REF`/`DOGFOOD_TASK_REF` :52/:54/:58; `expectedInvariantBaseline()` :194–205 |
| **I-3** `buildInput` selects workflow | Corrected to "selects input **schema**; workflow selection is a separate `getWorkflow` branch in `main()`" | ✅ Confirmed: `refKey` branch `pipeline.ts:117`, schema branch `:130`; workflow selection separate at `main()` :160–162 |
| **I-1b** bare dotted story ref | Added "pass full path or bare number `1.1`" caveat | ✅ Confirmed: `dogfood-test-repo.md:338–341` — bare dotted `story.1.1.<name>` treated as directory ref, does not resolve |
| **I-1c** `epic:` frontmatter source | Reworded: each story carries its own `epic:`; parent epic doc needed for epic-branch creation | ✅ Confirmed: `dogfood-test-repo.md:50–53`; enforced by `resolve-story.ts:42` (`/^epic:\s*\S+/m`) |
| **I-2** no field to assert PR-target invariant | Phase 2 adds `prBaseBranch` stable field + schema bump + Invariant 4 | ✅ Confirmed: no PR base field in `run-report.ts:54–110` (only `prUrl` :108) today; structural mode has exactly 3 invariants (`run-report-diff.ts:169–180`), so "Invariant 4" is net-new |
| Phase 1 teardown fallback-glob | Generalised to sweep `feature/epic.{N}.*` + `feature/story.{N}.{M}.*` | ✅ Confirmed current gap: `listDogfoodFeatureBranches()` globs only `refs/heads/feature/task.1.*` (:136); `teardownDogfood` (:174–187) deletes a single branch |

---

## 2. Already-Implemented Scan

**Status:** `implementation_status: not-implemented` — all 7 deliverables absent (greenfield).

- `--kind story` CLI path — not-implemented (live runner has no argv parsing; task-only).
- `developStoryWorkflow` selection in the live runner — not-implemented (task-only imports/selection).
- `prBaseBranch` RunReport field — not-implemented (absent from both schemas).
- Story epic-branch structural invariant — not-implemented.
- Story-kind `e2e-live.yml` job — not-implemented (single task job).
- `e2e:live:story` npm script — not-implemented.
- Epic+story branch teardown — not-implemented (task.1-only sweep).

**Reusable prior art (informational, not overlap):** the gated story path in `pipeline.ts`
(`developStoryInputSchema`, kind switch, `developStoryWorkflow`) is a proven wiring template; the
zero-token file runner `run-e2e-file.ts:281` already models epic-branch derivation; `run-report.ts` was
extended additively once before (task.69 `bugReportsEmitted`), establishing the `prBaseBranch` pattern.

---

## 3. Optional Improvements Applied This Pass

1. **💡 Constant naming** — the doc referred to the version constant as `SCHEMA_VERSION`; the actual symbol
   is `RUN_REPORT_SCHEMA_VERSION` (`run-report.ts:30`, value `2`). Updated Phase 2 + Files Summary so an
   implementer greps the right name. The planned "v2 → v3" bump is accurate.
2. **💡 Resolve the Phase 2 open caveat** — review.1's I-2 note said "confirm `developStoryWorkflow` state
   exposes the PR base branch; if not, the emitting step must surface it." Verification confirms the base
   branch **is** already in workflow state (`state.baseBranch`; story-side `state.epicBranch ??
   state.baseBranch`, mirroring create-pr). Folded this into Phase 2 so `buildRunReport` can source it
   directly — no new emitting step, and the "field stays null / invariant inert" risk is retired. Also
   noted `LiveRunState.storyBranch` already exists but is unpopulated for story runs (Phase 1 must set it).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 9/10
- Technical Accuracy: 9/10 (was 6/10 in review.1; all drifts fixed and re-verified)
- Implementation Clarity: 9/10 (Phase 1 refactor now accurate; Phase 2 field-sourcing resolved)
- Consistency: 9/10
- Risk Management: 9/10

**Confidence for successful implementation:** High.

**Recommendation:** ✅ **READY TO IMPLEMENT** — status promoted to `Ready for Development`. The pipeline
proceeds to `/develop`.

---

## Review Metadata

- **Reviewer:** Claude (review-task, develop-task pipeline Step 2, autonomous)
- **Review Date:** 2026-07-02
- **Task File:** docs/tasks/task.70.develop-story-live-variant-and-first-proof/task.70.develop-story-live-variant-and-first-proof.md
- **Verification:** 2 parallel Explore agents (technical-claim re-verify + already-implemented scan)
- **Sources consulted:** `scripts/e2e/run-e2e-live.ts`, `scripts/pipeline.ts`, `scripts/e2e/run-e2e-file.ts`,
  `src/mastra/evals/run-report.ts`, `src/mastra/evals/run-report-diff.ts`, `src/mastra/pipeline/pipeline-state.ts`,
  `.github/workflows/e2e-live.yml`, `package.json`, `docs/development/dogfood-test-repo.md`, `resolve-story.ts`
