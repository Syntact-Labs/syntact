# Story Review Report: Story 12.5 — Mastra operator/API verification spike (run first)

**Reviewed:** 2026-06-11
**Review Depth:** Standard
**Story Status:** accepted (retroactive as-built record)
**Overall Assessment:** GOOD (EXCELLENT structure; two verifiable accuracy nits)

---

## Executive Summary

Story 12.5 is a retroactive **as-built record** for an already-`accepted` gating spike that verified the
`@mastra/core 1.38.0` API surface the entire `develop-story-workflow` builds on. This review is therefore a
**quality/accuracy audit**, not a pre-implementation gate — there is no pending implementation. The document
is exceptionally well-structured and its core value (the verification findings) holds up under direct
re-verification: **all 10 source citations PASS** against shipped code and the installed package, with **zero
hallucinations**. Two verifiable inaccuracies were found — one factual claim about a workspace export, and one
misleading status-wording — neither of which invalidates the spike's conclusions.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 1 question asked (output format)
**Implementation Readiness:** 9/10 (accuracy score — story is already accepted)
**Recommendation:** READY (already accepted) — apply two documentation accuracy fixes

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes (with Testing,
  Manual Testing Steps subsections), Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports.
- Filename follows convention: `story.12.5.mastra-api-verification-spike.md` (DOTS as structural separators,
  hyphens within the descriptive slug). ✅
- Tracker linkage present and consistent: GitHub Issue `#123`, Parent Epic `#48`; frontmatter `github_issue: 123`
  matches the body link. ✅
- No unfilled placeholders (`{{...}}`, `_TBD_`, `[TODO]`) detected. ✅
- Additive `Definition of Done - PASSED ✅` block is non-standard but appropriate for an as-built record.

### Recommendations

None.

---

## 2. Epic Alignment

**Status:** ALIGNED

Verified against `epic.12.workflow-foundation-and-state-model.md`:

- Epic has a dedicated "Story 12.5" section + Integration Approach recording the spike findings and the
  2026-06-04 re-verification. ✅
- Epic AC records the API drift (`createRunAsync()` → `workflow.createRun()`), the four implementation
  clarifications, and the three workspace value exports. ✅
- Epic flags the "Epic 6 spike extension" follow-up for workspace runtime-shape verification. ✅
- Epic sequencing designates 12.5 as the gating spike that "runs first." ✅
- Plan file `story.12.5.plan.mastra-api-verification-spike.md` is present and contains the referenced
  detailed verification methodology. ✅

### Recommendations

None. (See §5 for one status-wording nuance that surfaces at the epic boundary.)

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (1 verifiable inaccuracy)
**Hallucinations Detected:** 0

All technical citations were independently re-verified against shipped code and the installed package. Every
`[Source: ...]` reference resolves to a real file and the claimed content is present:

| # | Claim | Verdict |
|---|-------|---------|
| 1 | `develop-story-workflow.ts:90-152` — `createWorkflow(...).then().branch().dountil().commit()`, `options.onFinish/onError` (53-62, 95), `.branch` review-skip (124-127), `.dountil` loops (140, 149) | PASS |
| 2 | `resume-run.ts:40-41, 111` — `workflow.createRun({runId})` → `run.resume(...)` | PASS |
| 3 | `resume-detector-gate-step.ts` (path: `src/mastra/workflows/develop-story/steps/`) | PASS |
| 4 | `state.ts` — `developStoryStateSchema` | PASS |
| 5 | `agents/develop-story/*-output.ts` — structured-output agents, `await result.object` | PASS |
| 6 | `sandbox.ts:1, 41` — `LocalSandbox` imported as a value & constructed | PASS |
| 7 | `run-tests-tool.ts:3`, `re-materialize.ts:7` — `WorkspaceSandbox` type-only import | PASS |
| 8 | `@mastra/core` resolves to `1.38.0` (package.json + lockfile) | PASS |
| 9 | `createRunAsync()` absent; `workflow.createRun()` async (`Promise<Run>`) | PASS |

### Issues

#### Important

- **AC2 / Dev Notes Finding #6 — incorrect claim that `WorkspaceFilesystemResolver` is "not re-exported"**
  - **Location:** Acceptance Criteria #2 (line 66) and Dev Notes → Key Findings #6 (line 134).
  - **Claim:** "`WorkspaceFilesystemResolver` is **not** re-exported from the subpath barrel."
  - **Reality:** The barrel `node_modules/@mastra/core/dist/workspace/index.d.ts` does
    `export * from './workspace.js'`, and `workspace.d.ts:49` declares `export type WorkspaceFilesystemResolver = …`.
    The symbol **is** re-exported from `@mastra/core/workspace` — as a **type-only** export (so it cannot be used
    as a value, and you don't need to import it since the resolver is supplied structurally).
  - **Impact:** The practical conclusion (supply the resolver inline as `({ requestContext }) => new LocalFilesystem(…)`,
    no named import required) is still correct, so no downstream code is affected. But the stated premise is factually
    wrong in an AC and a Key Finding — and accuracy of the findings is the entire deliverable of this spike.
  - **Recommendation:** Reword to "`WorkspaceFilesystemResolver` is re-exported **type-only** (cannot be used as a
    value; the resolver is supplied structurally, so no named import is required)" — mirroring the `WorkspaceFilesystem`
    type-only phrasing in the same parenthetical.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- Every AC maps to at least one task; every checked task carries an as-built proof citation. ✅
