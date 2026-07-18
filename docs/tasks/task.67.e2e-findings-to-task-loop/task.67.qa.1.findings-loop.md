# QA Report: Task 67 — Closed-loop e2e: findings → advisory draft task-doc stubs

**Task**: [task.67.e2e-findings-to-task-loop.md](./task.67.e2e-findings-to-task-loop.md)
**Gate File**: [task.67.gate.1.findings-loop.yml](./task.67.gate.1.findings-loop.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-02
**Gate Status**: CONCERNS

---

## Executive Summary

task.67 formalises the `Finding` schema (enriched with `frameworkSha`/`stage`), persists findings from both
e2e runners, adds an advisory `findings-to-task-stub` generator, and surfaces a `/create-task` hint in CI.
All 5 success criteria are met, the full suite is green (1352/1352), and the generator is verifiably
advisory (no `docs/tasks/`/registry mutation, re-run safe). The Step 3b diff code review found **no
blocking bug** — one high-confidence but **low-severity** CI correctness finding (over-broad `failure()`
guard) plus three advisory robustness cleanups. Gate is **CONCERNS** pending the CI-guard fix.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (fix CR-1 before merge)

---

## Testing Scope

### Testing Approach
- [x] Automated Testing (unit) — `npm test` full suite + targeted eval/generator specs
- [x] Static analysis — `tsc --noEmit`, `biome lint`
- [x] Manual — synthetic findings → `npm run e2e:findings` (stub render, re-run safety, no-mutation invariant)
- [x] Code Review (Step 3b, adversarial diff review, blocking mode)

### Review Methodology
Direct tools + one read-only Explore subagent for the Step 3b diff code review. Standard mode; low-risk,
multi-module task. Traceability matrix pre-built (`.summaries/qa-traceability-matrix.md`, 5/5 SCs mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — enriched Finding module | PASS | Verified | `finding.ts` zod schema (frameworkSha req, stage opt); run-report-diff builders populate both; specs updated |
| Phase 2 — persistence + generator | PASS | Verified | both runners persist to `.e2e/findings/`; advisory generator + `e2e:findings` script; re-run safe |
| Phase 3 — CI surfacing | CONCERNS | Partial | hint echoed on regression + findings added to upload sets; `failure()` guard too broad (CR-1) |

**Overall Phase Completion**: 3/3 implemented (Phase 3 has one low-sev CI finding).

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 — diffRunReport emits Findings w/ frameworkSha | Yes | `finding.spec.ts` + `run-report-diff.spec.ts` assert enriched shape | PASS |
| SC2 — both runners persist regressions to .e2e/findings/ | Yes | file → `<scenario>.json`, live → `live.<scenario>.json` (serializeFindings-validated) | PASS |
| SC3 — e2e:findings renders stub + hint, re-run safe | Yes | Manual: stub rendered; re-run did not re-ingest `*.stub.md` | PASS |
| SC4 — no docs/tasks/ or registry mutation | Yes | Manual: dir count + registry md5 unchanged | PASS |
| SC5 — CI uploads findings + hint; test/typecheck/lint green | Yes | findings added to upload path; hint step added; 1352/1352, tsc/lint clean | PASS |

---

## Breaking Changes Validation

### Breaking Change: enriched Finding shape (internal only)
Documented: Yes (§5) · Migration Path: N/A (no external API) · Consumer Code Updated: Yes
(`run-report-diff.spec.ts`) · Notes: `*.baseline.json` are `RunReport` snapshots, not `Finding`s — no
regeneration; all `diffRunReport` call-sites keep their signature. **PASS**

---

## Issues Found

No HIGH/MEDIUM severity issues → no bug report files. One LOW-severity code-review finding (CR-1) tracked in
the gate `top_issues` (promoted under `code_review_blocking=true`).

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 1

---

## NFR Assessment

### Performance — PASS
Local file I/O + zod validation on small arrays; no hot-path or pipeline impact.

### Reliability — CONCERNS
Generator lacks a per-file try/catch — a single malformed findings JSON aborts drafting for the rest
(advisory). Core persist path is validated via `serializeFindings`. Addressed in the fix cycle.

### Security — PASS
No secrets/tokens; writes only to gitignored `.e2e/`. No auth/crypto surface.

### Maintainability — PASS
`Finding` is a single-source zod module (re-exported for back-compat); `renderTaskStub` is pure + unit-tested.

---

## Code Review

Step 3b adversarial diff review (blocking mode, `code_review_blocking=true`).

**Correctness bugs (1):**
- [low/high] `.github/workflows/e2e.yml:42` (and `e2e-live.yml`) — `if: ${{ failure() }}` fires on ANY prior
  step failure, not just the `--check` gate, so an infra failure prints a misleading "structural regression
  detected" warning → promoted to gate `top_issues` as **CR-1**.

**Cleanups (3, advisory):**
- `scripts/e2e/findings-to-task-stub.ts` — redundant in-loop `mkdirSync` (dir exists post-`readdirSync`).
- `scripts/e2e/findings-to-task-stub.ts` — no per-file try/catch around `parseFindings` (one bad file aborts all).
- `scripts/e2e/run-e2e-file.ts`/`run-e2e-live.ts` — stale `.e2e/findings/` not cleared at run start (local-only).

Verified non-issues: runner imports correct; `meta.frameworkSha`/`stable.lastCompleted` exist; `stageContext`
null-safe; upload steps use `if: always()` (findings do upload); `z.unknown()` optionality causes no break
(`exactOptionalPropertyTypes` off; builders always set the fields); `isMain` guard and `*.json`-only glob correct.

---

## Regression Testing

Full `npm test` suite: **1352/1352 pass, 0 fail** — no regressions in adjacent eval/pipeline/runner code.
`run-report-diff.spec.ts` (enriched shape) and all task.64–66 e2e specs green.

---

## Test Artifacts

### Test Commands Executed
```bash
npm test                                   # 1352/1352 pass
node --experimental-strip-types --test src/mastra/evals/finding.spec.ts \
  src/mastra/evals/run-report-diff.spec.ts scripts/e2e/findings-to-task-stub.spec.ts   # 31/31
npm run typecheck                          # 0 errors
biome lint <changed files>                 # clean
npm run e2e:findings                       # manual: stub + hint, re-run safe, no mutation
```

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: All success criteria met and suite green; one high-confidence low-severity CI finding (CR-1)
must be fixed and the cheap robustness cleanups applied before a clean PASS.
**Quality Score**: 90/100

**Deployment Recommendation**: CONDITIONAL — fix CR-1 (over-broad `failure()` guard) before merge.

---

**Next Steps**: qa-fix cycle 1 — scope the CI hint step to the `--check` conclusion, apply the generator
robustness cleanups, then re-review to PASS.

---

## Bug Resolution Summary (re-review — cycle 1 fixes verified)

**Re-review date**: 2026-07-02 · **Verification**: quick (trivial YAML + robustness changes, no new functionality)

| Finding | Resolution | Verified |
|---------|-----------|----------|
| CR-1 — over-broad `failure()` guard | Hint steps now gated on `steps.e2e_check.conclusion == 'failure'` / `steps.e2e_live.conclusion == 'failure'` (commit `84e760e`) | ✅ |
| Reliability — generator aborts on one bad file | Per-file `try/catch` around `parseFindings` (skip + log) | ✅ manual: malformed `broken.json` skipped, valid scenario still drafted |
| Cleanup — redundant in-loop `mkdirSync` | Removed (dir exists post-`readdirSync`) | ✅ |
| Cleanup — stale findings persist | Both runners `rmSync(.e2e/findings)` at startup | ✅ |

**Post-fix verification**: targeted specs 31/31, full suite **1352/1352**, `typecheck` + `biome lint` clean.

**Updated Gate**: **PASS** · Quality Score **100/100** · Reliability NFR CONCERNS → PASS · Deployment APPROVED.
