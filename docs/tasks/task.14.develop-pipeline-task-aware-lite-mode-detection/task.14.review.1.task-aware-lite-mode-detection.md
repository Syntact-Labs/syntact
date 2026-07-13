---
id: task.14.review.1
title: "Review Report: Develop-pipeline task-aware lite-mode detection"
type: review
task-ref: task.14.develop-pipeline-task-aware-lite-mode-detection.md
reviewed: 2026-06-19
---

# Task Review Report: Task 14 — Develop-pipeline task-aware lite-mode detection

**Reviewed:** 2026-06-19
**Review Depth:** Thorough
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD (after fixes)

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-06-19

---

## Executive Summary

This is an unusually high-quality, well-sourced task: every code citation (file, line number, regex,
and the silent-fallthrough behaviour) was verified against the live source and is **accurate**. The
review surfaced one *blocking* problem the plan did not address — the AC/SC change lands in a module that
cannot be unit-tested under the strip-types runner — and one *contract* gap where the plan's own code
quietly broke the task's "byte-equivalent for stories" guarantee. Both are now fixed in the task and plan.

**Critical Issues:** 1 🚨 (resolved)
**Important Issues:** 1 ⚠️ (resolved)
**Optional Improvements:** 3 💡 (1 resolved, 2 noted)

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

**Q1 — Output format:** Comprehensive report. → This file.

**Q2 — Critical (AC/SC testability):** Extract a pure helper.
→ Phase 2 now extracts `parseSuccessCriteria` into `lite-mode-inputs.ts`; the step delegates to it.

**Q3 — Important (story byte-equivalence):** Branch the count per section.
→ Phase 1 keeps the `Task\b` matcher on the story branch; only the Progress-Tracking branch counts bare
checkboxes.

**Q4 — Tracker:** Sync now. → Created and linked GitHub issue
[#206](https://github.com/Gamaroff/syntact/issues/206); added to project board #2; priority field set to
P1; `github_issue: 206` written to frontmatter with a body cross-reference link.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan,
Progress Tracking, Change Log). Filename follows `task.{id}.{name}.md` with dot separators. Frontmatter
complete (`status`, `priority`, `estimated_effort_hours: 4`, `risk_level: low`). No unfilled placeholders.

- **Important (resolved):** Tracker linkage was missing (`jira_key`/`github_issue` absent). → Linked
  GitHub issue #206.

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations detected: 0**

Every technical claim was cross-checked against the live source:

| Claim in task | Verified |
|---|---|
| `parseTaskCount` slices `## Tasks / Subtasks` (`lite-mode-inputs.ts:31`) | ✅ line 31–32 |
| `parseModuleCount` slices `### File Locations`, default `1` (`:64`) | ✅ line 64–75 |
| `decideLiteMode` three-condition rule (`detect-lite-mode.ts:31`) | ✅ line 31–36 |
| AC header regex `^##\s+acceptance criteria\s*$` (`detect-lite-mode-step.ts:55`) | ✅ line 55 |
| `acCount` counts `^\d+\.\s` only (`:63`) | ✅ line 63 |
| `shouldRunTraceabilityMapper` requires `hasSuccessCriteriaTable===true` (`lite-mode-check.ts:15`) | ✅ |
| Task docs use `## Progress Tracking` / `## 7. Files Summary` / `## 9. Success Criteria` | ✅ (task.14 self-consistent) |

- **Optional (resolved):** The "13 docs in `docs/tasks/`" inventory was stale — there are now **43** task
  docs. The substantive claim still holds: **0** task docs use `## Tasks / Subtasks` or
  `### File Locations`; the only repo-wide `## Acceptance Criteria` match is a `sprint-review-summary.md`
  artifact, not a task doc. → Count corrected to 43 with the artifact caveat.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

Phases are concrete, file-scoped, and risk-rated; the layering constraint (`pipelines/` → `pipeline/`
one-way; keep parsers import-free) is correctly stated and respected.

### 🚨 Critical (resolved) — Phase 2 was not unit-testable as written

The AC/SC header-match + item-count logic lives **inline in `detect-lite-mode-step.ts`**, which
`import`s `@mastra/core/workflows`. The test command is
`node --experimental-strip-types --test "src/**/*.spec.ts"`; that module cannot load under strip-types,
has **no** `.spec.ts`, and cannot have one (the documented `test-runner-strip-types-constraints`). The
original Phase 3 added fixtures only to `detect-lite-mode.spec.ts` and `lite-mode-check.spec.ts` —
**neither exercises the code Phase 2 edits**, so the AC/SC success criteria would have been unverifiable.

