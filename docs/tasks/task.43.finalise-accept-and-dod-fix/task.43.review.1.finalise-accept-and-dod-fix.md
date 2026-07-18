# Task Review Report: Task 43 — Finalise must accept the item and emit a DoD artifact

**Reviewed:** 2026-06-26
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All critical + important recommendations implemented in the task document — 2026-06-26. (Optional items 1–4 left for the implementer.)

---

## Executive Summary

Task 43 is an accurate, well-scoped bugfix targeting a real defect confirmed in the code: the develop-task finalise stage (`finalise-step.ts`) posts a DoD *comment* to the tracker but never writes `status: accepted` to the work-item doc, never writes a `*.dod.*.md` artifact, and returns `ok: true` regardless of whether acceptance actually happened. The task's diagnosis, scope, and cross-references (task.37/39/42) all check out. Two gaps were resolved during review: tracker linkage (GitHub issue #259 created + linked) and the Phase 2 fix locus (decided: stage-side deterministic).

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all resolved/actionable)
**Optional Improvements:** 4 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after applying the Phase-2/diagnosis enrichments below)

---

## Decisions Log

```
Branch setup:
  - Started on: develop
  - Now on:     feature/task.43.finalise-accept-and-dod-fix
  - Base:       develop
  - Epic branch: N/A
  - Auto-skip:  false
```

Pre-pass:
  - Agent B (architecture alignment): `aligned` — task correctly separates agent reasoning from stage side-effects, defers tracker/commit-staging, no undocumented libraries. Aligns with ADR 0001.
  - Agent C (codebase scan): `partial` — finalise infrastructure exists; the bug is real and not already fixed.

---

## User Decisions & Clarifications

### Question Point 1: Tracker linkage

