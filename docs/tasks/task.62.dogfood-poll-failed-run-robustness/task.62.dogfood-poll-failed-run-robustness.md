---
id: task.62
title: "dogfood proof-script: fix F6 poll — execution-result 404s for all runs; use /runs/{runId} (or runs-list snapshot)"
type: task
description: "scripts/dogfood-task1-run.sh poll/stream reconcile via …/runs/{runId}/execution-result, which returns HTTP 404 for EVERY run (success and failed) on the live Mastra server. The poll never sees a terminal state and hangs to the MAX_ATTEMPTS timeout. Repoint to …/runs/{runId} (200) or the runs-list snapshot.status as the authoritative source. task.61 F6's unit checks passed only on stubbed JSON, so this escaped."
tags: [dogfood, pipeline, tooling, follow-up]
category: tooling
status: accepted
priority: Medium
created: 2026-07-01
updated: 2026-07-01
completed_date: 2026-07-01
estimated_effort_hours: 2
risk_level: low
epic: null
assignee: unassigned
github_issue: 309
pr_number: 310
---

# Task 62 — dogfood proof-script: fix F6 poll (wrong endpoint path)

> **Superseded (task.71, 2026-07-02):** `scripts/dogfood-task1-run.sh` — the subject of this task —
> has been retired and deleted; live dogfood runs now go through `npm run dogfood:cycle`
> (`scripts/e2e/dogfood-cycle.ts`), which reconciles outcomes via `classifyRunOutcome` in-process
> (no shell mirror of the NON_ACCEPT reasons). This doc remains as history of the HTTP-poll era.

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.62.review.1.poll-endpoint-fix.md` implemented 2026-07-01
**Implemented:** 2026-07-01 — repointed poll (L129) + stream reconcile (L111) off the 404 `…/execution-result`
onto `…/runs/$RUN_ID`; added `initialState.terminalReason` authoritative path. Verified live (bash -n clean;
functional matrix + poll-loop terminal detection on real success/failed/non-acceptance runs → exit 0/1/1, no hang).

> Origin: the 2026-07-01 post-task.61 live dogfood re-run —
> [`task.39.review.6.dogfood-rerun-2026-07-01-post-task61.md`](../task.39.dogfood-controlled-run/task.39.review.6.dogfood-rerun-2026-07-01-post-task61.md).
> Follows up task.61 **F6** (the `poll`/reconcile contract).

## 1. Overview

**One-sentence description.** Repoint `scripts/dogfood-task1-run.sh` `poll` (and `stream`) reconcile off
the non-existent `…/runs/{runId}/execution-result` endpoint (which returns **HTTP 404 for every run**)
onto `…/runs/{runId}` (returns 200) or the runs-list `snapshot.status`, so the exit-code contract
actually works against the live server for all terminals (accepted, non-accept, and failed).

**Scope (key deliverable).** A single endpoint/robustness fix to the F6 `poll` loop + its stream reconcile.

## 2. Motivation

**Problem (observed live, review.6, runs `57d55a2a` + `7c8e444e`).** task.61 F6 built `poll` mode to
reconcile via `…/runs/$RUN_ID/execution-result`. On the live Mastra server that path **404s for _every_
run** — verified on both a `failed` run and a `success` run (`7c8e444e`: `status: success`,
`terminalReason: completed`, yet `…/execution-result` → 404). Endpoint probe:

- `GET …/runs/$RUN_ID` → **200** ✅
- `GET …/runs/$RUN_ID/execution-result` → **404** ❌ (path does not exist in this Mastra version)
- `GET …/runs` (list) → 200; entries carry `snapshot.status` + `snapshot.value.terminalReason` ✅

Because `extract_verdict` treats the `404 Not Found` body as a JSON-parse failure → `unknown\t\t0`
(non-terminal), the `poll` loop **never observes a terminal state** and runs to the `MAX_ATTEMPTS`
timeout. **F6's poll/stream reconcile never actually worked end-to-end** — the task.61 unit/functional
checks passed only because they piped *stubbed* JSON into `extract_verdict`, never the real 404. (The
run-2 acceptance in review.6 was confirmed via the runs-list `snapshot`, not the script's output.)

**Benefit.** The F6 exit-code contract becomes real: a run's verdict (ACCEPTED exit 0 / NOT ACCEPTED
exit 1, including a hard `failed`) is derived from an endpoint that actually returns 200.

## 3. Technical Background

- `scripts/dogfood-task1-run.sh` — `poll` loop calls `extract_verdict` on
  `…/runs/$RUN_ID/execution-result` (404). `extract_verdict` maps any parse failure to `unknown\t\t0`.
- Authoritative sources that return 200:
  - `GET …/runs/$RUN_ID` → the run object (shape to confirm: likely `{ snapshot: { status, value: { terminalReason, … } } }`).
  - `GET …/runs` (list) → find the entry whose `runId`/`snapshot.runId` matches → `snapshot.status`
    (`running`|`suspended`|`success`|`failed`) + `snapshot.value.terminalReason`.
- `reconcile(status, reason)` is already correct for every case (accept / non-accept / failed) — it just
  never receives a real `(status, reason)` today because the source endpoint 404s.
- ⚠️ **Probe the exact JSON shape of `…/runs/$RUN_ID` before coding** (run a one-off `curl … | python3 -m
  json.tool`); confirm whether `status`/`terminalReason` sit at the top level or under `snapshot`, and
  match that in the extractor rather than assuming.
- 💡 **The fix may be URL-only — don't over-engineer.** Source-level check of the installed
  `@mastra/server` (review.1) shows the server serializes runs with `snapshot.status` (+ a top-level
  `status` mirrored from it) and `snapshot.value.terminalReason`. The **existing** `extract_verdict`
  already reads both (`get(d, "snapshot", "value", "terminalReason")` + top-level `d.get("status")`, with
  a BFS fallback). So if the live `/runs/{runId}` body matches, the change may reduce to simply dropping
  `/execution-result` from the URL — probe first, then prefer the minimal change over a rewrite.
- 💡 **Runs-list `snapshot` is the empirically-confirmed fallback.** review.6 actually dumped the runs-list
  entry body (`snapshot.status` + `snapshot.value.terminalReason`); for `/runs/{runId}` it only confirmed a
  **200** (didn't dump the body). If the `/runs/{runId}` body differs from expectation, fall back to the
  `…/runs` list entry matched by `$RUN_ID` — that shape is the one proven live.

## 4. Scope

**In scope.**
- ✅ Repoint `extract_verdict` (poll + stream) to read from `…/runs/$RUN_ID` (preferred) **or** the
  runs-list `…/runs` matched by `$RUN_ID`. Emit the same `status<TAB>terminalReason<TAB>terminal` contract.
- ✅ Keep the `run-outcome.ts` reconcile logic unchanged — only the SOURCE of `(status, reason)` changes.
- ✅ Preserve the transient-curl tolerance and explicit exit paths from F6.

**Out of scope.**
- ❌ Changing the Mastra server's endpoints (the script must work against what the server exposes).
- ❌ Any change to `run-outcome.ts` (the classifier is correct).

## 5. Breaking Changes

None. Script-only. The reconcile/exit-code semantics are unchanged; only the polled endpoint changes from
a 404 path to a working one — turning a guaranteed timeout-hang into a real, prompt verdict.

## 6. Implementation Plan

### Phase 1 — repoint to a working status endpoint (Risk: Low)
Files: `scripts/dogfood-task1-run.sh`
- [x] Probe `…/runs/$RUN_ID` (200) shape; decide primary source (`/runs/{runId}` vs runs-list).
      **Result:** `/runs/{runId}` (200) has top-level `status` + `initialState.terminalReason`, **no `snapshot`
      key**; the runs-list entry is the inverse (`snapshot.status` + `snapshot.value.terminalReason`, no
      top-level status) → **primary source = `/runs/{runId}`** (compatible with the top-level-status read).
- [x] Rewrite `extract_verdict` (or add `fetch_verdict "$RUN_ID"`) to read status + terminalReason from
      the 200 endpoint, keeping the `status<TAB>terminalReason<TAB>terminal` output contract and the
      BFS/`get` terminalReason resolution. **Done as a minimal change:** kept `extract_verdict`, added
      `get(d,"initialState","terminalReason")` to the authoritative chain (real single-run shape) alongside
      the existing `snapshot.value.terminalReason` (runs-list) path + unchanged BFS fallback.
- [x] Point the poll loop + the stream post-close reconcile at the new source. Keep transient-curl
      tolerance (`|| VERDICT=$'unknown\t\t0'`) and the explicit `if reconcile …; then exit 0; else exit 1`.
      **Done:** both call sites (L111 stream, L129 poll) now curl `$BASE/runs/$RUN_ID`; tolerance + explicit
      exit paths preserved. `run-outcome.ts` / `reconcile()` untouched.
- [x] Comment the 404 rationale (reference review.6) so nobody reintroduces `execution-result`.

### Phase 2 — verification (Risk: Low)
- [x] `bash -n` clean.
- [x] Functional check with stub JSON matching the real `/runs/{runId}` shape: `success`+`completed` →
      ACCEPTED exit 0; `success`+`concerns-unfixable` → NOT ACCEPTED exit 1; `failed` → NOT ACCEPTED exit 1.
      **Done against REAL live `/runs/{runId}` bodies** (not stubs): success/completed→exit 0,
      success/non-acceptance→exit 1, failed→exit 1. (Note: harness must run under `bash`, not zsh — zsh does
      not word-split `$NON_ACCEPT_REASONS`; the script's own `#!/usr/bin/env bash` shebang is correct.)
