# Task Review Report: Task 23 — Deduplicate the develop-task / develop-story resolve step + helper into a shared neutral module

**Reviewed:** 2026-06-20
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** NEEDS IMPROVEMENT (high-quality plan undermined by a factually-stale core premise; fixes are mechanical)

> **Implementation Status**: ✅ All Critical + Important recommendations (C1, I1, I2; I3 resolved during review) implemented in the task document — 2026-06-20. Optional items O1–O3 left for author discretion.

---

## Executive Summary

Task 23 is a well-structured, well-motivated behaviour-preserving refactor with a clear scope boundary, solid risk analysis, and a phased plan. However, its **central technical premise is factually wrong for the post-task.22 baseline it claims to describe**: it asserts that `ResolveFsOps` / `matchGlob` / `globToRegExp` are "already shared (no dup)" under `src/mastra/pipeline/steps/` and should be "reused, not copied". In reality, **task.22 moved them into `src/mastra/pipelines/develop-story/resolve-story.ts`**, and the task pipeline reaches **across the pipeline boundary** to import them from the story pipeline. Taken literally, the task would under-scope the work and leave a `develop-task → develop-story` coupling in place — the opposite of the "single source of truth" goal it states.

**Critical Issues:** 1 🚨
**Important Issues:** 3 ⚠️ (one resolved during review)
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 6.5/10 (pre-fix) → ~8.5/10 after the agreed fixes
**Recommendation:** NEEDS REVISION → READY once the re-scope fixes are applied

---

## Decisions Log

```
Branch setup:
  - Started on: develop
  - Now on:     feature/task.23.resolve-work-item-dedup
  - Base:       develop
  - Epic branch: N/A
  - Auto-skip:  false
```

Tracker: **GitHub** (resolved via `resolve-platform.sh`). Task had no `github_issue`; user chose **Sync to GitHub** → issue **[#222](https://github.com/Gamaroff/syntact/issues/222)** created, added to "Syntact Project" board, estimate 5h set, `github_issue: 222` + body link written to the task. (Board Priority single-select option for `low`/`P3` not present — non-blocking; the `priority:low` label is on the issue.)

---

## User Decisions & Clarifications

### Question Point 2: Technical & Implementation

**Q1: The task's core premise (§3/§4/§7) says `ResolveFsOps`/`matchGlob`/`globToRegExp` are "already shared in `pipeline/steps/`" and should be "reused, not copied". In reality task.22 moved them to `pipelines/develop-story/resolve-story.ts` and `develop-task` cross-imports them. Re-scope to move them into the neutral module and sever the cross-import?**
- **User Decision:** **Yes — move + sever cross-import.**
- **Impact:** The refactor must also (a) move `ResolveFsOps` + `matchGlob` + `globToRegExp` into the new neutral module, and (b) repoint `resolve-task.ts` / `resolve-task-step.ts` / `resolve-task.spec.ts` **and** `resolve-story.ts` / `resolve-story-step.ts` / `resolve-story.spec.ts` at it — eliminating every `develop-task → develop-story` import. This becomes the highest-value deliverable, not a "reference only / no change".

### Question Point 1: Structure & Scope

**Q2: No linked GitHub issue — create one now? (platform: GitHub)**
- **User Decision:** **Sync to GitHub.**
- **Impact:** Issue #222 created and linked; the "missing tracker linkage" Important gap (I3) is resolved.

---

## 1. Template Structure Compliance

**Status:** PASS (with one gap, now resolved)

- ✅ Filename `task.23.resolve-work-item-dedup.md` follows `task.{n}.{kebab-name}.md`.
- ✅ All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, Change Log).
- ✅ Metadata complete: `status: planned`, `priority: Low`, `estimated_effort_hours: 5`, `risk_level: medium`, dependency on task.22 recorded.
- ✅ No `[TBD]`/`[TODO]`/placeholder markers.
- ⚠️→✅ **Tracker linkage** (I3): `github_issue` was absent. **Resolved** during review — issue #222 created and written to frontmatter + body.
- ✅ Registry consistent: `docs/tasks/task-registry.md` row 23 present (`📋 Planned`), Next-Available = 24.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations / stale claims detected:** 2 (one Critical, one Important)

