---
id: task.126
title: "Code-coverage measurement + threshold gate"
type: task
description: "Wire native Node test coverage (or c8) into the test/gate chain and populate the eval scorecard's defined-but-null coveragePct field, so test thoroughness is measured rather than assumed."
tags: [testing, coverage, ci, quality, staging-readiness, p2]
category: testing
status: accepted
priority: Medium
created: 2026-07-17
updated: 2026-07-18
completed_date: 2026-07-18
assignee: TBD
estimated_effort_hours: 8
github_issue: 457
pr_number: 470
---

# Technical Task: Code-coverage measurement + threshold gate

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.126.review.1.code-coverage-measurement-gate.md` implemented 2026-07-18

**GitHub Issue**: [#457](https://github.com/Gamaroff/syntact/issues/457)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P2-12**).

---

## 1. Overview

There is **no code-coverage tooling anywhere** — no c8, no nyc, no `--experimental-test-coverage`. `npm test`
(`node --experimental-strip-types --test`) reports **pass/fail only**. So "what fraction of the code does the
spec suite exercise?" is currently **unanswerable**, and the claim of thorough testing is unquantified.

This task adds coverage measurement to the framework's own test suite and sets a baseline threshold in the gate
chain.

> **Scope correction (review 1, 2026-07-18).** An earlier draft framed the eval scorecard's `coveragePct: null`
> as a "defined-but-unwired" oversight to be filled with this measurement. That premise was wrong. The two call
> sites (`scripts/e2e/eval-matrix.ts:180`, `scripts/e2e/eval-grade-pr.ts:133`) score artifacts generated **in the
> dogfood repo**, not syntact itself — so syntact's own coverage % is the wrong number for that field. The
> sibling `acCoverage` field is `null` at the same call site for the identical documented reason
> (`eval-matrix.ts:181-182`). Phase 3 is re-scoped accordingly: wire a correctly-sourced per-artifact figure
> only if the graded run emits one, else keep `null` with a rationale comment. A confidently wrong metric is
> worse than an honest absent one.

**Key deliverables:**
1. Coverage measurement over the spec suite (Node 22 native `--experimental-test-coverage` — compatibility
   with `--experimental-strip-types` verified in review 1).
2. A baseline coverage threshold wired into the gate chain (advisory first, then enforced), over an
   **explicitly stated denominator**.
3. `coveragePct` either correctly sourced per-artifact, or documented as intentionally `null`.

**Expected outcome:** a reported, reproducible coverage number for the framework with a stated denominator, a
threshold that guards regressions, and an honest `coveragePct` in the scorecard.

## 2. Motivation

**Current problems:**
- Coverage is unmeasured; thoroughness is asserted, not quantified.
- Coverage regressions in the framework are invisible.

**Benefits:**
- A concrete coverage baseline + regression guard.
- Directs future test effort at the measured gaps (e.g. the P2-15 remote-mutation steps).

## 3. Technical Background

**Current:** `test` script = `node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"`.
No coverage flag. `eval-scorecard.ts` has a `coveragePct` input (weight 0.1 of the objective score, nullable);
the two callers in `scripts/e2e/` pass `null` — correctly, since they grade dogfood-repo artifacts (see the
scope correction in §1).

**Target:** add a `test:coverage` script using Node 22's native `--experimental-test-coverage`, emit a coverage
summary + a machine-readable report, and set a baseline threshold in the gate chain.

**Denominator caveat (critical to the threshold).** Node reports coverage only over modules the run actually
*loads*. The spec suite is deliberately `@mastra/core`-free (see `docs/architecture/concepts/coding-standards.md`
§pure sibling modules), so every `@mastra/core`-dependent agent, workflow, and tool is structurally excluded
from the denominator — it cannot load under `--experimental-strip-types` at all. The resulting "all files" figure
is therefore **not repo-wide** and reads considerably higher than true repo coverage. Review 1 measured a single
spec file at `all files | 84.54` over just 6 loaded modules, illustrating how sharply the denominator moves with
the loaded set. The denominator must be pinned (via `--test-coverage-include` / `--test-coverage-exclude`) and
documented *before* a threshold number is chosen.

## 4. Scope