- [x] **Live**: re-run `scripts/dogfood-task1-run.sh poll` against dogfood `task.1`; expect the script to
      print a prompt verdict matching the runs-list `snapshot` (ACCEPTED for a clean run), NOT a hang.
      **Verified against real live terminal runs on :4111**: the exact poll-loop body detected terminal on
      **attempt 1** (status=success→exit 0; status=failed→exit 1) — no timeout hang. A fresh full end-to-end
      poll of a new dogfood task.1 (~100 min pipeline run) is left as an optional manual re-confirmation.

## 7. Files Summary
1. ✅ `scripts/dogfood-task1-run.sh` — repointed poll (L129) + stream reconcile (L111) off `execution-result`
   onto `…/runs/$RUN_ID`; added `initialState.terminalReason` authoritative path; recorded 404 rationale in
   comments. `reconcile()` / `run-outcome.ts` unchanged.

## 8. Testing Strategy
- Functional: stub the `/runs/{runId}` JSON and assert verdict + exit code (mirror the F6 cycle-1
  functional-check approach; no bash unit harness).
- Live: dogfood `task.1` poll run must emit the correct verdict promptly (cross-check vs runs-list snapshot).

## 9. Success Criteria

**Functional.**
- [x] The `poll` verdict is derived from a 200 endpoint and matches the runs-list `snapshot` for the same run.
      (Verified: `/runs/{runId}` verdicts match the runs-list `snapshot.status`/`snapshot.value.terminalReason`
      for the same runIds — success/completed, failed, success/non-acceptance.)
