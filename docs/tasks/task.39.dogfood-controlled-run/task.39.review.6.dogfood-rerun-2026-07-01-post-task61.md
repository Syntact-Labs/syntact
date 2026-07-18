# Dogfood rerun — 2026-07-01 (post-task.61)

**Run type:** live `develop-task` proof run via `scripts/dogfood-task1-run.sh poll` against `Gamaroff/syntact-dogfood` `task.1`.
**Purpose:** live end-to-end validation of the task.61 fixes (F1 concerns-unfixable, F2 finalise-ac numbered-heading, F3 kind-aware gate discovery, F6 proof-script reconciliation) after PR #308 merged to develop.

**Headline:** ✅ **GO — the develop-task pipeline autonomously ACCEPTED `syntact-dogfood task.1`** (run 2, after a one-time dogfood-branch cleanup). This is the exact NO-GO that task.61 set out to fix. **F2 and F3 are validated live.** Two issues found along the way: a one-time environmental branch collision (run 1) and a real F6 endpoint-path bug (the `poll` mechanism never worked against the live server — now task.62 / #309).

---

## Run 1 — `57d55a2a` — ❌ FAILED at create-pr (environmental)

- `pipelineMode: lite`; failed at the **`create-pr`** step:

  ```
  git push failed: ... HEAD:feature/task.1.eslint-prettier-config
  ! [rejected] (fetch first)
  Updates were rejected because the remote contains work that you do not have locally
  ```

- **Cause:** the branch `feature/task.1.eslint-prettier-config` already existed on the `syntact-dogfood`
  remote from a prior dogfood run, so the fresh clone's push was rejected. Classic sandbox
  branch-accumulation ([syntact-dogfood repo invariant]). **Not a task.61 regression** — the run died
  upstream of QA/finalise.
- **Remediation applied:** deleted the stale remote branch
  (`gh api -X DELETE /repos/Gamaroff/syntact-dogfood/git/refs/heads/feature/task.1.eslint-prettier-config`),
  then re-ran → Run 2.

## Run 2 — `7c8e444e` — ✅ ACCEPTED (full autonomous run)

After the branch cleanup, the run went **all the way through** to acceptance:

- `create-branch → review-task → develop → create-pr → qa-task (1 cycle) → finalise → commit`
- Authoritative terminal (runs-list `snapshot`): **`status: success`, `terminalReason: completed`**,
  `qaCycleCount: 1`, `lastQaGate: PASS`.
- Reconciled verdict (per `run-outcome.ts` `classifyRunOutcome`): **ACCEPTED** (status=success AND
  terminalReason ∉ NON_ACCEPT).

**task.61 fixes validated by this run:**
- **F3 (kind-aware gate discovery)** — ✅ the run reached finalise with `qaCycleCount: 1` / `lastQaGate: PASS`
  and **accepted**; the task's `task.1.gate.*` was discovered (finalise's `nfr` no longer blind on a task run).
- **F2 (finalise-ac numbered-heading tolerance)** — ✅ finalise **accepted** (`terminalReason: completed`);
  the deterministic `ac` dimension did not block a completed task doc with numbered `## N. Success Criteria`.
- **F1 (no-op-CONCERNS → concerns-unfixable)** — ⚪ **not exercised**: the QA gate came back PASS (not a
  no-op CONCERNS), so this run took the clean-accept path. F1 remains covered by the fullspine harness
  (both branches). A dedicated CONCERNS-inducing fixture would be needed to exercise it live.

## Finding (real F6 bug — corrects the initial draft): `execution-result` is the wrong endpoint path

**Corrected from the first draft of this review.** The `poll` loop reconciles via
`…/runs/$RUN_ID/execution-result`. That endpoint returns **HTTP 404 for _every_ run — success AND
failed** (verified: run `7c8e444e` is `status: success` yet `…/execution-result` → 404). The path simply
does not exist in this Mastra server version. What DOES exist:

- `GET …/runs/$RUN_ID` → **200**
- `GET …/runs` (list) → 200, entries carry `snapshot.status` + `snapshot.value.terminalReason`

**Consequence:** task.61 F6's `poll`/`stream` reconcile **never worked against the live server** — the
unit/functional checks passed only because they piped *stubbed* JSON into `extract_verdict`, never the
real 404. On both live runs the poll saw `404 Not Found` → `extract_verdict` → `unknown\t\t0` →
`terminal=0` → it polled until manually stopped (would otherwise hit the `MAX_ATTEMPTS` cap). So the
exit-code contract F6 promised was not actually delivered end-to-end.

This escaped task.61 because the endpoint path was assumed, not probed against a running server. **Fix
tracked as task.62 / [#309]** — repoint the poll to `…/runs/$RUN_ID` (or the runs-list `snapshot`) as the
authoritative status source; `execution-result` should not be relied upon.

## Net assessment

- **Go/No-Go for the task.61 goal (autonomous acceptance of a clean task):** ✅ **GO** — run 2 accepted
  `syntact-dogfood task.1` autonomously (F2 + F3 validated live; F1 covered by harness, not triggered here).
- **F6 caveat:** the *proof-script's own* poll verdict is currently unreliable (wrong endpoint) — the
  acceptance was confirmed via the runs-list `snapshot`, not the script's output. task.62 (#309) fixes this.

## Action items

1. ✅ Done — deleted the stale `feature/task.1.eslint-prettier-config` dogfood branch (run 2 unblocked).
2. **task.62 / #309** — repoint F6 `poll`/`stream` to `…/runs/$RUN_ID` (or runs-list `snapshot.status`);
   `execution-result` 404s universally. (Scope broadened from the initial "failed-run only" framing.)
3. *(optional)* add a CONCERNS-inducing dogfood fixture to exercise **F1** live (concerns-unfixable terminal).

**Recorded:** 2026-07-01 (updated after run 2 completed + endpoint probe).