**In scope:**
- ✅ A coverage-measuring test invocation + summary/report output, over a pinned denominator.
- ✅ A baseline threshold (advisory → enforced) in the gate chain (`ci.yml` + pre-push).
- ✅ Resolving `coveragePct` at the two `scripts/e2e/` call sites — either correctly sourced per-artifact, or
  an explicit documented `null` (see §1 scope correction).
- ✅ Updating `docs/architecture/concepts/tech-stack.md`, which documents the test runner and CI gate list
  verbatim — both change here.

**Out of scope:**
- ❌ Achieving a specific high coverage % (this measures + baselines; raising coverage is ongoing).
- ❌ Instrumenting the dogfood repo's own test run to produce per-artifact coverage (that is what a truthful
  scorecard `coveragePct` would require; it is a separate, larger change).
- ❌ Adding `c8`/`nyc` — native coverage is verified working (see §10), so no new dependency is introduced.
- ❌ Coverage over the `harness` suite (`*.harness.ts`, nightly, tsx runner) — gate scope is the per-PR chain.

## 5. Breaking Changes

None — additive tooling. A coverage threshold could fail the gate if set above baseline; introduce it advisory
first, then enforce at the measured baseline to avoid a sudden red gate.

**Scorecard comparability (if Phase 3 ever yields a non-null value).** `weightObjective` renormalises weights
over *present* signals, so a `null → non-null` transition on `coveragePct` redistributes weight across the other
signals and shifts weighted totals. New scorecards would not be directly comparable with historical eval
records. Note the transition in the eval record if it happens.

## 6. Implementation Plan

> Detailed implementation guide: [task.126.plan.code-coverage-measurement-gate.md](task.126.plan.code-coverage-measurement-gate.md)

**Phase 1 — Measure (Risk: Low)** ✅
- [x] Add `test:coverage` using `--experimental-test-coverage` alongside `--experimental-strip-types`
      (compatibility already verified — see §10).
- [x] **Pin the denominator**: decide and document the `--test-coverage-include` / `--test-coverage-exclude`
      globs, and state in the docs what the reported figure does and does not span (see §3 caveat).
- [x] Emit a machine-readable report (lcov or the `--test-reporter` summary) and add its output path to
      `.gitignore`.
- [x] Record the baseline coverage number against that pinned denominator.

**Phase 2 — Gate (Risk: Low)** ✅
- [x] **Replace** — do not duplicate — the `Test` step in `.github/workflows/ci.yml` and `.githooks/pre-push`
      with the coverage-enabled invocation. Coverage is a superset: it still fails on test failure, so a second
      full run would only double the ~133-file suite's wall-clock on every push and every developer's pre-push.
- [x] Threshold set at the measured baseline minus a small margin (95% vs 96.84% baseline). Advisory-first was
      unnecessary: the baseline was measured *before* the number was chosen, so the gate is green on landing.
- [x] Keep both files in lockstep — `pre-push`'s header documents it as "the same four-gate sequence as ci.yml".

**Phase 3 — Resolve the scorecard field (Risk: Low)** ✅
- [x] At `scripts/e2e/eval-matrix.ts:180` and `scripts/e2e/eval-grade-pr.ts:133`: wire `coveragePct` from a
      correctly-scoped per-artifact source **if and only if** the graded dogfood run emits one. → It does not;
      no per-artifact coverage figure exists on either path.
- [x] Otherwise leave `null` and add a rationale comment mirroring the existing `acCoverage` precedent at
      `eval-matrix.ts:181-182`, so the next reader does not re-file this as an oversight.

## 7. Files Summary

**Modified (14):**

