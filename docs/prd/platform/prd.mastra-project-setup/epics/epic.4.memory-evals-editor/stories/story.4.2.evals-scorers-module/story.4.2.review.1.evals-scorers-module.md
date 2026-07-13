# Story Review Report: Story 4.2 — Evals/Scorers Module

**Reviewed:** 2026-06-03
**Review Depth:** Standard (interactive)
**Story Status:** Draft
**Overall Assessment:** GOOD (one critical technical error — now fixed)

> **Implementation Status**: ✅ Critical + Important recommendations implemented — 2026-06-03

---

## Executive Summary

Story 4.2 is a well-researched, template-complete story that faithfully implements the epic's AC1/AC2/IV1 and correctly applies the install-verify-wire-gate discipline. However, the single most important technical claim — the `Mastra({ scorers })` instance registration shape — was **wrong against the installed `@mastra/core@1.37.1` types**: the story specified `scorers: { weatherScorer: { scorer: weatherScorer } }`, but the constructor field accepts **bare `MastraScorer` instances** (`scorers: { weatherScorer }`). Following the story verbatim would have failed the AC2 `tsc --noEmit` gate. This is exactly the "registration shape drift" the epic named as its Primary Risk. The error has been corrected throughout the story + plan.

**Critical Issues:** 1 🚨 (fixed)
**Important Issues:** 2 ⚠️ (fixed)
**Optional Improvements:** 2 💡 (1 fixed, 1 noted)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 5/10 as-found (floor-gated by Technical Accuracy < 6) → ~9/10 after fixes
**Recommendation:** NEEDS REVISION as-found → fixes applied; recommend a quick `/review-story --validate` re-run before development.

---

## User Decisions & Clarifications

**Q1 — Output format:** Comprehensive report. → This file generated.
**Q2 — Apply fixes:** Yes, apply all fixes. → All critical + important + the addressable minor fix applied to the story and plan documents.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes (with Testing, Manual Testing Steps), Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports.
- Filename convention correct: `story.4.2.evals-scorers-module.md` (dots as structural separators, hyphens in name).
- `github_issue: 23` present in frontmatter; GitHub Sync changelog block present. (Tracker linkage verified at the frontmatter level; live issue existence not re-checked in this pass.)
- Story Statement uses As-a / I-want / So-that. ACs numbered. Tasks use checkboxes with AC tags. Change Log is a table.
- No unfilled placeholders in core sections (Dev Agent Record placeholders are expected pre-implementation).

**No issues.**

---

## 2. Epic Alignment

**Status:** ALIGNED (exemplary)

- Epic AC1 (`@mastra/evals` @latest; `src/mastra/scorers/<domain>-scorer.ts` registered on the instance, FR15) → Story AC1 matches exactly, instantiating `<domain>` as `weather`.
- Epic AC2 (scorer visible/runnable in Studio; `tsc --noEmit` clean, NFR1) → Story AC2 matches exactly.
- Epic IV1 (additive, no regression) → Story IV1 matches.
- The epic explicitly named the Primary Risk (epic line 149–150): *"the scorer/`createScorer` shape, or the `Mastra({ scorers, ... })` registration shape could differ from docs."* The story's registration error is precisely this risk materialising — a strong signal the verify-before-wire step must be executed against the installed types, not assumed.

**No alignment issues.**

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (1 critical, 1 important) — corrected
**Hallucinations Detected:** 1 (type conflation)

Verified against the installed `@mastra/core@1.37.1` (`@mastra/evals` not yet installed — expected, AC1 installs it):

| Claim | Verdict |
|---|---|
| `createScorer` exported from `@mastra/core/evals` | ✅ Confirmed (`base.d.ts:201-210`, re-exported via `evals/index.d.ts`) |
| `ScorerConfig` requires `id`, `description`; `name`/`judge`/`type`/`prepareRun` optional | ✅ Confirmed (`base.d.ts:24-44`) |
| Fluent API `preprocess`/`analyze`/`generateScore`/`generateReason`, only `generateScore` required | ✅ Confirmed (`base.d.ts:182-185`) |
| `generateScore(({ run }) => number)`; `run.output` available | ✅ Confirmed (`StepContext` `base.d.ts:95-98`, `ScorerRun.output` `:51`) |
| `ScoringSamplingConfig = { type:'none' } \| { type:'ratio'; rate:number }` | ✅ Confirmed (`types.d.ts:7-12`) |
| **`Mastra` constructor `scorers?: Record<string, MastraScorerEntry>`; register `{ weatherScorer: { scorer: weatherScorer } }`** | ❌ **WRONG** — see Critical below |

