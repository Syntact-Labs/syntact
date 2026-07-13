# Story Review Report: Story 5.2 — Reconcile source-tree.md & flag develop-story divergences

**Reviewed:** 2026-06-03
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** NEEDS IMPROVEMENT (substantial — half-applied baseline shift; central version premise inverted)

---

## Executive Summary

The story is structurally sound and its *intended* end-state is recoverable, but it carries a **half-applied "baseline shift"**: Change Log 1.2 updated the reconciliation table and the superseded note to the Epic-4-installed / `1.38.0` reality, while the Acceptance Criteria, the "Critical Reconcile Truth" anti-drift note, the "Actual on-disk layout" block, Tasks 1–4, the Manual Testing Steps, and the **entire plan file** still assert the pre-shift state (`1.37.1`, `scorers/` absent, Epic-4 not installed, `scorers`/`editor` not registered). The result is a story whose own anti-drift safeguard has itself drifted — and whose central premise is the **inverse** of both the committed lockfile and the epic's current AC2.

**Critical Issues:** 2 🚨
**Important Issues:** 5 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 4/10 _(floor-gated: Technical Accuracy < 6 due to inverted version premise and stale layout instructions)_
**Recommendation:** NEEDS REVISION (substantial — 2 critical fixes required before development)

> **Implementation Status**: ✅ Critical + Important recommendations implemented — 2026-06-03 (story body Tasks 1–4 + AC2 + Critical Reconcile Truth + layout block + Manual Testing Steps, and the plan file re-synced in full). Story status held at Draft; re-validate before development.

---

## Verified Ground Truth (committed state on `feature/epic.5.docs-reconciliation-and-verification`)

These facts were verified live during the review and anchor every finding below:

| Claim under review | Story says | Actual (verified) | Source |
| --- | --- | --- | --- |
| `@mastra/core` committed-lockfile version | **1.37.1** (story AC2, Critical Reconcile Truth, plan) | **1.38.0** | `git show HEAD:package-lock.json` |
| `src/mastra/scorers/` | "not created" (Task 1) / "placeholder, not-yet-created" (Task 2) | **Exists** — `scorers/weather-scorer.ts` | `find src -maxdepth 3` |
| `@mastra/memory` / `/evals` / `/editor` | "not installed (Epic 4 not implemented)" (Task 2, Task 4, Dev Notes) | **All installed** in committed `package.json` | `git show HEAD:package.json` |
| `index.ts` registration | "registers `agents, storage, logger, observability` — no `scorers`/`editor`" (Task 3) | Registers `agents, scorers, storage, logger, observability, editor` (no `workflows`) | `src/mastra/index.ts` |
| Epic AC2 version directive | "epic's `1.38.0` is stale" (story AC2) | Epic AC2 says re-confirm against **`1.38.0`**; calls `1.37.1` the stale one | epic.5 lines 118–120 |
| develop-story `createRunAsync` lines | 286, 323, 361, 483, 616, 770 | **Confirmed** — all six exist | `grep -n createRunAsync …` |
| PRD Reconcile Findings version row | (appends a flag citing committed version) | Still records **`1.37.1`** — Story 5.1 (owner of that row) is "Ready for Development", not yet developed | PRD `## Reconcile Findings` |

**Root cause:** the story was drafted when the committed lockfile genuinely resolved `1.37.1`. Story 5.1 has since landed the `^1.38.0` bump (commit `6de733f`) and the branch was rebased onto the merged Epic 4 (`54ad077`). Change Log 1.2 acknowledges the shift but only partially propagated it.

---

## User Decisions & Clarifications

### Question Point 1: Version Premise & Layout Truth

**Q1: How to handle the inverted version premise (`1.37.1` vs the committed `1.38.0`)?**
- **User Decision:** **Invert to 1.38.0 baseline** — rewrite AC2, the Critical Reconcile Truth note, Tasks 1/4, Manual Testing Steps, and the plan to treat `1.38.0` as the committed-lockfile truth, matching the epic AC2 and HEAD lockfile.
- **Impact:** Every `1.37.1` assertion in the story and plan is a defect to correct. The `createRunAsync` re-confirmation must be reasoned against `1.38.0`.