### 🚨 Critical

**C1 — Shared deps are mis-located; the "already shared / reuse, not copy" premise is stale.**
- **Locations:** §3 "Current state (after task.22 consolidation)" code block (`already shared (no dup): pipeline/steps/{ResolveFsOps, matchGlob, globToRegExp}`); §4 In scope bullet 3 ("Reuse the already-shared `ResolveFsOps`, `matchGlob`, `globToRegExp` … do not re-introduce copies"); §7 Reference only ("`src/mastra/pipeline/steps/` shared `ResolveFsOps` / `matchGlob` / `globToRegExp` — reused, not copied").
- **Reality (verified):**
  - `ResolveFsOps`, `globToRegExp`, `matchGlob` are **defined in `src/mastra/pipelines/develop-story/resolve-story.ts`** (lines 37–44, 66–89, 92–94) — **not** in `pipeline/steps/`. task.22 (commit `36583a2`) moved `resolve-story.ts` *out* of `pipeline/steps/` into `pipelines/develop-story/`.
  - The **task pipeline imports them across the boundary** from the story pipeline:
    - `resolve-task.ts:2` → `import type { ResolveFsOps } from '../develop-story/resolve-story.ts'`
    - `resolve-task-step.ts:7` → `import { matchGlob, type ResolveFsOps } from '../develop-story/resolve-story'`
    - `resolve-task.spec.ts:5` → `import { matchGlob, type ResolveFsOps } from '../develop-story/resolve-story.ts'`
  - `develop-story` imports nothing from `develop-task` (one-directional coupling).
- **Why it matters:** The instruction "reuse the already-shared … do not re-introduce copies / reference only / no change" tells the implementer to **leave** these in `resolve-story.ts` and keep the `develop-task → develop-story` import. That contradicts the task's own stated goal (one neutral source of truth; eliminate the drift surface) and the documented `pipeline/` (neutral) vs `pipelines/` (per-work-item) layering (`docs/architecture/.../source-tree.md`; imports must flow `pipelines/ → pipeline/`, never sideways).
- **Recommendation (per Q1 = "Yes"):** Rewrite the three locations to state the true baseline and **add the move + sever as in-scope deliverables**:
  - §3: replace the "already shared … pipeline/steps/" line with "Currently in `develop-story/resolve-story.ts`; cross-imported by the task side — to be moved into the neutral module."
  - §4 In scope: change "Reuse the already-shared …" to "**Move** `ResolveFsOps` / `matchGlob` / `globToRegExp` into the neutral module and **repoint both pipelines** at it, eliminating the `develop-task → develop-story` import."
  - §7: move those three out of "Reference only (no change)" — `resolve-story.ts` is now **Modified**.
  - Add a Success Criterion: "No `develop-task → develop-story` import remains."

### ⚠️ Important

**I1 — `walk()` / `escapeRegExp()` are misattributed to the resolve *helpers*; glob helpers mis-described as duplicated inline.**
- **Locations:** §2.1 ("identical `walk()`, `escapeRegExp()`, `realFsOps` pattern" — attributed broadly to the resolve steps, which is correct) and especially §2.2 ("the surrounding **~100 lines of `walk` + classification + glob-matching + frontmatter parsing are duplicated inline**" — attributed to the *helper* files `resolve-task.ts` / story helper).
- **Reality (verified):**
  - `walk()` is duplicated **verbatim** in the two **-step.ts** files only: `resolve-task-step.ts:24` and `resolve-story-step.ts:22`. It does **not** appear in `resolve-task.ts` or `resolve-story.ts`.
  - `escapeRegExp` is duplicated **verbatim** in `resolve-task-step.ts:39` and `resolve-story-step.ts:37` (again, the step files, not the helpers).
  - `matchGlob` / `globToRegExp` are a **single definition in `resolve-story.ts`** that the task side imports — they are **not** "duplicated inline" in `resolve-task.ts` (which never references them; it calls `fsOps.glob(...)`).