- Dev Notes are thorough: architecture/mechanism, key findings, data models, file locations, testing,
  manual testing steps, rollback plan, technical constraints. ✅
- Testing approach is appropriate for a spike (type-level/export-presence probe; downstream `tsc`/`mastra build`
  as continuous re-proof) and the strip-types constraint is correctly noted. ✅
- Manual Testing Steps present with prerequisites, navigation path, per-AC verification steps, and edge cases. ✅
- `estimated_effort_hours: 2` is present and consistent with a read-only verification spike. ✅

### Recommendations

None.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (1)

### Issues

#### Important

- **Misleading "epic's ✅ Complete status" wording — the epic is actually `🔄 In Progress`**
  - **Location:** Opening as-built note, line 30: "written to match the epic's `✅ Complete` status."
  - **Reality:** `epic.12...md` frontmatter is `status: "🔄 In Progress"` (stories 12.1/12.2/12.3 are not yet
    complete). Story 12.5 itself is marked ✅ verified/complete *within* the epic's Stories Breakdown, which is
    almost certainly the intended referent.
  - **Impact:** A reader could conclude the parent epic is finished when it is not. Pure documentation accuracy —
    no functional impact.
  - **Recommendation:** Reword to reference *the story's* completion status as recorded in the epic, e.g.
    "written to match this story's `✅ Complete` (verified) status as recorded in the epic" — or, if the intent was
    to track the epic itself, update once the epic actually closes.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10 (clear role/want/so-that; good "Context" framing of why a spike)
- Acceptance Criteria: 9/10 (specific, verifiable; one factual nit in AC2 — see §3)
- Tasks/Subtasks: 10/10 (each task carries a concrete as-built citation)
- Dev Notes: 9/10 (exemplary for a spike; the resolver-export nit lives here too)
- Testing Guidance: 9/10 (re-runnable gate, version-pinned, strip-types caveat noted)

**Overall Clarity:** 9/10

This is a high-quality, self-contained as-built record. The decision to prove a spike's findings via *live
usages in shipped code* (rather than a quarantined scratch file) is a strong pattern and is executed well.

### Recommendations

None beyond §3/§5.

---

## 7. Previous Story Context

**Status:** N/A — Story 12.5 is the first story of Epic 12 in execution order (the gating "run first" spike).
Correctly noted in Dev Notes → Previous Story Insights.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 2

1. **AC2 / Finding #6:** Correct "`WorkspaceFilesystemResolver` not re-exported" → "re-exported **type-only**"
   (lines 66 and 134). The symbol is exported as a type via the barrel's `export *`.
2. **Opening note (line 30):** Reword "the epic's ✅ Complete status" → reference *this story's* verified-complete
   status; the epic frontmatter is `🔄 In Progress`.

### Consider (Optional) — 1

1. When `@mastra/core` next bumps off `1.38.0`, append a Change Log row recording the re-run outcome — the doc
   already commits to this gate re-running on every version move; a placeholder reminder would make the contract
   self-documenting.

---

## Implementation Readiness Assessment

**Score:** 9/10 *(accuracy score — story is already `accepted`; no implementation pending)*

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10 (one incorrect export claim; all 9 citation groups otherwise PASS)
- Completeness: 10/10
- Consistency: 8/10 (epic-status wording)
- Quality & Clarity: 9/10
- Previous Story Continuity: N/A (first in epic)

**Floor gate:** not triggered (Technical Accuracy 8 ≥ 6, Completeness 10 ≥ 6).

**Confidence Level:** High — the spike's substantive conclusions are independently re-verified and correct.

**Recommendation:** ✅ **READY** (already accepted). The two Important findings are documentation-accuracy
corrections that do not change any conclusion; applying them brings the as-built record to fully accurate.

---

## Next Steps

1. Apply the two Important wording/accuracy fixes (§8).
2. Optionally add the version-bump Change Log reminder.
3. No status change required — story remains `accepted`.

---

## Review Metadata

- **Reviewer:** review-story (interactive, standard depth)
- **Review Date:** 2026-06-11
- **Story File:** `story.12.5.mastra-api-verification-spike.md`
- **Parent Epic:** `epic.12.workflow-foundation-and-state-model.md`
- **Verification:** all `[Source: ...]` citations re-checked against shipped code + installed `@mastra/core 1.38.0`
- **Architecture/Source Consulted:** `develop-story-workflow.ts`, `resume-run.ts`, `state.ts`,
  `sandbox.ts`, `agents/develop-story/*-output.ts`, `node_modules/@mastra/core/dist/workspace/*.d.ts`
