# Task Review Report: Task 91 - Stop dropping tracked source modifications outside `lastFilesModified` from the commit

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-07-09

**Reviewed:** 2026-07-09
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD (one Critical design gap, now resolved via user decision)

---

## Executive Summary

The task's problem statement, motivation, and root-cause analysis are accurate and well-sourced against the real `src/mastra/pipeline/tools/commit.ts` code (line-level claims verified). However, the Implementation Plan's Phase 2 contains a genuine internal contradiction: Phase 1's fix (stage tracked mods outside declared scope) is immediately undone by Phase 2's unchanged over-scope "leak" guard, which will `throw` on exactly the files Phase 1 intentionally stages — converting today's silent drop into a hard commit failure. Two existing unit tests already lock in the throwing behavior that would need to change. The user has selected a resolution approach; recommendations below incorporate it.

**Critical Issues:** 1 🚨 (resolved via user decision)
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10 (post-fix)
**Recommendation:** READY TO IMPLEMENT (after applying the Step 8.5 fixes below)

---

## User Decisions & Clarifications

### Question Point: Technical & Implementation Clarifications

**Q1: Phase 1 stages tracked mods outside scope; Phase 2 keeps the over-scope "leak" throw unchanged. That throw fires on ANY staged path outside scope regardless of tracked/untracked origin — so it will immediately trip on the very files Phase 1 is trying to save, turning a silent drop into a hard failure. How should the leak guard distinguish an intentionally-staged tracked mod from a genuine leak?**
- **User Decision**: Expand the `scope` array fed into `assertStagedWithinScope` to include the full tracked-mod list (minus vendored), so the existing generic leak check naturally treats staged tracked mods as in-scope, while untracked additions stay constrained to the declared allowlist.
- **Impact**: Phase 2 needs an explicit code change (not "keep as-is"). `stageChanges` must pass `[...effectiveScope, ...trackedModList.filter(p => !isVendored(p))]` (or equivalent) as the `scope` argument to `assertStagedWithinScope`, rather than `effectiveScope` alone. This preserves the leak throw for genuinely out-of-scope **untracked** additions (the task.39 backstop) while letting Phase 1's newly-staged tracked mods pass through.

**Q2: The pre-existing scope-filtered tracked-mod `git add` block becomes redundant once Phase 1's repo-wide `git add -u` pass lands. Remove it or keep it as a no-op?**
- **User Decision**: Remove the redundant block, but keep the `trackedMods`/`trackedModList` computation (needed by `lockfileCompanions`).
- **Impact**: Phase 1's implementation steps should explicitly call out deleting the old `inScopeTrackedMods` filter + `git add -- ...inScopeTrackedMods` call (current lines ~283-286), not just adding a new pass alongside it.

**Q3: Testing Strategy only names the develop-story fullspine harness for live/integration verification, though the Overview claims the fix covers "both story and task pipelines." Add task-pipeline verification?**
- **User Decision**: Add develop-task-fullspine (task.37) verification alongside the story-pipeline run.
- **Impact**: Phase 3 / Testing Strategy should list both `npm run dogfood:cycle:story` and a develop-task-fullspine harness pass (or equivalent task-pipeline live check) as verification steps.

---

## 1. Template Structure Compliance

**Status:** PASS (one Important gap)

### Issues

#### Important
- **Missing body cross-reference link**: Frontmatter has `github_issue: 374` (verified — issue exists, open, title matches: "[Task 91] Stop dropping tracked source modifications outside lastFilesModified from the pipeline commit"), but the document body contains no `[#374](https://github.com/...)` cross-reference link, so the URL-consistency check has nothing to verify.

#### Optional
- Task frontmatter omits `## 12. Progress Tracking` / `## References` sections present in the generic task template — but this matches this repo's actual convention: sibling planned tasks (task.92, task.93) also omit them, and the accepted task.90 shows Progress Tracking is scaffolded later by the pipeline at finalise time, not authored up front. **Not a gap** — noted for completeness, no action needed.

### Recommendations

1. **Add the missing body link** `[#374](https://github.com/Gamaroff/syntact/issues/374)` near the top of the document (e.g. under the Status line). _Applied in Step 8.5._

---

## 2. Technical Accuracy

**Status:** ACCURATE (claims verified against `src/mastra/pipeline/tools/commit.ts`), with one Critical implementation-plan gap
**Hallucinations Detected:** 0

### Verification performed