- **Recommendation:** Correct §2 to locate `walk()`/`escapeRegExp()` in the **-step.ts** files and the `realFsOps` shape (whose only delta is the candidate-filter regex `^task\.\d+\.` vs `^story\.\d+\.\d+\.`); and describe `matchGlob`/`globToRegExp` as a story-side single definition consumed via cross-import (folds into C1), not inline helper duplication. The genuinely helper-level shared structure is: `stripTrailingSlash`, the `unresolved(...)` factory, `isCanonical{Task,Story}File`, the `classify*` structure, the frontmatter regex, and the status-gating switch — which §3 already characterises well.

**I2 — `resolve-story.spec.ts` already exists; it is listed as a file to *add*.**
- **Locations:** §1 deliverable 3 ("a `resolve-story` spec covers the story-only branches"); §4 In scope ("add/relocate a `resolve-story` spec"); §7 **Added** item 3 ("`…/develop-story/resolve-story.spec.ts` — story-only branch coverage (if not present)").
- **Reality (verified):** `src/mastra/pipelines/develop-story/resolve-story.spec.ts` exists (≈9.2 KB) and already covers the story-only branches — `epic:` precondition (AC4), parent-epic-not-found (AC2), `deriveStoryBranch`, status normalisation/gating, FR21 re-rooting.
- **Recommendation:** Reclassify from **Added** to **Modified** ("extend `resolve-story.spec.ts` only if the slimming opens coverage gaps; otherwise keep green"). Move §7 item 3 out of the "Added" list. The "(if not present)" hedge partially covers this but §1/§4 read as a definite new deliverable.

