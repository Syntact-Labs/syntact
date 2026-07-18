# QA Report: Task 61 — Cycle 2 Re-Review (F6 fixes)

**Task**: [Link to task document](./task.61.qa-loop-finalise-acceptance-fixes.md)
**Gate File**: [task.61.gate.2.qa-task.yml](./task.61.gate.2.qa-task.yml)
**Previous Gate**: [task.61.gate.1.qa-task.yml](./task.61.gate.1.qa-task.yml) (CONCERNS)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-01
**Gate Status**: PASS

---

## Executive Summary

Focused re-review of the cycle-1 fix (commit `76290f8`), scoped to the one file changed since gate.1 — `scripts/dogfood-task1-run.sh`. All three CONCERNS (F6-1/F6-2/F6-3) plus the F6-4 cleanup are FIXED, cross-checked against `run-outcome.ts` `classifyRunOutcome`, with no new correctness bug introduced.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Re-Review Context (previous issues → status)

| ID | Cycle-1 issue | Status | Evidence |
|----|---------------|--------|----------|
| F6-1 | `reconcile()` ignored workflow `status` → non-success run read ACCEPTED | **FIXED** | `reconcile()` gates on `wf_status == "success"` first, then the NON_ACCEPT membership test; any non-success status → `return 1`. Mirrors `classifyRunOutcome`. Verified: `{"status":"failed"}` → exit 1. |
| F6-2 | DFS last-occurrence `terminalReason` | **FIXED** | Authoritative paths (`result`/`result.state`/`snapshot.value`/`context`) first, else a BFS shallowest-first fallback (deque/popleft). Verified: outermost `completed` wins over a deep `halt`. |
| F6-3 | poll loop aborts on transient curl failure under `set -e` | **FIXED** | `VERDICT=$(curl … \| extract_verdict) \|\| VERDICT=$'unknown\t\t0'` in both poll and stream loops; a blip re-polls (TERMINAL=0). |
| F6-4 | dead `exit $?` after reconcile | **FIXED** | `if reconcile …; then exit 0; else exit 1; fi` explicit paths; poll-timeout has its own `exit 1`. |

Plus a hygiene fix: `reconcile` locals renamed off `status` (a zsh read-only special) to avoid a sourcing footgun.

---

## New-Bug Scan

No new correctness bugs. Specifically cleared: `cut -f` TAB parsing, the python `get()`/BFS logic (no KeyError/TypeError, terminates), `set -e`/pipefail interactions (`ATTEMPT=$((…))` assignment is safe; both `|| VERDICT=…` OR-lists neutralise `set -e`), empty-status handling (keeps polling to MAX_ATTEMPTS then explicit exit 1), and quoting.

**Minor (non-blocking, no action)**: the authoritative-path `or`-chain treats a legitimately empty-string `terminalReason` as falsy and falls through to BFS — behaviourally identical (empty reason classifies as accepted when status=success), so unaffected.

---

## Verification

```bash
bash -n scripts/dogfood-task1-run.sh          # syntax OK
# functional matrix (extract_verdict | reconcile):
#   success + no reason           -> ✅ ACCEPTED  exit 0
#   failed  + no reason           -> ❌ NOT ACCEPTED exit 1   (F6-1)
#   success + concerns-unfixable  -> ❌ NOT ACCEPTED exit 1
#   success + non-acceptance(deep)-> ❌ NOT ACCEPTED exit 1
#   success + outermost completed -> ✅ ACCEPTED  exit 0      (F6-2)
#   running                       -> not terminal (keeps polling)
```

Runtime fixes (F1/F2/F3) unchanged since cycle 1 — still covered by 38 unit + 16/16 fullspine.

---

## Final Assessment

**Gate Status**: PASS
**Quality Score**: 95/100
**Deployment Recommendation**: APPROVED

**Next Steps**: Proceed to finalise. Post-merge, live-validate via `scripts/dogfood-task1-run.sh poll` against `syntact-dogfood task.1` (record as task.39.review.6).