- `stageChanges`'s scoped branch (task doc: "lines ~300-310") — actual scoped-staging logic spans lines 265-330; the untracked-file `git ls-files -o` staging cited is at lines 303-309. Close match.
- `assertStagedWithinScope` (task doc: "lines ~382-409") — **exact match**, function spans lines 382-409.
- Over-scope leak → `throw` (lines 392-396) and under-scope drop → logged only (lines 402-407) — confirmed exactly as described.
- `scope` assembly `[state.workItemDir ?? state.storyDir, ...(state.lastFilesModified ?? [])]` — confirmed in both `create-pr-step.ts:166` and `commit-step.ts` (task doc cited `create-pr-step.ts:165`, off by one line — trivial, see Optional below).
- `VENDORED_PREFIXES = ['.agents', '.claude']`, `DEFAULT_REPORT_PATHSPEC`, `stageFormatHeal` (task doc: "commit.ts:348-368") — **exact match**, confirms the plan's proposed pattern (top-level `.` positive + `:(exclude)` magic pathspecs) is a real, already-used pattern in this file, not invented.
- `npm run dogfood:cycle:story`, `npm run dogfood:reset`, `npm test`, `npm run typecheck`, `npm run lint` — all verified present in `package.json`.
- `github_issue: 374` — verified open on GitHub with a matching title.

No invented libraries, APIs, or file paths found.

### Issues

#### Critical (resolved via Q1)
- **Phase 2 vs. Phase 1 contradiction**: Phase 1's `git add -u` intentionally stages tracked modifications outside the declared `scope`. Phase 2 states "Keep the over-scope leak throw exactly as-is." But `assertStagedWithinScope`'s leak check (`leaked = staged.filter(p => !isWithinScope(p, scope))`, commit.ts:391) does not distinguish tracked-origin from untracked-origin staged paths — it will flag Phase 1's newly-staged out-of-scope file (e.g. `src/setupTests.ts`, the exact motivating example) as a "leak" and `throw CommitToolError`, evaluated *before* the (already-empty) drop check ever runs. This converts the bug from "silently dropped" to "commit hard-fails" — worse, not fixed.
  - **Evidence this was foreseeable but unaddressed**: the task's own Rollback Plan (§11) lists `assertStagedWithinScope` starts throwing on legitimate commits` as an *immediate-rollback trigger* — i.e., the exact failure mode was anticipated as a possible outcome, but the plan's Phase 2 text doesn't resolve it, and only discusses relaxing the **drop** predicate, never the **leak** predicate.
  - **Confirmed by existing tests** that lock in the old semantics and will need updating:
    - `commit.spec.ts:1022-1029` — "`assertStagedWithinScope` throws CommitToolError when a staged tracked path falls outside scope (over-scope leak)"
    - `commit.spec.ts:1052-1058` — "`stageChanges` scope mode THROWS when staging leaks an out-of-scope tracked path (guard wired into `stageChanges`)"
  - **Resolution (per Q1)**: expand the `scope` array passed to `assertStagedWithinScope` to include the tracked-mod set (minus vendored), so the leak check naturally exempts intentionally-staged tracked mods while still throwing on genuinely out-of-scope **untracked**/vendored paths.

### Recommendations (Based on User Decisions)

1. **Rewrite Phase 2** to explicitly compute an expanded scope for the guard call: `const guardScope = [...effectiveScope, ...trackedModList.filter((p) => !isVendored(p))]`, then `assertStagedWithinScope({ workingDir, scope: guardScope, runGit, log })`. _Per Q1._
2. **Update the two existing tests** (`commit.spec.ts:1022`, `commit.spec.ts:1052`) to reflect the new semantics: a staged tracked path outside the *declared* scope but inside the *expanded guard scope* must NOT throw; only a staged **untracked**/vendored path outside scope still throws. _Per Q1._
3. **Fix the line-number citation** `create-pr-step.ts:165` → `:166` in the Technical Background section. _Optional, applied in Step 8.5._

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (now addressed via user decisions)

### Issues

#### Important
- **Phase 1 doesn't address the now-redundant narrow tracked-mod staging block**: once the repo-wide `git add -u` pass is added, the existing scope-filtered `inScopeTrackedMods` computation + `git add -- ...inScopeTrackedMods` call (commit.ts lines ~283-286) stages a strict subset of what the new pass already stages. The plan doesn't say whether to remove it.
  - **Resolution (per Q2)**: remove the redundant filter+add; keep the `trackedMods`/`trackedModList` computation (still required by `lockfileCompanions`).

- **Testing Strategy under-covers the task pipeline**: the Overview explicitly scopes the fix to "both story and task pipelines" (accurate — `stageChanges` is called from `create-pr-step.ts`, `commit-step.ts`, and `qa-loop-body-step.ts`, all shared across story/task pipelines), but Phase 3 / Testing Strategy's live verification only names `npm run dogfood:cycle:story`.
  - **Resolution (per Q3)**: add develop-task-fullspine (task.37) verification alongside the story-pipeline dogfood run.

### Recommendations (Based on User Decisions)

1. **Amend Phase 1's checklist** to add: "Remove the now-redundant scope-filtered tracked-mod `git add` (keep `trackedMods`/`trackedModList` computation for `lockfileCompanions`)." _Per Q2._
2. **Amend Phase 3 / Testing Strategy** to add a task-pipeline live verification step (develop-task-fullspine harness or `npm run dogfood:cycle -- --kind task`) alongside the existing story-pipeline check. _Per Q3._

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview, Motivation, and Implementation Plan align on the root cause and fix direction.
- Files Summary (`commit.ts`, `commit.spec.ts`) matches the files touched across all three phases.
- Success Criteria map cleanly to the three "Key deliverables" in the Overview.
- Scope is appropriately small (3 phases, 2 files, 4h/8h-range effort) — no need to split into sub-tasks.
- No Mermaid diagrams present; none needed — the fix is a small, prose-describable pathspec change, not a data shape or complex branching flow.

