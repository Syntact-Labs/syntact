# Story Review Report: Story 11.2 — suspend() / run.resume() round-trip

**Reviewed:** 2026-06-10
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

This is a high-quality, "mechanics-first" verification story whose technical content is exceptionally well-grounded: every substantive `[Source: ...]` citation was verified against the actual codebase and `@mastra/core 1.38.0` typings, and all check out. Epic alignment is exact (FR12→AC1, FR12a→AC2, NFR3→AC3, IV1–IV4 all traced), and the build correctly carries forward Story 11.1's verification-only outcome. The only findings are cosmetic citation-precision items.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 0 questions asked (no blocking ambiguities found)
**Implementation Readiness:** 9.4/10
**Recommendation:** READY TO IMPLEMENT

> **Implementation Status**: ✅ Optional citation fixes O1 + O2 applied — 2026-06-10. O3 (AC2 wording) and O4 (effort estimate) left for author discretion.

---

## User Decisions & Clarifications

No clarifying questions were required. Analysis surfaced zero Critical or Important issues that depended on a user decision; the story is internally consistent, scoped correctly against its epic, and honest about its single load-bearing unknown (which it correctly frames as Task 1's empirical investigation, not a gap). Split analysis: not applicable (6 tasks, single concern). Wireframe analysis: not applicable (headless backend workflow story).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a / I want / So that), Acceptance Criteria (numbered), Tasks/Subtasks (checkboxes with AC refs), Dev Notes, Testing, Manual Testing Steps, Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports.

- **File naming:** `story.11.2.suspend-resume-round-trip.md` — correct DOTS-as-separators convention. ✓
- **Tracker linkage:** `github_issue: 115` present; body cross-reference `[#115](.../issues/115)` matches frontmatter; parent epic `[#47]` present. Verified live: issue #115 is OPEN with title `[Story 11.2] suspend() / run.resume() round-trip`; epic #47 OPEN. URL consistency: PASS. ✓
- Placeholders in Dev Agent Record / QA sections (`_To be populated…_`) are expected for a Draft and are not flagged.

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

Verified against `epic.11.resume-durability-and-observability.md` and Story 11.1.

- **FR12 → AC1** ("resumes from the correct stage with state intact"): matches epic enhancement details and story-flow text. ✓
- **FR12a → AC2** ("cold-process resume reconstructs `workingDir` from `origin` first"): matches epic ("a cold resume rebuilds `workingDir` from `origin` first (Story 11.2)") and the flowchart dependency `E6 -.re-materialize first.-> S112`. ✓
- **NFR3 → AC3** ("warm resume continues in <2s"): matches epic Performance/Compatibility sections. ✓
- **IV1–IV4:** exact match to the epic's Story 11.2 Integration Verification line (kill-and-resume in fresh process; warm <2s; existing workflows unaffected; `tsc --noEmit` clean). ✓
- **Scope boundary correct:** the epic confirms the real suspend sites (resume-detector HALT, Epic 13 `on-halt` gate) belong to Story 11.3 / Epic 13, and that `resumeDetectorAgent` is "not yet wired into any step." Story 11.2's use of a verification-scoped `suspend()` trigger (Task 3) and its explicit "do NOT bake a permanent mid-develop suspend into the spine" instruction match the epic's intent exactly. ✓
- **Constraints:** CR2/NFR6 (no schema migration) and additive-only are both present in the epic and correctly echoed in the story's Technical Constraints. ✓

### Issues
None.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every cited claim was verified against installed sources. Highlights:

- `@mastra/core@1.38.0` / `@mastra/libsql@1.11.1` — confirmed in both `package.json` and installed `node_modules/*/package.json`; tech-stack.md:26-27 cited correctly. ✓
- `createRun({ runId? }): Promise<Run>` async — `workflow.d.ts:254-260`, exact match. ✓
- `run.resume({ resumeData?, step?, label?, requestContext? }): Promise<WorkflowResult>` — confirmed; **critically, `requestContext?` IS an accepted parameter** (line 564), which is the entire seam the story's mechanism A relies on. ✓
- `resumeAsync(...): Promise<{ runId }>` fire-and-forget — confirmed, with docstring confirming semantics. ✓
- Step `suspend()` / `resumeData` / `resume` / `suspendSchema` / `resumeSchema` — all present on `step.d.ts` ExecuteFunctionParams and Step config. ✓
- `rematerializeGateStep` is workflow step 1; reuses `isWorkingTreeReady`, `reMaterialize`, `createRunSandbox`, `resolveGitAuth`/`resolveSecret`, `cloneRepo`; credential set on `requestContext` only (NFR8, line 88). ✓
- `state.ts` durability fields (`workingDir`, `provisioned`, `storyBranch`, `currentStage`, `developIterCount`, `reportPath`, `qaCycleCount`) all exist at the cited lines; schema is `developStoryStateSchema`. ✓
- `classifyCleanup('suspended') → 'preserve'` confirmed in `cleanup.ts` and `cleanup.spec.ts` (row `['suspended', undefined, 'preserve']`). ✓
- LibSQL store wired as `default` in `src/mastra/index.ts:57-68`; ADR 0001 confirms resume-is-first-class / no legacy lock machinery at lines 41-92. ✓
- `resume-run.ts` does **not** currently exist — the story correctly proposes creating it. ✓

### Issues

#### Optional

- **O1 — Citation line-range drift (cosmetic):** Dev Notes cite `resumeAsync` as `workflow.d.ts:590-612` (actual signature 590-609) and `resume` as `557-575` (actual signature ends 574; 575 begins the next docstring). Both capture the correct content; ranges are generous by ≤3 lines.
- **O2 — Internal citation inconsistency:** Task 1 (line 58) cites the gate JSDoc as `rematerialize-gate-step.ts:25-39`, while Dev Notes (line 114) and the actual file place it at `25-43`. Align Task 1 to `25-43`.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- **AC → Task mapping:** AC1 → Tasks 1,2,3,4,6; AC2 → Tasks 1,2,4,6; AC3 → Tasks 5,6. IV1 → Task 4; IV2 → Task 5; IV3/IV4 → Task 6. No orphaned ACs. ✓
- **Dev Notes:** comprehensive — verified API surface, the re-materialize composition mechanic, two grounded candidate mechanisms (A/B) with a decision procedure, data models (no new model), file locations, technical constraints, rollback plan. ✓
- **Testing:** correctly scoped to the strip-types constraint (`@mastra/core`-importing files are `tsc`-verified, not `node:test`; only pure predicates get co-located `.spec.ts`), names precedent specs (`cleanup.spec.ts`, `re-materialize.spec.ts`), and centres on harness-level verification. ✓
- **Manual Testing Steps:** present and detailed, correctly noting the headless (non-UI) nature with concrete AC-by-AC verification and an Edge Cases / Key Risks list. ✓
- **Rollback Plan:** present and accurate (revert PR; no down-migration). ✓

### Issues

#### Optional

- **O4 — Effort estimate sanity (observe only):** `estimated_effort_hours: 8` for a mechanics-first spike that includes an empirical Task-1 re-entry investigation plus cold-process (kill → `rm -rf` tree → fresh-process) and warm harness verification sits at the lower-plausible end but within rubric tolerance. Non-blocking; no change required unless the Task-1 investigation proves deeper than expected.

The deliberately-deferred "load-bearing unknown" (Task 1: does `run.resume()` re-enter at the suspended step or replay the gate?) is **not** a gap — it is the correct framing for a verification/spike story, and the story supplies both candidate mechanisms grounded in real typings plus a way to decide empirically.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (one minor nuance)

- Path conventions are used correctly and consistently: workspace primitives live in `src/mastra/workspace/develop-story/{re-materialize,sandbox,provision}.ts`; the gate step lives in `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts`. The File Locations section distinguishes these correctly.
- The plan file (`story.11.2.plan...md`) is fully consistent with the story and flags the same load-bearing unknown.

### Issues

#### Optional

- **O3 — AC2 "gate" vs primitive-reuse nuance:** AC2 states the cold resume "composes with the Epic 6 (global) re-materialize gate (Story 6.5)." Under the story's *expected* resolution (mechanism A), the re-materialization actually runs **caller-side in the new entrypoint by reusing the gate's primitives** (`reMaterialize`, `cloneRepo`, `createRunSandbox`, …), because the gate-as-step-1 will not auto-fire when `resume()` re-enters mid-pipeline. The story's Dev Notes already resolve this ("Either way the operator-visible contract is identical … re-materialize first, then continue from the correct stage"), so AC2 is defensible — but a QA reader could misread "gate" as "the gate *step* executes on resume." Consider tightening AC2 to "…composes with the Epic 6 re-materialize **gate / its primitives**…" once Task 1 settles A vs B.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 9/10 (AC2 nuance per O3)
- Tasks/Subtasks: 10/10
- Dev Notes: 10/10
- Testing Guidance: 10/10

**Overall Clarity:** 9.6/10

The story is unusually clear and honest. It distinguishes what is *verified* (API surface, primitives) from what must be *settled* (re-entry mechanics), names the exact files and lines to reuse, and explicitly fences off out-of-scope work (the real suspend sites). The embedded sequence diagram (with a YAML assumptions header) accurately encodes mechanism A (`Op → Gate` re-materialize *before* `run.resume()`), introduces no architectural violations, and notes how the interaction collapses under mechanism B — a Mermaid **PASS**.

**Split assessment:** Not needed. 6 cohesive tasks, single concern (resume re-entry + re-materialize composition + round-trip proof). No split indicators.

### Issues
None beyond O3.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Story 11.1 (Snapshot persistence) is **accepted** (QA PASS + DoD; commit `8e76aa9`) and concluded **verification-only — no code change** (the installed `@mastra/core 1.38.0` default `shouldPersistSnapshot = () => true` already persists on `suspend()`). Story 11.2 correctly:

- consumes the persisted snapshot rather than changing persistence;
- preserves the NFR8 boundary (credential re-resolved into `requestContext`, never `state`);
- merges (never replaces) the `{ onFinish, onError }` cleanup hooks bag;
- includes the "first consumer" insight — if 11.1's verification-only conclusion has any gap, surface it back to 11.1's `shouldPersistSnapshot` decision rather than papering over it here.

### Issues
None.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0 issues
None.

### Should Fix (Important) — 0 issues
None.

### Consider (Optional) — 4 items

1. **O1** — Tighten the `resumeAsync` (`590-612` → `590-609`) and `resume` (`557-575` → `557-574`) line-range citations in Dev Notes (cosmetic).
2. **O2** — Align Task 1's gate-JSDoc citation `25-39` → `25-43` to match Dev Notes and the actual file.
3. **O3** — Optionally soften AC2's "re-materialize gate" to "gate / its primitives" once Task 1 settles mechanism A vs B (clarity for QA readers).
4. **O4** — Observe the 8h estimate; revisit only if the Task-1 re-entry investigation proves deeper than expected.

---

## Implementation Readiness Assessment

**Score:** 9.4/10

**Scoring Breakdown:**

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 10/10 | All sections, correct naming, linkage verified live. |
| Epic Alignment | 10/10 | FR12/FR12a/NFR3 and IV1–IV4 traced and quoted. |
| Technical Accuracy | 9/10 | All substantive claims PASS; minor citation-range drift. |
| Completeness | 9/10 | Full AC→task mapping; deferred Task-1 unknown is by design. |
| Consistency | 9/10 | One JSDoc-citation inconsistency; AC2 "gate" nuance. |
| Quality & Clarity | 10/10 | Exceptionally clear and honest about unknowns. |
| Previous Story Continuity | 10/10 | Correctly builds on 11.1's accepted verification-only outcome. |

**Floor gate:** Not triggered (Technical Accuracy 9 ≥ 6 and Completeness 9 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Zero Critical or Important issues; all technical claims verified against source; epic alignment exact. The only findings are cosmetic citation polish.

---

## Next Steps

Story is ready for implementation. The developer should:

1. Treat **Task 1** as the first and load-bearing action — empirically confirm whether `run.resume()` re-enters at the suspended step (expected → mechanism A) or replays the gate (mechanism B) using a 2–3 step throwaway workflow, and record the verdict in the Dev Agent Record before writing the entrypoint.
2. Confirm the `RequestContext` construction/import path against the lockfile (the plan file flags this as TBD) before relying on the illustrative entrypoint shape.
3. Apply the optional citation fixes (O1, O2) at the author's discretion — they do not block development.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-10
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/stories/story.11.2.suspend-resume-round-trip/story.11.2.suspend-resume-round-trip.md
- **Parent Epic:** docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/epic.11.resume-durability-and-observability.md
- **Architecture Docs Consulted:** node_modules/@mastra/core typings (workflow.d.ts, step.d.ts), tech-stack.md, coding-standards.md, source-tree.md, adr.0001.pipeline-lifecycle-and-side-effect-ownership.md, state.ts, develop-story-workflow.ts, rematerialize-gate-step.ts, re-materialize.ts/.spec.ts, cleanup.ts/.spec.ts, src/mastra/index.ts
- **Verification method:** 3 parallel Explore subagents (Mastra API, develop-story source, epic/11.1 alignment) + live `gh issue` checks
