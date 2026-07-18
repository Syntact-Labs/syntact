# Story Review Report: Story 14.4 — Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story

**Reviewed:** 2026-06-15
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

A strong, well-sourced refactor story that is epic-aligned and template-complete, with excellent risk/rollback/decomposition narrative. Live-codebase verification confirmed all prerequisites (14.1–14.3 merged; `pipeline/{state,workspace,tools,tracker,gates,loops}` in place) and all referenced files/agents exist. The findings are documentation-accuracy and verification-methodology issues, not design flaws: an incomplete layering claim (`resume-run.ts` is an unaccounted-for seam), a buggy + over-stated layering grep, a stale "56 specs" proof-bar (actual 57), and `[Source:]` line-number drift.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8.5/10
**Recommendation:** READY TO IMPLEMENT (apply the Important fixes below first — they correct the verification commands the dev/QA will rely on)

> **Implementation Status**: ✅ All recommendations (3 Important + 2 Optional) implemented in the story document — 2026-06-15

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: `resume-run.ts` carries a `pipeline/` → `workflows/develop-story` type-import that Task 3 doesn't cover, contradicting the story's "gate steps are the last seam" claim. How should 14.4 handle it?**

- **User Decision**: Add to Task 3 — re-point `pipeline/workspace/resume-run.ts` off `DevelopStoryState` onto the base `PipelineState` type (same type-only pattern; base type already exists at `pipeline/state/pipeline-state.ts:253`).
- **Impact**: Task 3 gains a subtask; the "last such inbound seams" claim, the File Locations MODIFIED list, the layering-invariant grep, the Task 7 grep, and the QA checklist are corrected so the invariant fully holds in 14.4.

**Q2: Output format?**

- **User Decision**: Comprehensive report.
- **Impact**: This file.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Status, Story, ACs, Tasks/Subtasks, Dev Notes, Testing, Manual Testing Steps, Change Log, QA Handoff, QA Report, Bug Reports). File naming `story.14.4.descriptor-and-factory.md` is correct (dots as structural separators). GitHub linkage present (`github_issue: 168`) and the body cross-reference link `[#168](...)` matches frontmatter. Story Statement uses As-a/I-want/So-that. ACs numbered; Tasks use checkbox + subtask format; Change Log is a table.

### Issues

#### Optional

- **Heading uses colon form.** The H1 is `# Story 14.4: Define …` (colon-dot form). The title-format convention prefers the bracket form `[Story 14.4] …` when a heading embeds a story-id prefix. The `title:` frontmatter has **no** prefix, so the GitHub issue title renders cleanly (`[Story 14.4]` is prepended by sync) — practical impact is nil, and this matches the sibling stories' heading style. Left as-is for consistency unless the epic standardises on brackets.

---

## 2. Epic Alignment

**Status:** ALIGNED

Pre-pass verdict: `aligned`. Story AC1–AC3 and IV1–IV3 match the epic's Story 14.4 definition exactly (contract → factory → byte-equivalent re-expression). Dependencies `[14.1, 14.2, 14.3]` correctly declared and the code-chain ordering (14.1→14.2→14.3→**14.4**→14.5) is consistent with the epic. FR2/FR3/FR4, CR1, NFR4/NFR5 references are all correctly attributed. No scope expansion or unjustified reduction.

### Issues

None.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (drift, no hallucinations)
**Hallucinations Detected:** 0

Every referenced file, agent, and subsystem exists in the codebase. No invented libraries, paths, or APIs. The issues are stale numeric/line citations and one factually-incorrect scope claim.

### Issues

#### Important

- **IT-1 — "the last such inbound seams" is factually wrong.** Dev Notes § Layering invariant states *"Task 3 removes the last such inbound seams (the gate steps' `DevelopStoryState` import)."* Verified counter-example: `src/mastra/pipeline/workspace/resume-run.ts:11,69` carries a non-test, runtime `import type { DevelopStoryState } from '../../workflows/develop-story/state'` (`snapshotState: DevelopStoryState`). This is the **same kind of type-only seam** Task 3 fixes for the gate steps, but it is omitted from Task 3's list. **Resolution (per Q1):** add `resume-run.ts` re-pointing to Task 3 onto base `PipelineState`.

- **IT-2 — layering grep is broken and over-stated.** Two defects in the grep used by Dev Notes § Layering invariant **and** Manual Testing AC2:
  1. **Regex anchor bug:** `from '.*(pipelines/|workflows/develop-story)'` has a trailing `'` immediately after `develop-story`, but real imports continue (`workflows/develop-story/state'`). As written it matches **nothing** — a false green. Correct form: drop the trailing quote / use a continuation, e.g. `from '[^']*(pipelines/|workflows/develop-story)'`.
  2. **Over-stated "no matches":** even corrected, 6 legitimate test-driver files under `pipeline/` import story-state fixtures (`approval-gate-step.harness.ts`, `on-halt-gate-step.harness.ts`, `approval-transport.harness.ts`, `approval-gates.spec.ts`, `pipeline-state.spec.ts`, `resume-run.harness.ts`). The invariant is about **runtime/non-test** imports — Task 7's wording ("no import of … runtime/story agents") is the correct scoping; the Dev Notes and AC2 grep must match it (exclude `*.spec.ts`/`*.harness.ts`).

- **IT-3 — stale proof-bar count.** "56 specs + 12 harnesses" is hard-coded ~10× (AC IV1, Tasks 6/7, Dev Notes, Manual Testing). Actual baseline: **57 specs + 12 harnesses** (`find src -name '*.spec.ts' | wc -l` → 57). The story also *adds* new specs (descriptor + factory), so a hard-coded count is inherently brittle; correct the baseline to 57 (the "pass unedited" semantics are about the pre-existing suite).

