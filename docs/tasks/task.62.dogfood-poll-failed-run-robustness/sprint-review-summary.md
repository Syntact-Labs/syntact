# Sprint Review Summary — Task 62

**Task:** dogfood proof-script: fix F6 poll (execution-result 404s for all runs)
**Status:** ✅ Accepted (2026-07-01)
**PR:** [#310](https://github.com/Gamaroff/syntact/pull/310) (base `develop`)
**Issue:** #309
**Risk:** Low · **Effort:** ~2h (est.)

---

## Summary

Repointed the dogfood proof script's `poll` and `stream` verdict source off the non-existent
`…/runs/{runId}/execution-result` endpoint — which HTTP-404s for **every** run on the live Mastra server —
onto `…/runs/{runId}` (HTTP 200). The old 404 was misread as a JSON-parse failure (`unknown\t\t0`,
non-terminal), so the poll loop never observed a terminal state and hung to the ~100-minute `MAX_ATTEMPTS`
timeout. The F6 exit-code contract now works end-to-end against the real server.

## Success Criteria Met

- ✅ Poll verdict derived from a 200 endpoint; matches the runs-list `snapshot` for the same run.
- ✅ Accepted run → ACCEPTED exit 0 promptly (no timeout hang); failed / non-accept → NOT ACCEPTED exit 1.
- ✅ `bash -n` clean; functional checks cover accepted / non-accept / failed.

## Key Changes

- `scripts/dogfood-task1-run.sh`: both call sites (poll L129, stream reconcile L111) now curl
  `$BASE/runs/$RUN_ID`; added `initialState.terminalReason` to `extract_verdict`'s authoritative-reason
  chain (the real single-run body shape); 404 rationale documented in comments to prevent regression.
- `reconcile()` and `src/mastra/pipeline/agents/run-outcome.ts` **unchanged** — only the source of
  `(status, terminalReason)` changed.

## Testing & QA

- **QA Gate:** PASS (100/100). NFRs all PASS.
- Verified live against real terminal runs on `:4111`: success/completed→exit 0, failed→exit 1,
  success/non-acceptance→exit 1; terminal detected on the first poll (no hang).
- Code review (Step 3b): 0 correctness bugs; 2 advisory cleanups deferred (single `read` split; hoist
  duplicated create-run block).

## Known Limitations / Future Work

- A fresh full end-to-end `poll` of a new dogfood task.1 (~100-min pipeline run) was not executed; the fix
  is verified against real terminal run objects. Optional manual re-confirmation.
- Two advisory code-review cleanups left for a future pass to keep this fix minimal.

## Demo Notes

`bash scripts/dogfood-task1-run.sh poll` against dogfood task.1 now prints a prompt ACCEPTED/NOT-ACCEPTED
verdict with the correct exit code instead of hanging to timeout.