No inconsistencies found beyond the Critical/Important issues already listed above.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (Risk Assessment section should be updated to reflect the Q1 resolution)

### Issues

#### Important
- The MEDIUM risk section ("reopening the vendored-artifact leak") and LOW risk section (incidental dirty file) don't name the actual highest-probability failure mode uncovered in this review: Phase 2 as originally written would make `assertStagedWithinScope` throw on the very tracked mods Phase 1 stages. The Rollback Plan's trigger list *implicitly* anticipates this ("`assertStagedWithinScope` starts throwing on legitimate commits") but the Risk Assessment section doesn't call it out as a designed-for risk with a mitigation — because, prior to Q1, there was no mitigation; it was an open contradiction.

### Recommendations

1. **Add a risk entry**: "Guard scope mismatch — the leak-check must be updated in the same change as the staging fix, or every scoped commit throws." Mitigation: Phase 2 now explicitly expands the guard's scope input (per Q1) in the same commit as Phase 1's staging change, so the two can't land independently or diverge. _Applied in Step 8.5._

---

## Summary of Recommendations

### Must Fix (Critical) - 1 issue

1. Rewrite Phase 2 to expand the scope fed into `assertStagedWithinScope` (tracked mods minus vendored ∪ declared scope) instead of leaving the leak check unchanged — otherwise Phase 1's fix immediately self-defeats via a hard `CommitToolError` throw. _Per Q1._

### Should Fix (Important) - 3 issues

1. Update `commit.spec.ts:1022` and `:1052` to reflect the new leak-check semantics (tracked-mod-outside-scope no longer throws; untracked/vendored-outside-scope still does). _Per Q1._
2. Remove the now-redundant scope-filtered tracked-mod `git add` block in Phase 1 once the repo-wide pass is added; keep the `trackedMods` computation for `lockfileCompanions`. _Per Q2._
3. Add develop-task-fullspine (task.37) live verification to Phase 3 / Testing Strategy, alongside the existing story-pipeline check. _Per Q3._

### Consider (Optional) - 2 items

1. Add the missing `[#374](...)` body cross-reference link for the linked GitHub issue.
2. Fix the `create-pr-step.ts:165` → `:166` line-number citation.

---

## Implementation Readiness Assessment

**Score:** 9/10 (post-fix; 5/10 pre-fix due to the Phase 2 contradiction)

**Scoring Breakdown:**

- Template Compliance: 9/10
- Technical Accuracy: 10/10 (all verifiable claims checked out; the Critical issue was a plan-completeness gap, not a factual error)
- Implementation Clarity: 8/10 (post-fix; Phase 2 now has a concrete, correct approach)
- Consistency: 9/10
- Risk Management: 8/10 (post-fix, once the new risk entry is added)

**Confidence Level for Successful Implementation:** High (post-fix)

**Recommendation:**

- ✅ **READY TO IMPLEMENT** once the Step 8.5 fixes are applied to the task and plan documents. The root-cause analysis, technical background, and success criteria are solid and well-sourced; the one blocking gap (Phase 2's guard contradiction) has a clear, user-approved resolution.

**Justification:** The task correctly diagnoses a real bug with accurate code citations. The single Critical issue was that the *fix itself* as originally planned would not work — it would trade a silent-drop bug for a hard-failure bug. That gap is now closed by the user's chosen resolution (expand the guard's scope input), which is a small, well-scoped change consistent with the file's existing patterns (`effectiveScope`, `lockfileCompanions`).

---

## Next Steps

1. Apply the Step 8.5 document fixes (Phase 2 rewrite, Phase 1 dead-code removal note, Phase 3 task-harness addition, risk entry, body link, line-number fix).
2. Run `/develop` — implement Phase 1 (repo-wide tracked-mod staging + old-block removal), Phase 2 (expanded-scope guard call), Phase 3 (updated + new spec cases, both story and task live verification).
3. Watch specifically for `commit.spec.ts:1022`/`:1052` during implementation — they must be rewritten, not left failing or deleted without replacement coverage.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-09
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.91.commit-staging-tracked-mods-completeness/task.91.commit-staging-tracked-mods-completeness.md`
- **Plan File:** `docs/tasks/task.91.commit-staging-tracked-mods-completeness/task.91.plan.commit-staging-tracked-mods-completeness.md`
- **Source Verified:** `src/mastra/pipeline/tools/commit.ts`, `src/mastra/pipeline/tools/commit.spec.ts`, `src/mastra/pipeline/steps/create-pr-step.ts`, `src/mastra/pipeline/steps/commit-step.ts`, `package.json`, GitHub issue #374
- **Branch:** `feature/task.91.commit-staging-tracked-mods-completeness` (base: `develop`)
