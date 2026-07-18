# Story Review Report: Story 14.6 — ADR 0002 skill-to-workflow porting map (acceptance gate)

**Reviewed:** 2026-06-16
**Review Depth:** Standard (interactive re-review)
**Story Status:** Draft
**Overall Assessment:** GOOD (story document) — gate now *runnable* but would **not pass clean**

> **Implementation Readiness:** 9.2/10 (document) — READY as a document; **acceptance gate blocked on a Task-7 defect**
> **Implementation Status**: ✅ Story-document fixes applied (status marker refresh + task.5 staleness) — 2026-06-16. ADR defect routed to Task 7 (not patched here, per Technical Constraints).
>
> **⏩ RESOLUTION (2026-06-16, post-review, user-authorised):** the stale-path defect was fixed at source —
> ADR 0002's 8 affected Evidence rows were refreshed to the post-extraction `src/mastra/pipeline/` paths
> (editorial only, no disposition changes; a deliberate scope exception to the "don't patch the ADR"
> constraint, authorised by the user). The 14.6 gate was then **re-run and PASSED**: all 16 cited evidence
> paths resolve, OMIT rows confirmed absent, IV1 + IV2 hold. **Story 14.6 → accepted.** The "BLOCKED"
> verdict below reflects the state *at review time*; the body's correction map is what was applied.

---

## What changed since review.1 (2026-06-15)

review.1 scored 9.4/10 and found a single operational hold: **the gate's subject (ADR 0002) did not yet
exist** because Task 7 was 📋 Planned. That hold is now **resolved** — and re-running the gate's
ground-truth checks surfaced a **new, real defect in the now-existing ADR**.

- ✅ **ADR 0002 now exists.** `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`
  was authored by Task 7 (commit `6d69128`; Task 7 → Done). It mirrors ADR 0001's structure
  (frontmatter `title`/`status`/`date`/`applies_to`/`tags` + **Status → Context → Decision →
  Consequences → References**), and ADR 0001 now carries the reciprocal `See also: ADR 0002` back-link.
- ✅ **Dispositions are 100% correct.** The ADR's 12-row (A) inventory matches the story's Dev Notes
  seed table **disposition-for-disposition** (every PORT / REPLACE / OMIT agrees), and the (B) porting
  template (3-way decision flowchart + "how epic.15 applies this" note) is present and self-contained.
  AC1, AC2, and AC3 are *substantively* satisfiable.
