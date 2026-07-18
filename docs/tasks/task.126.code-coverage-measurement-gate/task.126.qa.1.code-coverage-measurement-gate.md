# QA Report: Task 126 - Code-coverage measurement + threshold gate

**Task**: [task.126.code-coverage-measurement-gate.md](./task.126.code-coverage-measurement-gate.md)
**Gate File**: [task.126.gate.1.code-coverage-measurement-gate.yml](./task.126.gate.1.code-coverage-measurement-gate.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-18
**PR**: [#470](https://github.com/Gamaroff/syntact/pull/470) (OPEN) · commit `7bd956c`
**Gate Status**: PASS (was CONCERNS — see [Bug Resolution Summary](#bug-resolution-summary))

---

## Executive Summary

The implementation is correct, carefully reasoned, and unusually well documented. All three phases land as
specified; every numeric claim in the task and architecture docs was independently re-verified and **all of them
check out**. The developer's own catch of the lcov `ENOENT` — found only by running the gate end-to-end rather
than trusting a flag probe — is exactly the right instinct.

Two medium-severity gaps prevent a clean PASS, both in the gate's *protective envelope* rather than its
correctness:

1. The coverage denominator **ratchets** — deleting a spec raises the reported number (demonstrated: ~10 points).
   The gate cannot detect the regression it most exists to prevent.
2. The instrumentation overhead now paid on **every developer push** was never measured. It is **1.74×**.

Both are cheap to close — documentation alone is sufficient for each.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: APPROVED (neither issue is a correctness defect)

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and is complete
- [x] All 3 implementation phases completed and checkboxes marked
- [x] Tests passing
- [x] Breaking changes documented (none — additive tooling)
- [x] Code on feature branch with open PR #470

### Testing Approach

- [x] Automated testing (full suite, 1933 tests)
- [x] Performance testing (instrumentation overhead measured)
- [x] Regression testing (gate chain consistency)
- [x] Code review (Step 3b adversarial diff review)
- [x] Independent re-verification of every developer claim

### Review Methodology

Direct tools + one Step 3b code-review Explore subagent. Rationale: 3 phases, single concern, low per-phase risk
— but the change modifies **the gate chain itself**, where a defect blocks every future PR. So rather than accept
the developer's reported figures, I re-ran the measurements independently and attempted to falsify the two
judgement calls I was asked to scrutinise.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|---|---|---|---|
| Phase 1: Measure | PASS | Verified | `test:coverage` present and correct; all flags verified real and available on Node 22.13+ (exclude landed 22.5.0, thresholds 22.8.0, lcov reporter 22.0.0 — all below the `engines.node` floor). Baseline reproduced independently. |
| Phase 2: Gate | PASS (with concerns) | Verified | `ci.yml` and `pre-push` both run `npm run test:coverage`; no leftover plain `npm test` in either (only in explanatory comments). Threshold enforcement verified bidirectionally. Overhead unmeasured → BUG-2. |
| Phase 3: Scorecard | PASS | Verified | `coveragePct` kept `null` with rationale comments at both sites. Decision independently challenged and upheld — see below. |

**Overall Phase Completion**: 3/3 phases passed

---

## Success Criteria Verification

### Functional

| Criterion | Target | Actual | Status |
|---|---|---|---|
| `test:coverage` reports % + machine-readable report | Yes | 96.84% lines + 309 KB `coverage/lcov.info` | PASS |
| Gate chain includes coverage, `Test` step replaced not duplicated | Yes | Both `ci.yml` + `pre-push` run `test:coverage`; no double run | PASS |
| `coveragePct` correctly sourced or documented `null` | Yes | Documented `null`, both call sites | PASS |

### Quality

| Criterion | Target | Actual | Status |
|---|---|---|---|
| Reproducible across runs | Deterministic | Two full runs → bit-identical `96.84 / 91.69 / 93.58` | PASS |
| Denominator pinned via globs + stated in docs | Yes | Specs+harnesses excluded; 135/245 documented | PASS |
| Gate wall-clock does not regress materially | No regression | **Partially met** — no double run (correct), but single-run instrumentation is 1.74× and was not measured | CONCERNS |

### Migration/Docs

| Criterion | Target | Actual | Status |
|---|---|---|---|
| Baseline + threshold + denominator documented | Yes | `tech-stack.md` Coverage section, prominent caveat | PASS |
| CHANGELOG updated | Yes | `### Added` entry under `[Unreleased]` | PASS |

### Documented figures — independently re-verified

| Claim | Documented | Verified actual | Match |
|---|---|---|---|
| Spec files | ~133 | 133 | ✅ |
| Harness files | ~24 | 24 | ✅ |
| Denominator | 135 files | 135 | ✅ |
| Production files | 245 | 245 | ✅ |
| Line coverage baseline | 96.84% | 96.84% (re-run) | ✅ |
| Threshold in script vs docs | 95 / 95 | consistent | ✅ |

No documentation drift found — notable, and worth crediting.

---

## Breaking Changes Validation

**N/A** — additive tooling, correctly declared as "None" in the task. The only behavioural change is that the
gate can now fail on coverage regression, which is the intent. Rollback is trivial (drop the coverage step) and
documented with a clear trigger.

---

## Issues Found

### HIGH Severity (0)

None.

### MEDIUM Severity (2)

**Issue 1: Coverage denominator ratchets — deleting tests raises the reported number**
- **Severity**: MEDIUM · **Category**: Quality (gate blind spot)
- **Bug Report**: [task.126.bug.1.coverage-denominator-ratchet.md](./task.126.bug.1.coverage-denominator-ratchet.md)
- **Observation**: The denominator is the *loaded-module* set. Removing a spec removes its module entirely.
  Demonstrated on this branch — dropping `runs-route.spec.ts` (whose module sits at 65.03%) moved reported line
  coverage **72.53% → 82.30%**. A ~10-point *improvement* from deleting tests.
- **Also verified**: `--test-coverage-include` cannot mitigate this. With `--test-coverage-include="src/**/*.ts"`,
  a never-imported module is *still* absent — include/exclude filter the loaded set, they cannot extend it.
- **Impact**: The gate's central purpose is catching coverage regressions; this is the one regression class where
  it can report improvement instead. Silent and undocumented.
- **Recommendation**: Document the ratchet (minimum, closes the bug); durably, guard the lcov `SF:` record count
  against a baseline or gate on absolute covered lines.
- **Priority**: P2

**Issue 2: Pre-push coverage overhead unmeasured and undocumented**
- **Severity**: MEDIUM · **Category**: Performance
- **Bug Report**: [task.126.bug.2.unmeasured-pre-push-coverage-overhead.md](./task.126.bug.2.unmeasured-pre-push-coverage-overhead.md)
- **Observation**: `pre-push` now runs the instrumented suite on every push. Measured back-to-back on the pipeline
  spec subset: **171,543 ms → 298,661 ms = 1.74×, +127 s**.
- **Impact**: Every `git push` is meaningfully slower. The practical risk is bypass pressure — a slow hook trains
  developers toward `git push --no-verify`, which disables **all four** gates, not just coverage.
- **Note on the ticked criterion**: "Gate wall-clock does not regress materially (no double suite run)" was marked
  complete. That verifies the suite isn't run *twice* (correct, and a good call), but it does not address the
  instrumentation cost of the single run — which is the cost actually being added.
- **Recommendation**: Document the measured figure; consider `npm test` in pre-push + `test:coverage` in CI only,
  as an explicit trade-off rather than an accidental cost.
- **Priority**: P2

### LOW Severity (1)

**Spec globs duplicated between `test` and `test:coverage`** (`package.json:26-27`) — `"src/**/*.spec.ts"
"scripts/**/*.spec.ts"` and `--experimental-strip-types` are repeated verbatim with no mechanical link. Since CI
and pre-push run only `test:coverage`, a future edit adding a third source root to `test` would silently not reach
the gate: new specs would run under `npm test` locally but never in CI, and their modules would be missing from
the denominator. This is precisely the drift the `ci.yml`/`pre-push` comments guard against at the other layer.
Recommend de-duplicating or commenting that both must be edited together.

**Total Issues**: HIGH: 0, MEDIUM: 2, LOW: 1

---

## NFR Assessment

### Performance — CONCERNS
Coverage instrumentation measured at **1.74×** (+127 s on the pipeline subset), now paid on every developer push.
Unmeasured before landing, undocumented after. The *double-run* cost was correctly avoided by replacing rather
than supplementing the `Test` step — that reasoning is sound and well argued in the code comments. See BUG-2.

### Reliability — PASS
Determinism independently confirmed: two full runs on an unchanged tree returned bit-identical figures. Threshold
enforcement verified in both directions (99% floor → exit 1 with `Error: 82.30% line coverage does not meet
threshold of 99%.`; 50% floor → exit 0). The live pre-push gate passed on the actual push for this PR. Rollback is
trivial and documented with a clear trigger. The lcov `ENOENT` caught during implementation (Node's reporter does
not create its destination directory, exit 7) was a real defect found only by end-to-end execution — good rigour.

### Security — PASS
No new dependencies — native Node coverage, with `c8`/`nyc` deliberately avoided after the compatibility risk was
empirically disproven. No secrets, network, or auth surface touched. `coverage/` correctly gitignored (verified
via `git check-ignore`) with no collision against any tracked path.

### Maintainability — CONCERNS
Documentation quality is high and every figure verified accurate. Two drift risks: the duplicated spec globs
(LOW, above) and the undocumented ratchet (BUG-1). Both are cheap to address.

---

## Code Review

Step 3b adversarial diff review (read-only Explore subagent), `code_review_blocking=true`.

**Correctness bugs (1):**
- [medium/high] `package.json:27` — coverage denominator ratchet; deleting a spec can raise the reported number.
  `--test-coverage-include` cannot mitigate. → **Promoted to gate `top_issues` as TASK-126-BUG-1** (blocking
  enabled, `category: bug` + `confidence: high`).

**Cleanups (1):**
- `package.json:27` — spec globs duplicated between `test` and `test:coverage` with no mechanical link → advisory,
  recorded as the LOW issue above.

**Verified clean by the review (no findings):**
- Flag existence/spelling and **Node 22.x availability** — exclude/include (22.5.0), thresholds (22.8.0), lcov
  reporter (22.0.0), reporter/destination pairs (18.13/19.2) — all below the `engines.node` 22.13.0 floor, and
  `node-version: '22.x'` resolves to latest 22.x. **No CI break risk.**
- Reporter pairing — positional pairing works; the spec reporter still prints the full summary table to stdout
  *alongside* the lcov file; `--test-coverage-exclude` **does** apply to lcov output; lcov is written in full even
  when the threshold fails.
- `mkdir -p` — not a convention break (`prepare` already uses `&&`/`||`, `setup` shells out to bash); the repo is
  already POSIX-only, so no *new* Windows risk is introduced.
- CI vs pre-push consistency — no drift.
- `coveragePct: null` — defensible (see below).
- `.gitignore coverage/` — no path collision.

---

## Scrutiny of the two flagged judgement calls

**1. Is the 95% threshold well chosen?** — **Yes.** Baseline 96.84%, threshold 95% → ~1.8pp headroom: tight enough
to catch a real regression, loose enough to absorb ordinary churn. Gating lines only (not branches/functions) is
the right call for brittleness. The decision to skip the advisory-first phase is also sound and well justified:
the baseline was measured *before* the number was chosen, so the gate lands green with known headroom — the
de-risking advisory-first was meant to provide was achieved by measurement instead. **However**, the threshold's
protective value is bounded by BUG-1: the floor guards the percentage, and the percentage can be gamed by
shrinking the denominator.

**2. Is `coveragePct: null` correct?** — **Yes, upheld under challenge.** I tried to falsify this and could not.
`eval-grade-pr.ts:127` fetches `DOGFOOD_OWNER/DOGFOOD_REPO` diffs; `eval-matrix.ts` scores a captured dogfood
record. Neither has access to a coverage figure for the *graded artifact*. Injecting syntact's own number would
score the framework's coverage as though it were the generated artifact's quality — actively misleading in a
scorecard used for cross-model comparison. The sibling `acCoverage` field is `null` at the same call site for the
identical documented reason. `eval-scorecard.ts` renormalises weights over *present* signals, so `null` neither
helps nor penalises, **and** it preserves comparability with historical eval records (a null→non-null transition
would have shifted every prior total). Narrowing SC3 was the correct call, and the rationale comments left at both
sites are the right durable fix. **No objection.**

**3. `mkdir -p` portability** — fine on ubuntu-latest and locally; consistent with existing repo scripts. Windows
would break, but several existing scripts already assume POSIX, so this introduces no new constraint.

**4. Does replacing `npm test` lose signal?** — **No.** Coverage is a strict superset: same suite, same failure
behaviour, plus the floor. Verified no leftover plain `npm test` in either gate file. The reasoning is sound and
the wall-clock argument for replacing rather than supplementing is correct.

**5. Flakiness / silent denominator shift** — flakiness: **no** (determinism verified twice). Silent denominator
shift: **yes, this is real** → BUG-1.

---

## Regression Testing

| Area | Result |
|---|---|
| Full suite under new script | PASS — 1933 tests, 1931 pass, 0 fail, 2 skipped, exit 0 |
| `npm run typecheck` | PASS — exit 0 |
| `npm run lint` | PASS — exit 0 (47 warnings / 10 infos, all pre-existing) |
| `npm run sync-registry -- --check` | PASS — registries and remediation plan in sync |
| Live pre-push hook (real push) | PASS — `✓ pre-push gate passed` at 96.84% |
| `coverage/` gitignored | PASS — `git check-ignore` confirms; no stray artifacts staged |

No regressions detected.

---

## Test Artifacts

### Test Commands Executed

```bash
npm run test:coverage                       # 1933 tests, 96.84% lines, exit 0 (run twice — identical)
npm run typecheck                           # exit 0
npm run lint                                # exit 0
npm run sync-registry -- --check            # in sync

# Threshold enforcement (bidirectional)
node ... --test-coverage-lines=99 --test <subset>   # exit 1 — "82.30% ... does not meet threshold of 99%"
node ... --test-coverage-lines=50 --test <subset>   # exit 0

# Denominator ratchet demonstration
node ... --test runs-route.spec.ts eval-scorecard.spec.ts   # all files | 72.53
node ... --test eval-scorecard.spec.ts                      # all files | 82.30  ← rose by deleting a spec

# include cannot extend the denominator
node ... --test-coverage-include="src/**/*.ts" --test eval-scorecard.spec.ts   # lite-mode.ts still absent

# Instrumentation overhead
node --experimental-strip-types --test "src/mastra/pipeline/**/*.spec.ts"                      # 171,543 ms
node --experimental-strip-types --experimental-test-coverage ... --test "src/.../*.spec.ts"    # 298,661 ms
```

### Coverage Report
Lines: **96.84%** | Branches: **91.69%** | Functions: **93.58%** | Denominator: 135 of 245 production files

---

## Recommendations

### Immediate Actions (Blocking)
None — neither issue is a correctness defect and both are documentation-closable.

### Short-term Actions (Non-Blocking)
1. Document the denominator ratchet in `tech-stack.md` beside the existing caveat (closes BUG-1 minimally).
2. Document the measured 1.74× overhead; decide pre-push-vs-CI-only explicitly (closes BUG-2 minimally).
3. De-duplicate the spec globs in `package.json`, or comment that both must be edited together.
4. Consider a denominator guard (lcov `SF:` count vs baseline) as a follow-up task.

---

## Final Assessment

**Gate Status**: PASS (updated 2026-07-18 after qa-fix cycle 1; initial gate was CONCERNS)
**Quality Score**: 95/100 (was 80/100)
**Deployment Recommendation**: APPROVED

**Rationale**: The implementation does what it set out to do, does it without adding a dependency, and documents
its own most important caveat prominently. The Phase 3 re-scope was challenged and upheld — it is the more honest
engineering choice. The two medium findings were gaps in the gate's protective envelope, not defects in what
shipped: a coverage gate whose metric can be improved by deleting tests, and a per-push cost that was added
without being measured. Both are now documented — the ratchet with its demonstrated numbers and a concrete
reviewer instruction, the overhead as a deliberate trade-off with the rejected alternative recorded. What was
implicit is now explicit, which is what both findings actually asked for.

---

## Bug Resolution Summary

**Fix cycle**: 1 · **Date**: 2026-07-18 · **Bugs fixed**: 2 · **Bugs remaining**: 0

| Issue | Severity | Resolution | Verified |
|---|---|---|---|
| [TASK-126-BUG-1](./task.126.bug.1.coverage-denominator-ratchet.md) — denominator ratchet | MEDIUM | Documented in `tech-stack.md`: mechanism, demonstrated 72.53%→82.30% numbers, that the 95% floor misses it, that `--test-coverage-include` cannot mitigate (with verification), and a reviewer instruction to check for deleted specs when coverage rises. Mechanical guard recorded as follow-up. | ✅ Closed |
| [TASK-126-BUG-2](./task.126.bug.2.unmeasured-pre-push-coverage-overhead.md) — unmeasured overhead | MEDIUM | Documented in `tech-stack.md` as "Cost of the gate (measured, deliberate)": the 1.74× figure, per-push impact, `--no-verify` bypass risk (skips all four gates), revisit trigger. CI-only alternative considered and **explicitly rejected** with reasoning. | ✅ Closed |
| TASK-126-LOW-1 — glob duplication | LOW | Documented in `tech-stack.md` that `test` and `test:coverage` must be edited together, including why it lives in docs (package.json is strict JSON, cannot carry a comment). `package.json` intentionally unmodified. | ✅ Closed |

**Verification method**: Documentation-only change — no source or config modified.
- `npm run typecheck` → exit 0
- `package.json` re-confirmed valid JSON via `jq` (unmodified by this cycle)
- Full suite deliberately **not** re-run: no executable code changed, so the existing verified run (1933 tests,
  96.84% lines) remains valid. Re-running would cost ~5 minutes for zero new signal.

**Note on scope discipline**: each finding was closed at its *minimum sufficient* fix. Neither bug was used as
license to redesign the gate — BUG-2 in particular explicitly kept the pre-push placement rather than churning it,
because the finding was about the cost being *unstated*, not about it being wrong.

---

**Next Steps**: Gate is PASS. Proceed to finalise.