| File | Change |
|---|---|
| `package.json` | Added `test:coverage` script (coverage flags, excludes, 95% line floor, spec+lcov reporters) |
| `.github/workflows/ci.yml` | `Test` step → `Test (with coverage threshold)`, runs `npm run test:coverage`; header gate list updated |
| `.githooks/pre-push` | `npm test` → `npm run test:coverage`; banner + header comment updated in lockstep |
| `.gitignore` | Added `coverage/` with a task-referencing comment matching the `.e2e/` style |
| `scripts/e2e/eval-matrix.ts` | Rationale comment on `coveragePct: null` (kept null — see §1 scope correction) |
| `scripts/e2e/eval-grade-pr.ts` | Same rationale comment; also added the missing `acCoverage` comment for parity |
| `docs/architecture/concepts/tech-stack.md` | New **Coverage** section (baseline, threshold, denominator caveat, ratchet warning, measured 1.74× cost, `test`/`test:coverage` coupling); test-runner counts de-staled (98→133 specs, 19→24 harnesses); CI gate list updated |
| `CHANGELOG.md` | `### Added` entry under `[Unreleased]` |
| `docs/tasks/task-registry.md` | Status cell for task 126 (regenerated via `npm run sync-registry`) |
| `README.md` | Gate table row 4 → `test:coverage`; corrected the CI-contract quote (it named `npm test`, which this change made false); spec/harness counts de-staled |
| `AGENTS.md` | Pre-PR gate, walkthrough, script table (new `test:coverage` row), and CI contract all corrected — `AGENTS.md` is the file README points to as the canonical CI reference; counts de-staled; `sync-registry` gate added to the CI contract line, which had omitted it |
| `CONTRIBUTING.md` | Pre-PR gate sequence → `test:coverage` |
| `.github/PULL_REQUEST_TEMPLATE.md` | Local-CI-gate checklist item → `test:coverage` |

> **Why the doc set grew during finalise.** The DoD check found that changing the gate command made
> `README.md` and `AGENTS.md` state something *factually false* about what CI runs, and left the PR
> template and `CONTRIBUTING.md` instructing contributors to run a sequence that no longer matches CI.
> Same reasoning that put `tech-stack.md` in scope from the start: these files document the gate
> verbatim, so the gate change has to reach them. Fixed rather than deferred — shipping a README that
> misdescribes CI is worse than a slightly wider diff.

**Added:** none (no new source files; `coverage/lcov.info` is generated and gitignored).
**Deleted:** none. **Dependencies added:** none — native Node coverage, no c8/nyc.

## 8. Testing Strategy

- **Self-test:** confirm the coverage run produces a stable, reproducible number and a parseable report.
- **Determinism:** run twice on an unchanged tree; the figure must not move.
- **Gate:** the threshold fails below baseline, passes at/above.
- **Scorecard:** whichever Phase-3 branch is taken, an eval run still produces a valid scorecard (the field is
  nullable by design, so `null` must not break scoring).

## 9. Success Criteria

**Functional:**
- [x] `npm run test:coverage` reports a coverage % + a machine-readable report.
      → 96.84% lines / 91.69% branches / 93.58% functions; lcov (309 KB) at `coverage/lcov.info`.
- [x] The gate chain includes coverage (advisory or threshold), with the `Test` step replaced rather than duplicated.
      → `ci.yml` "Test (with coverage threshold)" + `.githooks/pre-push` both call `npm run test:coverage`.
      Threshold enforcement proven bidirectionally: 82.30% vs a 99% floor → exit 1 with
      `Error: 82.30% line coverage does not meet threshold of 99%.`; same run vs a 50% floor → exit 0.
- [x] `coveragePct` at both `scripts/e2e/` call sites is either correctly sourced or explicitly documented as `null`.
      → documented `null` (no per-artifact figure exists on either path).

**Quality:**
- [x] The coverage figure is reproducible across runs on an unchanged tree.
      → two full runs returned bit-identical `96.84 | 91.69 | 93.58`.
- [x] The denominator is pinned via globs and stated in the docs.
      → specs + harnesses excluded; 135 of 245 production files (~55%) measured; caveat in `tech-stack.md`.
- [x] Gate wall-clock does not regress materially (no double suite run).
      → single suite invocation; coverage instrumentation is the only added cost.

**Migration/Docs:**
- [x] Baseline, threshold, and denominator documented in `tech-stack.md`; CHANGELOG updated.

## 10. Risk Assessment

**LOW (was MEDIUM — resolved) — `--experimental-test-coverage` incompatibility with `--experimental-strip-types`.**
Verified compatible in review 1: the two flags coexist and produce a full coverage table. The spec suite is
`@mastra/core`-free by design, which is precisely why strip-types works for it. No c8 fallback needed; do not add
the dependency speculatively. *Contingency only:* if a future spec pulls in a strip-types-hostile module, c8 over
the `tsx` runner (mirroring the `harness` script) remains the escape hatch.