#### Optional

- **OPT-1 — `[Source:]` line-number drift.** The cited line ranges have shifted (symbol names are given, so still findable, but the citations mislead):

  | Cited | Actual |
  |-------|--------|
  | `develop-story-workflow.ts:48-62` (onFinish/onError) | `55-69` |
  | `develop-story-workflow.ts:90-152` / `91` (spine / id) | `createWorkflow` 97, `id` 98; spine `97-159` |
  | `develop-story-workflow.ts:70-88` / `70-149` (asLinkedStep / relaxations) | `asLinkedStep` def at 95; `.branch` 131-149, `.dountil` 147 & 156; `95-159` |
  | `develop-story-workflow.ts:64-152` | `97-159` |
  | `index.ts:22` (workflow import) / `:48` (registration) | import `26`, registration `65` |
  | `index.ts:9-14` (agent set) | `13-25` |

### Recommendations

1. Add `resume-run.ts` to Task 3 (Q1). _Per user decision on Q1._
2. Fix the grep regex + scope it to non-test files in Dev Notes § Layering invariant and Manual Testing AC2; align with Task 7's wording.
3. Replace `56 specs` → `57 specs` throughout.
4. Refresh the drifted `[Source:]` line numbers.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (one scope gap, now closed)

Dev Notes are implementation-grade: a full Decomposition table (descriptor field → current source → factory consumption), an explicit A/B loop-body design decision with a byte-equivalence tie-breaker, the layering invariant, File Locations, Testing Requirements, Manual Testing Steps, Edge Cases/Risks, Rollback, and Technical Constraints (incl. ADR 0001 invariants). Every AC maps to tasks; tasks carry `(AC: n)` references and concrete file paths. Manual Testing correctly notes "no running app/UI" and substitutes suite+typecheck+grep.

### Issues

#### Important

- **CG-1 — Task 3 scope gap (= IT-1).** `resume-run.ts` seam omitted; closed via Q1.

#### Optional

- The factory is verified by `tsc --noEmit` + harnesses (not a strip-types spec, since it imports `@mastra/core`) — this is correctly stated. No gap; noting it as the reason there is no factory unit spec.

### Recommendations

1. Add the `resume-run.ts` subtask to Task 3 and reflect it in File Locations (MODIFIED, type-only) and the QA checklist.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (internal, minor)

### Issues

#### Important

- **CONS-1 — grep claims contradict each other.** Task 7 scopes the layering grep to *"runtime/story agents"* (correct), but Dev Notes § Layering invariant and Manual Testing AC2 state the grep *"must return nothing" / "→ no matches"* unconditionally — which is false given legitimate test-driver imports (see IT-2). Reconcile to the Task 7 wording.

#### Optional

- **CONS-2 — "last such inbound seams" vs reality** (= IT-1). Resolving Q1 removes this contradiction.

### Recommendations

1. Make the three grep statements consistent (regex + non-test scoping), matching Task 7.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (specific, sourced, testable)
- Tasks/Subtasks: 9/10 (concrete paths, AC refs, "confirm during implementation" flags where source under-specifies)
- Dev Notes: 9/10 (exemplary Decomposition + layering narrative)
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

No ambiguous/unmeasurable ACs. Scope is bounded and the one open design judgment (loop-body A/B) is explicitly framed with a decision rule and deferred-to-QA-Handoff record. Not oversized (7 tasks, all tightly coupled to one byte-equivalent re-expression) — no split warranted.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Strong "Previous Story Insights" section ties 14.1 (base schema + `.extend()`), 14.2 (workspace/tools), and 14.3 (tracker/gates/loops, plus the explicitly-deferred gate-step state seam). The only continuity gap is that 14.2's `resume-run.ts` seam wasn't carried into the deferred-seam ledger — closed by Q1.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 3

1. **IT-1 / CG-1 / CONS-2:** Add `resume-run.ts` re-pointing to Task 3 (onto base `PipelineState`); correct the "last such inbound seams" claim; update File Locations + QA checklist. _Per Q1._
2. **IT-2 / CONS-1:** Fix the layering grep regex (trailing-quote bug) and scope it to non-test files in Dev Notes § Layering invariant and Manual Testing AC2; reconcile with Task 7.
3. **IT-3:** `56 specs` → `57 specs` throughout.

### Consider (Optional) — 2

1. **OPT-1:** Refresh drifted `[Source:]` line numbers (table in §3).
2. Heading bracket-form (cosmetic; only if epic standardises).

---

## Implementation Readiness Assessment

**Score:** 8.5/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 7/10
- Completeness: 8/10
- Consistency: 7/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues. The Important items are corrections to the verification commands and one scope subtask; applying them first ensures the dev/QA layering grep is trustworthy and Task 3 is complete.

**Justification:** The design is sound and fully traceable to sources; no hallucinations. The fixes harden the proof methodology rather than change the work.

---

## Next Steps

1. Apply the 3 Important fixes (Step 9.5 of this review).
2. Optionally refresh line citations.
3. Promote `Draft → Ready for Development` and run `/develop`.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-15
- **Review Depth:** Standard
- **Story File:** `docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/stories/story.14.4.descriptor-and-factory/story.14.4.descriptor-and-factory.md`
- **Parent Epic:** `epic.14.pipeline-framework-extraction.md`
- **Architecture Docs Consulted:** `src/mastra/pipeline/**` (live code), `src/mastra/workflows/develop-story/develop-story-workflow.ts`, `src/mastra/index.ts`, `docs/architecture/concepts/coding-standards.md`
