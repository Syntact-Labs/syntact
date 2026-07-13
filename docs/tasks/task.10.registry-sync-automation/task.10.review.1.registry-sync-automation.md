---
id: task.10.review.1
title: "Review Report: Registry status automation (task.10)"
type: review
task-ref: task.10.registry-sync-automation.md
reviewed: 2026-06-18
review_depth: standard
---

# Task Review Report: Task 10 — Registry status automation

**Reviewed:** 2026-06-18
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** NEEDS IMPROVEMENT

> **Implementation Status**: ✅ All 9 recommendations implemented — 2026-06-18. Critical + important (C1, C2, I1–I5) plus both optional items: `npm run typecheck` swapped in for CI parity, and CLI now wraps normalizer throws with the source filename.

---

## Executive Summary

Task 10 is structurally excellent — complete template, a detailed co-located plan, explicit
scope boundaries, and well-reasoned risk/rollback sections. However, the technical foundation has
**drifted from reality** since it was authored (verified 2026-06-13; reviewed 2026-06-18). Two
defects would break the script on day one: the epic and task **status normalizers throw on status
tokens that are live in the tree today** (`✅ Done` in epic.7/epic.8 frontmatter; `✅ Accepted`/
`✅ Complete` in task.12/task.5 frontmatter). Separately, both blocking dependencies (task.4, task.6)
have **already landed** and `ci.yml` already exists, making several sections, one risk, and the
"land deps first" guidance obsolete.

**Critical Issues:** 2 🚨
**Important Issues:** 5 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 7/10
**Recommendation:** ⚠️ NEEDS REVISION

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report (this file).

### Q2 — Epic vocabulary (`✅ Done` vs `✅ Complete`)
- **Decision:** **Normalize `✅ Done` → `✅ Complete`.** The epic side is therefore a small
  canonicalization map, **not** a 1:1 passthrough. Registry displays `✅ Complete` uniformly,
  matching the epic-registry header's stated convention.
- **Impact:** Corrects the task's "epic = passthrough, same vocabulary" claim; `normaliseEpicStatus`
  must accept `✅ Done` and emit `✅ Complete`.

### Q3 — Task vocabulary (canonical "done-ish" label)
- **Decision:** **Canonicalize to `✅ Completed`.** Map `accepted` / `✅ Accepted` / `✅ Complete` /
  `done` → `✅ Completed`. `--write` will rewrite task.12's registry cell `✅ Accepted` → `✅ Completed`.
- **Impact:** `normaliseTaskStatus` map must be extended with the glyph-prefixed inputs; the
  task-registry's current `✅ Accepted` cell is treated as drift to be corrected.

### Q4 — Stale dependency framing
- **Decision:** **Refresh to reflect landed deps.** task.4 and task.6 are both `accepted`; `ci.yml`
  exists. Update Current-state table, drop Risk #4 and the "if task.6 not yet merged" conditionals,
  simplify Phase 3 to "add `--check` step to the existing `ci.yml`".
- **Impact:** Removes obsolete hedging; the task is genuinely unblocked and ready once the
  vocabulary fixes land.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback
  Plan, Progress Tracking, Change Log).
- Filename follows convention: `task.10.registry-sync-automation.md` (dots as separators).
- Metadata complete: status, priority (Medium), `estimated_effort_hours: 7`, `risk_level: low`,
  `github_issue: 161`.
- No unfilled placeholders.
- GitHub issue linkage present and consistent: frontmatter `github_issue: 161`; body link
  `[#161](https://github.com/Gamaroff/syntact/issues/161)` matches.

No template issues.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (no invented libraries/APIs) — but **2 critical factual errors vs live data**.

### Critical

#### 🚨 C1 — `normaliseEpicStatus` throws on live epic frontmatter (`✅ Done`)
- **Location:** §3 Technical Background ("Epic vocabulary … same tokens"), §6 Phase 1
  (`normaliseEpicStatus` — passthrough/validate against `✅ Complete`/`🔄 In Progress`/`📋 Planned`),
  plan lines 52–59.
- **Evidence:** Live epic frontmatter inventory (2026-06-18):
  `11× "✅ Complete", 2× "✅ Done" (epic.7, epic.8), 2× "🔄 In Progress"`. The epic-registry header
  itself documents the divergence: *"Normalize the `✅ Done` glyph to `✅ Complete` … the source-file
  Done/Complete divergence is tracked as a separate cleanup."*
- **Issue:** The task asserts the epic side is a "1:1 frontmatter→cell passthrough (same vocabulary)".
  It is not. `normaliseEpicStatus("✅ Done")` throws "Unmapped epic status", so `--check`/`--write`
  **crash on the current tree**, violating the success criterion *"`--check` exits 0 on a post-task.4
  tree."*
- **Recommendation (per Q2):** Make the epic side a canonicalization map: `✅ Done`/`✅ Complete` →
  `✅ Complete`; `🔄 In Progress` → `🔄 In Progress`; `📋 Planned` → `📋 Planned`; throw on truly
  unknown. Update the §3 "same vocabulary / passthrough" prose and §3 "Corrections vs the plan" item 2.