- 🚨 **New finding (the heart of this re-review): the ADR's Evidence column cites pre-extraction paths.**
  Epic 14's own extraction work — PRs **#166** (`relocate workspace lifecycle + generic tools to
  pipeline/`), **#167** (`relocate tracker + gates + loops into pipeline/`), **#168**
  (`WorkItemDescriptor + createDevelopPipeline factory`), all already merged into this branch —
  relocated the workflow modules into `src/mastra/pipeline/`. The ADR was authored **after** those
  landed (2026-06-16) but still cites the **old** `workflows/develop-story/…`,
  `workspace/develop-story/…`, and `tools/develop-story/tracker/…` locations. **8 of 12 rows cite at
  least one path that no longer resolves.** The code is real and the dispositions are right — only the
  citations are stale.

Because **this story's entire purpose is the anti-hallucination acceptance gate** ("a disposition that
asserts a mapping with no in-repo citation is an anti-hallucination failure even if it sounds right —
reject it" / "Absence of evidence is a fail, not a pass"), the gate is now *runnable* but **cannot
honestly record PASS** while ~8 of the Evidence citations point at files that are not there. Per the
story's own routing rule, this is a **defect routed back to Task 7**, not a story defect and not a
thing this story may patch.

---

## Verdict

| | |
|---|---|
| **Story document** | ✅ READY (no regression from review.1; minor staleness fixed this pass) |
| **Acceptance gate execution** | ⚠️ **BLOCKED on Task 7** — ADR Evidence paths stale post-extraction |
| **Status** | **Draft** (unchanged) — promote only after Task 7 refreshes the citations and the gate re-runs clean |

---

## The stale-path defect (full correction map for Task 7)

Every cited basename **exists** — at its relocated `pipeline/` home. Task 7 should refresh the
Evidence column as follows:

| Inventory row | Disposition | Cited path (stale) | Actual post-extraction path | State |
|---|---|---|---|---|
| Lock `current_step` | OMIT | `workflows/develop-story/state.ts` | `src/mastra/workflows/develop-story/state.ts` | ✅ resolves as cited |
| PreCompact / Stop hooks | OMIT | "absent from `src/mastra/`" | (absence in `src/mastra/`) | ✅ correct (absence is the evidence) |
| Context-hygiene prose | REPLACE | `workflows/develop-story/develop-story-workflow.ts` | `src/mastra/pipelines/develop-story/develop-story-workflow.ts` | ❌ stale |
| `commit-changes` self-advance | OMIT | `workflows/develop-story/steps/commit-step.ts` | `src/mastra/pipeline/steps/commit-step.ts` | ❌ stale |
| Q3 / high-risk gate | OMIT (silent skip) | step-0 contract + task.5 | (no file path) | ✅ correct |
| Bug-report artifacts | PORT | `tools/develop-story/bug-report.ts` ✅ + `workflows/develop-story/steps/qa-loop-body-step.ts` | `bug-report.ts` ✅ as cited; `src/mastra/pipeline/loops/qa-loop-body-step.ts` | ⚠️ partial (companion stale) |
| Workspace file edits | PORT | `workspace/develop-story/workspace.ts` + agents (`develop-agent.ts`/`qa-fix-agent.ts`) ✅ | `src/mastra/pipeline/workspace/workspace.ts`; agents ✅ as cited | ⚠️ partial (companion stale) |
| Banners / progress | REPLACE | observability domain; Epic 11 | (no file path) | ✅ correct |
| Lite-mode routing | PORT | `workflows/develop-story/steps/detect-lite-mode-step.ts` | `src/mastra/pipeline/steps/detect-lite-mode-step.ts` | ❌ stale |
| Tracker side-effects | PORT | `tools/develop-story/tracker/{tracker-adapter,tracker-hooks}.ts` | `src/mastra/pipeline/tracker/{tracker-adapter,tracker-hooks}.ts` | ❌ stale |
| Resume / re-materialization | PORT | `workspace/develop-story/re-materialize.ts` + `workflows/develop-story/steps/{rematerialize-gate-step,resume-detector-gate-step}.ts` | `pipeline/workspace/re-materialize.ts` + `pipeline/workspace/steps/rematerialize-gate-step.ts` + `pipeline/steps/resume-detector-gate-step.ts` | ❌ stale |
| Approval gates | PORT | `workflows/develop-story/{approval-gate-step,approval-decision}.ts` | `src/mastra/pipeline/gates/{approval-gate-step,approval-decision}.ts` | ❌ stale |

**Summary:** 8 rows carry stale citations (Context-hygiene, commit, bug-report*, workspace*, lite-mode,
tracker, resume, approval; * = partial — the headline artifact resolves, a companion does not). 4 rows
are clean (lock, PreCompact, Q3, banners). The two **IV2-critical** rows (Task 3 bug-report, Task 2
workspace edits) remain substantially backed by correctly-pathed shipped code — `bug-report.ts` and the
`develop-agent.ts` / `qa-fix-agent.ts` FR6-guarded surface all resolve as cited — so IV2 itself is not
broken; only the companion paths drift.

> **Note (not a defect):** the workflow itself lives at `src/mastra/pipelines/develop-story/` (plural —
> the concrete workflow) while the extracted framework lives at `src/mastra/pipeline/` (singular). Task 7
> should take care to use the right one per row when refreshing.

---

## 1. Template Structure Compliance — PASS

Unchanged from review.1. All required sections present and in the project's canonical order
(`Status → Story → Acceptance Criteria → Tasks/Subtasks → Dev Notes → QA Handoff → QA Report →
Bug Reports → Change Log`). Filename + frontmatter follow dots-as-separators / kebab-case. H1 is the
canonical bracket form (`# [Story 14.6] …`, fixed in review.1). Tracker linkage consistent
(`github_issue: 164`, body `[#164]`, parent epic `[#163]`).

---

## 2. Epic Alignment — ALIGNED (verbatim)

Unchanged. The three ACs + three IVs match Epic 14's Story 14.6 definition and the PRD (FR8 / relative
Story 1.6) word-for-word; the "acceptance gate, not authoring" framing and the reciprocal Task 7 ↔
Story 14.6 pointers are intact. The epic's own DoD line ("ADR 0002 authored (Task 7) and accepted under
Story 14.6") is now half-met: authored ✅, acceptance pending the Task-7 path refresh.

---

## 3. Technical Accuracy — ACCURATE (story) / ISSUE in the gated ADR

**Story's own claims:** clean. The story's seed table cites **epic-level** reasons (Epic 8, Epic 11,
…) for the forward-looking rows — not file paths — so the story does not over-claim. Its single
file-level claim (IV2: Task 2 + Task 3 rows match shipped behaviour) holds: `bug-report.ts`,
`develop-agent.ts`, `qa-fix-agent.ts` all resolve. **0 hallucinations in the story.**

**Gated artifact (ADR 0002):** the stale-path defect documented above. This is an *accuracy* failure in
the ADR's Evidence column (claims "the PORT/REPLACE rows point at present code" — false for 8 rows after
the extraction relocation). Routed to Task 7.

**Cross-references that DO resolve:** ADR 0001 `See also: ADR 0002` back-link ✅; the PRD + prd.review.1
reference ADR 0002 / FR8 ✅; task.2 / task.3 / task.5 docs exist ✅; ADR 0002's own References section
lists Epics 6–13 + task.2/3/5 ✅.

---

## 4. Completeness & Gaps — COMPLETE

Unchanged from review.1 — Dev Notes remain a self-contained acceptance-reviewer checklist (target ADR
halves, seed inventory, ADR 0001 anchors + four invariants, file locations, verification approach,
per-AC manual walkthrough, edge cases, rollback, constraints). `estimated_effort_hours: 2` consistent
with a doc-only gate.

