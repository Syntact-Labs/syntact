# QA Report: Task 38 - Live agent-contract smoke for the develop-task agents

**Task**: [Link to task document](./task.38.task-agent-contract-smoke.md)
**Gate File**: [task.38.gate.1.task-agent-contract-smoke.yml](./task.38.gate.1.task-agent-contract-smoke.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-25
**Testing Completed**: 2026-06-25
**Gate Status**: PASS

---

## Executive Summary

task.38 adds `scripts/agent-contract-smoke.ts` — a guarded, token-spending smoke runner that drives the six develop-task role agents through the production `generateStructured` wrapper and asserts schema-valid structured output on the configured model tier. The change is additive and opt-in (no production code, schema, or agent changes). All success criteria are met, the full test suite passes with no regressions, static gates are clean, and a live run scored 6/6 agents PASS first-shot on the configured DeepSeek tier — exactly the fence-prone family the smoke exists to guard against.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases completed (3/3)
- [x] Tests passing
- [x] Breaking changes documented (N/A — none)
- [x] Code on feature branch with open PR (#255)

### Testing Approach

- [x] Automated Testing (full spec suite)
- [x] Live functional run (`npm run smoke:agents -- --run`)
- [x] Static analysis (typecheck, lint, format)
- [x] Regression Testing (full suite)
- [x] Code Review (Step 3b adversarial diff review)

### Review Methodology

Direct tools + one read-only Step 3b code-review Explore subagent. Adaptive strategy: small, single-module, additive task (3 phases, `scripts/` only, not security-touching) → direct tools sufficient; no parallel agent fan-out. Standard mode (not lite).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Runner scaffold + guard | PASS | Verified | `scripts/agent-contract-smoke.ts` created; `smoke:agents` wired in package.json; guard-first (`--run`/`SMOKE=1` else exit 0); mkdtempSync workingDir set via WORKING_DIR_KEY, torn down in finally. |
| Phase 2: Per-agent contract checks | PASS | Verified | Six role agents through `generateStructured` with each agent's real schema; generate options mirror each real step (develop/qaFix/finalise maxSteps:50; develop/qaFix attempts:2); per-agent parsed?/attempts/fallback/model captured. |
| Phase 3: Report + tier matrix | PASS | Verified | Compact agent·tier·model·PASS/FAIL·fallback table; non-zero exit on any FAIL; tier-swap documented; optional `--helpers` for analysis-tier agents. |

**Overall Phase Completion**: 3/3 phases passed.

---

## Success Criteria Verification

**Functional**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `smoke:agents -- --run` exercises all six agents via `generateStructured`, per-agent PASS/FAIL | Yes | Yes | PASS |
| All six agents return schema-valid objects on configured tier | PASS | 6/6 PASS | PASS |
| Report distinguishes first-shot vs fence-fallback recovery | Yes | `fallback` column (no/recovered) | PASS |

**Performance / cost**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| One short generation per agent (≤~6 calls core); no provisioning | ≤6 | 6 (core) | PASS |
| Guard: zero token spend unless `--run`/`SMOKE=1` | 0 | bare run prints usage, exits 0 | PASS |

**Code quality**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `typecheck` + `lint` clean on new script | 0 errors | 0 errors (+ format clean) | PASS |
| Reuses production `generateStructured` path (no re-implemented parsing) | Yes | Yes | PASS |

**Migration / docs**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Script header + package.json script documented; report records tier matrix | Yes | Header present; impl report records DeepSeek matrix | PASS |
| `dogfood-test-repo.md` references the smoke as the pre-dogfood agent-contract gate | Yes | Added (Step 5) | PASS |

**9/9 success criteria met.**

---

## Breaking Changes Validation

N/A — additive, opt-in tooling. No production code, schema, agent, or `generateStructured` changes. Not wired into default `npm test` / `npm run harness`. **Assessment: PASS.**

---

## Issues Found

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0. No issues identified.

---

## NFR Assessment

### Performance — PASS
One short generation per agent; no clone/branch/PR/tracker provisioning; guard makes a bare invocation spend nothing.

### Reliability — PASS
Guard-first cost safety; pre-flight config check returns CONFIG ERROR + exit 2 on a missing tier credential **before** any spend (never a false FAIL); working dir torn down in `finally`; reuses the production 3×-retry + `extractJsonObject` fence-fallback path; non-zero exit on any FAIL.

### Security — PASS
No secrets hardcoded — only env-var *names* appear (in config-check messages), never values. Writes only to an isolated `mkdtempSync` temp dir; `repoRoot` throws rather than defaulting to `process.cwd()`, so no risk of mutating the real checkout. Secret scan on the staged diff was clean.

### Maintainability — PASS
Reuses the production wrapper; imports each `{agent, schema}` pair from one module per agent (schema rename breaks at author time); mirrors each real step's generate options; thorough header + inline docs; clean `tsc`/`biome`.

---

## Code Review

Step 3b adversarial diff review (read-only Explore subagent) over the full branch diff (`origin/develop...HEAD`).

**Correctness bugs (0):** none identified. Verified: guard executes before any token spend; `configureOpenModelEnv()` after the guard; working dir created/set/torn-down correctly with `{ recursive: true, force: true }`; pre-flight config check runs before any agent; fallback-detection heuristic (`raws[0]?.object == null`) correctly distinguishes first-shot from recovered; all promises awaited; tier assignments match `model-config.ts`; all imports resolve to real exports.

**Cleanups (0):** none — code is appropriately scoped for a guarded debugging tool.

Advisory only (`code_review_blocking` not set in frontmatter) — and moot here since there were no findings.

---

## Regression Testing

Full spec suite (`npm test`): **1119 tests, 1119 pass, 0 fail, 78 suites**. The change is additive (a new, un-imported script + a package.json script line + doc edits) and cannot affect existing modules; the green suite confirms no regressions. `tsc --noEmit` and repo-wide `biome lint` both exit 0.

---

## Test Artifacts

### Files Reviewed
- `scripts/agent-contract-smoke.ts` (new)
- `package.json` (`smoke:agents` script)
- `docs/development/dogfood-test-repo.md` (pre-dogfood gate reference)
- task doc updates (status, checkboxes, Implementation Record)

### Test Commands Executed
```bash
npm test                                   # 1119/1119 pass
./node_modules/.bin/tsc --noEmit           # clean
./node_modules/.bin/biome lint .           # 0 errors
npm run smoke:agents -- --run              # 6/6 agents PASS (DeepSeek tier)
npm run smoke:agents                        # guard: usage + exit 0, zero spend
```

### Coverage Report
N/A — the new script is a guarded CLI tool with no co-located spec (by design; it spends tokens and needs credentials). Its self-validation is the live `--run` (6/6 PASS). No coverage regression elsewhere (full suite green).

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Optional second tier-matrix run with `MODEL_TIER_*` on the Gemini default to record cross-tier parity (current configured tier is DeepSeek) — on-demand.
2. When task.40 lands, add `qaCodeReviewAgent` as the 7th CORE (review-tier) check (task.40 Phase 4 owns the edit).

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met; full suite green (no regressions); static gates clean; live smoke 6/6 PASS first-shot on the configured DeepSeek tier; no code-review findings; additive/opt-in with no breaking changes.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None.

---

**QA Report**: co-located at `task.38.qa.1.task-agent-contract-smoke.md`
**Gate File**: co-located at `task.38.gate.1.task-agent-contract-smoke.yml`
**Next Steps**: Proceed to `/finalise` (pipeline Step 7).
