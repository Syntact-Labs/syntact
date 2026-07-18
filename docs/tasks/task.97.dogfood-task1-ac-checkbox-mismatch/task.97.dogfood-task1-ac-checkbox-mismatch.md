---
id: task.97
title: "Stop the recurring dogfood task.1 ac:FAIL advisory — reconcile fixture Implementation-Plan checkboxes with what the pipeline actually does"
type: task
description: "Every develop-task dogfood run (dogfood-task1 / task.1.eslint-prettier-config) finalises with a persistent advisory `ac:FAIL — 2 unchecked checkbox(es)` on the finalise agent's AC dimension, harmlessly overridden by the authoritative QA gate PASS. Root cause is a mismatch between the fixture's Implementation-Plan checkboxes and how the pipeline executes: some `- [ ]` items describe a process the pipeline satisfies a DIFFERENT way, so the develop agent never ticks them. The confirmed example is Phase 6's `- [ ] Commit formatted changes as a separate chore: apply initial format commit` — the pipeline applies and commits formatting through the QA Format Gate ('Format Gate HEALED — committing source formatting diff'), not as a discrete develop-phase chore commit, so the box is structurally never checked. finalise counts 2 such unchecked boxes → ac:FAIL advisory every run. It never blocks acceptance today (QA gate PASS is authoritative, task.52), but it is persistent noise in every task-path report and a latent false-non-acceptance risk if the ac advisory or the checkbox-count gate is ever tightened. Reconcile the fixture wording (Option A, recommended) or teach finalise/develop to reconcile provably-completed work (Option B)."
tags: [dogfood, fixture, finalise, ac-dimension, checkbox-bookkeeping, advisory-noise, develop-task]
category: infrastructure
status: accepted
priority: Low
created: 2026-07-10
updated: 2026-07-10
completed_date: 2026-07-10
estimated_effort_hours: 2
risk_level: low
epic: null
assignee: unassigned
github_issue: 390
---

# Task 97 — Stop the recurring dogfood `task.1` `ac:FAIL` advisory

