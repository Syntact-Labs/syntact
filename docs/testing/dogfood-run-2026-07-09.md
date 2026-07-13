---
title: Dogfood run report — 2026-07-09 (--kind all)
date: 2026-07-09
kind: dogfood-run-report
status: draft
---

# Dogfood run report — 2026-07-09 (`--kind all`)

**Command:** `npm run dogfood:cycle -- --kind all`
**Framework SHA:** `ada659a` (develop, tip after task.93 / PR #382)
**Models:** code `deepseek/deepseek-v4-pro` · review `deepseek/deepseek-v4-pro` · analysis `deepseek/deepseek-v4-flash`
**Duration:** ~25 min wall (task 12.0 min + story 12.3 min)
**Cycle exit code:** `0` (both scenarios accepted, no structural/budget regression)

---

## TL;DR

Both pipelines passed clean end-to-end — **exit 0**, `accepted=true`, 1 develop iteration /
1 QA cycle each, QA gate `PASS`, zero structural regressions.

The headline result: **the story path is now fully green for the first time since the
2026-07-08 run** that exposed four story-path defects (tasks 90–93). All four fixes are
**live-proven** this run:

| Fix | 2026-07-08 symptom | 2026-07-09 result |
|---|---|---|
| **task.90** epic branch remote push | story PR never opened (`prUrl=''`, base `feature/epic.1.*` absent) | PR **#56** opened, base = `feature/epic.1.task-management` ✅; epic branch pushed + torn down |
| **task.91** staging completeness | tracked source mod dropped from commit | **0 staging-drop warnings** ✅ |
| **task.92** NFR parity (story) | story finalise `nfr:NEEDS_MANUAL_REVIEW` | story finalise **`nfr:PASS`** ✅ |
| **task.93** Dev Agent Record | story finalise `ac:FAIL — section absent` | story finalise **`ac:PASS`** ✅ |

No exit-1 regressions. No new **blocking** defects. The two issues below are **advisory-only**
(the authoritative QA gate PASSed and both runs accepted) but represent a genuine
**role-reversal**: the story-path hardening (tasks 90–93) was **not mirrored to the develop-task
path**, so the *task* path now fails the same two finalise dimensions the *story* path used to.

---

## Run facts

### Task path — `dogfood-task1` (`task.1.eslint-prettier-config`)

- `accepted=true`, `status=success`, `exitCode=0`, `terminalReason=completed`
- `developIterCount=1`, `qaCycleCount=1`, `lastQaGate=PASS` (issueCount 0)
- PR **#55** → `develop`; branch torn down (PR auto-closed, per runbook)
- `durationMs=721605` (12.0 min), `tokenUsage=1,651,488`, `tokenCallsWithoutUsage=0`
- Format Gate healed once (cycle 1); Progress Tracking section scaffolded (task.81 Phase 2)
- **Finalise advisory dissent (gate PASS overrode):**
  `ac:FAIL,security:PASS,compliance:PASS,docs:PASS,nfr:NEEDS_MANUAL_REVIEW`
  - `ac:FAIL — 2 unchecked checkbox(es) found — all must be [x] before acceptance`
  - `nfr:NEEDS_MANUAL_REVIEW — NFR validation data absent from gate`

### Story path — `dogfood-story1` (`story.1.1.add-and-list-tasks`)

- `accepted=true`, `status=success`, `exitCode=0`, `terminalReason=completed`
- `developIterCount=1`, `qaCycleCount=1`, `lastQaGate=PASS` (issueCount 1, low)
- PR **#56** → `feature/epic.1.task-management`; epic + story branches pushed then torn down
- `durationMs=737459` (12.3 min), `tokenUsage=716,202`, `tokenCallsWithoutUsage=0`
- **Finalise advisory dissent (gate PASS overrode):**
  `ac:PASS,security:PASS,compliance:PASS,docs:PARTIAL,nfr:PASS`
  - `docs:PARTIAL — No screenshots, user-guide references, or Storybook references present for this UI feature`
- QA gate low finding (cosmetic, within tolerance): changelog table row on line 72 missing a
  leading pipe, breaking Markdown table formatting.

### Trend context

- `dogfood-task1`: accept-rate 51.9% over 27 runs (historically flaky; this run green).
- `dogfood-story1`: accept-rate 88.9% over 9 runs; duration trend **down**. The previous
  story run (2026-07-09 11:40, pre-90–93-merge on that clone) was the last `accepted=false`.

---

## Issues found

> Both are **advisory-only** — neither blocked acceptance this run. They matter because they
> silently degrade **multi-signal acceptance** on the task path: acceptance rests on the QA
> gate alone while `ac` and `nfr` are failed/unassessed. This is exactly the degradation the
> 2026-07-08 memo flagged for the story path — now mirrored on the task path.

### Issue 1 — Task-path finalise NFR dimension is unassessed (`nfr:NEEDS_MANUAL_REVIEW`) — MED → **task.94**

**Symptom.** Task finalise: `nfr:NEEDS_MANUAL_REVIEW — NFR validation data absent from gate`.
Same cycle, story finalise: `nfr:PASS`.

**Root cause (code trace confirmed).** NFR persistence, the gate schema, the QA loop, the serializer,
and the finalise `checkNfrValidation` override are **all shared** between task and story — there is no
branch that structurally omits `nfr_validation` (`qa-gate-output.ts:55-60,287-291`;
`qa-loop-body-step.ts:365,545-547`; `qa-task-agent.ts:17,22`; `finalise-step.ts:280`). So the live
result means finalise's `gate` object had **no `nfr_validation`** → `loadFinaliseGate(workItemDirAbs)`
returned `null` and finalise used the **verdict-only `state.lastQaGate` fallback**
(`finalise-step.ts:262-266`). `loadFinaliseGate` (`finalise-deterministic.ts:116-135`) returns `null`
either because the task gate file wasn't in the dir it reads, or because `parseGateYaml` **threw and
was swallowed by a silent `catch { return null }`** (a malformed judge-authored `notes:` value).
The run tore its branch down, so the gate YAML is gone — **the silent catch is why this needed a full
trace to diagnose.**

**This is a real parity gap** task.92 was believed to have closed (it proved the *story*-named gate
round-trip; the task path was never live-verified). Advisory-only — acceptance stays gate-authoritative.

**→ Filed as `task.94`** (`docs/tasks/task.94.finalise-task-path-nfr-gate-load-parity/`): (1) make
`loadFinaliseGate` log *why* it returns null (missing file vs parse throw) — land this regardless;
(2) reproduce with `--keep-branches` and inspect the retained `task.1.gate.1.qa-task.yml`; (3) fix the
confirmed branch (persistence or round-trip robustness) + a task-named-gate parity test.

### Issue 2 — Task-path finalise `ac:FAIL — 2 unchecked checkbox(es)` — LOW (fixture fix, ready to apply)

**Symptom.** Task finalise: `ac:FAIL — 2 unchecked checkbox(es) found — all must be [x] before acceptance`.

**Root cause (confirmed — a FIXTURE issue, not a code bug).** `finalise-ac` correctly counts `- [ ]`
boxes from every section except the read-only **Success Criteria** section it strips
(`finalise-ac.ts:37,55-57,64-69`). The dogfood `task.1` fixture writes **two non-actionable
checkboxes** the develop agent has no basis to tick:

| Fixture line | Text | Why it can't be ticked |
|---|---|---|
| `…task.1.eslint-prettier-config.md:132` (Phase 5) | `- [ ] Note: the job has if: false (intentionally disabled)…` | a **"Note:" annotation**, not an action |
| `…:148` (Phase 6) | `- [ ] Commit formatted changes as a separate chore: apply initial format commit` | committing is owned by the **pipeline's own commit stage**, not the develop agent |

Everything else was ticked `[x]` on the run branch. `scaffoldProgressTracking` is **not** the source
(it seeds a **checked** box, `scaffold-progress-tracking.ts:61,87`).

**Fix (fixture, per the dogfood invariant — correct the spec, don't hand-place artifacts).** In the
**syntact-dogfood** repo, demote those two lines from `- [ ]` to plain `-` bullets (or prose). One-line
change each; removes recurring `ac:FAIL` advisory noise on every task run. Apply via a dogfood-repo PR.
*(Optional defence-in-depth code change: broaden `finalise-ac.ts`'s strip set beyond the single
"Success Criteria" heading to also skip "Note:"-prefixed / Verification-Steps checkboxes — not needed
for this failure; the fixture fix is sufficient.)*

### Issue 3 — Story `docs:PARTIAL` advisory for UI features — LOW (likely won't-fix)

Story finalise flags `docs:PARTIAL` because a UI story has no screenshots / user-guide /
Storybook references. This is arguably correct behaviour for a real UI story, but for the
dogfood fixture it is noise. Track only if we want the dogfood story path to reach all-green
advisory dimensions. Lowest priority.

---

## What went right (regression coverage confirmed)

- **task.90–93 all live-proven** (table above) — the story path is structurally sound end-to-end.
- Deterministic Progress Tracking scaffold (task.81) fired on the task path.
- Format Gate heal-and-continue (task.83) worked; no false terminal CONCERNS.
- DeepSeek v4-pro reported token usage cleanly (`tokenCallsWithoutUsage=0` both runs) — no undercount.
- Structural invariant gate green on both; story PR correctly targets the epic branch.

---

## Follow-up tasks / actions

| # | Action | Type | Priority | Where |
|---|---|---|---|---|
| 1 | **task.94** — restore develop-task finalise NFR parity; make `loadFinaliseGate` log why it returns null; reproduce + fix | new syntact task (created) | MED | `docs/tasks/task.94.finalise-task-path-nfr-gate-load-parity/` |
| 2 | Demote the two non-actionable `- [ ]` boxes (lines 132, 148) in the dogfood `task.1` fixture to plain bullets | dogfood-repo fixture PR | LOW | `syntact-dogfood: docs/tasks/task.1.eslint-prettier-config/…` |
| 3 | (optional) broaden `finalise-ac.ts` strip set to skip non-actionable checkbox surfaces | syntact code (defence-in-depth) | LOW | `src/mastra/pipeline/steps/finalise-ac.ts` |
| 4 | (optional) decide whether dogfood story `docs:PARTIAL` should be suppressed for fixtures | triage only | LOW | — |

**Not filed as tasks** (no defect): the workspace-skill line/token-count `[WorkspaceSkills]` warnings
that dominate the run log are pre-existing lint advisories about skill file sizes, unrelated to this run.

## Artifacts

- Task report: `.e2e/archive/live/dogfood-task1/2026-07-09T15-27-22.984Z.462b5d1b-….report.json`
- Story report: `.e2e/archive/live/dogfood-story1/2026-07-09T15-39-59.725Z.8bef069b-….report.json`
- Trend rows appended (uncommitted locally): `docs/testing/live-trend.jsonl` (2 rows, both `accepted=true`)
- PRs (auto-closed on teardown): dogfood #55 (task→develop), #56 (story→epic)
