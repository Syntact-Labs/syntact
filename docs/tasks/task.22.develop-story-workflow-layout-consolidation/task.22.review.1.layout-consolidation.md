# Task Review Report: Task 22 — Consolidate develop-story under pipelines/ + neutralise the shared pipeline/ layer

**Reviewed:** 2026-06-20
**Review Depth:** Standard (with thorough codebase verification)
**Task Status:** planned → Ready for Development
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-06-20

---

## Executive Summary

Task 22 is a well-structured, behaviour-preserving refactoring task (file move + import sweep) whose every structural claim was **verified against the live codebase** — the "current state" tree, the develop-task reference layout, the shared factory, the registration entrypoint, and the untouched-durable-base guardrail all check out. The review surfaced no inaccuracies or hallucinations; the findings were two specification gaps (a missing co-located spec; an under-enumerated blast radius) and one internal inconsistency (a success criterion that the move cannot literally satisfy). All were fixed.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all fixed)
**Optional Improvements:** 1 💡 (fixed)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 (Technical/Consistency): The "work-item-neutral generic layer" success criterion vs. generic-layer test files that import develop-story state

- **User Decision:** **Scope the criterion to production code.** Generic-layer harnesses/specs may import a concrete pipeline's state as a test fixture; the move only rewires their import paths.
- **Impact:** Success criterion reworded (§9). Avoids ballooning scope into relocating shared gate harnesses.

### Q2 (Tracker): No GitHub issue linkage

- **User Decision:** **Sync to GitHub.** Created issue [#220](https://github.com/Gamaroff/syntact/issues/220), added to project board, wrote `github_issue: 220` to frontmatter + body cross-reference link.
- **Impact:** Closes the tracker-linkage gap. (Sibling task.21 chose *not* to create one because it was being closed as already-done; task.22 is not-started real work, so linkage is warranted.)

---

## Pre-pass Verification (2 parallel Explore agents + targeted greps)

**Agent B — architecture alignment: `aligned`.** Every claim confirmed:

| Claim | Verdict | Evidence |
|---|---|---|
| `pipelines/develop-story/` holds descriptor/assembly (4 files) | ✅ confirmed | workflow + spec + story-descriptor + story-agent-fragments present |
| `workflows/develop-story/` holds state + `steps/resolve-story-step.ts` + 5 harnesses | ✅ confirmed | all present |
| `pipeline/steps/resolve-story.ts` exists | ✅ confirmed | **also `resolve-story.spec.ts`** (see Finding 1) |
| `pipeline/state/input-schema.ts` carries story default | ✅ confirmed | `developStoryInputSchema` — `storyRef`, `baseBranch: 'develop'`, `approvalGates`, … |
| `pipeline/state/work-item-extension.ts` is the durable base | ✅ confirmed | 161 lines; only real import is `agents/develop-story/qa-gate-output.ts` |
| `pipelines/develop-task/` is the consolidated single-dir reference | ✅ confirmed | workflow, resolve-task-step, resolve-task, state, input-schema + agents/, all in one dir |
| No `workflows/develop-task/` exists | ✅ confirmed | fully consolidated |
| Shared factory `createDevelopPipeline` wires both | ✅ confirmed | `pipeline/factory/create-develop-pipeline.ts` |
| Registration | ✅ confirmed | `src/mastra/index.ts:27-28,71` imports both workflows from `pipelines/*` |

**Agent C — implementation status: `not-started`.** None of the three moves has been done; no commit references task.22. The task describes real, pending work (no scope-down needed).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background current/target, Scope in/out, Breaking Changes, Implementation Plan with phased risk, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback, Progress Tracking, Change Log). Filename follows `task.{n}.{descriptive-name}.md`. No `[TBD]`/`[TODO]` placeholders. `estimated_effort_hours: 5` present and consistent with a ~7-importer structural move at medium risk.

**Important — tracker linkage (FIXED):** frontmatter had no `github_issue`. Per Q2, created and linked **#220**; wrote frontmatter field + `**GitHub Issue**` body link.

---

## 2. Technical Accuracy

**Status:** ACCURATE — **0 hallucinations.**

Unusually clean for a path-heavy task: all file paths, the symbol name (`developStoryInputSchema`), the shared deps (`tools/develop-story/story-status.ts`), the factory name, and the byte-equivalence guardrail were verified to exist exactly as described. One nuance worth recording for the implementer:

> The grep string `workflows/develop-story` matches **comments** in several generic production files (`create-develop-pipeline.ts`, `work-item-extension.ts`, `tracker/resolve-tracker.ts`, `workspace/cleanup.ts`). These are **not importers of the moving files** — their real imports point at `agents/develop-story/` or `tools/develop-story/` (out-of-scope subtrees) or are pure documentation. The "untouched durable base" guardrail therefore genuinely holds: `work-item-extension.ts` needs no edit. The Files Summary now states this explicitly so a literal grep-and-rewrite pass doesn't churn comments or panic about the guardrail.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

Four well-scoped phases with risk levels, explicit files, and dependency-aware ordering (map → consolidate → neutralise → sweep). Rollback is phase-partitioned. Two gaps fixed:

**Important — co-located spec omitted from the move (Finding 1, FIXED):** `pipeline/steps/resolve-story.spec.ts` exists but the plan moved only `resolve-story.ts`. Per `test-co-location-enforcer`, specs travel with their source. Phase 3 and Files Summary §2 now move both and fix the spec's relative import.

**Important — blast radius under-enumerated (Finding 2, FIXED):** Files Summary §4 said only "specs, harness runners". The actual generic-layer importers of develop-story state are now listed: `pipeline/gates/approval-gate-step.harness.ts`, `pipeline/gates/approval-transport.harness.ts`, `pipeline/gates/on-halt-gate-step.harness.ts`, `pipeline/workspace/resume-run.harness.ts`, `pipeline/state/pipeline-state.spec.ts` (+ candidates to confirm in Phase 1). Phase 1's "exhaustive git grep" would catch these procedurally, but enumerating them de-risks the sweep.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fix)

**Important — internal inconsistency in a success criterion (Finding 3, FIXED):** §9 asserted "the generic `pipeline/` layer is work-item-neutral", but the move leaves generic-layer **test files** importing develop-story state (now from `pipelines/develop-story/state`). The criterion as written could never pass. Per Q1, reworded to scope neutrality to **production code**, explicitly permitting test fixtures to import a concrete pipeline's state.

**Optional — partial-neutrality disclosure (Finding 4, FIXED):** Added an Out-of-Scope bullet noting the pre-existing generic→`agents/develop-story` and generic→`tools/develop-story` couplings (`work-item-extension.ts`, `cleanup.ts`) so future readers don't mistake this task for achieving *total* neutrality.

Testing Strategy is appropriate (typecheck/lint, co-located specs, the 5 harnesses via `npm run harness`, grep gate, develop-task regression as the byte-equivalence proof).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risks are correctly sized: missed-importer→broken-build (Medium, mitigated by exhaustive grep + typecheck hard gate + grep-clean criterion) and accidental behaviour change relocating the input default (Low–Medium, mitigated by verbatim relocation + dual-suite gating). Rollback is realistic for a pure structural change (revert the move commit; Phase 3 independently revertable). No data migration. Nothing to add.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 3 (all applied)
1. ✅ Move co-located `resolve-story.spec.ts` with `resolve-story.ts` (Phase 3, Files §2).
2. ✅ Enumerate generic-layer test importers in Files §4; flag comment-only matches as no-ops.
3. ✅ Scope the "work-item-neutral" success criterion to production code (§9). + tracker issue #220.

### Consider (Optional) — 1 (applied)
1. ✅ Disclose the out-of-scope `agents/`/`tools/develop-story` residual coupling (§4).

---

## Implementation Readiness Assessment

**Score:** 9/10

| Dimension | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 10/10 |
| Implementation Clarity | 9/10 |
| Consistency | 9/10 |
| Risk Management | 9/10 |

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues, all important fixes applied, all structural claims verified against the live codebase.

**Justification:** The task was already accurate and well-planned; the review tightened two spec gaps and one self-contradicting criterion, and verified there are no hidden importers that would break the "untouched durable base" guarantee.

---

## Next Steps

1. Run `/develop-task` on this document (or implement Phases 1–4 directly). The blast radius is enumerated and the success criteria are now satisfiable.
2. Phase 1's exhaustive grep should confirm the candidate specs (`approval-gates.spec.ts`, `pre-finalise-payload.spec.ts`, `detect-lite-mode.spec.ts`) that resolve the moved symbols.
3. After this lands, task.23 (resolve dedup) operates on the consolidated, symmetric files.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-20
- **Review Depth:** Standard + thorough codebase verification (2 Explore agents + targeted greps)
- **Task File:** `docs/tasks/task.22.develop-story-workflow-layout-consolidation/task.22.develop-story-workflow-layout-consolidation.md`
- **Branch:** `feature/task.22.develop-story-workflow-layout-consolidation` (base: `develop`)
- **Tracker:** GitHub issue [#220](https://github.com/Gamaroff/syntact/issues/220)