- [x] A clean accepted run prints ACCEPTED exit 0 promptly (no timeout hang); a `failed`/non-accept run
      prints NOT ACCEPTED exit 1. (Poll loop detects terminal on attempt 1 against real terminal runs.)

**Quality.**
- [x] `bash -n` clean; functional checks cover accepted / non-accept / failed.

**Migration.** None.

## 10. Risk Assessment
**LOW — script-only.** No runtime/pipeline impact. Mitigation: confirm the `/runs/{runId}` shape by
probing a live run before coding.

## 11. Rollback Plan
Revert the single script commit.

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.62.qa.1.poll-endpoint-fix.md](./task.62.qa.1.poll-endpoint-fix.md)
- **Gate File**: [task.62.gate.1.poll-endpoint-fix.yml](./task.62.gate.1.poll-endpoint-fix.yml)

### Test Coverage Summary
- **Tests Executed**: 3 functional cases + poll-loop terminal-detection (on real live run objects)
- **Phases Verified**: 2/2
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Repoint verified live (exit 0/1/1, no hang). Code review found 0 correctness bugs
and 2 advisory cleanups (left as future work to keep the fix minimal).

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.62.qa.1.poll-endpoint-fix.md`
**Gate File**: `task.62.gate.1.poll-endpoint-fix.yml`
**Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** All met (Functional + Quality), verified live against real `:4111` run objects
✅ **Tests:** `bash -n` clean; functional matrix + poll-loop terminal detection → success/completed exit 0, failed exit 1, success/non-acceptance exit 1, no timeout hang
✅ **PR Review:** PR #310 (base develop) — fix commit `8082ca3` + QA artifacts `ffdcd8d`; QA gate PASS
✅ **Documentation:** task doc + 404 rationale in code comments; CHANGELOG.md N/A (internal tooling)
✅ **Security Review:** ⚠️ N/A — no auth/crypto/secret surface touched
✅ **Compliance Review:** ⚠️ N/A — internal proof-script tooling
✅ **NFRs:** Performance ✅ (removes guaranteed-hang failure mode) · Reliability ✅ · Maintainability ✅

**Task marked as ACCEPTED on:** 2026-07-01

**Detailed Verification Log:** See `task.62.dod.1.poll-endpoint-fix.md` for complete verification evidence.
