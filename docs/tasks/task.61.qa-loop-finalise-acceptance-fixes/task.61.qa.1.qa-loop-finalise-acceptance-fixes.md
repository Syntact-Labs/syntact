# QA Report: Task 61 - Autonomous acceptance fixes (QA-loop escape + finalise gate discovery + agent doc-completion)

**Task**: [Link to task document](./task.61.qa-loop-finalise-acceptance-fixes.md)
**Gate File**: [task.61.gate.1.qa-task.yml](./task.61.gate.1.qa-task.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-01
**Testing Completed**: 2026-07-01
**Gate Status**: CONCERNS

---

## Executive Summary

The three runtime fixes (F1 legible CONCERNS terminal, F2 finalise-ac numbered-heading tolerance, F3 kind-aware gate discovery) are correct and fully covered by new tests (38 unit + 16/16 fullspine harness, both F1 branches asserted). A diff code review surfaced three real bugs in the F6 dogfood proof script — most notably F6-1, where `reconcile()` ignores workflow `status` and can report a non-success run as ACCEPTED, contradicting the `run-outcome.ts` contract F6 claims to mirror and defeating F6's own success criterion.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (fix F6-1 at minimum before trusting the post-merge live dogfood re-validation)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases completed (4/4, checkboxes ticked)
- [x] Tests passing
- [x] Breaking changes documented (behaviour-only, none to public APIs)
- [x] Code on feature branch with open PR (#308)

### Testing Approach
- [x] Automated Testing (unit + fullspine harness)
- [x] Regression Testing (story-path gate discovery, F1 non-CONCERNS branch)
- [x] Code Review (Step 3b — adversarial diff review, blocking mode)

### Review Methodology
Direct tools + one read-only Explore code-review subagent. Standard mode; focused multi-file refactor in `src/mastra/pipeline` + one bash script. `code_review_blocking=true` (pipeline run-level override).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: F3 kind-aware gate/qa cycle discovery | PASS | Verified | `qa-cycle.ts`/`qa-cycle-tool.ts` kind-aware; finalise-agent prose + frozen baseline updated; 6 new unit fixtures. |
| Phase 2: F1 no-op qa-fix on CONCERNS → concerns-unfixable | PASS | Verified | Conditional 4th arg on the Step-8b empty-diff halt; both branches asserted in fullspine harness. |
| Phase 3: F2 finalise `ac` numbered-heading | PASS | Verified | `computeAcDimension` regex tolerates `## 9. Success Criteria`; 3 new fixtures. Advisory prose left unchanged (dead for verdict — justified). |
| Phase 4: F6 proof-script reconciliation | CONCERNS | Partial | Poll loop + terminalReason reconciliation added, but 3 correctness bugs (F6-1/-2/-3). |

**Overall Phase Completion**: 3/4 clean; Phase 4 has CONCERNS.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| No-op-CONCERNS terminates as `concerns-unfixable` | Yes | Yes (fullspine assert) | PASS |
| finalise `nfr` resolves the task gate file | Yes | Yes (qa-cycle kind-aware test) | PASS |
| finalise `ac` PASSes on a completed task doc | Yes | Yes (numbered-heading test + this doc is 0-unchecked) | PASS |
| Proof script exits non-zero on a non-accepted run | Yes | **Partial** — works for terminalReason∈NON_ACCEPT, but a `status:failed` run with empty reason wrongly reads ACCEPTED (F6-1) | CONCERNS |
| typecheck / lint / harness green | Yes | Yes | PASS |
| New unit + harness assertions cover F1 and F3 | Yes | Yes | PASS |
| Story runs unaffected | Yes | Yes (non-regression fixtures pass) | PASS |

---

## Breaking Changes Validation

Behaviour-only; no public API changes. A run that previously dead-ended at `non-acceptance` via the empty-diff halt now reports `concerns-unfixable` — both are members of `NON_ACCEPT_TERMINAL_REASONS`, so consumers keying on the non-accept set are unaffected. No migration required. **Assessment: PASS.**

---

## Issues Found

### MEDIUM Severity Issues (3)

**F6-1 — reconcile() ignores workflow status**
- Severity: MEDIUM · Category: Functional (correctness)
- Observation: `reconcile()` keys only off `terminalReason`; `run-outcome.ts` `classifyRunOutcome` requires `status === 'success'` AND reason ∉ NON_ACCEPT. A `failed`/`cancelled` run with empty `terminalReason` falls through to "✅ ACCEPTED" exit 0. `STATUS` is captured in poll mode but never passed in; stream mode never extracts it.
- Impact: Defeats F6's stated goal; a genuinely non-accepted run can read as success.
- Recommendation: `accepted = status=="success" && reason ∉ NON_ACCEPT`; thread STATUS into reconcile in both modes.

**F6-2 — DFS last-occurrence terminalReason**
- Severity: MEDIUM · Category: Functional
- Observation: `terminalReason` chosen as `acc[-1]` of a whole-tree DFS; not a final-state-wins guarantee if the snapshot nests it at multiple levels.
- Recommendation: extract from the authoritative snapshot path / outermost occurrence.

**F6-3 — poll loop aborts on transient curl failure**
- Severity: MEDIUM · Category: Reliability
- Observation: under `set -euo pipefail`, `VERDICT=$(curl … | extract_verdict)` aborts the whole ~100-min unattended poll on a single transient curl failure.
- Recommendation: `|| VERDICT=$'unknown\t\t0'` so a blip re-polls.

### LOW Severity Issues (1)
- **F6-4** (cleanup): `exit $?` after `reconcile` is dead code under `set -e` (net exit code unchanged — not a bug, just redundant). Address alongside F6-1.

**Total Issues**: HIGH: 0, MEDIUM: 3, LOW: 1

---

## NFR Assessment

### Performance — PASS
F2/F3 regex additions are O(n), no nested quantifiers (reviewer confirmed no catastrophic backtracking).

### Reliability — CONCERNS
F6-1 misreport + F6-3 poll fragility reduce the proof script's reliability as an autonomous gate. Runtime F1 *improves* reliability (legible terminals).

### Security — PASS
No auth/crypto surface; script logs no secrets.

### Maintainability — PASS
Runtime fixes documented + covered by new tests; NON_ACCEPT set comment keeps the script in sync with `run-outcome.ts`.

---

## Code Review

From Step 3b (adversarial diff review, blocking mode). F1/F2/F3 confirmed **correct — no bugs**.

**Correctness bugs (3):**
- [medium/high] `scripts/dogfood-task1-run.sh` (reconcile) — ignores workflow `status` → non-success run can read ACCEPTED → promoted to gate `top_issues` (F6-1)
- [medium/medium] `scripts/dogfood-task1-run.sh` (extract_verdict) — DFS last-occurrence terminalReason (F6-2)
- [medium/medium] `scripts/dogfood-task1-run.sh` (poll loop) — `set -e` aborts poll on transient curl failure (F6-3)

**Cleanups (1):**
- `scripts/dogfood-task1-run.sh` — `exit $?` after `reconcile` is dead code under `set -e` (F6-4)

F6-1 was promoted to a gate `top_issues` entry (code_review_blocking=true); F6-2/-3 recorded as medium issues; F6-4 advisory.

---

## Regression Testing

- Story-path gate discovery (`story.*` fixtures) — PASS (unchanged).
- F1 non-CONCERNS branch (FAIL empty-diff → `non-acceptance` after finalise flatten) — PASS (fullspine assert).
- instruction byte-equivalence (story baseline) + task-flavour + task.55 contract — PASS.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck                     # exit 0
npm run lint                          # exit 0 (pre-existing noExplicitAny warnings only)
node --import tsx --test qa-cycle.spec.ts finalise-ac.spec.ts instruction-templates.spec.ts   # 38/38
node --import tsx --experimental-test-module-mocks --test develop-task-fullspine.harness.ts    # 16/16
```

### Coverage
Pure-function + fullspine coverage of all new branches (kind-aware, numbered-heading, both F1 terminals). F6 script is bash — covered by review, not unit tests.

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Runtime fixes correct and well-tested; F6 proof script has 3 real reconciliation bugs (F6-1 breaks a success criterion).
**Quality Score**: 80/100

**Deployment Recommendation**: CONDITIONAL — fix F6-1 (status-awareness) before trusting the post-merge live dogfood re-validation.

---

**Next Steps**: qa-fix cycle 1 addresses F6-1/F6-2/F6-3 (+F6-4 cleanup), then re-review.
