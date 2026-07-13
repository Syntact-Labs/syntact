# Task Review Report: Task 45 — Dogfood scaffold: exclude vendored tooling from prettier/vitest

**Reviewed:** 2026-06-26
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD (sound intent; scope framing and Phase-2 specificity need tightening)

> **Implementation Status**: ✅ All 3 Important + 4 Optional recommendations implemented — 2026-06-26

---

## Executive Summary

The task correctly diagnoses a real dogfood-scaffold problem (vendored `.claude/skills` → `.agents/skills` symlink polluting vitest + prettier runs) and proposes the right two-part fix: ignore the vendored tree in prettier and codify both exclusions in `dogfood-test-repo.md`. The core finding is accurate and well-sourced. The main weaknesses are **scope framing** — Phase 1 edits an *external* repo (`syntact-dogfood`) that a `/develop-task` run on syntact cannot touch — and **under-specification** of the Phase 2 doc edit (no exact `.prettierignore` entries or vitest `include`/`exclude` to insert).

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 7/10 (→ 9/10 after the agreed fixes are applied)
**Recommendation:** NEEDS REVISION → READY TO IMPLEMENT once fixes applied

---

## User Decisions & Clarifications

### Question Point 1: Scope & Structure

**Q1: Phase 1 edits `syntact-dogfood`'s `.prettierignore` — an external repo. How should the task represent this?**
- **User Decision:** Mark Phase 1 external/manual.
- **Impact:** Phase 1 is reframed as an out-of-pipeline manual action in the dogfood repo. The only syntact-PR deliverable is the Phase 2 doc edit. Files Summary / Testing / Success Criteria are split into "syntact deliverable" vs "dogfood-repo verification".

**Q2: Where should the prettier ignore + scoped vitest config live so a fresh dogfood repo is green out of the box?**
- **User Decision:** Ship in Step 1 scaffold.
- **Impact:** The doc update adds `.prettierignore` and the scoped `vite.config.ts` `test.include`/`exclude` to the default Step 1 scaffold, with a note that prettier itself only matters once `task.1.eslint-prettier-config` is developed.

### Question Point 2: Tracker

