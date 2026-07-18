---
title: Dogfood run report — 2026-07-09 run 2 (--kind all, post-task.94)
date: 2026-07-09
kind: dogfood-run-report
status: draft
---

# Dogfood run report — 2026-07-09 run 2 (`--kind all`, post-task.94)

**Command:** `npm run dogfood:cycle -- --kind all`
**Framework SHA:** `540cc0c` (develop, tip after task.94 / PR #384 merged)
**Models:** code `deepseek/deepseek-v4-pro` · review `deepseek/deepseek-v4-pro` · analysis `deepseek/deepseek-v4-flash`
**Duration:** ~30 min wall (task 11.7 min + story 18.1 min)
**Cycle exit code:** `0` (both scenarios accepted, no structural/budget regression)

> This is the **second** dogfood run on 2026-07-09. The first (report `dogfood-run-2026-07-09.md`,
> SHA `ada659a`) filed task.94 for the task-path `nfr:NEEDS_MANUAL_REVIEW` divergence. task.94 has
> since **landed** (PR #384) shipping the `[finalise:loadFinaliseGate]` / branch-3 observability. This
> run is the **diagnostic re-run** task.94 was designed to make legible — and it delivered.

---

## TL;DR

Both pipelines passed clean end-to-end — **exit 0**, `accepted=true`, QA gate `PASS`, zero
structural regressions on either path. Story path remains fully green (tasks 90–93 holding).

The headline result is a **diagnostic win, not a fix**: task.94's observability fired on the
recurring task-path NFR divergence and **refuted the root-cause hypothesis** that task.94 (and the
first 2026-07-09 report) were built on. The divergence is **not** branch 1 (`loadFinaliseGate`
returns null / gate file missing). It is **branch 3**: the gate file **is** found and parses
(`gate: PASS`), but `parseNfrValidation` returns `undefined` — a **serialize↔parse round-trip
mismatch** on the *task* gate that does not occur on the *story* gate in the same cycle. This is the
class task.94's SC2 believed it had disproven. **→ filed as task.95.**

Two carried-over advisory issues also **recurred** because their fixes were never applied:
- Task `ac:FAIL — 2 unchecked checkbox(es)` — the dogfood `task.1` **fixture fix (prior action #2)
  was never landed**. Still LOW; still a one-line fixture demotion.
- Story `docs:PARTIAL` — the known UI-feature advisory. Still LOW / likely won't-fix.

Neither advisory blocked acceptance (the QA gate is authoritative). But on the **task** path the
NFR row (branch 3) and the AC row (fixture) both degrade the multi-signal acceptance story.

---

## Run facts

### Task path — `dogfood-task1` (`task.1.eslint-prettier-config`)

- `accepted=true`, `status=success`, `exitCode=0`, `terminalReason=completed`
- `developIterCount=1`, `qaCycleCount=1`, `lastQaGate=PASS` (issueCount 0), `stageCount=11`
- runId `db2a226e-b5dc-4f93-8922-38e5c2630d60`; PR **#57** → `develop`; branch torn down
- `durationMs=699596` (11.7 min), `tokenUsage=882,371`, `tokenCallsWithoutUsage=0`
- Format Gate healed once (cycle 1, task.83); Progress Tracking scaffolded (task.81)
- **Finalise advisory dissent (gate PASS overrode):**
  `ac:FAIL,security:PASS,compliance:PASS,docs:PASS,nfr:NEEDS_MANUAL_REVIEW`
  - `ac:FAIL — 2 unchecked checkbox(es) found — all must be [x] before acceptance`
  - `nfr:NEEDS_MANUAL_REVIEW — NFR validation data absent from gate`
- **NEW diagnostic line (task.94 observability, the key artifact of this run):**
  `[pipeline:stage-7] NFR unassessed — gate loaded but nfr_validation absent (parse mismatch) from …/docs/tasks/task.1.eslint-prettier-config`

### Story path — `dogfood-story1` (`story.1.1.add-and-list-tasks`)

- `accepted=true`, `status=success`, `exitCode=0`, `terminalReason=completed`
- `developIterCount=1`, `qaCycleCount=2`, `lastQaGate=PASS` (final issueCount 0), `stageCount=12`
- runId `c07c7fd9-1bb4-4b61-b84f-ee3d997e6885`; PR **#58** → `feature/epic.1.task-management`;
  epic + story branches pushed then torn down
- `durationMs=1087646` (18.1 min), `tokenUsage=853,236`, `tokenCallsWithoutUsage=0`
- Format Gate healed once (cycle 1); QA needed **2 cycles** (cycle-1 finding fixed, cycle-2 clean)
- **Finalise advisory dissent (gate PASS overrode):**
  `ac:PASS,security:PASS,compliance:PASS,docs:PARTIAL,nfr:PASS`
  - `docs:PARTIAL — No screenshots, user guide, or Storybook references present for UI-facing feature story`

### Trend context

- `dogfood-task1`: this run green; historically flaky accept-rate.
- `dogfood-story1`: **10 runs, accept-rate 90.0%**, duration trend **up** (this run 18.1 min vs the
  prior 12.3 min — the extra QA cycle accounts for it). Anomalies reported are all **historical**
  (the pre-90–93 `2bc5f659` non-accepted run @ 11:40 + older cap-hits) — **nothing new**.

---

## Issues found

### Issue 1 — Task-path finalise NFR is BRANCH 3 (`parse mismatch`), not branch 1 — MED → **task.95**

**Symptom (recurred).** Task finalise: `nfr:NEEDS_MANUAL_REVIEW — NFR validation data absent from
gate`. Same cycle, story finalise: `nfr:PASS`.

**What this run PROVED (the new information).** task.94's `finalise-step.ts` observability
distinguishes three states. The live task run emitted **branch 3**:

> `[pipeline:stage-7] NFR unassessed — gate loaded but nfr_validation absent (parse mismatch)`

That means `loadFinaliseGate` returned a **non-null** gate (`parseGateYaml` matched `gate: PASS`),
but `loadedGate.nfr_validation` was falsy — `parseNfrValidation` (`finalise-deterministic.ts`) found
**zero** matching `nfr_validation:` domain lines. This **refutes** the branch-1 hypothesis in both
task.94's frontmatter ("`loadFinaliseGate` returned null … verdict-only fallback") and the first
2026-07-09 report. task.94's code comment even asserts branch 3 "should not occur for a
serializer-written gate" — **it did**.

**Why this is a real, still-open bug.** The QA loop writes the task gate via the SAME
`serializeGateYaml` and the SAME `qaStoryAgent`-shaped `qaGateSchema` (4 fixed NFR domains, enum
status, string notes) used on the story path (`qa-loop-body-step.ts` line 237; the loop uses
`qaStoryAgent` for both kinds). Static analysis confirms the `esc()` ↔ `parseNfrValidation`
round-trip is byte-robust for **any** serializer-written notes (control chars, quotes, backslashes
all escaped + matched). Yet branch 3 fired on the task gate and not the story gate **in the same
cycle**. So one of these holds — and only the retained gate bytes will say which:
  1. the persisted task gate's `nfr_validation` block deviates from the serializer's format
     (a write path we have not identified — e.g. a DeepSeek structured-output fallback that emits a
     status token or indentation the parser's `NFR_DOMAIN_RE` rejects), or
  2. `NFR_DOMAIN_RE` has a gap that the task judge's notes content happens to trip and the story's
     does not.

**Why the bytes weren't captured this run (documented so task.95 doesn't repeat the dead-ends).**
- The `--kind all` run tore the branch down before the gate could be copied from the workspace.
- A follow-up `--kind task --gates pre-finalise --keep-branches` repro **suspended before finalise**
  (exit 4, PR left open) — but the suspend path **resets `docs/` fixtures to committed state**,
  wiping the *uncommitted* gate from the workspace; and the gate is **not committed until stage 8**
  (post-finalise), so the kept remote branch held only the task `.md`, no gate.
- The suspended run's LibSQL snapshot (`mastra.db` → `mastra_workflow_snapshot`) is an **opaque
  binary blob** (not JSON/gzip/zlib) and does not yield the gate object.
- `npm run pipeline` resume is **fresh-run only** ("resume by runId is out of scope — the suspended
  snapshot lives only in the process's memory"), so there is no cheap resume-to-finalise capture.

**→ task.95 capture recipe (do this first):** run `npm run dogfood:cycle -- --kind task
--keep-branches` **to completion** (NOT `--gates pre-finalise`). Stage 8 commits the gate to the
work-item dir and `--keep-branches` retains the remote branch, so the exact
`task.1.gate.1.*.yml` is readable from the PR branch. Then diff its `nfr_validation:` block against
`NFR_DOMAIN_RE` to pin cause (1) vs (2), and fix + add a task-named-gate round-trip regression test.
Advisory-only — acceptance stays gate-authoritative.

### Issue 2 — Task-path `ac:FAIL — 2 unchecked checkbox(es)` RECURRED — LOW (fixture fix never applied)

Identical to the first 2026-07-09 report's Issue 2. The dogfood `task.1` fixture still writes two
**non-actionable** `- [ ]` checkboxes the develop agent cannot tick (a `Note:` annotation + a
"commit as a separate chore" line owned by the pipeline's commit stage). `finalise-ac` correctly
counts them → `ac:FAIL`. **The prior report's action #2 (demote both lines to plain bullets in the
syntact-dogfood fixture) was never landed** — hence the recurrence. Still a one-line-each fixture
change per the dogfood invariant (fix the spec, don't hand-place artifacts).

### Issue 3 — Story `docs:PARTIAL` for UI features — LOW (carried, likely won't-fix)

Unchanged from the first report. A UI story with no screenshots / user-guide / Storybook refs is
arguably correct behaviour; noise only for the dogfood fixture. Lowest priority.

---

## What went right (regression coverage confirmed)

- **task.94 observability delivered its purpose** — the recurring NFR divergence is now diagnosable
  from committed logs alone, and it **relocated the root cause** (branch 1 → branch 3). This is the
  intended payoff of shipping observability when a live root cause can't be reproduced.
- **task.90–93 still live-proven** — story path structurally sound: epic branch pushed, PR targets
  the epic branch (#58 → `feature/epic.1.task-management`), no staging-drop, `nfr:PASS`, `ac:PASS`.
- **Format Gate heal-and-continue (task.83)** fired once on BOTH paths — no false terminal CONCERNS.
- **Deterministic Progress Tracking scaffold (task.81)** fired on the task path.
- **DeepSeek v4-pro token usage clean** — `tokenCallsWithoutUsage=0` on both runs (no undercount).
- **No structural regressions** on either path; both accepted with QA gate PASS.

---

## Follow-up tasks / actions

| # | Action | Type | Priority | Where |
|---|---|---|---|---|
| 1 | **task.95** — fix the task-path NFR **branch-3** parse mismatch (capture the committed gate via `--kind task --keep-branches` to completion; diff `nfr_validation:` vs `NFR_DOMAIN_RE`; fix + task-named-gate round-trip test) | new syntact task (filed) | MED | `docs/tasks/task.95…` |
| 2 | Demote the two non-actionable `- [ ]` boxes in the dogfood `task.1` fixture to plain bullets — **carried from the first report; never applied** | dogfood-repo fixture PR | LOW | `syntact-dogfood: docs/tasks/task.1.eslint-prettier-config/…` |
| 3 | (optional) broaden `finalise-ac.ts` strip set to skip non-actionable checkbox surfaces (`Note:` / commit-chore) as defence-in-depth | syntact code | LOW | `src/mastra/pipeline/steps/finalise-ac.ts` |
| 4 | (optional) decide whether dogfood story `docs:PARTIAL` should be suppressed for fixtures | triage only | LOW | — |

**Not defects:** the `[WorkspaceSkills]` skill-size advisories dominating the log (pre-existing);
the story path's 2nd QA cycle (normal loop behaviour — cycle-1 finding fixed, cycle-2 clean,
final issueCount 0).

## Artifacts

- Task report: `.e2e/archive/live/dogfood-task1/2026-07-09T20-15-29.938Z.db2a226e-….report.json`
- Story report: `.e2e/archive/live/dogfood-story1/2026-07-09T20-34-00.646Z.c07c7fd9-….report.json`
- Trend rows appended (uncommitted locally): `docs/testing/live-trend.jsonl` (2 rows, both `accepted=true`)
- PRs (auto-closed on teardown): dogfood #57 (task→develop), #58 (story→epic)
- Diagnostic repro (suspended, PR #59) — remote branch deleted after capture attempt; local
  workspace `syntact-workspaces/e8dbefcb…` preserved by the suspend but its `docs/` was fixture-reset
