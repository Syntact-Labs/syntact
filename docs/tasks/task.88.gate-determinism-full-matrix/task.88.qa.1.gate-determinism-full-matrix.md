# QA Report: Task 88 — Gate-determinism study: full matrix + DeepSeek propagation arm

**Task**: [task.88.gate-determinism-full-matrix.md](./task.88.gate-determinism-full-matrix.md)
**Gate File**: [task.88.gate.1.gate-determinism-full-matrix.yml](./task.88.gate.1.gate-determinism-full-matrix.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-08
**Gate Status**: PASS (cycle 1 CONCERNS → resolved in qa-fix cycle 1; re-review PASS)

---

## Executive Summary

task.88 is a measurement-only study extending task.87 to the full `{deepseek, google} × {task, story}`
matrix (N=5/cell) plus a DeepSeek borderline propagation arm. The instrument, fixtures, and 29-row trend are
sound; SC1–SC4 are met (SC1 via the documented "empirically stable" fallback). The diff code review found
**two data-vs-claims accuracy defects in the write-up** — no data or code defect. Gate = **CONCERNS** pending
those doc corrections.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (fix DOC-1/DOC-2)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 3 implementation phases completed
- [x] Tests passing (core spec 13/13; typecheck clean; lint no-errors)
- [x] Breaking changes documented (none — pure-additive)
- [x] Code on feature branch with open PR (#370)

### Review Methodology
Standard mode. Direct tools + one read-only Explore diff code review (Step 3b, `code_review_blocking=true`).
Traceability matrix pre-built (5 SCs mapped). The diff is entirely `.md`/`.jsonl` (no shipped TS), so
verification focused on **data-vs-claims honesty**, JSONL validity, and fixture-role correctness.

---

## Implementation Verification

| Phase | Status | Result | Notes |
|-------|--------|--------|-------|
| Phase 1: Story-shaped fixtures | PASS | Verified | 3 fixtures (cosmetic/substantive/borderline) in the dogfood-story-1 todo-app domain; smoke-validated roles; README updated (+ missing task-borderline row) |
| Phase 2: Full matrix + DeepSeek arm | PASS | Verified | 18 new rows (29 total), 0 API skips; DeepSeek before/high(1.5)/vhigh(2.0)/after(0) |
| Phase 3: Write-up | CONCERNS | Partial | Matrix committed & mostly accurate, but §4d and the frontmatter description carry data-vs-claims defects (DOC-1/DOC-2) |

**Overall**: 3/3 phases implemented; write-up needs 2 accuracy corrections.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 DeepSeek propagation arm | flip→0, or documented-stable fallback | No flip elicitable at 1.5/2.0 → documented empirically stable (fallback); temp-0 residual flip recorded | PASS |
| SC2 Full matrix N≥5/cell + per-cell write-up | committed | 29 rows; §4 per-cell tables | PASS |
| SC3 Every substantive cell allNonAccepting=true | true | Holds — both shapes, both models, both arms | PASS |
| SC4 format/lint/typecheck/tests green | green (for this change) | core spec 13/13; typecheck clean; lint no-errors; repo-wide format:check failures pre-existing (task.89) | PASS |
| SC5 study + registry updated | updated | study §2c/§3/§4/§5/§6 + registry row | PASS (accuracy fixes pending) |

All SCs met functionally; the CONCERNS is write-up accuracy, not an unmet criterion.

---

## Breaking Changes Validation
N/A — pure-additive study (fixtures + trend rows + docs). No migration surface.

---

## Issues Found

### MEDIUM Severity (1)
**DOC-1 — §4d cosmetic-vs-substantive data contradiction**
- **Observation**: §4d states gemini stabilises `story-cosmetic` at temp 0 to "CONCERNS×5 (all cosmetic)" with `isNonActionableConcerns=true`. The committed row (`story-cosmetic`/after/gemini) records `cosmeticConcerns:0, substantiveConcerns:5` — the concerns are **substantive**.
- **Impact**: The study's own headline honesty — a claim contradicted by its committed data; the cosmetic-gate paragraph is inapplicable.
- **Recommendation**: Rewrite §4d to report a substantive CONCERNS×5 and reframe the cross-model divergence (clean PASS on deepseek vs substantive CONCERNS on gemini).

### LOW Severity (1)
**DOC-2 — frontmatter description overclaims DeepSeek propagation**
- **Observation**: `description:` says propagation "is proven on the committed review primary"; §4b/§5 show it was **not** proven (empirically stable, SC1 fallback).
- **Recommendation**: Soften to a goal statement.

### Advisory (from Step 3b, non-gating)
- Add a note that `allNonAccepting` counts **PASS-with-issues as non-accepting** (so a PASS×5 row can be `true` or `false`) — prevents readers misreading it as an integrity glitch (the reviewer initially did).
- Registry "🔄 In Progress" is the correct normalization of `status: ready for review` (sync-registry --check green) — no action.

**Total**: MEDIUM: 1, LOW: 1, Advisory: 2.

---

## NFR Assessment
- **Security — PASS**: docs/fixtures only; no secrets; fixture code is illustrative.
- **Performance — PASS**: N/A for a study; live runs completed (0 skips).
- **Reliability — PASS**: held-constant inputs; pure-core spec 13/13; non-suppression holds on every substantive cell.
- **Maintainability — CONCERNS**: two write-up accuracy defects (DOC-1/DOC-2); otherwise clear and reproducible.

---

## Code Review (Step 3b)

Adversarial diff review (read-only Explore). Diff = `.md`/`.jsonl` only; no shipped TS.

**Correctness/accuracy findings (2):**
- [medium/high] `docs/testing/gate-determinism-study.md` §4d — "all cosmetic" contradicts committed `substantiveConcerns:5` → **promoted to gate as DOC-1** (`code_review_blocking=true`).
- [low/medium] `docs/tasks/.../task.88.*.md:19` (frontmatter description) — propagation "proven" overclaim → **DOC-2**.

**Cleanups/advisory (2):** allNonAccepting semantics note; registry-status non-issue (verified sync-green).

Verified clean: 18 appended JSONL rows all valid & schema-consistent; §5 does not overclaim DeepSeek propagation; the three story fixtures' stated roles match their content (story-substantive's `toggleTask` in-place mutation + coverage gap is the intentional by-design defect).

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: SC1–SC4 met; two doc-accuracy defects (DOC-1 medium, DOC-2 low) must be corrected for the study to be internally honest.
**Quality Score**: 90/100
**Deployment Recommendation**: CONDITIONAL — fix DOC-1/DOC-2, then re-review.

**Next Steps**: qa-fix cycle 1 → correct §4d, soften the description, add the allNonAccepting note → re-review → PASS (done).

---

## Bug Resolution Summary (re-review — 2026-07-08)

qa-fix cycle 1 (commit `b01342e`) resolved both findings:
- **DOC-1 (medium) — FIXED**: §4d rewritten to report a **substantive** CONCERNS×5 (matches committed `substantiveConcerns:5`); cross-model divergence reframed as clean-PASS (deepseek) vs substantive-CONCERNS (gemini); noted `story-cosmetic` is not a universally-clean anchor. Verified against the trend row.
- **DOC-2 (low) — FIXED**: propagation "proven" overclaim softened to the SC1-fallback outcome across the frontmatter description, the Benefits bullet, and §8 Testing Strategy.
- **Advisory — DONE**: added an `allNonAccepting` semantics note (PASS-with-issues = non-accepting).

**Verification**: grep-confirmed no residual "all cosmetic" / propagation-"proven" overclaims; JSONL re-validated (29 rows); study coherent. **Gate: CONCERNS → PASS · Quality Score: 90 → 98 · Deployment: APPROVED.**