**MEDIUM — threshold set against a non-representative denominator.** The reported figure spans only loaded
modules, not the repo (§3). A threshold chosen from it gates a self-selecting subset and can read far above true
coverage, creating false confidence. Mitigation: pin the globs in Phase 1, state the denominator in the docs, and
choose the number only after it is pinned.

**LOW — flaky coverage numbers block the gate.** Mitigation: advisory first; verify reproducibility across two
runs; set the threshold with a small margin below baseline.

## 11. Rollback Plan

**Immediate (<1h):** drop the coverage step from the gate → `npm test` pass/fail behaviour restored. **Trigger:**
runner incompatibility, flaky numbers.
**Forward fix:** switch the coverage engine (native ↔ c8) rather than removing measurement.

## 12. Implementation Record

**Started:** 2026-07-18 · **Completed:** 2026-07-18 · **Status:** Ready for Review

### Summary

All three phases delivered. Coverage is measured natively (no new dependency), gated at a threshold derived from
a measured baseline, and the scorecard field is resolved honestly rather than filled with a wrong number.

### Approach

**Phase 1 — Measure.** `test:coverage` runs the existing suite with `--experimental-test-coverage`. Two
decisions shaped the number:

1. **Excluded specs and harnesses from the denominator.** The first measurement (98.29%) counted the spec files
   against themselves — `eval-scorecard.spec.ts | 100.00` inflating its own score. Excluding `**/*.spec.ts` and
   `**/*.harness.ts` yields the honest **96.84%** over production code only.
2. **Pinned and quantified the denominator.** Node measures only modules the run *loads*. Counted precisely:
   **135 of 245 production files (~55%)**. The missing 45% is `@mastra/core`-dependent code that cannot load
   under `--experimental-strip-types` at all — structurally untestable by this runner, not merely untested. The
   figure is therefore "coverage of the strip-types-loadable subset", documented as such in `tech-stack.md`.

**Phase 2 — Gate.** Threshold at **95%** lines — ~1.8pp below the 96.84% baseline. Only *lines* is gated;
branches (91.69%) and functions (93.58%) are reported but ungated, to keep the gate from turning brittle on
ordinary churn. The task called for advisory-first, but that de-risking was unnecessary here: the baseline was
measured *before* the threshold was chosen, so the gate is green on landing with known headroom. The `Test` step
was **replaced**, not supplemented — coverage runs the same suite and still fails on test failure, so a second
run would double wall-clock on every push for no added signal.

**Phase 3 — Scorecard.** Confirmed no per-artifact coverage figure is available: both call sites grade
**dogfood-repo** artifacts (`eval-grade-pr.ts` literally fetches `DOGFOOD_OWNER/DOGFOOD_REPO`). Kept `null` and
documented why at both sites. `weightObjective` renormalises over present signals, so an absent signal neither
helps nor penalises — and historical scorecard comparability is preserved (no null→non-null weight shift).

### Testing results

| Check | Result |
|---|---|
| Full suite w/ coverage | **1933 tests, 1931 pass, 0 fail, 2 skipped** — exit 0 |
| Coverage | **96.84% lines** / 91.69% branches / 93.58% functions |
| Determinism | Two full runs on an unchanged tree → bit-identical figures |
| Threshold fails below | 99% floor vs 82.30% → exit 1, `Error: 82.30% line coverage does not meet threshold of 99%.` |
| Threshold passes above | 50% floor vs same run → exit 0 |
| lcov report | 309 KB written to `coverage/lcov.info` |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 (47 warnings, 10 infos — all pre-existing) |
| `npm run sync-registry -- --check` | in sync |

### Issue found and fixed during implementation

Node's lcov reporter **does not create its destination directory** — the first run of the real script died with
`ENOENT: no such file or directory, open 'coverage/lcov.info'` (exit 7). An earlier scoped probe had passed only
because its target dir was pre-created by hand. Fixed with a `mkdir -p coverage &&` prerequisite in the script.
Caught solely by running the gate end-to-end rather than trusting the flag probe.