### Critical (Hallucination → tsc-blocking)

- **Instance `scorers` registration shape.** The story claimed the constructor field is `scorers?: Record<string, MastraScorerEntry>` and instructed `scorers: { weatherScorer: { scorer: weatherScorer } }`.
  - **Reality:** the constructor field is `scorers?: TScorers` where `TScorers extends Record<string, MastraScorer<any,any,any,any>>` (`mastra/index.d.ts:68` constraint, `:170` field). It accepts **bare `MastraScorer` instances**. The authoritative `@mastra/core` JSDoc confirms: `new Mastra({ scorers: { helpfulness: new HelpfulnessScorer() } })` (`mastra/index.d.ts` listScorers JSDoc, ~line 921).
  - **Root cause:** conflation of two real-but-distinct types. `MastraScorerEntry = { scorer; sampling? }` and `MastraScorers = Record<string, MastraScorerEntry>` *do* exist in `base.d.ts:211-215`, but they are consumed by `mastra.addScorer()` / the runtime scorer cache — **not** the `Mastra({ scorers })` constructor. The story cited `index.d.ts#line-170` correctly but transcribed the wrong type at that line.
  - **Impact:** the wrapped shape `{ scorer: weatherScorer }` is not assignable to `MastraScorer` → `npx tsc --noEmit` fails → blocks **both AC1** (correct registration) **and AC2** (type-clean gate).
  - **Cascade:** Task 4's "use `sampling: { type:'ratio', rate:1 }`" within the entry is also moot — the instance `scorers` map has no per-entry sampling slot (it takes bare scorers). Sampling is configured at agent attachment / `addScorer`, out of scope here.
  - **Fix applied:** corrected to `scorers: { weatherScorer }` in Task 2, Task 4, Dev Notes registration block, Manual Testing AC1, Testing section, and the plan (decision tree #3, Task 4 code, Key Patterns). Sampling subtask reworded.

### Important

- **Pre-built scorer package mismatch.** Story Task 2 / plan decision tree #2 instructed checking `@mastra/evals` for pre-built scorer classes (`HelpfulnessScorer`, etc.). Per `@mastra/core`'s own JSDoc, pre-built scorers are imported from **`@mastra/scorers`**, not `@mastra/evals`. Non-blocking for this story (it uses a custom `createScorer` heuristic that only needs `@mastra/core/evals`), but the decision tree pointed at the wrong package. **Fix applied:** Task 2 + plan decision tree now point to `@mastra/scorers` and note `@mastra/evals` may not export `createScorer`/pre-built classes.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- AC→task mapping complete (Tasks tag AC:1 / AC:2 / IV1).
- File locations concrete (`src/mastra/scorers/weather-scorer.ts`, `src/mastra/index.ts`).
- Testing approach explicit and honest: no test runner configured; verification is `tsc --noEmit` + Studio check. Manual Testing Steps include Prerequisites, Navigation Path, Verification Steps (per-AC), Edge Cases.
- Rollback Plan present and accurate.
- `estimated_effort_hours: 4` present (rubric-plausible for a net-new dep + one file + one additive key).

**No gaps.**

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (after fixes)

- As-found, the wrong registration shape was *consistently* repeated in 6+ locations across story + plan — internally consistent but uniformly incorrect, which would have propagated the error directly into implementation. Now uniformly corrected.

### Minor (fixed)

- **IV1 memory wording.** Story IV1 / Task 5 listed "`memory` if Story 4.1 is landed" alongside `storage`/`logger`/`observability` as if memory were an instance-level key. Story 4.1 (`per-agent-memory`, merged) wired `Memory` on the `weatherAgent` — `src/mastra/index.ts` has no `memory:` key. **Fix applied:** clarified memory is per-agent, not an instance key, in Task 5, Manual Testing IV1, and Testing.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (specific, measurable, testable)
- Tasks/Subtasks: 9/10 (verify-first ordering is excellent)
- Dev Notes: 8/10 as-found (one central inaccuracy) → 9/10 fixed
- Testing Guidance: 9/10

**Overall Clarity:** 9/10. The story is unusually thorough — git-history insights, rollback plan, source citations, explicit Primary Risk handling. Its one weakness was that it presented the (incorrect) registration shape as already-"confirmed", which would lull the dev into skipping the very verify step that would have caught it. Right-sized for one story (no split needed).

---

## 7. Previous Story Context

**Status:** CONSISTENT

- Correctly inherits the install-verify-wire-gate pattern from Stories 3.1/3.2 and the additive-registration discipline (CR2). The only continuity slip — describing Story 4.1 memory as instance-level — is corrected.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 1 ✅ implemented
1. ✅ Registration shape `{ weatherScorer: { scorer: weatherScorer } }` → `{ weatherScorer }` (bare scorer); reworded sampling subtask.

### Should Fix (Important) — 2 ✅ implemented
1. ✅ Point pre-built-scorer check at `@mastra/scorers`, not `@mastra/evals`.
2. ✅ Correct the `scorers?` field-type description and citations (`TScorers`/`Record<string, MastraScorer>`, not `MastraScorerEntry`).

### Consider (Optional) — 2
1. ✅ Clarify Story 4.1 memory is per-agent, not an instance key.
2. 💡 Noted, not changed: `@mastra/evals` may end up installed-but-unused (since `createScorer` resolves to `@mastra/core/evals`). The story already flags this; AC1/FR15 mandate the install regardless. Have the dev record in the Dev Agent Record whether `@mastra/evals` actually exports anything used here, for the Epic 5 FR16 reconciliation.

---

## Implementation Readiness Assessment

**Score (as-found):** 5/10 — floor-gated (Technical Accuracy 4/10 < 6 → overall capped at 5; *"Overall score capped due to critical technical accuracy deficit"*).

**Scoring Breakdown:**

| Dimension | As-found | After fixes |
|---|---|---|
| Template Compliance | 9/10 | 9/10 |
| Epic Alignment | 10/10 | 10/10 |
| Technical Accuracy | 4/10 | 9/10 |
| Completeness | 9/10 | 9/10 |
| Consistency | 7/10 | 9/10 |
| Quality & Clarity | 9/10 | 9/10 |

**Confidence Level for Successful Implementation:** Medium as-found → High after fixes.

**Recommendation:** ⚠️ **NEEDS REVISION** (as-found, 1 critical) → fixes applied. The correction is surgical and the rest of the story is solid; with the registration shape corrected the story is materially ready.

**Justification:** A single critical but mechanical error (wrong constructor shape) gated an otherwise excellent story. The fix is verified against the installed `@mastra/core@1.37.1` types and JSDoc.

---

## Next Steps

1. Re-run `/review-story --validate` to confirm GO (optional but recommended, given a critical was present).
2. During implementation, still execute Task 2's verify-against-installed-types step against the actual installed `@mastra/evals@latest` — confirm whether it exports `createScorer` or whether the import must resolve to `@mastra/core/evals`.
3. Record the installed `@mastra/evals` version + actual import path in the Dev Agent Record for the Epic 5 FR16 reconciliation.
4. Then `/develop`.

---

## Review Metadata

- **Reviewer:** Review-Story (interactive)
- **Review Date:** 2026-06-03
- **Review Depth:** Standard
- **Story File:** `story.4.2.evals-scorers-module/story.4.2.evals-scorers-module.md`
- **Plan File:** `story.4.2.plan.evals-scorers-module.md`
- **Parent Epic:** `epic.4.memory-evals-editor/epic.4.memory-evals-editor.md`
- **Sources verified:** `node_modules/@mastra/core/dist/evals/base.d.ts`, `evals/index.d.ts`, `evals/types.d.ts`, `mastra/index.d.ts` (lines 68, 170, listScorers JSDoc); `src/mastra/index.ts`; `package.json`