**Q3: No linked GitHub issue — create one?**
- **User Decision:** Sync to GitHub.
- **Impact:** Issue [#263](https://github.com/Gamaroff/syntact/issues/263) created, added to the project board, `github_issue: 263` written to frontmatter, body cross-reference link added.

### Question Point 3: Output

**Q4: Output format?**
- **User Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (minor)

### Important
- None.

### Optional
- **Missing `## Progress Tracking` section** — the task template includes one; absent here.
- **Missing `## References` section** — task.39 (source) and task.42 (related commit-staging fix) are cited inline but not collected into a References block.
- File naming (`task.45.dogfood-prettierignore-vendored.md`) ✅ compliant (DOTS for structure, hyphens in name).
- Frontmatter complete: `status`, `priority`, `estimated_effort_hours`, `risk_level` all present. Status is frontmatter-driven (`status: planned`) per this repo's task convention — ✅ acceptable (no `**Status:**` body field required).

### Recommendations
1. Add lightweight `## Progress Tracking` and `## References` sections — _Optional._

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

### Verified claims
- `.claude/skills` → `.agents/skills` git-tracked symlink: ✅ matches the agent-agnostic tooling layout (`.agents/` canonical, `.claude/*` symlinks).
- Source FIX-4 / task.39 controlled run: ✅ `docs/tasks/task.39.dogfood-controlled-run` exists.
- task.42 commit-staging fix: ✅ `docs/tasks/task.42.commit-staging-scope-fix` exists.
- `prettier --check .` checks the whole tree and a `.prettierignore` that omits `.agents`/`.claude` lets the unformatted vendored tree fail `format:check`: ✅ accurate prettier behaviour.
- vitest default globs follow the symlink and pick up vendored spec files absent a scoped `include`: ✅ accurate.

### Note (not a hallucination — a documentation reality)
- The external commit `d5b27e9` (scoped `vite.config.ts`) cannot be verified from this repo (it lives in `syntact-dogfood`). Treated as an external reference, not a syntact artifact.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

### Important
- **[I-1] Phase 1 is not actionable in a syntact `/develop-task` run.** Phase 1 ("Add `.agents`/`.claude` to `syntact-dogfood`'s `.prettierignore`") edits an **external** repository. The develop-task pipeline operates on syntact's checkout; it cannot edit the dogfood repo, and could be misled into creating a stray `.prettierignore` at syntact root. _Per Q1: reframe Phase 1 as an external/manual action; mark the doc edit (Phase 2) as the sole syntact deliverable._
- **[I-2] Phase 2 is under-specified.** "Update the doc so the scaffold includes the scoped vitest config and the prettier ignore" gives no concrete content. The current doc's `vite.config.ts` (line 129) shows no `test.include`/`exclude`, and Step 1 lists no `.prettierignore`. A developer must guess the exact values. _Provide the literal entries to insert (see Recommendations)._

### Recommendations (Based on User Decisions)
1. **Reframe Phase 1** as "External / manual (dogfood repo)" and Phase 2 as "Syntact deliverable (doc)" — _Per Q1._
2. **Specify Phase 2 content explicitly** — _Per Q2:_
   - Add a `.prettierignore` row to the Step 1 scaffold file table with entries: `node_modules`, `dist`, `coverage`, `.agents`, `.claude`.
   - Update the `vite.config.ts` row to document `test.include: ['src/**/*.{test,spec}.{ts,tsx}']` (and/or `exclude: ['.agents/**', '.claude/**', 'node_modules', 'dist']`) so the test scope no longer follows the vendored symlink.
   - Add a note that prettier/`format:check` is introduced by `task.1.eslint-prettier-config`, so the shipped `.prettierignore` is harmless-but-inert until that task runs.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

### Important
- **[I-3] "Green from the first commit" vs. no prettier in the scaffold.** The Motivation and Success Criteria assert `format:check` is green "out of the box," but `dogfood-test-repo.md` Step 1 ships **no** prettier — `format:check` only exists after the pipeline develops `task.1.eslint-prettier-config`. The claim is only true *after* task.1. _Per Q2: ship the `.prettierignore` in the Step 1 scaffold and explicitly note that `format:check` itself arrives with task.1._

### Optional
- **Success Criteria conflate two repos.** Criteria #1, #2, #4 verify the **external dogfood repo**; only #3 (doc documents both exclusions) is verifiable in a syntact PR. Split them into "syntact-PR-verifiable" vs "dogfood-repo manual verification" so QA/finalise on the syntact side doesn't block on external checks.
- **Files Summary** "confirm `vite.config.ts` from `d5b27e9`" refers to the external repo — clarify the syntact deliverable is doc-only.

### Testing Strategy
- Accurate for the dogfood repo (`npm test` + `npm run format:check` exit 0 from a fresh clone) but should note that the *syntact-side* test is a doc review only — there is no code to unit-test here.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk level LOW is correct: ignore-file + doc edits, throwaway target repo, no breaking changes.
- Rollback ("revert the `.prettierignore` and doc edits") is sufficient.
- No mermaid diagram needed — the change has no data shape or non-trivial branching logic.

---

## Summary of Recommendations

### Should Fix (Important) — 3
1. **[I-1]** Reframe Phase 1 as external/manual; Phase 2 (doc) is the sole syntact deliverable. _(Q1)_
2. **[I-2]** Specify the exact `.prettierignore` entries and vitest `include`/`exclude` to add to the doc. _(Q2)_
3. **[I-3]** Reconcile "green out of the box" with the fact that prettier/`format:check` arrives via task.1; ship the ignore in Step 1 and note this. _(Q2)_
4. **[resolved]** Missing `github_issue` — synced to GitHub #263.

### Consider (Optional) — 4
1. Split Success Criteria into syntact-PR-verifiable vs dogfood-repo manual.
2. Clarify Files Summary that the syntact deliverable is doc-only.
3. Add `## Progress Tracking` and `## References` sections.
4. Note in Testing Strategy that the syntact-side check is a doc review.

---

## Implementation Readiness Assessment

**Score:** 7/10 (→ 9/10 after fixes)

**Scoring Breakdown:**
- Template Compliance: 8/10
- Technical Accuracy: 10/10
- Implementation Clarity: 5/10 (Phase 1 mis-scoped, Phase 2 vague)
- Consistency: 6/10 (green-out-of-box vs no-prettier tension)
- Risk Management: 10/10

**Confidence Level for Successful Implementation:** High (after fixes)

**Recommendation:** ⚠️ **NEEDS REVISION** — sound task, but Phase 1 scope and Phase 2 specificity must be corrected before a `/develop-task` run, or the pipeline will mis-target. After the agreed fixes: ✅ READY TO IMPLEMENT.

---

## Next Steps

1. Apply the Important fixes (Phase 1 reframe, Phase 2 concrete content, green-out-of-box reconciliation).
2. Optionally add Progress Tracking / References and split success criteria.
3. Promote status to `ready-for-development`.
4. Run `/develop-task` — note it will only execute the Phase 2 doc edit; perform Phase 1 manually in the `syntact-dogfood` repo.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.45.dogfood-prettierignore-vendored/task.45.dogfood-prettierignore-vendored.md`
- **Docs Consulted:** `docs/development/dogfood-test-repo.md`, `project.yml`, task.39 / task.42 directories
- **Tracker:** GitHub #263