**Fix applied:** Phase 2 now extracts the logic into a pure, import-free
`parseSuccessCriteria(content)` helper in `lite-mode-inputs.ts`; the step becomes thin delegation
(byte-equivalent output). Phase 3 tests the helper directly. This mirrors the existing
`parseLiteModeInputs` pattern and the `story-status.ts` precedent.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fixes)

### ⚠️ Important (resolved) — "byte-equivalent for stories" was contradicted by the plan's own code

The task guarantees the develop-story path stays **byte-equivalent** ("additive alternation only"). But
the plan's Phase 1 `parseTaskCount` relaxed the **shared** item-count regex from
`/^- \[[ xX]\]\s+\*?\*?Task\b/gm` to `/^- \[[ xX]\]\s+/gm`. That change applies to the story branch too —
dropping the `Task\b` anchor would change `taskCount` for any story whose `## Tasks / Subtasks` contains a
non-`Task` top-level checkbox. Existing fixtures pass only because all their rows happen to be
`Task`-labelled; the guarantee was nonetheless broken in principle.

**Fix applied:** Phase 1 now **branches the count by matched section** — the story branch keeps the
`Task\b` matcher unchanged; only the `## Progress Tracking` branch counts bare checkboxes. Phase 3 adds a
story fixture with a non-`Task` top-level checkbox as a regression guard.

### 💡 Optional (noted, not blocking) — Progress-Tracking count semantics vary by doc shape

`parseTaskCount` over `## Progress Tracking` counts **phases** for flat docs (task.14 → 3) but **leaf
tasks** for template-nested docs (`### Phase N` with sub-items). The `< 3` threshold is calibrated for
story Tasks. The divergence is benign — it biases toward `standard` (more QA depth, the safe direction) —
but the developer should be aware the analogy is "phases ≈ tasks," not exact. No change required.

### 💡 Optional (noted) — `parseModuleCount` over Files Summary may include non-code paths

Files Summary often lists test specs and doc paths (e.g. `docs/...`). Paths without a `/` (e.g.
`CHANGELOG.md`) are already filtered, but a task touching both code and `docs/` would count two module
roots → `standard`. Conservative and acceptable; flag only if false-`standard` classifications appear.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk section correctly rates the work Low and identifies the two real hazards (over-broad heading match;
story regression) with proportionate mitigations. Rollback plan is realistic: the decision helpers are
untouched, so reverting the input parsers fully restores prior behaviour; Phase 1 and Phase 2 are
independently revertible. Triggers (any story spec fails; `tsc`/strip-types breaks) are concrete and
testable.

- The extraction fix (Q2) *strengthens* rollback: the AC/SC change is now isolated in a pure helper with
  its own spec, so a regression is caught at unit level rather than only via the harness.

---

## Summary of Recommendations

### Must Fix (Critical) — 1, resolved
1. ✅ Extract AC/SC parsing into a pure `parseSuccessCriteria` helper so Phase 2 is unit-testable under
   the strip-types runner. *(Per Q2.)*

### Should Fix (Important) — 1, resolved
1. ✅ Branch `parseTaskCount` per matched section to keep the story path byte-equivalent; add a
   non-`Task`-checkbox story regression fixture. *(Per Q3.)*

### Consider (Optional) — 3
1. ✅ Correct the stale "13 docs" inventory claim (→ 43, with the sprint-review caveat).
2. 💡 Document that Progress-Tracking counting means "phases" for flat task docs. *(Noted in Phase 1.)*
3. 💡 Be aware `parseModuleCount` over Files Summary may count `docs/` paths as a second module root.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10 (zero hallucinations; every citation verified)
- Implementation Clarity: 9/10 (now testable; phases concrete)
- Consistency: 9/10 (byte-equivalence guarantee now honoured by the code)
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical or important issues remain open; the two
substantive findings are corrected in both the task and the plan, and the change is now fully unit-testable.

---

## Next Steps

1. `/develop-task docs/tasks/task.14.develop-pipeline-task-aware-lite-mode-detection/task.14.develop-pipeline-task-aware-lite-mode-detection.md`
2. Implement Phase 1 → 2 → 3 in order; keep the `pipeline/` parsers import-free.
3. Confirm `npm test` green (including the new `parseSuccessCriteria` and story-regression cases) and
   `npx tsc --noEmit` clean before opening the PR.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-19
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.14.develop-pipeline-task-aware-lite-mode-detection/task.14.develop-pipeline-task-aware-lite-mode-detection.md`
- **Source Verified:** `lite-mode-inputs.ts`, `detect-lite-mode-step.ts`, `detect-lite-mode.ts`,
  `lite-mode-check.ts`, `detect-lite-mode.spec.ts`, `lite-mode-check.spec.ts`, `package.json`
- **Tracker:** GitHub issue [#206](https://github.com/Gamaroff/syntact/issues/206)
</content>
</invoke>