**I3 — Missing GitHub issue linkage. ✅ RESOLVED during review** (issue #222 created + linked).

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (tied to C1)

- ✅ Four phases with explicit files, checkboxes, and per-phase risk levels; a developer can largely follow it.
- ✅ Phase 1 (precise line-diff) is the right first move and de-risks the extraction.
- 🚨 **Phase 2/3 do not address the cross-import severing** the goal requires (C1): Phase 2 says "Move `walk()` + `escapeRegExp()` verbatim" and "extract the … scaffold", but never mentions moving `ResolveFsOps`/`matchGlob`/`globToRegExp`; Phase 3 ("slim the wrappers … preserve the exact written-field set") never mentions repointing the task-side imports off `develop-story`. **Recommendation:** add to Phase 2 "Move `ResolveFsOps`/`matchGlob`/`globToRegExp` into the neutral module"; add to Phase 3 "Repoint `resolve-task.ts`/`-step.ts`/`-spec.ts` and `resolve-story.ts`/`-step.ts`/`-spec.ts` at the neutral module; assert no `develop-task → develop-story` import remains (e.g. `grep -rn develop-story src/mastra/pipelines/develop-task`)."
- ⚠️ Phase 2 wording "Move `walk()` … verbatim" should name the **source** (the two **-step.ts** files), per I1, so the implementer doesn't hunt for them in the helpers.
- ✅ Phase 4 verification gates (typecheck/lint/test + both harnesses) are appropriate.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (all flow from C1 / I1 / I2)

- 🚨 Internal inconsistency: §1 ("single neutral module … the ref-classification / canonical-file / frontmatter-status structure") aligns with the goal, but §4/§7 explicitly **exclude** the fs-ops/glob helpers from the move — so the "single source of truth" claim is not actually delivered by the written scope. The Q1 re-scope reconciles this.
- ⚠️ §7 "Added" vs reality (I2): `resolve-story.spec.ts` exists.
- ✅ Scope/complexity: 4 phases, ~5h, a single concern (resolve dedup). **Appropriately sized** — no split needed.
- ✅ Out-of-scope section is excellent: deferring the six-agent merge is correctly justified by the Mastra registry constraint (distinct `id`s must coexist at module-load), not treated as removable duplication.
- ✅ Testing Strategy (unit + behaviour-equivalence snapshot + harness) is coherent and matches the repo's strip-types constraints.

### Mermaid (Step 6.5)
No diagrams present. The task is a code-dedup refactor whose prose conveys the structure clearly — **absence is acceptable**; no diagram recommended.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (one addition recommended)

- ✅ Risks well-identified: over-abstraction, behavioural drift (glob recursion / status normalisation / written fields), strip-types breakage — each with an actionable mitigation.
- ✅ Rollback plan is realistic: revert the refactor commit → resolvers return to the task.22 state; partial single-wrapper revert; clear triggers (any resolve-spec / harness delta).
- 💡 **Add a risk** for the newly-scoped import repoint (C1): "Incomplete repoint leaves a dangling `develop-story` import or a broken type-only import under the strip-types runner." Mitigation: the `grep` assertion above + `npm run typecheck` (already in Phase 4).

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. **C1** — Rewrite §3/§4/§7 to reflect the true post-task.22 baseline (deps live in `develop-story/resolve-story.ts`, cross-imported by the task side) and add **move-into-neutral-module + sever the `develop-task → develop-story` import** as explicit in-scope deliverables, plan steps (Phase 2 + 3), a success criterion, and a risk. _Per Q1 = "Yes — move + sever cross-import."_

### Should Fix (Important) — 2 (I3 already resolved)
1. **I1** — Correct §2 to locate `walk()`/`escapeRegExp()` in the **-step.ts** files (not the helpers) and describe `matchGlob`/`globToRegExp` as a story-side single definition consumed via cross-import (folds into C1), not inline helper duplication.
2. **I2** — Reclassify `resolve-story.spec.ts` from **Added** to **Modified/extend-if-needed** (it already exists with story-only coverage).

### Consider (Optional) — 3
1. **O1** — §2/§10 cite `qa-loop-diff.ts` as the pure-module exemplar; note it actually lives at `src/mastra/pipeline/loops/qa-loop-diff.ts` (still a valid `@mastra/core`-free pattern; the new module's `pipeline/steps/` placement is fine).
2. **O2** — Consider bumping `estimated_effort_hours` from 5 → 6 to reflect the added import-repoint across the task- and story-side files (offset partly by `resolve-story.spec.ts` already existing). Within rubric tolerance either way — non-blocking.
3. **O3** — Optionally add a forward-reference that the `pipeline/`-neutral convention is documented in `source-tree.md` but lacks a lint guard (per the architecture-alignment pre-pass) — a candidate follow-up, out of scope here.

---

## Implementation Readiness Assessment

**Score:** 6.5/10 (pre-fix)

| Axis | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 5/10 |
| Implementation Clarity | 7/10 |
| Consistency | 6/10 |
| Risk Management | 8/10 |

**Confidence for successful implementation:** Medium (pre-fix) → High after the C1/I1/I2 fixes.

**Recommendation:** ⚠️ **NEEDS REVISION** — the plan is sound and appropriately scoped, but the stale shared-deps premise (C1) would mis-direct the implementer and silently leave the cross-pipeline coupling the task exists to remove. The fixes are mechanical doc edits; once applied, the task is **READY TO IMPLEMENT** (projected ~8.5/10).

---

## Next Steps

1. Apply C1 + I1 + I2 edits (offered immediately after this report).
2. Optionally apply O1–O3.
3. Re-run `npm run typecheck && npm run lint && npm test` is **not** needed for the doc fixes — they touch the task document only.
4. On implementation: start with Phase 1's precise line-diff, then extract; finish with the `grep` assertion that no `develop-task → develop-story` import remains.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, Standard depth)
- **Review Date:** 2026-06-20
- **Task File:** `docs/tasks/task.23.resolve-work-item-dedup/task.23.resolve-work-item-dedup.md`
- **Tracker:** GitHub — issue [#222](https://github.com/Gamaroff/syntact/issues/222)
- **Source files consulted:** `pipelines/develop-task/{resolve-task.ts, resolve-task-step.ts, resolve-task.spec.ts}`, `pipelines/develop-story/{resolve-story.ts, resolve-story-step.ts, resolve-story.spec.ts}`, `pipeline/loops/qa-loop-diff.ts`; `docs/architecture/.../source-tree.md`; git history (task.22 / commit 36583a2)
- **Pre-pass:** architecture-alignment Explore agent (alignment: aligned, with a medium "neutral layer lacks lint guard" note); codebase scan performed inline