**Status:** Accepted
**GitHub Issue:** [#390](https://github.com/Gamaroff/syntact/issues/390)
**Decision (2026-07-10):** **Option A** chosen — reword the dogfood `task.1` fixture. Options B/C not pursued.
**Source:** dogfood run reports `docs/testing/dogfood-run-2026-07-10-run2.md` (Finding 1) — a long-carried
LOW first noted across the task.80→95 acceptance-bookkeeping lineage.
**Trigger run:** `dogfood-task1` runId `5bede2a5-2ba3-4536-b1ae-93b0abf4f0ce`, framework `3291f43`
(PR #64 → dogfood `develop`), accepted.

## Overview

Every `develop-task` dogfood run against `task.1.eslint-prettier-config` accepts cleanly but its
finalise verdict carries a recurring advisory:

```
[pipeline:stage-7] finalise verdict — accepted=true; gate=PASS;
  advisory(dimensions)=ac:FAIL,security:PASS,compliance:PASS,docs:PASS,nfr:PASS; blocker.halted=false
[pipeline:stage-7] finalise — QA gate (PASS) is authoritative and accepts; agent advisory dissent
  ignored (blocker.halted=false; dimensionGaps=Dimension 'ac': FAIL — 2 unchecked checkbox(es) found —
  all must be [x] before acceptance)
```

The run **is accepted** — the QA gate (`PASS`) is authoritative and the finalise agent's `ac` dimension
is advisory-only (task.52). So this is **not** an acceptance defect. It is persistent, misleading noise:
`ac:FAIL` appears in every task-path report and trend row's gate-reason context even on a fully-green run.

## Root cause

finalise's deterministic `ac` dimension counts unchecked `- [ ]` items in the work item's
Implementation Plan (Success-Criteria checkboxes are stripped first — task.81). Two of the dogfood
`task.1` fixture's plan checkboxes describe a **process the pipeline satisfies a different way**, so the
develop agent legitimately never ticks them:

- **Confirmed:** Phase 6 →
  `- [ ] Commit formatted changes as a separate chore: apply initial format commit`
  (`task.1.eslint-prettier-config.md` Phase 6). The pipeline applies **and commits** Prettier formatting
  through the **QA Format Gate** (`[qa-loop] Format Gate HEALED — committing source formatting diff`)
  across QA cycles — there is no discrete develop-phase "separate `chore: apply initial format` commit".
  The *effect* (formatted code, committed, `format:check` green) is achieved; the *literal step* the box
  prescribes is never performed, so the box stays `[ ]`.
- A second plan checkbox is counted the same way (finalise reports **2**), for the same class of reason —
  the fixture prescribes a discrete manual step the autonomous pipeline folds into a gate.

This is fundamentally the same "fixture prescribes a process the pipeline executes differently" mismatch
that [[docs-truth-pass-decay]] and the task.45 `.prettierignore` lesson warn about, surfacing here as
checkbox bookkeeping rather than a generated file.

## Why fix it (it never blocks today)

1. **Report hygiene.** Every task-path run — including clean green ones — shows `ac:FAIL` in the finalise
   line and in `gateReason` context, so a reader scanning reports/trends cannot distinguish "advisory
   noise" from a real AC gap without opening the run.
2. **Latent false-non-acceptance.** The only thing keeping this benign is task.52 making the QA gate
   authoritative over the agent advisory. If a future change makes the `ac` dimension gate acceptance
   (or tightens the checkbox-count into a hard gate), this fixture would flip to a **false** non-accept
   on work that is genuinely complete.

## Options

### Option A — reword the dogfood `task.1` fixture (recommended)

Change the two mismatched Implementation-Plan `- [ ]` items in `task.1.eslint-prettier-config.md` so they
describe the **outcome the pipeline achieves**, not a manual process it performs differently. E.g. replace
`- [ ] Commit formatted changes as a separate chore: apply initial format commit` with an outcome the run
provably satisfies (`- [ ] Formatted code is committed and `npm run format:check` exits 0`), or demote the
process detail from a checkbox to a prose note / risk-mitigation line (where the "separate `chore:` commit"
guidance already lives, line ~203).

- **Deliverable:** a **fixture edit in the `Gamaroff/syntact-dogfood` repo** (a normal, invariant-respecting
  fixture change — we fix the `docs/` spec, never hand-place generated artifacts; see
  [[syntact-dogfood-repo-invariant]]). Land it via a commit on dogfood `develop`.
- **Pros:** deterministic, model-independent, tiny blast radius, removes the noise at its source, keeps the
  fixture realistic (the outcome is still asserted). Zero change to acceptance-critical syntact code.
- **Cons:** touches only the dogfood fixture — does not harden syntact against a *future* fixture that makes
  the same mistake.

### Option B — teach finalise/develop to reconcile provably-completed work

Make the develop step (or finalise's `ac` computation) tick a checkbox whose work is **provably done via a
different mechanism** — e.g. treat a "commit formatted changes" box as satisfied when the Format Gate has
committed a formatting diff and `format:check` is green.

- **Pros:** generalises beyond this one fixture.
- **Cons:** heuristic and higher-risk — it edits acceptance-adjacent logic to infer "this box is really
  done", which is exactly the kind of fuzzy bookkeeping the task.80→95 lineage worked to make deterministic.
  Easy to over-tick and mask a genuinely-incomplete plan. Not recommended for a LOW-severity advisory.

### Option C — accept as documented LOW (status quo)

Do nothing; the advisory is already correctly overridden. Keep it as a known carried LOW in the run reports.

## Recommendation

**Option A.** Smallest deterministic fix, respects the dogfood invariant, removes the recurring noise at
the source, and leaves the acceptance-critical finalise logic untouched. Option B is disproportionate for a
never-blocking advisory. If we choose C, drop this task and keep the report annotation.

## Success Criteria

- SC1 — After the fixture fix, a `dogfood-task1` `develop-task` run finalises with `ac:PASS` (0 unchecked
  Implementation-Plan checkboxes) on an accepted run, i.e. the finalise line reads
  `advisory(dimensions)=ac:PASS,…` with no `dimensionGaps` for `ac`.
- SC2 — The fixture still asserts the same outcomes (formatted code committed, `format:check`/`lint`/`test`/
  `build`/`typecheck` green); no test coverage of the develop-task path is lost by the reword.
- SC3 — No change to syntact acceptance logic (Option A); or, if Option B is chosen instead, the reconcile
  is bounded to provably-completed work and covered by a unit test that it never ticks an unsatisfied box.

## Implementation Plan (Option A)

### Phase 1 — Identify both mismatched checkboxes
- [x] From the trigger-run report, captured the exact 2 checkboxes finalise's `ac` dimension counts as
  unchecked: Phase 6 "separate `chore: apply initial format` commit" **and** the Phase 5 `if: false` "Note:"
  checkbox — confirmed against `finalise-ac.ts` and `dogfood-run-2026-07-10-run2.md`.

### Phase 2 — Reword the fixture (dogfood repo)
- [x] In `Gamaroff/syntact-dogfood` `docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md`,
  rewrote the two items (Phase 6 → outcome checkbox; Phase 5 note → prose blockquote), preserving the
  risk-mitigation guidance as prose.
- [x] Committed on dogfood `develop` (`6f1ee45`, pushed) — fixture change, not a generated artifact.

### Phase 3 — Verify
- [x] Static verification: SC2 upheld (fixture still asserts formatted-code-committed + `format:check`/
  `lint`/`test`/`build`/`typecheck` green) and SC3 upheld (no syntact acceptance-logic change); simulated
  finalise-`ac` count over the reworded fixture confirms both problem boxes are resolved with no new
  un-tickable checkbox.

> **SC1 (live `ac:PASS`) verification is deferred** to the next scheduled `dogfood:cycle` run (~29 min
> live) by pipeline decision, and will be recorded in that run report + trend row. Kept as a prose note,
> not a checkbox — the live-run confirmation is a follow-up, not an implementation step of this task.

## Risk Assessment

- **Low risk.** Option A edits only a test-fixture spec in the dogfood repo; it cannot affect syntact
  production code or any real work item. The worst case is the reworded checkbox still not being ticked,
  caught immediately by the Phase 3 verification run.

## Notes

- Do **not** hand-edit generated artifacts in the dogfood repo or pre-place output — fix the fixture only
  ([[syntact-dogfood-repo-invariant]]).
- Registered 2026-07-10 (registry row + GitHub issue). Option A is the committed approach.

## Progress Tracking

### Phase 1 — Identify both mismatched checkboxes
- [x] Captured the exact 2 checkboxes finalise's `ac` dimension counts as unchecked: dogfood `task.1`
  **Phase 6 step 3** (`Commit formatted changes as a separate chore: apply initial format commit`) and
  **Phase 5** (`Note: the job has if: false …`). Confirmed against the counting logic in
  `src/mastra/pipeline/steps/finalise-ac.ts` (strip fenced blocks → strip Success-Criteria → count
  `^\s*[-*+] +\[ \]`) and the trigger-run report `docs/testing/dogfood-run-2026-07-10-run2.md` (lines 50–52).

### Phase 2 — Reword the fixture (dogfood repo)
- [x] Reworded the two items in `Gamaroff/syntact-dogfood`
  `docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md`: Phase 6 chore-commit box →
  outcome box (`Formatted code is committed and \`npm run format:check\` exits 0`); Phase 5 `if: false`
  note demoted to a prose blockquote; risk-mitigation guidance preserved as prose (Format-Gate mechanism
  noted).
- [x] Committed on dogfood `develop` (`6f1ee45`) and pushed — fixture spec change, no generated artifact
  hand-placed ([[syntact-dogfood-repo-invariant]]).

### Phase 3 — Verify
- [x] Static verification: SC2 upheld (fixture still asserts `format:check`/`lint`/`test`/`build`/
  `typecheck` green and formatted-code-committed); SC3 upheld (zero syntact acceptance-logic change —
  Option A). Simulated finalise-`ac` count over the reworded fixture confirms both problem boxes are
  resolved and no new un-tickable checkbox was introduced (the new Phase 6 box shares the tickable
  outcome-form of the Testing-Strategy `format:check` box).

> **SC1 live-run verification deferred (by pipeline decision).** Proving `ac:PASS` on a fresh
> `dogfood-task1` run requires a ~29-min live `dogfood:cycle`; this was deferred to the next scheduled
> dogfood run and will be recorded in that run report + trend row. It is intentionally a prose note, not a
> develop-phase checkbox — the live run is a follow-up confirmation, not an implementation step of this task.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED (2026-07-10)

All applicable Definition of Done criteria have been verified:

- ✅ **Success Criteria:** SC2 (fixture still asserts the same green gates + formatted-code-committed) and
  SC3 (zero syntact acceptance-logic change) met. **SC1** (live `ac:PASS` on a fresh dogfood run) ⏸️
  **deferred by explicit decision** to the next scheduled `dogfood:cycle` — documented follow-up, non-blocking.
- ✅ **QA Gate:** PASS (100/100) — `task.97.gate.1.option-a-fixture-reword.yml`.
- ✅ **Verification:** `computeAcDimension(task.97,'task')` → PASS; dogfood fixture reword committed `6f1ee45`
  (pushed to `Gamaroff/syntact-dogfood` develop).
- ✅ **Security:** PASS (docs/fixture-only; no code, secrets, or auth surface). **Compliance:** N/A.
- ✅ **Documentation:** task doc, review report, QA report, gate, and DoD summary all present.

**Detailed Verification Log:** See `task.97.dod.1.option-a-fixture-reword.md`.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-10
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.97.qa.1.option-a-fixture-reword.md](./task.97.qa.1.option-a-fixture-reword.md)
- **Gate File**: [task.97.gate.1.option-a-fixture-reword.yml](./task.97.gate.1.option-a-fixture-reword.yml)

### Summary
- **Phases Verified**: 3/3
- **Critical Issues**: 0 (HIGH 0 / MEDIUM 0 / LOW 0)
- **NFR Status**: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS
- **Code Review (Step 3b)**: 0 bugs, 0 cleanups (docs-only diff)

### Key Findings
Docs-only syntact change with zero acceptance-logic impact; `computeAcDimension(task.97,'task')` → PASS.
SC2/SC3 verified. SC1 (live `ac:PASS`) deferred to the next scheduled dogfood run.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-10 08:20 | Initial GitHub issue created (#390)   |
<!-- github-sync-changelog-end -->
