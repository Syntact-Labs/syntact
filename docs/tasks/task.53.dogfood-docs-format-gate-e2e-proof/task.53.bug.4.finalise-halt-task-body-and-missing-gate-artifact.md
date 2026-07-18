# Bug Report: finalise halts on a task run — task body unreadable + no `.gate.*.yml` persisted → CONCERNS, no commit

**Task**: [task.53.dogfood-docs-format-gate-e2e-proof.md](./task.53.dogfood-docs-format-gate-e2e-proof.md)
**Bug ID**: TASK-53-BUG-4
**Severity**: MEDIUM
**Priority**: P2
**Status**: Open
**GitHub Issue**: [#288](https://github.com/Gamaroff/syntact/issues/288)
**Found By**: task.53 live proof run (developTaskWorkflow → syntact-dogfood task.1)
**Date Found**: 2026-06-29
**Run**: `runId=cb1db8be-d053-4401-b4c5-e7bcd1ffb083` (dogfood PR #14, workflow `status=success`, `pipelineMode=lite`)
**Related**: pre-existing "finalise-not-accepting" finding from the 2026-06-28 dogfood runs (project memory).

## Description

On the task.53 proof run the pipeline ran stages 1–7 (`provision → create-branch → review →
develop → create-pr → qa cycle 1 → finalise`) and then **halted at finalise (stage 7)**. Stage 8
(`commit`) never ran, so the run's finalisation artifacts (`task.1.implementation.*.md`,
`task.1.gate.*.qa-task.yml`, `task.1.dod.*.md`) were **never committed** into PR #14. The workflow
still reported `status=success` (a HALT is a clean terminal state, not a crash).

Finalise verdict (verbatim from the stream):

```
accepted=false; gate=CONCERNS; blocker.halted=true;
advisory(dimensions)=ac:NEEDS_MANUAL_REVIEW, security:PASS, compliance:PASS, docs:PASS, nfr:NEEDS_MANUAL_REVIEW
gateGaps=QA gate: CONCERNS — gate must be PASS or WAIVED (with active waiver) to accept
advisoryGaps=
  Dimension 'ac':  NEEDS_MANUAL_REVIEW — Full task body content not accessible via available tools;
                   unable to verify checkbox completion, AC traceability, or Dev Agent Record presence
  Dimension 'nfr': NEEDS_MANUAL_REVIEW — No .gate.{num}.{name}.yml artifact found; NFR validation data unavailable
```

## Two distinct sub-issues

1. **Task body unreadable by the finalise agent** — `ac: NEEDS_MANUAL_REVIEW` because the finalise
   agent reports "Full task body content **not accessible via available tools**". It could not read
   the cloned `task.1.eslint-prettier-config.md` body to verify checkbox completion / AC traceability /
   Dev Agent Record. This forces an advisory NEEDS_MANUAL_REVIEW instead of PASS.
2. **No `.gate.*.yml` artifact persisted** — `nfr: NEEDS_MANUAL_REVIEW` because "No
   `.gate.{num}.{name}.yml` artifact found". The QA stage (5–6) produced a CONCERNS verdict but did
   **not** persist a gate YAML artifact to the work-item dir, so finalise had no gate data to read and
   no artifact to stage.

The combination (`gate=CONCERNS` + missing gate artifact) trips the finalise acceptance rule
("gate must be PASS or WAIVED") → `blocker.halted=true` → stage 8 skipped.

## Impact

- **Blocks a clean end-to-end task run**: finalisation artifacts are never committed and the task
  status is never promoted. For task.53 specifically, it meant the live PR (#14) carried **no
  generated doc artifacts**, so the Mode A "generated artifacts pass `format:check`" claim could not be
  exercised on *committed* files in that PR (it remains proven independently — see
  `task.53.implementation.1.md` §Evidence and the task §4a real-artifact test).
- **Not a format-gate failure**: `format:check` is green on PR #14 (verified, prettier 3.9.1). This
  halt is orthogonal to task.51/task.53's format work.

## Steps to Reproduce

1. `npm run dev` on :4111 with `CRED_GAMAROFF_GIT_TOKEN`/`_USERNAME`.
2. `bash scripts/dogfood-task1-run.sh` against syntact-dogfood `task.1`.
3. Watch the stream: stages 1–7 run, then `finalise verdict — accepted=false; gate=CONCERNS;
   blocker.halted=true`. No stage-8 commit line; PR contains the implementation but no
   `*.implementation.*`/`*.gate.*`/`*.dod.*` artifacts.

## Expected Behavior

On a task run whose implementation succeeded, finalise should be able to (a) read the cloned task
doc body, and (b) find the QA stage's persisted `.gate.*.yml`, so it can render a PASS/CONCERNS/WAIVED
decision from real data and (when accepted) let stage 8 commit the finalisation artifacts.

## Recommendation / Investigation leads

- Audit how the finalise agent reads the **task body** in a cloned consumer repo (the "available
  tools" file-read seam). A story run reads the story body fine; confirm the task-run path resolves
  `resolvedWorkItemFile` to the clone-relative doc and that the agent's read tool is wired to the
  sandbox/clone, not the syntact repo root.
- Audit the **QA stage gate-artifact write**: confirm `qa-task` persists `task.{id}.gate.{n}.qa-task.yml`
  into the work-item dir on a CONCERNS verdict (not only on PASS), so finalise can find it.
- Cross-check against the 2026-06-28 runs where these artifacts *were* produced (e.g. former PR #12) —
  identify what differs on this run (lite mode? task-doc size after the task.53 fixture edit?).