**One staleness (fixed this pass):** the story's Task-2 checklist and Edge-Cases note described task.5
as the **"in-flight"** skill-text fix. task.5 is now **✅ Complete**, and the ADR's Q3 row correctly
reads "task.5 (✅ complete)". The story's instruction was lagging reality — corrected to match.

---

## 5. Consistency & Conflicts — CONSISTENT

Internally coherent (seed table ↔ Task 1–4 checklist ↔ Manual Testing Steps all agree). The only drift
was the task.5 "in-flight" wording (now fixed). Terminology matches ADR 0001 / ADR 0002 / Task 7.

---

## 6. Quality & Clarity — 9.6/10

- Story Statement: 10/10 · Acceptance Criteria: 10/10 · Tasks/Subtasks: 9/10 (the task.5 staleness,
  now fixed) · Dev Notes: 10/10 · Testing Guidance: 9/10.

Single-purpose, precise, no split or oversize concern (4 verification tasks). The highest-risk row (Q3
silent-skip) is still flagged as the special-attention point and the ADR handles it correctly.

---

## 7. Previous Story Context — N/A → CONSISTENT

First story in Epic 14; the prior *task* chain (Task 2 Done, Task 3 Done, Task 5 Done, Task 7 Done) is
cited correctly. The only continuity update is that all four precursor tasks are now Done (review.1 had
Task 7 Planned).

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0 (story) / 1 (routed to Task 7)

1. 🚨→**Task 7**: refresh ADR 0002's Evidence column to the post-extraction `src/mastra/pipeline/`
   paths per the correction map above (8 rows). Until then the acceptance gate cannot record PASS.
   *Not patched here — Story 14.6 forbids re-authoring the ADR; routed per the story's own rule.*

### Should Fix (Important) — 0

### Consider (Optional) — 2

1. ✅ **Story task.5 wording → "complete"** — applied this pass (Task-2 checklist + Edge-Cases note).
2. 💡 **Auto-unblock linkage:** once Task 7 lands the path refresh, re-run this gate (Tasks 1–4 /
   Manual Testing Steps) and record the acceptance verdict in the QA Report; then promote to Ready /
   accepted. Consider tying the gate re-run to Task 7's follow-up merge.

---

## Implementation Readiness Assessment

**Score:** 9.2/10 (document)

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 10/10 | Canonical sections + bracket H1 |
| Epic Alignment | 10/10 | ACs + IVs verbatim vs epic & PRD FR8 |
| Technical Accuracy | 9/10 | Story claims clean; the *gated ADR* carries the stale-path defect (routed to Task 7) |
| Completeness | 10/10 | Self-contained reviewer checklist; task.5 staleness fixed |
| Consistency | 9/10 | task.5 "in-flight" wording (fixed) |
| Quality & Clarity | 10/10 | Precise, single-purpose |
| Previous Story Continuity | N/A | First story; precursor tasks all Done |

**Floor gate:** not triggered (Technical Accuracy 9 ≥ 6, Completeness 10 ≥ 6).

**Confidence (document):** High. **Confidence (gate PASS today):** Low — the gate would correctly
*reject* on the stale-path citations and route the defect to Task 7.

**Recommendation:** ✅ **READY TO IMPLEMENT (as a document)** — but **do not promote / do not record a
gate PASS** until Task 7 refreshes the ADR Evidence paths. Status intentionally kept **Draft**.

---

## Next Steps

1. **Route to Task 7** (per the user's decision): refresh ADR 0002's Evidence column to the
   `src/mastra/pipeline/` paths using the correction map above. This is a one-line-per-row docs edit;
   no disposition changes. Owner: Task 7 (the ADR is its deliverable).
2. **Re-run the 14.6 gate** (Tasks 1–4 / Manual Testing Steps) against the refreshed ADR; spot-check 3
   OMIT absences + the two IV2 PORT rows; expect a clean PASS.
3. **Then promote** Story 14.6 (Draft → Ready for Development / accepted) and record the verdict in the
   QA Report / DoD.
4. **Do not patch the ADR from this story** (Technical Constraints) and keep `src/mastra` untouched
   (IV1 — verified: no `src/mastra` change is attributable to Story 14.6).

---

## Review Metadata

- **Reviewer:** review-story (interactive, Standard depth) — re-review #2
- **Review Date:** 2026-06-16
- **Story File:** docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/stories/story.14.6.adr-porting-map/story.14.6.adr-porting-map.md
- **Parent Epic:** docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/epic.14.pipeline-framework-extraction.md
- **Gated artifact:** docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md (Task 7, commit `6d69128`)
- **Ground truth consulted:** `src/mastra/pipeline/**` (relocated modules per PRs #166/#167/#168), `src/mastra/pipelines/develop-story/`, `src/mastra/tools/develop-story/bug-report.ts`, `src/mastra/agents/develop-story/{develop-agent,qa-fix-agent}.ts`; adr.0001 + adr.0002; task.5 status (✅ Complete); git log (#165–#169)
- **Tracker:** GitHub issue #164
- **Prior review:** story.14.6.review.1.adr-porting-map.md (9.4/10, 2026-06-15)
