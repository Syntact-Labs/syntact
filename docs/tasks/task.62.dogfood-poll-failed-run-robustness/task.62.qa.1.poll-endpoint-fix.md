# QA Report: Task 62 - dogfood proof-script: fix F6 poll (wrong endpoint path)

**Task**: [Link to task document](./task.62.dogfood-poll-failed-run-robustness.md)
**Gate File**: [task.62.gate.1.poll-endpoint-fix.yml](./task.62.gate.1.poll-endpoint-fix.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-01
**Testing Completed**: 2026-07-01
**Gate Status**: PASS

---

## Executive Summary

task.62 repoints the dogfood proof script's `poll` and `stream` verdict source off the non-existent
`…/runs/{runId}/execution-result` (HTTP 404 for every run) onto `…/runs/{runId}` (HTTP 200), and adds
`initialState.terminalReason` to `extract_verdict`'s authoritative-reason chain. The change was verified
live against real terminal runs on the running `:4111` server and passes all three terminal cases.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases completed (2/2)
- [x] Tests passing (bash -n + live functional matrix)
- [x] Breaking changes documented (None — script-only)
- [x] Code on feature branch with open PR (#310)

### Testing Approach

- [x] Automated Testing (bash -n syntax check + functional matrix on real run bodies)
- [x] Regression Testing (poll-loop terminal detection against real terminal runs)
- [x] Code Review (Step 3b — read-only Explore subagent)

### Review Methodology

Adaptive strategy override: **lite mode — direct tools only** (single-file, low-risk, single-module task).
Step 3b diff code review ran as one read-only Explore subagent (the lite-mode exception).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: repoint to a working status endpoint | PASS | Verified | Both call sites (L111 stream, L129 poll) now curl `$BASE/runs/$RUN_ID`; `initialState.terminalReason` added to authoritative chain; 404 rationale commented |
| Phase 2: verification | PASS | Verified | `bash -n` clean; functional matrix + poll-loop terminal detection on real runs |

**Overall Phase Completion**: 2/2 phases passed

---

## Success Criteria Verification

**Functional:**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Verdict derived from a 200 endpoint, matches runs-list snapshot | Yes | `/runs/{runId}` (200); matches snapshot for same runIds | PASS |
| Clean accepted run → ACCEPTED exit 0 promptly (no hang) | exit 0 | success/completed → exit 0, terminal on attempt 1 | PASS |
| failed / non-accept run → NOT ACCEPTED exit 1 | exit 1 | failed → exit 1; success/non-acceptance → exit 1 | PASS |

**Quality:**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `bash -n` clean | 0 errors | 0 errors | PASS |
| Functional checks cover accepted / non-accept / failed | 3 cases | 3 cases verified on real bodies | PASS |

---

## Breaking Changes Validation

None — the task is script-only. Reconcile/exit-code semantics are unchanged; only the polled endpoint URL changed from a 404 path to a 200 path. `src/mastra/pipeline/agents/run-outcome.ts` and the script's `reconcile()` are untouched. **Assessment: PASS (N/A).**

---

## Issues Found

No HIGH or MEDIUM severity issues. No bug reports created.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0

---

## NFR Assessment

### Performance — PASS
Eliminates a guaranteed-hang failure mode: the old 404 was mapped to `unknown\t\t0` (non-terminal), so the
poll ran to the `MAX_ATTEMPTS` (~100 min) timeout. The fix detects terminal on the first poll for a terminal run.

### Reliability — PASS
Transient-curl tolerance (`|| VERDICT=$'unknown\t\t0'`) and the explicit `if reconcile …; then exit 0; else exit 1`
paths are preserved at both call sites. The source endpoint now returns 200. Under `pipefail`, python always
exits 0 so a curl connection failure still surfaces via the `||` fallback — no regression (confirmed by code review).

### Security — PASS
No auth/crypto/secret surface touched. Only a localhost curl URL path changed.

### Maintainability — PASS
The 404 rationale is documented in comments (ref review.6 live evidence + review.1 source-level confirmation),
preventing reintroduction of `execution-result`. The added `initialState.terminalReason` path matches the real
single-run body shape rather than relying solely on the BFS fallback.

---

## Code Review

From Step 3b (read-only Explore subagent, advisory — task did not opt into `code_review_blocking` via frontmatter;
the pipeline passed the run-level override, but no finding qualified as a high-confidence bug so the gate is unaffected).

**Correctness bugs (0):** None identified. The subagent confirmed both call sites are correctly repointed, the
transient-curl tolerance is intact under `pipefail`, and the `initialState.terminalReason` addition is harmless
(the terminal flag derives solely from top-level `status`; `reason` is only consumed once terminal + success,
and ordering is safe since the single-run body has no `snapshot` key).

**Cleanups (2, advisory — not applied; out of task scope):**
- `scripts/dogfood-task1-run.sh:112/130` (medium) — the TAB-separated VERDICT is split with three separate
  `printf | cut -fN` subshell pipelines at each site. Could be one builtin: `IFS=$'\t' read -r STATUS REASON TERMINAL <<< "$VERDICT"`. Same semantics, no external processes.
- `scripts/dogfood-task1-run.sh:~107/117` (low) — the stream and poll branches duplicate the create-run block
  (pre-existing). Could hoist into a `create_run` helper to prevent drift.

Neither cleanup affects correctness or the exit-code contract; left as future improvements to keep this fix minimal.

---

## Regression Testing

Poll-loop terminal detection was exercised against real terminal runs (`7c8e444e` success, `57d55a2a` failed):
terminal detected on attempt 1 with correct exit codes (0 / 1). The `reconcile()` classifier is unchanged, so
its task.61 F6 semantics are preserved.

---

## Test Artifacts

### Files Reviewed
- `scripts/dogfood-task1-run.sh` (the fix)
- `src/mastra/pipeline/agents/run-outcome.ts` (reference — confirmed unchanged / out of scope)

### Test Commands Executed
```bash
bash -n scripts/dogfood-task1-run.sh                          # syntax
# functional matrix: real /runs/{runId} bodies → extract_verdict | reconcile (under bash)
#   success/completed → exit 0 ; failed → exit 1 ; success/non-acceptance → exit 1
# poll-loop terminal-detection harness against real terminal runIds → terminal on attempt 1, no hang
```

### Coverage Report
N/A — bash script; verified by syntax check + behavioural matrix on real live run objects.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Optionally apply the two advisory code-review cleanups (single `read` split; hoist `create_run`).
2. Optionally run a fresh full end-to-end `poll` of a new dogfood task.1 to exercise the ~100-min pipeline path
   (the fix is already verified against real terminal run objects).

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met and verified live; no correctness issues; NFRs all PASS; breaking changes N/A.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.62.qa.1.poll-endpoint-fix.md`
**Gate File**: co-located at `task.62.gate.1.poll-endpoint-fix.yml`
**Next Steps**: Proceed to finalise (Step 7).
