# Task Review Report: Task 52 — develop-task finalise & commit correctness

**Reviewed:** 2026-06-28

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-06-28
**Review Depth:** Standard
**Task Status:** planned (PR #278 merged — should be `accepted`)
**Overall Assessment:** NEEDS REVISION

---

## Executive Summary

Task 52 documents two confirmed pipeline bugs (Finding E — finalise not promoting to `accepted`; Finding C — story-shaped commit scope on task descriptors) and their fixes, shipped in PR #278 (merged 2026-06-28). The implementation is complete and source-verified. The document itself is a compact investigation note rather than a full pre-implementation spec: it is missing the majority of required template sections, `github_issue` is unset in frontmatter, and `status` remains `planned` despite the PR merging.

**Critical Issues:** 1 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** N/A — already implemented; document needs retrospective completion
**Recommendation:** NEEDS REVISION (documentation completeness + finalization)

---

## User Decisions & Clarifications

### Question 1: GitHub Issue

**Q:** PR #278 merged. `github_issue` is empty. Should a GitHub issue be created and linked?
**User Decision:** Yes, create and link
**Impact:** A GitHub issue will be created during Step 8.5 fix application.

### Question 2: Missing Template Sections

**Q:** Many template sections are missing. Since implementation is complete, fill all or accept as-is?
**User Decision:** Fill all missing sections
**Impact:** All sections (Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Risk Assessment, Rollback Plan) will be added to the task document.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND

The task document covers the core content well, but uses a condensed format that diverges significantly from the template. Given the user's decision to fill all missing sections, these are all actionable.

### Issues

#### Critical

None — all critical implementation content is present (the bug descriptions, root causes, and approach are well-documented).

#### Important

- **Missing sections (8 of ~12 template sections absent):**
  - Section 3: Technical Background (Current Architecture → Target Architecture)
  - Section 4: Scope (In Scope / Out of Scope) — present only as bare "Implementation Approach"
  - Section 5: Breaking Changes
  - Section 6: Implementation Plan (phases with Files / Changes / Dependencies)
  - Section 7: Files Summary
  - Section 8: Testing Strategy
  - Section 10: Risk Assessment
  - Section 11: Rollback Plan
  - Progress Tracking
  - References

- **`github_issue` frontmatter field is empty** — no tracker issue linked.

#### Optional

- `## 3. Investigation findings` is an effective stand-in for Technical Background but doesn't expose the before/after code seams explicitly.
- `## 4. Implementation Approach` covers scope implicitly but lacks the template's ✅/❌ in-scope/out-of-scope pattern.

---

## 2. Technical Accuracy

**Status:** ACCURATE — no hallucinations detected

All technical claims were cross-referenced against the source files changed in PR #278.

| Claim | Verified |
|---|---|
| `finalise-step.ts:178-179` unconditional `.then` chain | ✅ confirmed (lines not renumbered after merge) |
| `blocker.halted` was a plain `return { ok:false }` before stage-transition flip | ✅ confirmed by code comment at `finalise-step.ts:189-194` |
| `commitStep` ignores `inputData`, always sets `terminalReason: 'completed'` | ✅ confirmed |
| `story--1` scope from `buildCommitMessage` `.`→`-` sanitisation | ✅ `workItemCommitScope` comment at `commit.ts:168` |
| Fix direction: `bail()` on halt; `acceptByGate` authoritative | ✅ implemented at `finalise-step.ts:248-258` |
| `workItemCommitScope` function in `commit.ts` | ✅ at line 171 |

**Pre-pass architecture alignment:** `aligned` — fix correctly restores ADR 0001 / task.43 gate-authoritative contract. No drift or conflict found.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (document-level, not implementation-level)

The implementation itself is complete and correct. The document's "Section 4. Implementation Approach" is a 4-bullet sketch, not a phased plan with files and checkboxes. Content to retrofit:

### Phase 1 — Fix E: gate-authoritative acceptance (`finalise-step.ts`)

**Files changed:**
- `src/mastra/pipeline/steps/finalise-step.ts`
- `src/mastra/agents/shared/finalise-output.ts`

**Key change:** Remove the early `return { ok:false }` on `blocker.halted` (which ran before `appendStageTransition` and before `evaluateAcceptance`). Move acceptance decision entirely to `acceptByGate(gate)`. `blocker.halted` and agent dimensions become advisory — logged + detailed in DoD artifact, but never block a PASS gate run.

### Phase 2 — Fix C: `task.{id}` commit scope (`commit.ts`, `qa-loop-body-step.ts`)

**Files changed:**
- `src/mastra/pipeline/tools/commit.ts`
- `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Key change:** New `workItemCommitScope({ kind, epicId, storyId })` function. Task path emits `task.{storyId}`; story path retains `story.{epicId}.{storyId}`. Both buildCommitMessage-sanitise to `task-1` / `story-1-1`.

### Phase 3 — Test coverage

**Files changed:**
- `src/mastra/pipeline/tools/commit.spec.ts` — `workItemCommitScope` unit tests
- `src/mastra/agents/shared/finalise-output.spec.ts` — advisory-dissent harness fixtures
- `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` — 3 new gate-authoritative harness tests

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

The investigation findings, approach, and success criteria are internally consistent and match the implemented code. No contradictions found.

**Testing completeness (as implemented in PR #278):**
- ✅ Unit: `workItemCommitScope` — task emits `task.1`; story emits `story.1.1`; `buildCommitMessage` renders them correctly
- ✅ Harness: adverse `ac:FAIL` agent does NOT block PASS gate → reaches `accepted`
- ✅ Harness: agent `blocker.halted=true` does NOT block PASS gate → reaches `accepted`
- ✅ Harness: worst-case (`ac:FAIL` + halt) with PASS gate → reaches `accepted`
- ✅ Task.43 regression: non-acceptance bail contract intact (genuine gap still bails with `non-acceptance`)
- ✅ Full `npm test` + `npm run harness` green per PR #278

**Scope and complexity**: 3 phases, 7 files, single-sprint — appropriate size. No splitting needed.

---

## 5. Risk & Rollback Assessment

**Status:** DOCUMENTED IN FRONTMATTER ONLY

`risk_level: medium` is in frontmatter but there is no dedicated Risk Assessment section or Rollback Plan.

**Actual risk profile:**
- Medium: touches the acceptance-decision path in `finalise-step.ts` (core correctness concern)
- Mitigation: harness covers all advisory-dissent combinations; task.43 regression test preserved; change is behavioral (no API surface changes)
- Rollback: revert the 2 commits from PR #278 (both are atomic, no schema migrations)

---

## Summary of Recommendations

### Must Fix (Critical) — 1 issue

1. **Status is stale** — PR #278 merged 2026-06-28T11:09:55Z. Update `status: planned` → `status: accepted` and reflect in `updated:` date.

### Should Fix (Important) — 2 issues

2. **Create and link GitHub issue** — `github_issue:` is empty. Create issue `[Task 52] develop-task finalise & commit correctness` and write `github_issue: N` to frontmatter.

3. **Fill all missing template sections** — Add Technical Background, Scope, Breaking Changes, Implementation Plan (phases), Files Summary, Testing Strategy, Risk Assessment, Rollback Plan, Progress Tracking, References to match the template structure.

### Consider (Optional) — 2 items

4. Rename `## 4. Implementation Approach` to `## 4. Scope` to align numbering with the template (or renumber when adding the full Implementation Plan as § 6).

5. Add a `## Notes` section with the "Agent-halt-as-success" antipattern as a known lesson (useful for future diagnostics on the finalise path).

---

## Implementation Readiness Assessment

**Score:** N/A (post-implementation review)

**Code Implementation:** ✅ COMPLETE — both fixes verified in source, harness and unit tests green, PR #278 merged.

**Document Completeness:** 4/10 — significant template gaps that user has requested be filled.

**Recommendation:** NEEDS REVISION (document only — the code is correct and complete)

**Justification:** The task's implementation is exemplary — root causes were precisely identified, fixes are deterministic, and harness coverage is thorough. The document needs retrospective completion to match the template before the task can be formally finalized to `accepted`.

---

## Next Steps

1. Create GitHub issue and write `github_issue: N` to frontmatter
2. Update `status: planned` → `status: accepted`
3. Fill all missing template sections (Technical Background through Rollback Plan)
4. Update `updated:` date in frontmatter

---

## Review Metadata

- **Reviewer:** Claude Code (review-task skill)
- **Review Date:** 2026-06-28
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.52.develop-task-finalise-commit-correctness/task.52.develop-task-finalise-commit-correctness.md`
- **Architecture Docs Consulted:** `docs/architecture/concepts/`, ADR 0001, task.43 terminal contract
- **Pre-pass alignment:** `aligned` (architecture); implementation verified against PR #278 source
- **PR #278 state:** MERGED 2026-06-28T11:09:55Z
