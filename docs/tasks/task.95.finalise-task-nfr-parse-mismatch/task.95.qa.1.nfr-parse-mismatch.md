# QA Report: Task 95 — Fix develop-TASK finalise NFR branch-3 parse mismatch

**Task**: [task.95.finalise-task-nfr-parse-mismatch.md](./task.95.finalise-task-nfr-parse-mismatch.md)
**Gate File**: [task.95.gate.1.nfr-parse-mismatch.yml](./task.95.gate.1.nfr-parse-mismatch.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, Step 5)
**Review Date**: 2026-07-10
**Gate Status**: PASS

---

## Executive Summary

The task fixes the recurring develop-task finalise **branch-3** NFR divergence. The root cause was pinned
from the **actual committed dogfood gate bytes** to a reformatted (multi-line) `nfr_validation` block — a
YAML pretty-printer reflowed the serializer's single-line output, which the strict `NFR_DOMAIN_RE` (one
physical line) could not parse. This refuted the task's leading candidate-A (off-enum) hypothesis. The fix
hardens `parseNfrValidation` with a tolerant fallback and is verified both at unit level (against the real
captured bytes) and live (clean before/after dogfood run).

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Review Methodology

Adaptive strategy: **direct tools** (small change, single module, low risk) + one read-only Explore
subagent for the Step 3b diff code review. `code_review_blocking=true` (pipeline override) active.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Capture | PASS | Verified | Ran `--kind task --keep-branches` to completion; fetched committed `task.1.gate.1.qa-task.yml`; pinned cause to reformatted multi-line block (candidate B). |
| Phase 2: Fix | PASS | Verified | `parseNfrValidationTolerant` fallback + `normalizeNfrStatus` defence-in-depth; skill-doc reconciliation. |

**Overall Phase Completion**: 2/2

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 — gate captured, cause pinned, offending shape quoted | Yes | Captured (`.claude/state/task95-captured-gate.yml`); cause = candidate B (reformatted block); shape quoted in Dev Agent Record | PASS |
| SC2 — defect fixed without weakening story path | Yes | Tolerant parser fallback; strict path precedence keeps single-line gates byte-unchanged | PASS |
| SC3 — task-named-gate round-trip regression test | Yes | 8 new task.95 tests; headline parses the real captured multi-line shape | PASS |
| SC4 — live run nfr:PASS, branch-3 warning absent | Yes | BEFORE nfr:NEEDS_MANUAL_REVIEW (1× parse mismatch) → AFTER nfr:PASS (0× parse mismatch) | PASS |
| Skill-doc reconciliation (single-line flow) | Yes | 4 multi-line templates collapsed across qa-gate/qa-task/qa-story SKILL.md | PASS |

---

## Code Quality Gates

| Gate | Result |
|------|--------|
| Unit tests (finalise-deterministic + qa-gate-output + gate-file + finalise-output) | 117/117 PASS |
| New task.95 regression tests | 8/8 PASS |
| `npm run typecheck` | 0 errors |
| `biome check` (format + lint) | clean |
| Parser vs real captured gate bytes | 4/4 domains → PASS |

---

## Code Review (Step 3b — adversarial diff review)

Advisory (opt-in blocking active, but no finding qualified). **No correctness bugs of consequence.**

**Correctness bugs (0 high-confidence):**
- [low/low] `finalise-deterministic.ts` — theoretical cross-domain mis-attribution only if a notes value
  contained a real newline + `  <domain>:`; unreachable via the machine-reformat path (notes stay on one
  physical line). Not promoted to gate (confidence low). Mitigated further by the trailing-`:` marker anchor.

**Cleanups (3 high-confidence — ALL APPLIED):**
- `finalise-deterministic.ts` — short-circuit the tolerant fallback when the strict pass already captured
  all four domains (keeps the common story path free of fallback regex churn). ✅ applied
- `finalise-deterministic.ts` — replace per-domain / per-pair `new RegExp(...)` with a single precomputed
  combined-alternation marker regex scanned once via `matchAll` (linear). ✅ applied
- `finalise-deterministic.ts` — extract a `NfrEntry` type alias to de-duplicate the repeated inline union. ✅ applied

Re-verified after applying: typecheck clean, 117 tests green, parser still recovers the real captured gate.

---

## NFR Assessment

- **Security — PASS**: local YAML-string parse/serialize; no auth/secrets/network/new deps. Status still
  enum-strict; alien tokens degrade to NEEDS_MANUAL_REVIEW.
- **Performance — PASS**: hot-path short-circuit + single-pass precomputed marker scan; all regexes linear
  (no ReDoS).
- **Reliability — PASS**: advisory-only (acceptance stays gate-authoritative); strict path precedence keeps
  story gates byte-unchanged; verified live + unit.
- **Maintainability — PASS**: named type alias, single-pass scan, thorough comments; skill-docs reconciled.

---

## Final Assessment

**Gate Status**: PASS
**Quality Score**: 100/100
**Deployment Recommendation**: APPROVED

**Next Steps**: proceed to finalise (Step 7).