#### 🚨 C2 — `normaliseTaskStatus` throws on live task frontmatter (`✅ Accepted`, `✅ Complete`)
- **Location:** §6 Phase 1 (`normaliseTaskStatus`), §3 task-vocabulary table, plan lines 62–73.
- **Evidence:** Live task frontmatter inventory (2026-06-18):
  `task.12 → "✅ Accepted"`, `task.5 → "✅ Complete"`, alongside `accepted`/`"accepted"`/`📋 Planned`.
  The plan's map (lowercased) recognizes `accepted`/`done`/`completed`/`complete` but **not**
  `✅ accepted` or `✅ complete` (the glyph prefix isn't stripped), so both throw.
- **Issue:** Same day-one crash as C1, on the task side. The §3 vocabulary inventory
  (`6 📋 Planned, 3 accepted, 1 "accepted", 1 Accepted`) is frozen at 2026-06-13 and no longer
  matches the tree.
- **Recommendation (per Q3):** Extend `normaliseTaskStatus` to map `accepted`/`✅ accepted`/
  `✅ complete`/`✅ completed`/`done`/`completed`/`complete` → `✅ Completed`. Refresh the §3
  inventory. Add spec fixtures for the glyph-prefixed inputs.

### Important

#### ⚠️ I1 — Registry display vocabulary has itself drifted (`✅ Accepted` in task-registry)
- **Location:** §3 ("Task registry: `✅ Completed` / `📋 Planned`"), live `task-registry.md:33` (task.12).
- **Issue:** The task assumes the task-registry only ever shows `✅ Completed`/`📋 Planned`/
  `🔄 In Progress`, but the live registry shows `✅ Accepted` for task.12. Under Q3, `--write` will
  correctly rewrite this cell to `✅ Completed` — but the task should **name this expected first-run
  diff** so it isn't mistaken for corruption during review of the first `--write`.
- **Recommendation:** Add a note to §6 Phase 4 / §8 Testing that the first `--write` legitimately
  changes task.12's cell `✅ Accepted → ✅ Completed`.

#### ⚠️ I2 — "Current state" table is stale: CI already exists
- **Location:** §3 Current-state table, row "CI: None yet — `ci.yml` introduced by task.6".
- **Evidence:** `.github/workflows/ci.yml` exists (commit `81f5c6e` "build(task.6): … and CI"),
  running typecheck + lint + test.
- **Recommendation (per Q4):** Update the row to "CI exists (`ci.yml`, task.6 landed) — add one
  `--check` step."

#### ⚠️ I3 — "Current state" table is stale: package.json scripts expanded
- **Location:** §3 Current-state table, row "Tooling: package.json scripts = `test, dev, build,
  start` only".
- **Evidence:** Live scripts: `test, typecheck, lint, lint:fix, format, format:check, harness, eval,
  eval-report, dev, build, start`. (The `scripts/` directory still does not exist — that half is
  correct; and `test` is still `src/**/*.spec.ts` only, so the glob-extension work still stands.)
- **Recommendation (per Q4):** Correct the row. Note that `npm run typecheck` now exists (the task
  refers to raw `npx tsc --noEmit`; either is fine, but CI uses `npm run typecheck`).

#### ⚠️ I4 — Dependencies already satisfied; "land task.4 + task.6 first" is obsolete
- **Location:** §6 Dependencies, §"Next Steps", §10 Risk #4 (CI-ordering coupling), Phase 2/Phase 4
  "if task.6 is not yet merged" conditionals.
- **Evidence:** `task.4 → accepted`, `task.6 → accepted`. ci.yml present.
- **Recommendation (per Q4):** Drop Risk #4 and the "rebase onto task.6 / immediate follow-up"
  hedging. Simplify Phase 3 bullet to "add the `--check` step to the existing `ci.yml` (after
  `lint`)". State the task is unblocked.

#### ⚠️ I5 — `statusBucket` must cover the live plan/epic "done" glyphs
- **Location:** §3 design notes (`statusBucket` mapping), plan-check.
- **Evidence:** The remediation plan uses `✅ Approved` (prd.A/prd.B rows) and `✅ Done`; epic
  frontmatter uses `✅ Done`. The design lists `Approved`/`✅ Done` → done, which is correct — but
  confirm the implementation strips the `✅ ` glyph before matching (same prefix bug as C2) so
  `✅ Approved` and `✅ Done` both bucket as `done`.
- **Recommendation:** Add explicit spec cases: `statusBucket("✅ Done") === statusBucket("✅ Approved")
  === statusBucket("accepted") === "done"`.

### Verified accurate (no action)
- No invented libraries — runs on the existing `node --experimental-strip-types` runner; no new dep. ✅
- Pure-helper / type-strip-safe split matches the repo idiom (memory: *test-runner-strip-types-constraints*). ✅
- Plan-check resolution targets all exist: `story.14.1`–`14.6` + `14.3.1`; `prd.A → prd.pipeline-framework`,
  `prd.B → prd.develop-task-workflow`. ✅
- Co-located spec + `test`-glob-extension reasoning is correct (`test` still globs `src/**` only). ✅

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (with the vocabulary-map gaps above)

- Phases are well-defined with files, risk levels, and concrete checkboxed changes. A developer can
  follow Phase 1→4 without guesswork.
- The plan file gives exact function signatures, the careful `reconcileStatusColumn` notes
  (preserve outer pipes, derive Status index from header), and idempotence assertions — strong.
- **Gap:** the normalizer maps in both the task doc and the plan are incomplete vs live data (C1, C2).
  These are the only substantive implementation gaps; everything else is implementation-ready.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT internally; INCONSISTENT vs live tree

- Internal: Overview ↔ Scope ↔ Files Summary ↔ Success Criteria all align. Files Summary matches the
  phases. Good.
- The Mermaid decision flowchart (write vs check) is valid and clarifies the branch logic — keep it.
- External: the §3 inventories and dependency framing lag the tree (C1–C2, I2–I4).
- Testing Strategy is solid (unit-primary on pure helpers + manual round-trip). **Add** fixtures for
  the now-live tokens (`✅ Done` epic, `✅ Accepted`/`✅ Complete` task) so the suite would have caught
  C1/C2.
- Success Criterion "exits 0 on a post-task.4 tree" is currently **false** until C1/C2 are fixed —
  this is the headline acceptance risk.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (one risk now obsolete; one risk under-specified)

- Risk #2 ("task status vocabulary drift breaks the normalizer") **correctly anticipated C1/C2** — but
  rated probability "Medium" for a *future* word, when in fact the drift is **already realized** in
  the current tree (`✅ Done`, `✅ Accepted`, `✅ Complete`). Re-rate as a present defect to fix
  pre-merge, not a latent risk.
- Risk #4 ("CI step ordering coupling with task.6") is **obsolete** — task.6 landed (Q4). Remove.
- Rollback plan is realistic (additive PR, `git checkout` the registry, drop the `ci.yml` hunk). ✅

---

## Summary of Recommendations

### Must Fix (Critical) — 2

1. **C1** — `normaliseEpicStatus`: accept `✅ Done` → emit `✅ Complete`; correct the "passthrough /
   same vocabulary" claim (§3, §6 Phase 1). _Per Q2._
2. **C2** — `normaliseTaskStatus`: map `✅ Accepted`/`✅ Complete` (and glyph-stripped variants) →
   `✅ Completed`; refresh the §3 task-vocabulary inventory; add spec fixtures. _Per Q3._

### Should Fix (Important) — 5

1. **I1** — Note the expected first-run `--write` diff for task.12 (`✅ Accepted → ✅ Completed`).
2. **I2** — Current-state table: CI already exists. _Per Q4._
3. **I3** — Current-state table: package.json scripts expanded (typecheck/lint/format/harness/eval). _Per Q4._
4. **I4** — Drop "land task.4/task.6 first", Risk #4, and the "if task.6 unmerged" conditionals;
   simplify Phase 3. _Per Q4._
5. **I5** — `statusBucket` must glyph-strip so `✅ Done`/`✅ Approved` bucket as `done`; add spec cases.

### Consider (Optional) — 2

1. 💡 Reference `npm run typecheck` (now present) instead of raw `npx tsc --noEmit` in §8/§9 for
   parity with CI.
2. 💡 Consider having `normaliseTaskStatus`/`normaliseEpicStatus` throw with the **source filename**
   in the message (the plan already suggests this for the resolver) so a future unmapped token names
   the offending file — turns the next vocab drift into a one-line, self-locating fix.

---

## Implementation Readiness Assessment

**Score:** 7/10

| Dimension | Score |
|---|---|
| Template Compliance | 10/10 |
| Technical Accuracy | 5/10 |
| Implementation Clarity | 8/10 |
| Consistency | 7/10 |
| Risk Management | 8/10 |

**Confidence Level:** Medium

**Recommendation:** ⚠️ **NEEDS REVISION** — the structure and plan are strong, but the two
normalizer defects (C1, C2) would crash the script against the current tree and directly break a
success criterion. They are small, well-scoped fixes (extend two maps + correct two prose claims +
add fixtures). Once C1/C2 and the staleness items (I2–I4) are applied, this is READY TO IMPLEMENT.

---

## Next Steps (NEEDS REVISION)

1. Apply C1 + C2 (vocabulary maps + corrected prose + spec fixtures).
2. Apply I2–I4 (refresh stale dependency/CI framing).
3. Apply I1, I5 (expected-diff note; `statusBucket` glyph handling).
4. Re-run readiness: with the above, the task clears to READY and can go to
   `/develop-task` — the task is genuinely unblocked (deps landed, ci.yml present).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-18
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.10.registry-sync-automation/task.10.registry-sync-automation.md
- **Sources consulted:** epic-registry.md, task-registry.md, live epic/task frontmatter (15 epics,
  13 tasks), `.github/workflows/ci.yml`, package.json, pipeline-review-remediation-plan.md,
  task.10.plan.registry-sync-automation.md
