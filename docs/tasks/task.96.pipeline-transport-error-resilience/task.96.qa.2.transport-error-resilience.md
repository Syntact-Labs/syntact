# QA Report: Task 96 - Pipeline resilience to transient model-API transport errors (re-review)

**Task**: [task.96.pipeline-transport-error-resilience.md](./task.96.pipeline-transport-error-resilience.md)
**Gate File**: [task.96.gate.2.transport-error-resilience.yml](./task.96.gate.2.transport-error-resilience.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-10
**Gate Status**: PASS

---

## Executive Summary

Cycle-2 quick-verification re-review after qa-fix (commit `60ccf2f`). Both cycle-1 concerns are fixed and locked with tests. The scoped re-review of the fix diff found the changes correct, minimal, and free of new issues; no model-calling seam was un-wrapped. Gate PASS.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Re-Review Context (issues from gate.1)

| ID | Issue | Fix | Status |
|----|-------|-----|--------|
| CR-1 (medium) | `isStructuredOutputValidationError` matched only the space form, so `generateStructured`'s hyphenated exhaustion error was unrecognised → hole in `isTransportError`'s short-circuit | Regex broadened to `structured[- ]output (validation\|schema)`; +2 locking tests (hyphenated message recognised; wrapped validation error carrying a transport token classifies NOT-transport) | **FIXED** |
| CR-2 (low) | `withTransportRetry` could `throw undefined` when `attempts < 1` | `attempts = Math.max(1, rawAttempts)`; +1 locking test (attempts:0 → one invocation, rethrows the real error) | **FIXED** |

Advisory findings from cycle 1 (token best-effort, at-least-once mutating-seam semantics, QA-loop-scoped terminal, stale-report note) were documented (code comments + task Non-goals) — see gate.2 `future` recommendations.

---

## Re-Review Verification

- **CR-1 fix correct**: `/structured[- ]output (validation|schema)|expected object, received undefined/i` recognises both the space and hyphen forms; introduces no false positive (the token only occurs in structured-output contexts). `isTransportError`'s short-circuit now fires for the wrapped exhaustion error.
- **CR-2 fix correct**: clamp guarantees the loop body runs at least once; `throw undefined` is unreachable.
- **No regression**: `grep` confirms no un-wrapped `await generateStructured(` model-call remains in `src/mastra/pipeline` — all 12 seams still route through `generateStructuredResilient`.
- **No new issues** in the fix diff.

---

## Testing

| Suite | Result |
|-------|--------|
| Affected specs (require-agent-object, run-outcome, dogfood-cycle-core) | 61/61 PASS |
| qa-loop-body harness (incl. scenario H transport injection) | 14/14 PASS |
| Full suite (`npm test`) | green (see impl report) |
| `biome lint` | exit 0 |

---

## NFR Assessment
Unchanged from cycle 1 — all PASS. CR-1 fix additionally hardens the transport/validation classifier boundary (Reliability).

---

## Final Assessment
**Gate Status**: PASS
**Rationale**: Feature complete, all 6 SC fully covered, both concerns fixed and locked with tests, no new issues.
**Quality Score**: 100/100
**Deployment Recommendation**: APPROVED

**Next Steps**: Proceed to finalise (Step 7).