**Q2: How should `source-tree.md` represent `scorers/` and `workflows/`?**
- **User Decision:** **`scorers/` real, `workflows/` planned** — keep `scorers/` as a real existing directory, demote only `workflows/` to a labelled planned/convention placeholder, and show Registration as `agents + scorers + storage + logger + observability + editor` (workflows NOT yet registered).
- **Impact:** Task 1's "scorers/ not created", Task 2's "scorers placeholder", and Task 3's "scorers/editor not registered" are all defects. The honest split is now: `workflows/` is the only placeholder; `scorers/` is real; `workflows` is the only unregistered constructor key.

**Q3: How should 5.2 handle the dependency on Story 5.1 (PRD version row still `1.37.1`)?**
- **User Decision:** **Cite 1.38.0, note dependency** — 5.2 cites `1.38.0` in its flag and notes the PRD version row is corrected by Story 5.1, allowing 5.2 to proceed without blocking.
- **Impact:** The "Develop-story flagging (Story 5.2)" entry must cite `1.38.0` and add a one-line cross-reference that Story 5.1 owns the `1.37.1 → 1.38.0` version-row correction.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

- Required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes, Testing, Manual Testing Steps, Change Log, QA Handoff, QA Report, Bug Reports.
- File naming correct: `story.5.2.reconcile-source-tree.md` (dot separators, hyphenated slug). Review file correctly named `story.5.2.review.1.reconcile-source-tree.md`.
- Tracker linkage healthy: `github_issue: 29` in frontmatter; body link `[#29](…/issues/29)` present and consistent. Issue exists.

### Optional

- 💡 No explicit **Dev Agent Record** heading (the story uses a QA Handoff block). Consistent with sibling stories in this epic — not a blocker.

---

## 2. Epic Alignment

**Status:** CONFLICT FOUND (Critical)

The story directly contradicts the epic on the single most important reconcile axis.

### Critical

- 🚨 **Story AC2 contradicts epic AC2 on the version-of-record.** Epic AC2 (lines 118–120): *"the runtime now ships `1.38.0`, so re-run the operator checklist against the installed `1.38.0` … (not the stale 1.37.1 verification)."* Story AC2 (lines 34–35): *"the epic AC's parenthetical `1.38.0` is stale; the committed lockfile resolves `1.37.1`."* The committed lockfile resolves **`1.38.0`** — the epic is correct, the story is inverted. _Resolution per Q1: invert the story to the `1.38.0` baseline._

### Aligned

- ✅ AC1 maps cleanly to epic FR16 (source-tree matches actual layout).
- ✅ AC2's flag-don't-edit discipline and IV1 (develop-story PRD untouched) correctly implement CR5.
- ✅ `dependencies: [1,2,3,4]` matches the epic's "Epics 1–4 installed" premise (post-rebase).

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (no invented APIs) — but multiple **stale facts** that are now factually wrong.

### Critical

- 🚨 **Inverted committed-lockfile version (`1.37.1`).** The "Critical Reconcile Truth" §1 (lines 74–76), AC2 (lines 34–35), the "Develop-story divergence to flag" section (line 124), Task 4 (lines 62–63), the plan (lines 17, 31, 36, 110), and Manual Testing Steps (line 196) all assert the committed lockfile resolves `1.37.1` and that `1.38.0` is uncommitted `node_modules` drift. `git show HEAD:package-lock.json` resolves **`1.38.0`**. Implemented as written, the developer would record a **false version** in the PRD flag and re-confirm operators against the wrong version. _Resolution: Q1 → invert to `1.38.0`._

### Important

- ⚠️ **`createRunAsync` re-confirmation basis is stale.** The divergence (`createRunAsync` → `createRun()` + `run.startAsync()`) is real and the six develop-story PRD lines are confirmed present. But the re-confirmation must be reasoned against **`1.38.0`**, not `1.37.1`. The flag text and the plan's appended Reconcile-Findings block must cite `1.38.0`. _Q3 → cite `1.38.0`, note Story 5.1 owns the version-row correction._

### Optional

- 💡 The PRD Reconcile Findings still records `1.37.1` (Story 5.1 not yet developed). 5.2's flag will momentarily sit beside a `1.37.1` version row until 5.1 lands. Acceptable per Q3 with the cross-reference note.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (the implementation guide is stale)

### Important

