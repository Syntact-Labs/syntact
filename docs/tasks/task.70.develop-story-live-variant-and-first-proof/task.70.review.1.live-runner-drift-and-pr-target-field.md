---
type: task-review
task: task.70
review_number: 1
reviewed: 2026-07-02
review_depth: thorough
github_issue: 333
---

# Task Review Report: Task 70 — develop-story live variant + first live-accept proof

**Reviewed:** 2026-07-02
**Review Depth:** Thorough
**Task Status:** Planned
**Overall Assessment:** GOOD (needs targeted revision before implementation)

> **Implementation Status**: ✅ All 4 Important recommendations (I-1/I-1b/I-1c, I-2, I-3, I-4) + the
> Phase 1 teardown note + O-3 effort nudge implemented in the task doc — 2026-07-02.

---

## Executive Summary

Task 70 is a well-scoped, honestly-caveated extension: add a non-interactive real-token `--kind story`
path to the existing live e2e runner, plus epic+story branch teardown and a first machine-verifiable
develop-story live-accept proof. Intent, motivation, risk framing, and rollback are strong. However,
codebase verification surfaced two **Important** technical-accuracy drifts that would mislead an
implementer on effort and approach, and one field-level gap that makes a stated Success Criterion
un-achievable as written.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 7/10
**Recommendation:** NEEDS REVISION (targeted — no rework)

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report.
- **Impact:** This file saved; fixes offered in Step 8.5.

### Q2 — PR-targets-epic-branch invariant vs missing schema field
- **Decision:** Add the schema field (capture PR base branch into `RunReport.stable`, bump `SCHEMA_VERSION` to v3).
- **Impact:** Phase 2 gains an explicit schema-capture sub-step; the invariant becomes assertable and the
  corresponding Success Criterion stays in scope. Recorded as fix I-2 below.