### Notes / deferred

- **`format:check` drift is pre-existing and out of scope.** `scripts/e2e/eval-{matrix,grade-pr}.ts` both fail
  `biome format` at `HEAD`, on lines untouched here (verified: zero format complaints reference the added
  comments). `tech-stack.md` lists `format:check` as a per-PR CI gate although it is absent from `ci.yml` and
  `pre-push` — long-standing drift, deliberately not widened or fixed here.
- **Raising the floor** as coverage improves is expected; lowering it should be treated as a regression needing
  justification.
- **Local Node is v24.13.1; CI pins 22.x.** All flags used exist on 22.x, but the first CI run is the real
  cross-version proof.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-18
**Quality Score**: 95/100 (initial review 80/100 — CONCERNS resolved in qa-fix cycle 1)
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.126.qa.1.code-coverage-measurement-gate.md](./task.126.qa.1.code-coverage-measurement-gate.md)
- **Gate File**: [task.126.gate.1.code-coverage-measurement-gate.yml](./task.126.gate.1.code-coverage-measurement-gate.yml)

### Test Coverage Summary
- **Tests Executed**: 1933 (1931 pass, 0 fail, 2 skipped)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS
  *(Performance and Maintainability were CONCERNS at initial review; both resolved in qa-fix cycle 1)*

### Key Findings

All three phases land as specified, and every documented figure was independently re-verified as accurate
(133 specs, 24 harnesses, 135/245 denominator, 96.84% baseline). The Phase 3 `coveragePct: null` re-scope was
challenged under review and **upheld** — no correctly-scoped per-artifact figure exists, and injecting syntact's
own would falsify the scorecard.

Two MEDIUM findings, both gaps in the gate's protective envelope rather than defects in what shipped — **both
resolved in qa-fix cycle 1 (2026-07-18), all bugs closed**:

- **[TASK-126-BUG-1](./task.126.bug.1.coverage-denominator-ratchet.md)** ✅ Closed — the denominator ratchets:
  deleting a spec removes its module, so coverage can *rise* while real coverage *falls*. Demonstrated at ~10
  points (72.53% → 82.30% by dropping one spec). `--test-coverage-include` cannot mitigate this (verified).
  **Resolved** by documenting the ratchet in `tech-stack.md` with the demonstrated numbers and a concrete
  reviewer instruction ("when coverage rises, check whether specs were deleted"). A mechanical guard (lcov `SF:`
  count vs baseline) is recorded as deliberate follow-up work.
- **[TASK-126-BUG-2](./task.126.bug.2.unmeasured-pre-push-coverage-overhead.md)** ✅ Closed — instrumentation
  overhead on every developer push was never measured; found to be **1.74×** (+127s on the pipeline subset).
  **Resolved** by documenting it as a deliberate trade-off, with the `--no-verify` bypass risk named and a
  revisit trigger. The CI-only alternative was considered and **explicitly rejected** (it would break the
  documented "pre-push mirrors ci.yml" invariant) — the gate stays in pre-push, the cost is now stated.

One LOW ✅ Closed: spec globs duplicated between `test` and `test:coverage` with no mechanical link — the coupling
is now documented in `tech-stack.md` (package.json is strict JSON and cannot carry an inline comment).

## Definition of Done — PASSED ✅

