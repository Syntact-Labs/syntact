---
title: Dogfood run report — 2026-07-10 (--kind all, on task.95 branch)
date: 2026-07-10
kind: dogfood-run-report
status: draft
---

# Dogfood run report — 2026-07-10 (`--kind all`, on the task.95 branch)

**Command:** `npm run dogfood:cycle -- --kind all --keep-branches`
**Framework SHA:** `9f153c2` (`feature/task.95.finalise-task-nfr-parse-mismatch`, 4 commits ahead of `develop` @ `540cc0c` — **task.95 unmerged**, PR #386 open)
**Models:** code `deepseek/deepseek-v4-pro` · review `deepseek/deepseek-v4-pro` · analysis `deepseek/deepseek-v4-flash`
**Duration:** ~30 min wall (task 8.6 min + story 21.2 min)
**Cycle exit code:** `1` (one structural regression — the **story** path did not accept)

> This run was executed **on the task.95 branch** (not `develop`) specifically to live-validate
> task.95's NFR parse-mismatch fix before it merges. That validation **succeeded** (see Win 1).
> The run also surfaced a **new, higher-severity issue on the story path**: a transient model-API
> network outage crashed the pipeline mid-QA-loop and was mis-reported as a substantive QA failure.

---

## TL;DR

- ✅ **Task path — clean sweep, task.95 live-proven.** `accepted=true`, all five finalise dimensions
  `PASS` (`ac:PASS,security:PASS,compliance:PASS,docs:PASS,**nfr:PASS**`). The task.94 branch-3
  `NFR unassessed — parse mismatch` warning **did not fire**. This is the independent live proof that
  **task.95 fixed the recurring `nfr:NEEDS_MANUAL_REVIEW` divergence.** The recurring `ac:FAIL`
  advisory also did not appear this run.
- ❌ **Story path — pipeline CRASHED (`status=failed`), not a clean non-acceptance.** During **QA
  cycle 3/5**, the `qaStoryAgent` model call hit a burst of ~8 `ETIMEDOUT` / `ConnectTimeoutError`
  connection failures to the model-API host, exhausted retries, and the `AI_APICallError`
  **propagated up and failed the whole run** (`terminalReason=null`, `tokenUsage=null`,
  "no agent calls recorded"). ~21 min of live work was lost and the closed-loop detector flagged a
  `[high]` structural regression (`accepted: expected true, got false`).
- ⚠️ **The failure was mis-attributed.** The auto-drafted findings stub reports *"QA gate returned
  **FAIL (substantive)**"* and lists the cycle-2 `handleSubmit` code finding — but the run did not
  fail on code; it **crashed on the network in cycle 3**. The recorded `gateReason` is stale
  (cycle 2's), so the regression report points a fixer at the wrong problem. **→ task.96.**

The story crash was **triggered** by an environmental network blip, but it **exposes a real framework
resilience + observability gap**: a transient model-API error should not irrecoverably kill a 21-min
run, and an infra crash should not be recorded/reported as a substantive QA `FAIL`.

---

## Run facts

### Task path — `dogfood-task1` (`task.1.eslint-prettier-config`) — ✅ ACCEPTED

- `accepted=true`, `status=success`, `terminalReason=completed`, `lastCompleted=commit`
- `developIterCount=1`, `qaCycleCount=1`, `lastQaGate=PASS` (issueCount 0), `stageCount=11`
- runId `ba882efc-0528-4335-9717-df395f5c60df`; PR **#62** → `develop`
- `durationMs=514843` (8.6 min), `tokenUsage=653,698`, `tokenCallsWithoutUsage=0`
- **Finalise verdict (all green — first fully-clean task finalise in this lineage):**
  `[pipeline:stage-7] finalise verdict — accepted=true; gate=PASS; advisory(dimensions)=ac:PASS,security:PASS,compliance:PASS,docs:PASS,nfr:PASS; blocker.halted=false`
- **No branch-3 `NFR unassessed` warning** — the task.94 observability line was silent because
  `parseNfrValidation` now parses the serializer-written gate correctly (task.95).

### Story path — `dogfood-story1` (`story.1.1.add-and-list-tasks`) — ❌ FAILED (crash)

- `accepted=false`, **`status=failed` (pipeline threw)**, `terminalReason=null`,
  `lastCompleted=qa-loop-body`
- `developIterCount=1`, `qaCycleCount=2`, `lastQaGate=FAIL` (from the last *completed* cycle, #2),
  `stageCount=10`
- runId `d38229bd-ccf5-4f7e-9f07-1d5cb72b2541`; PR **#63** → `feature/epic.1.task-management`
  (**left OPEN** — story was the last scenario, no subsequent reset swept it)
- `durationMs=1269300` (21.2 min), **`tokenUsage=null`** ("Token usage: unavailable — no agent calls
  recorded"), `tokenCallsWithoutUsage=null`
- **Crash sequence** (log lines relative to story phase):
  - `qa cycle 1/5` → `qa cycle 2/5` (one `[generateStructured] empty structured output (attempt 1/3);
    retrying` — the known DeepSeek fence retry, recovered) → cycle-2 gate = **FAIL**
    (`handleSubmit` stale-closure bug, medium)
  - `qa cycle 3/5` → **`AI_APICallError`** ×N → `Failed to process successful response: terminated:
    read ETIMEDOUT` → `Cannot connect to API: Connect Timeout Error (216.239.36.223:443 …,
    timeout: 10000ms)` → `ConnectTimeoutError`
  - `[pipeline] finished — status=failed` / `[pipeline] error — status=failed`
- **Structural regression detector fired correctly:** `✖ [high] dogfood-story1/live · accepted:
  expected true, got false`; findings written to `.e2e/findings/live.dogfood-story1.json` and an
  advisory task stub auto-drafted (`.e2e/findings/live.dogfood-story1.stub.md`).

### Trend context

- `dogfood-task1`: **31 runs, accept-rate 54.8%**, duration trend up; this run accepted & clean.
- `dogfood-story1`: **11 runs, accept-rate 81.8%** (was 90% before this run), duration trend up.
  This run is the newest `[non-accepted]` anomaly. The other recent non-accept (`2bc5f659`,
  2026-07-09 11:40) was a genuine cap-hit/early-stall — **unrelated** to this crash.

---

## Issues found

### Issue 1 — Story pipeline CRASHES on a transient model-API network error mid-QA-loop — **HIGH → task.96**

**Symptom.** During QA cycle 3/5 the `qaStoryAgent` call hit ~8 `ETIMEDOUT` / `ConnectTimeoutError`
failures to the model-API host (`216.239.x.x`, `timeout: 10000ms`). Retries were exhausted and the
`AI_APICallError` propagated to the top of the pipeline, which ended `status=failed` with
`terminalReason=null` and `tokenUsage=null`.

**Why it matters (framework gap, not just a network blip).**
1. **No survivable degradation.** A single burst of connection timeouts irrecoverably discarded a
   ~21-minute live run that was progressing normally (it was only on cycle 3 of 5, with a routinely
   fixable finding). There is no stage-level retry-with-backoff for infra/transport errors, and no
   graceful terminal state — the whole run is lost.
2. **False regression signal.** The crash is recorded as `accepted=false` and trips the `[high]`
   structural-regression detector identically to a genuine "code can't pass QA" outcome — polluting
   the accept-rate trend (story dropped 90% → 81.8% on an infra event) and the anomaly list.

**What good looks like.** Distinguish transport/infra errors (`ETIMEDOUT`, `ConnectTimeoutError`,
`AI_APICallError: Cannot connect…`) from substantive model outputs: retry the failing stage with
bounded backoff; if still unrecoverable, terminate with an explicit `terminalReason` (e.g.
`infra-error` / `suspended`) that the structural-regression + trend + findings machinery treats as
**inconclusive**, not as `accepted=false`.

**Trigger caveat.** The network outage itself is environmental and not reproducible on demand. The
fix target is the framework's *handling* of it, provable with an injected transport-error fixture.

### Issue 2 — Infra crash is mis-reported as a substantive QA `FAIL` — **MED (fold into task.96)**

The findings machinery recorded the **cycle-2** `gateReason` (`verdict: FAIL`, the `handleSubmit`
finding) as the run's terminal reason, because cycle 3 crashed before writing a fresh gate. The
auto-drafted stub therefore states *"The QA gate returned **FAIL (substantive)** with 3 issue(s)"*
and lists code findings — sending a fixer to "fix the handleSubmit bug" when the actual terminal
cause was a network crash. An infra-terminated run should not surface a stale substantive gate as its
terminal reason. (Also minor: the `handleSubmit` finding appears **twice** in `topFindings` — a QA
de-dup nit.)

### Issue 3 — `--keep-branches` does not preserve the task branch in `--kind all` — LOW (by design; doc gotcha)

`--keep-branches` left task PR #62 open at task-phase teardown ("PR left OPEN for review"), but the
**very next scenario's reset** (`dogfood reset: dogfood-story1`) closed PR #62 and deleted the task
branch — resets sweep **all** leftover `feature/*` branches globally, not just the current work item.
So `--keep-branches` is ineffective for capturing task-path artifacts in `--kind all` mode. This
**validates task.95's own capture recipe** (which correctly specified `--kind task --keep-branches`
*alone*). No code change needed; worth a one-line note in the dogfood-cycle `--keep-branches` help.

### Issue 4 — Carried advisories — LOW

- **Task `ac:FAIL` fixture** — did **not** recur this run (`ac:PASS`), but the underlying dogfood
  `task.1` fixture still contains the two non-actionable `- [ ]` checkboxes, so the advisory remains
  **latent** (this run the develop agent happened to tick them / the count came out clean). The
  one-line-each fixture demotion (carried from both 2026-07-09 reports) is still unapplied.
- **Story `docs:PARTIAL`** — not reached this run (crashed before finalise). Still the known
  UI-feature advisory; likely won't-fix.

---

## What went right (regression coverage confirmed)

- **task.95 LIVE-PROVEN.** Task finalise `nfr:PASS` with zero branch-3 warnings — the recurring
  `nfr:NEEDS_MANUAL_REVIEW` parse mismatch is fixed on a real run, independent of task.95's own QA.
- **First fully-clean task finalise** in the task.80→95 lineage: all five dimensions `PASS`.
- **task.90–93 still structurally sound** (up to the crash): story epic branch pushed, PR targets the
  epic branch (#63 → `feature/epic.1.task-management`), Dev Agent Record seeded (task.93 line fired).
- **Closed-loop detector did its job** — correctly flagged the story `accepted=false` as `[high]` and
  auto-drafted a findings stub. (Its *attribution* is the Issue-2 gap, not its detection.)
- **DeepSeek structured-output fence retry (memory)** fired once on the story path and recovered.

---

## Follow-up tasks / actions

| # | Action | Type | Priority | Where |
|---|---|---|---|---|
| 1 | **task.96** — pipeline resilience to transient model-API transport errors: bounded stage-level retry/backoff; on unrecoverable infra error terminate with an explicit `terminalReason` that structural-regression/trend/findings treat as **inconclusive**, not `accepted=false`. Fold in Issue 2 (don't surface a stale substantive gate as the terminal reason; de-dup `topFindings`). | new syntact task (file now) | **HIGH** | `docs/tasks/task.96…` |
| 2 | Merge **task.95** (PR #386) to `develop` — this run is its independent live proof (`nfr:PASS`, no branch-3 warning). | merge | HIGH | PR #386 |
| 3 | Demote the two non-actionable `- [ ]` boxes in the dogfood `task.1` fixture — **carried, still unapplied** (latent this run). | dogfood-repo fixture PR | LOW | `syntact-dogfood: docs/tasks/task.1…` |
| 4 | One-line note in `dogfood-cycle` `--keep-branches` help: ineffective in `--kind all` (next reset sweeps all branches); use `--kind task/story --keep-branches` to retain artifacts. | syntact code/doc | LOW | `scripts/e2e/dogfood-cycle.ts` |

**Not defects:** the `[WorkspaceSkills]` skill-size advisories (pre-existing); the cycle-2 `handleSubmit`
finding (a legitimate QA observation on generated code — the loop would routinely have fixed it had the
network not crashed cycle 3).

## Artifacts

- Task report: `.e2e/archive/live/dogfood-task1/2026-07-09T22-28-53.593Z.ba882efc-….report.json`
- Story report: `.e2e/archive/live/dogfood-story1/2026-07-09T22-50-16.549Z.d38229bd-….report.json`
- Findings + auto-stub: `.e2e/findings/live.dogfood-story1.json` / `…stub.md`
- Trend rows appended (uncommitted): `docs/testing/live-trend.jsonl` (task `accepted=true`, story `accepted=false`)
- PRs: dogfood #62 (task→develop, closed by story reset), **#63 (story→epic, OPEN)**
- Full run log (scratchpad): `dogfood-run.log`