### Q3 — Tracker sync
- **Decision:** Sync to GitHub.
- **Impact:** Issue [#333](https://github.com/Gamaroff/syntact/issues/333) created, added to the "Syntact
  Project" board (P2), and linked in frontmatter + body. Resolves I-4.

---

## 1. Template Structure Compliance

**Status:** PASS

- All core sections present (Overview → Rollback Plan). OKF frontmatter conformant: `type: task` present,
  `description` present, `tags` a valid list.
- File naming correct: `task.70.develop-story-live-variant-and-first-proof.md` (dots as separators,
  hyphens within the name).
- No `[TBD]`/`[TODO]`/`[PLACEHOLDER]` markers.
- Tracker linkage was absent (`github_issue: null`) at review start — resolved this pass (see I-4).

No Critical or Important template issues.

---

## 2. Technical Accuracy (Anti-Hallucination)

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (no invented libraries, APIs, or file paths — every referenced file exists)
**Already-implemented work:** none (no wasted effort — the story path is genuinely absent from
`run-e2e-live.ts` and `run-report-diff.ts`)

### Important

#### I-1 — §3 + Phase 1 materially understate the runner refactor
- **Location:** §3 Technical Background (first bullet), §6 Phase 1.
- **Claim:** "task.66's `run-e2e-live.ts` reuses `buildInput` + `createRun().start(...)` ... Extending it
  to story is primarily a `--kind story --file <storyRef>` path."
- **Reality (verified):** `scripts/e2e/run-e2e-live.ts` does **not** import or call `buildInput`, and has
  **no CLI argument parsing at all**. It is hardcoded to the task path:
  - `developTaskInputSchema.parse({ ... taskRef: DOGFOOD_TASK_REF ... })` (`run-e2e-live.ts:217–223`)
  - `mastra.getWorkflow('developTaskWorkflow')` (`:229`)
  - fixed constants `SCENARIO='dogfood-task1'`, `WORK_ITEM_REF='docs/tasks/task.1/task.1.md'`,
    `DOGFOOD_TASK_REF='1'` (`:52–58`), and a hardcoded `expectedInvariantBaseline` (`:194–205`).
- **Consequence:** Phase 1 is a real refactor — add `--kind`/`--file` arg parsing, parameterise the four
  hardcoded task constants + the in-memory baseline, and branch the workflow/schema selection — not a thin
  additive path. Effort is likely > the framing implies (see O-3).
- **Recommendation:** Rewrite the §3 bullet and Phase 1 checklist to describe the refactor accurately. If
  `buildInput` (pipeline.ts) is to be reused, note it returns only the **input object** for the selected
  **schema** — it does **not** hand back a workflow (see I-3).

#### I-3 — `buildInput` selects the schema, not the workflow
- **Location:** §3 Technical Background, first bullet.
- **Claim:** `buildInput(kind, args)` "selects `developStoryWorkflow` vs `developTaskWorkflow`".
- **Reality:** `buildInput` branches only the input **schema** (`taskRef`/`storyRef`,
  `developTaskInputSchema`/`developStoryInputSchema`) at `scripts/pipeline.ts:117,130`. Workflow
  selection lives separately in `pipeline.ts main()` (`:160–162`). An implementer expecting `buildInput`
  to return a runnable workflow will be wrong.
- **Recommendation:** Correct the bullet: "`buildInput` selects the input schema; workflow selection is a
  separate `getWorkflow(...)` branch (mirroring `pipeline.ts main()`)."

#### I-1b — Story-ref resolution caveat (first-run failure risk)
- **Location:** §3 (story fixtures bullet), Phase 3 (run `story.1.1`).
- **Finding:** `docs/development/dogfood-test-repo.md:338` documents that a bare dotted ref
  `story.1.1.<name>` does **not** resolve — resolve-story needs a full path or the bare number `1.1`.
- **Recommendation:** Specify the resolvable ref form for the first proof (`--file 1.1` or the full
  `.../stories/story.1.1.add-and-list-tasks.md` path), so the inaugural run doesn't fail on ref parsing.

#### I-1c — `epic:` frontmatter source misattributed
- **Location:** §3, story fixtures bullet ("the parent `epic.1.task-management` … supplies the `epic:`
  frontmatter resolve-story requires").
- **Reality:** The `epic:` field lives in **each story's own** frontmatter; the parent epic file provides
  the epic document, not the story's `epic:` value (`dogfood-test-repo.md:50–60`).
- **Recommendation:** Reword to "each dogfood story carries its own `epic:` frontmatter; the parent
  `epic.1.task-management` doc must also exist for epic-branch creation."

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

### Important

#### I-2 — Phase 2 has no field to assert against (PR base branch not captured)
- **Location:** §6 Phase 2, §9 Success Criteria (bullet 2), §4 In-scope.
- **Claim:** "Add the PR-targets-epic-branch invariant to the structural checks for `kind:'story'` … No
  new mode." Success Criterion: "fails on … a PR not targeting the epic branch".
- **Reality (verified):** `RunReport` captures `prUrl` **presence** only. Neither `runReportStableSchema`
  nor `runReportVolatileSchema` (`run-report.ts:54–110`) carries a PR **base/target branch**. The
  structural diff is a pure in-memory field compare (`run-report-diff.ts:169–190`) — `hasPrUrl` presence
  is the only PR signal. There is nothing to compare a "targets epic branch" invariant against.
- **Consequence:** As written, the invariant and its Success Criterion are **not implementable** without
  first capturing the PR base branch.
- **Recommendation (per Q2 decision — add schema field):** Add a Phase 2 sub-step:
  1. Capture the PR base branch (from workflow state) into a new `RunReport.stable` field
     (e.g. `prBaseBranch: string | null`).
  2. Bump `SCHEMA_VERSION` (v2 → v3) and note it in the run-report schema changelog comment.
  3. Add structural Invariant 4 (`kind:'story'`): `prBaseBranch` matches the expected
     `feature/epic.{N}.*` branch. Correct the "No new mode" note to "no new *mode*; one additive stable
     field + schema bump."
  - Confirm `developStoryWorkflow` state actually exposes the PR base branch; if not, add a note that the
    workflow/step must surface it (otherwise the field is always null and the invariant is inert).

#### Phase 1 teardown — fallback branch sweep is task-hardcoded (completeness note)
- **Location:** §6 Phase 1 (teardown bullet).
- **Finding:** The plan says delete both `feature/epic.{N}.*` and `feature/story.{N}.{M}.*`, but the
  existing fallback discovery `listDogfoodFeatureBranches()` sweeps only `refs/heads/feature/task.1.*`
  (`run-e2e-live.ts:132–147`) and `teardownDogfood` deletes a single branch (`:174–187`). Phase 1 must
  generalise the fallback glob(s) and delete **both** levels.
- **Recommendation:** Add an explicit teardown sub-item: "generalise the leftover-branch sweep to
  `feature/epic.{N}.*` + `feature/story.{N}.{M}.*` and delete both."

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (minor)

- Overview, Scope, Files Summary, and Phases are internally aligned; Files Summary (4 files) matches the
  phase file lists.
- Testing Strategy covers the unit (structural spec) and manual (budgeted opt-in) paths. Once I-2 is
  applied, extend the unit spec bullet to cover the new `prBaseBranch` invariant (wrong base → `Finding`).
- Scope/complexity: 3 phases, 4 files, one story target — appropriately sized; no split needed.
- No Mermaid diagram present (see O-1).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk section is strong and honest: MEDIUM (real tokens + external-repo mutation across two branch
  levels), with concrete mitigations (one story, opt-in `RUN_E2E_LIVE` var + secret gate, budget ceiling,
  structural-only diff, explicit epic+story+fixture teardown, nightly/manual not per-PR). ADR 0001
  preserved (gate = workflow layer).
- Rollback is realistic and inert-by-default (opt-in behind `RUN_E2E_LIVE`).
- One addition worth noting under Risk: the teardown `finally` must remain non-throwing across **both**
  branch deletions (the existing pattern already swallows per-branch failures — keep that for story+epic).

---

## Summary of Recommendations

### Should Fix (Important) — 4
1. **I-1** Rewrite §3 bullet 1 + Phase 1 to describe the real runner refactor (no `buildInput` reuse today,
   no arg parsing, hardcoded task constants).
2. **I-2** Add Phase 2 schema-capture sub-step: `prBaseBranch` stable field + `SCHEMA_VERSION` v3 +
   Invariant 4; correct "No new mode" wording. (Per Q2.)
3. **I-3** Correct the `buildInput` description (selects schema, not workflow).
4. **I-4** Link a GitHub issue. ✅ Done this pass — [#333](https://github.com/Gamaroff/syntact/issues/333).

Plus two sub-fixes folded into the above: I-1b (resolvable story-ref form) and I-1c (`epic:` frontmatter
source), and the Phase 1 teardown fallback-glob completeness note.

### Consider (Optional) — 4
1. **O-1** Add a small `flowchart` for the runner's kind/gates branching (task vs story; gates-empty vs
   suspend) — prose is clear, so optional.
2. **O-2** Note the `SCHEMA_VERSION` bump implies any committed baselines/fixtures encoding v2 must be
   regenerated (none appear committed for live, but call it out).
3. **O-3** Revisit `estimated_effort_hours: 6` — with the runner refactor (I-1) + schema bump (I-2), 8h is
   more realistic. Non-blocking.
4. **O-4** Consider capturing the resolved story/epic branch names into the RunReport `volatile` block for
   audit (aids teardown verification in the first-proof artifact).

---

## Implementation Readiness Assessment

**Score:** 7/10

- Template Compliance: 9/10
- Technical Accuracy: 6/10 (two Important drifts; zero hallucinations)
- Implementation Clarity: 6/10 (Phase 1 understated; Phase 2 missing a field)
- Consistency: 8/10
- Risk Management: 9/10

**Confidence for successful implementation:** Medium → High once I-1 and I-2 are applied.

**Recommendation:** ⚠️ **NEEDS REVISION** — targeted, not rework. The direction is sound and nothing is
already built; the two Important drifts are about accurately describing the starting point and adding one
missing field/step. After the fixes below, the task is ready for `/develop-task`.

---

## Next Steps

1. Apply Important fixes I-1, I-1b, I-1c, I-2, I-3 to the task document (offered next).
2. Optionally address O-1..O-4.
3. Promote status to Ready for Development and run `/develop-task`.

---

## Review Metadata

- **Reviewer:** Claude (review-task, thorough)
- **Review Date:** 2026-07-02
- **Task File:** docs/tasks/task.70.develop-story-live-variant-and-first-proof/task.70.develop-story-live-variant-and-first-proof.md
- **Sources consulted:** `scripts/e2e/run-e2e-live.ts`, `scripts/pipeline.ts`,
  `src/mastra/evals/run-report-diff.ts`, `src/mastra/evals/run-report.ts`,
  `.github/workflows/e2e-live.yml`, `package.json`, `docs/development/syntact-dogfood-repo.md`,
  `docs/development/dogfood-test-repo.md`
- **Verification:** 2 parallel Explore agents (technical-claim + dogfood-fixture) + direct file reads
</content>
</invoke>