- ⚠️ **The plan file is wholly stale (`story.5.2.plan.reconcile-source-tree.md`).** It is the "detailed implementation guide" the tasks delegate to (story line 48), yet it still says `scorers/` "not created" (line 56), `(planned, Epic 4) eval scorers — not yet created` (line 63), Registration "registers only `agents, storage, logger, observability`" (lines 94–97), version `1.37.1` throughout, and `planned: *-memory.db once @mastra/memory lands` (line 66). A developer following the plan reproduces every stale error. **Must be re-synced to the `1.38.0` / Epic-4-installed baseline alongside the story.**
- ⚠️ **Plan "Before" snapshot no longer matches the file.** The plan's exact-match "Before" block (lines 44–51) shows the `public/` comment as `(mastra.db, *.duckdb, *-memory.db) — not authored`, but the current `source-tree.md` already reads `(mastra.db incl. memory threads, *.duckdb) — not authored` (commit `54ad077` reconciled it after the plan was written). Any Edit keyed on the stale "Before" string will fail to match. The plan's before/after blocks must be regenerated against the current file.

### Optional

- 💡 The actual reconcile work is smaller than the story implies: the current `source-tree.md` already lists `scorers/` (now correct) and a full Registration arg list. The genuine remaining edits are: demote **`workflows/`** to planned, note `workflows` is the one unregistered constructor key, and add `project.yml` to the root block. The story should be re-scoped to that delta.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (Critical — the story contradicts itself)

The half-applied baseline shift leaves the document internally inconsistent:

### Critical

- 🚨 **`scorers/` existence contradiction.** The reconciliation table (line 109) and superseded note (lines 148–149) say `scorers/` **exists** (Epic 4 merged). But the "Actual on-disk layout" block (lines 86–96) **omits** it, Task 1 (line 52) says it does **not** exist, and Task 2 (line 55) says represent it as a **not-yet-created** placeholder. Verified: `scorers/weather-scorer.ts` exists. The authoritative "layout truth" block and Tasks 1/2 instruct the developer to misrepresent reality — the exact drift AC1 exists to prevent. _Resolution: Q2 → `scorers/` is real; only `workflows/` is a placeholder._

### Important

- ⚠️ **Registration contradiction (Task 3).** Task 3 (line 60) and the plan (lines 94–97) say `index.ts` registers only `agents, storage, logger, observability` with `scorers`/`editor` "not registered yet". `index.ts` registers `agents, scorers, storage, logger, observability, editor` and does **not** register `workflows`. The superseded note (lines 150–152) flags this as "inverted" but the Task 3 / plan text was never corrected. The reconcile must show **`workflows`** as the only unregistered key.
- ⚠️ **Epic-4-not-installed flag contradiction.** Task 4 (line 65) instructs surfacing "the Epic-4-not-installed gap … since the epic's stated dependency on Epic 4 is currently **unmet**", and Task 2 (line 56) bases the `*-memory.db` reasoning on `@mastra/memory` being "not installed". The superseded note (lines 141–159) marks this **RESOLVED** (memory/evals/editor installed). Verified installed. If Task 4 is implemented as written, the developer records a **false flag** in the PRD. Delete the Epic-4-not-installed flag instruction; the related-flag block in the plan (lines 117–119) must be removed too.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10 — clear role/action/benefit, faithful to the epic.
- Acceptance Criteria: 5/10 — well-structured but AC2 encodes the inverted version premise.
- Tasks/Subtasks: 3/10 — Tasks 1–4 carry stale facts that would produce inaccurate output.
- Dev Notes: 5/10 — excellent anti-drift framing, but the headline "Critical Reconcile Truth" is itself now untrue; the correct end-state survives only in the table + superseded note.
- Testing Guidance: 6/10 — Manual Testing Steps are well-formed but assert the `1.37.1` expectation (line 196) and "no phantom dirs" check that would wrongly demote `scorers/`.

**Overall Clarity:** 5/10

### Observations

- The story's discipline (lockfile-as-truth, mark-as-planned-not-delete, flag-don't-edit) is genuinely good — the failure is that the *facts* moved underneath it and only some sections were updated. This is a revision, not a rewrite.
- Scope is appropriately small (doc-only, two files + one issue). No split needed.

---

## 7. Previous Story Context

**Status:** ISSUES FOUND (dependency on Story 5.1)

- Story 5.1 (`reconcile-tech-stack`, status "Ready for Development") owns the PRD Reconcile-Findings **Version row** (`1.37.1 → 1.38.0`) and has already bumped `package.json`/lockfile to `^1.38.0`. Story 5.2 correctly mirrors 5.1's reconcile discipline, but its `1.37.1` assertions are exactly what 5.1's bump invalidated. Per Q3, 5.2 cites `1.38.0` and notes 5.1 owns the version-row correction — no hard block.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 2