**Status:** ACCEPTED · **Accepted:** 2026-07-18 · **PR:** [#470](https://github.com/Gamaroff/syntact/pull/470)

### QA Summary

**QA Report:** `task.126.qa.1.code-coverage-measurement-gate.md` · **Gate:** `task.126.gate.1.code-coverage-measurement-gate.yml`
**Gate Status:** ✅ PASS · **Quality Score:** 95/100 · **QA Cycles:** 1

| DoD Category | Result |
|---|---|
| Success Criteria (7/7) | ✅ PASS |
| PR Review | ✅ OPEN, no blocking review |
| Security | ✅ PASS |
| Compliance | ✅ PASS (repo governance; GDPR/WCAG/PCI N/A) |
| Documentation | ✅ PASS (after finalise-time corrections — see below) |

### Verified

- ✅ **Success criteria** — all 7 independently verified against the repo, not taken from the doc's own claims: the script at `package.json:27` carries both exclude globs and `--test-coverage-lines=95`; a full grep of `.github/` and `.githooks/` confirms **no executable plain `npm test` remains**; both `scripts/e2e/` call sites carry rationale comments adjacent to `coveragePct: null`.
- ✅ **Tests** — 1,933 tests, 1,931 pass, 0 fail, 2 skipped. Coverage 96.84% lines / 91.69% branches / 93.58% functions.
- ✅ **Gate proven** — threshold enforcement verified bidirectionally; determinism confirmed by two full runs returning bit-identical figures; the live `pre-push` hook passed on both pushes.
- ✅ **Security** — `package.json` dependency blocks byte-identical (no c8/nyc added); no secrets; CI change is scoped to one step's `run` command with no new permissions, actions, or egress; `coverage/lcov.info` gitignored and uploaded nowhere; no gate weakened in `pre-push`.
- ✅ **Compliance** — GDPR/accessibility/PCI genuinely N/A (no personal data, no UI, no payment data); no new licence obligations; repo governance passes (naming, frontmatter, registry sync, artifact conventions).
- ✅ **Docs** — zero numeric contradictions across task doc, plan, QA report, bug reports, implementation report, CHANGELOG, and `tech-stack.md`; all cross-references resolve.

### Two things acceptance explicitly includes — read before merging

1. **Phase 3 narrowed a stated deliverable.** Original SC3 was *"the scorecard receives a non-null `coveragePct`"*. It was rewritten because both call sites grade **dogfood-repo** artifacts, so syntact's own coverage number would score the wrong subject. This was challenged during QA and **upheld**. Acceptance covers the re-scoped criterion, not the original.
2. **A deliberate follow-up remains open.** There is **no mechanical guard** against the coverage denominator ratchet — deleting a spec can still raise the reported number (demonstrated: 72.53% → 82.30%). It is documented in `tech-stack.md` with a reviewer instruction, and recorded in the gate's `recommendations.future`. A guard (lcov `SF:` count vs baseline) is future work.

### Gaps found and closed during finalise

The DoD check caught that changing the gate command had made **`README.md` and `AGENTS.md` state something factually false** about what CI runs, and left `CONTRIBUTING.md` and the PR template naming a gate sequence that no longer matched CI. All four were corrected (and their stale spec/harness counts de-staled) rather than deferred — the same reasoning that put `tech-stack.md` in scope from the start. Two bookkeeping gaps (Files Summary undercount, missing qa-fix Change Log entry) were also closed.

**Detailed Verification Log:** [`task.126.dod.1.code-coverage-measurement-gate.md`](./task.126.dod.1.code-coverage-measurement-gate.md)

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:19 | Initial GitHub issue created (#457) |
| 2026-07-18 08:58 | Review 1 applied: corrected `scripts/e2e/` paths, re-scoped Phase 3 off the mistaken "unwired field" premise, pinned the coverage denominator, replaced (not duplicated) the gate `Test` step, resolved the flag-compatibility risk empirically; status → In Progress |
| 2026-07-18 11:20 | All 3 phases implemented. Baseline 96.84% lines over a pinned 135/245-file denominator; 95% threshold gated in `ci.yml` + `pre-push` (enforcement proven bidirectionally); `coveragePct` kept `null` with rationale comments. Fixed an lcov ENOENT (reporter doesn't mkdir its dest). Status → Ready for Review |
| 2026-07-18 11:44 | QA cycle 1 (gate CONCERNS, 80/100) → **qa-fix cycle 1**: documented the coverage denominator ratchet (deleting a spec can raise the reported number — demonstrated 72.53%→82.30%) and the measured 1.74× pre-push instrumentation cost, plus the `test`/`test:coverage` glob coupling. Both MEDIUM bugs closed; gate → PASS (95/100) |
| 2026-07-18 12:05 | **Finalise DoD check** found the gate change had made `README.md` and `AGENTS.md` state something false about what CI runs, and left `CONTRIBUTING.md` + the PR template naming a stale gate. Corrected all four (plus de-staled their spec/harness counts). Status → accepted |
<!-- github-sync-changelog-end -->