**Q1: Task 43 has no linked GitHub issue. Create and link one now?**
- **User Decision**: Sync to GitHub
- **Impact**: Created issue [#259](https://github.com/Gamaroff/syntact/issues/259), added to project board (board #2), mirrored priority (P0 / Critical), wrote `github_issue: 259` to frontmatter, added body cross-reference link.

### Question Point 2: Fix locus (architecture decision)

**Q2: Where should the status promotion (`status: accepted`) + DoD artifact write happen?**
- **User Decision**: **Stage-side (deterministic)** — move the status-write + DoD-artifact write into the finalise STEP as deterministic side-effects; gate `success` on a re-read verification.
- **Impact**: Phase 2 is now concrete. The fragile LLM-owned write (`finaliseTaskAgent` calling `storyStatusTool`/`storyEditTool`) — which is what silently failed in the task.39 run — is replaced by a stage-owned side-effect. This is ADR 0001-aligned ("stage wiring owns side-effects; agents are pure reasoning nodes"). The agent's `out.accepted` + `out.dodBody` become *inputs* the step acts on and verifies, rather than the agent being trusted to persist them.

---

## 1. Template Structure Compliance

**Status:** PASS (lean house format)

The document uses the lean pipeline-fix task format (same shape as the shipped task.42), not the verbose `resources/task-template.md`. All essential sections are present: Overview, Motivation, Technical Background, Scope (in/out), Breaking Changes, Implementation Plan (phased), Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan. Filename follows `task.43.{descriptive-name}.md` convention. Frontmatter complete (`status`, `priority`, `estimated_effort_hours: 6`, `risk_level`).

#### Optional
- No `References` or `Progress Tracking` section (acceptable for this house style; the phase checkboxes serve as progress tracking).

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim verified against the code:

- ✅ Finalise stage lives at `src/mastra/pipeline/steps/finalise-step.ts` (Stage 7), wired via `src/mastra/pipelines/develop-task/task-descriptor.ts:56` (`finalise: finaliseTaskAgent`).
- ✅ The bug is real: `finalise-step.ts:189-194` calls `wireFinalised(...)` (posts a DoD comment + Done transition to the tracker) but **never writes `status: accepted` to the doc and never writes a DoD artifact file**.
- ✅ `status=success` is not contingent on acceptance: the step returns `{ ok: true, finalise: out }` at `finalise-step.ts:197` whenever `out.blocker.halted` is false — `out.accepted` (present in `finaliseOutputSchema`, `finalise-output.ts:32`) is **ignored**.
- ✅ Cross-references resolve: `task.37.develop-task-fullspine-harness`, `task.42.commit-staging-scope-fix`, `task.39.dogfood-controlled-run` all exist.
- ✅ DoD artifact naming (`*.dod.{N}.*.md`) is supported by `src/mastra/pipelines/develop-task/task-artifact-naming.ts`.

#### Important — diagnosis under-specifies the now-known root cause
The Technical Background lists three hypotheses (a not attempted / b not committed / c success short-circuits). Investigation shows the concrete reality, which should be captured so the implementer doesn't re-derive it:
1. The **agent** (`finaliseTaskAgent`) holds `storyStatusTool` + `storyEditTool` and is *instructed* to write `status: accepted` — an LLM tool-call that is non-deterministic and evidently did not fire (or did not persist/commit) in the task.39 run.
2. The **step** never checks `out.accepted` — so even a clean `accepted: false` returns `ok: true`.
3. **No component** writes a DoD artifact file; `out.dodBody` is only used to build the tracker comment string (`finalise-step.ts:193`).

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND → resolved by Q2

The original Phase 2 ("Promote status (frontmatter + body) and write the DoD artifact; ensure both are committed + pushed") did not specify **where** the write happens — agent-side vs stage-side — which materially changes the implementation and its ADR 0001 conformance.

### Recommendations (Based on User Decisions)

1. **Rewrite Phase 2 for stage-side execution** — _Per Q2_:
   - In `finalise-step.ts`, after the agent returns and `out.blocker.halted` is false, **gate on `out.accepted`**: when false, set a distinct terminal reason (not `success`) and return a blocking outcome.
   - On the accept path, perform the side-effects **in the step** (deterministic): write `status: accepted` (+ `completed_date`, bump `updated`) to the work-item doc frontmatter + body, and write the DoD artifact `task.{id}.dod.{N}.{name}.md` using `task-artifact-naming.ts` and `out.dodBody` as the content.
   - **Re-read the doc** to verify the promotion persisted before returning `ok: true` (the re-read verification the user asked for).
   - Consider stripping `storyStatusTool`/`storyEditTool` from `finaliseTaskAgent` (and the develop-story `finaliseAgent`, if shared behaviour is desired) so the agent is a pure reasoning node per ADR 0001 — or, at minimum, stop depending on the agent's write. Flag the develop-story symmetry decision in the task.
2. **Order/commit note** — finalise is Stage 7; the commit/push is Stage 8. The status promotion + DoD artifact written in Stage 7 are committed by Stage 8 (which task.42 just scoped to the work item). Confirm the new DoD artifact path falls inside task.42's commit scope so it is actually staged.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Success Criteria map cleanly to scope. Testing strategy (deterministic harness + live re-run) is appropriate. Breaking-change note (tightened terminal contract → update task.37 harness) is correct and the rollback plan covers it.

#### Optional
- **Success Criteria wording** — "A DoD artifact is written in the item directory and **included in the PR**." In develop-task the PR is created at Stage 4 (before finalise at Stage 7), so the artifact lands via the Stage-8 commit push onto the **already-open PR branch**, not in the initial PR diff. Reword to "pushed to the PR branch" to avoid ambiguity (the body's "included in the pushed branch" phrasing is already correct).
- **Reuse `out.dodBody`** — note that the artifact content is already produced by the agent (`finaliseOutputSchema.dodBody`); the step writes it to file rather than re-deriving it.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

MEDIUM risk correctly identified (terminal-contract change can break task.37 harness assertions). Mitigation (update task.37 in the same PR; keep the new terminal reason explicit) is sound. Rollback (revert finalise change + harness expectations; no schema impact) is realistic.

#### Optional
- The stage-side decision adds a doc-write + file-write side-effect to the step. Per ADR 0001, ensure both are **idempotent on re-entry** (resume safety) — re-running finalise should not double-write the DoD artifact or corrupt frontmatter. Add this to the risk/mitigation note.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 3
1. ✅ **Tracker linkage** — resolved: GitHub issue #259 created + linked.
2. **Rewrite Phase 2** to the stage-side deterministic approach (status-write + DoD-artifact write in the step; gate `success` on `out.accepted`; re-read to verify). _Per Q2._
3. **Enrich Technical Background / Phase 1** with the concrete root cause (agent-owned write via `storyStatusTool`/`storyEditTool`; step ignores `out.accepted`; nobody writes the artifact) and the `file:line` pointers above.

### Consider (Optional) — 4
1. Reword Success Criterion "included in the PR" → "pushed to the PR branch (PR is opened at Stage 4, before finalise)".
2. Note `out.dodBody` is the artifact content source.
3. Add an idempotency-on-re-entry mitigation for the new step side-effects.
4. Decide + document whether `finaliseTaskAgent` (and the shared develop-story `finaliseAgent`) should drop the doc-write tools to become pure reasoning nodes (ADR 0001).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Technical Accuracy: 10/10
- Implementation Clarity: 8/10 (resolved by Q2)
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — the task is accurate and well-scoped; with the Phase-2 stage-side rewrite and diagnosis enrichment applied, an implementer can proceed without guesswork.

---

## Next Steps

1. Apply the Phase 2 rewrite + Technical Background enrichment (offered below).
2. Implement: gate `success` on `out.accepted`; perform status promotion + DoD artifact write in the step; re-read to verify; update the task.37 harness for the tightened terminal contract.
3. Re-run the task.39 controlled item; confirm `task.1` reaches `accepted` with a DoD artifact on the pushed branch.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.43.finalise-accept-and-dod-fix/task.43.finalise-accept-and-dod-fix.md`
- **Code Consulted:** `finalise-step.ts`, `finalise-task-agent.ts`, `finalise-output.ts`, `task-descriptor.ts`, `task-artifact-naming.ts`
- **Architecture Consulted:** ADR 0001 (engine-owned lifecycle; stage-owned side-effects)
</content>