1. **Invert the version premise to `1.38.0`.** Rewrite "Critical Reconcile Truth" §1, AC2's version bullet, Task 4, the "Develop-story divergence" section, the Manual Testing Steps version check (line 196), and all plan references so the committed lockfile is `1.38.0` (the epic-AC2 / HEAD truth). _Per Q1._
2. **Stop misrepresenting `scorers/`.** Add `scorers/weather-scorer.ts` to the "Actual on-disk layout" block; fix Task 1 ("scorers/ not created" → exists), Task 2 (drop "scorers placeholder"), and the Manual Testing "no phantom dirs" check so only `workflows/` is treated as a placeholder. _Per Q2._

### Should Fix (Important) — 5

3. **Correct the Registration facts (Task 3 + plan):** `index.ts` registers `agents, scorers, storage, logger, observability, editor`; **`workflows` is the one unregistered key.**
4. **Remove the Epic-4-not-installed flag (Task 4 + plan related-flag block):** the gap is resolved (memory/evals/editor installed); flagging it would record a false claim in the PRD.
5. **Re-sync the entire plan file** to the `1.38.0` / Epic-4-installed baseline (versions, scorers-real, registration, memory-installed).
6. **Regenerate the plan's before/after Edit blocks** against the current `source-tree.md` (the `public/` "Before" string no longer matches — commit `54ad077`).
7. **Re-confirm `createRunAsync` against `1.38.0`** and have the flag entry cite `1.38.0` with a note that Story 5.1 owns the PRD version-row correction. _Per Q3._

### Consider (Optional) — 3

8. Re-scope the story narrative to the genuine remaining delta (demote `workflows/`; add `project.yml`; note `workflows` unregistered) — most of the layout is already correct in the committed `source-tree.md`.
9. Add a one-line note that `.agents/` / `.claude/` live at root and are intentionally omitted from the application-layout view (the plan already suggests this).
10. Consider adding a Dev Agent Record heading for template symmetry with the template's canonical section list.

---

## Implementation Readiness Assessment

**Score:** 4/10 _(floor-gated)_

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 3/10 (direct AC2 conflict on version-of-record)
- Technical Accuracy: 3/10 (inverted version; multiple stale facts)
- Completeness: 5/10 (stale plan/implementation guide)
- Consistency: 3/10 (self-contradictory on scorers/, registration, Epic-4 gap)
- Quality & Clarity: 5/10

> **Floor-gate triggered:** Technical Accuracy < 6 due to the inverted committed-lockfile version and stale layout instructions → overall score capped at 5/10. Two Critical issues present.

**Confidence Level for Successful Implementation:** Low — implemented verbatim, the story would re-introduce the very drift it exists to remove (false version, phantom `scorers/` demotion, false Epic-4 flag).

**Recommendation:** ⚠️ **NEEDS REVISION** (substantial). The structure, scope, and reconcile discipline are sound; the corrections are mechanical (finish the baseline shift the Change Log claims, invert the version, fix the four stale task instructions, re-sync the plan). This is a targeted revision, **not** a `/create-story` rework.

---

## Next Steps

Address before development:

1. Apply Must-Fix #1 and #2 (critical).
2. Apply Should-Fix #3–#7 (the plan re-sync is as important as the story edits — it's the implementation guide).
3. Re-run `/review-story --validate` to confirm GO, then `/develop`.

---

## Review Metadata

- **Reviewer:** Claude (review-story, interactive)
- **Review Date:** 2026-06-03
- **Review Depth:** Standard
- **Story File:** `docs/prd/platform/prd.mastra-project-setup/epics/epic.5.docs-reconciliation-and-verification/stories/story.5.2.reconcile-source-tree/story.5.2.reconcile-source-tree.md`
- **Parent Epic:** `epic.5.docs-reconciliation-and-verification.md`
- **Architecture Docs Consulted:** `docs/architecture/concepts/source-tree.md`, `src/mastra/index.ts`, committed `package.json` / `package-lock.json`, `prd.mastra-project-setup.md#reconcile-findings`, `prd.develop-story-workflow.md`
- **Verification Commands Run:** `find src -maxdepth 3`, `git show HEAD:package-lock.json`, `git show HEAD:package.json`, `grep -n createRunAsync`, `cat src/mastra/index.ts`, `cat source-tree.md`
