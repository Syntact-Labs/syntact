---
id: task.111
title: "Shared step-boundary helper: map empty- AND transport-output exhaustion to a graceful infra-error terminal at every pre-qa-loop model-calling step (+ optional tier fallback-failover)"
type: task
description: "Follow-up to task.110 (review-story empty-object crash) and task.96 (transport-error resilience). Both fixed ONE step each: task.96 wired the graceful infra-error terminal at the qa-loop-body execute boundary; task.110 wires it at review-story. But EVERY other pre-qa-loop step that calls generateStructuredResilient — finalise-step, create-pr-step, commit-step, resume-detector-gate-step, develop-loop-body-step — has NO catch boundary, so an exhausted structured-output miss (empty per task.110) OR an exhausted transport blackout (transport per task.96, once withTransportRetry's bounded window is spent) still propagates uncaught → status=failed, terminalReason=null. This task extracts the inline qa-loop-body/review-story catch-and-set pattern into a single shared step-boundary helper (classify empty-exhaustion + transport-exhaustion → setState terminalReason='infra-error' → return a valid step output) and wires it at all remaining seams, so the whole class of provider-blip crashes degrades to the inconclusive third class rather than terminalReason=null. Also evaluates SC4 from task.110 (descoped there): escalate repeated 200-with-empty objects to the tier's committed google fallback before degrading to infra-error, since the router won't fail over on a 200."
tags: [pipeline, resilience, structured-output, transport-error, terminal-reason, infra-error, refactor, follow-up]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-12
updated: 2026-07-12
completed_date: 2026-07-12
pr_number: 418
estimated_effort_hours: 11
risk_level: medium
github_issue: 415
epic: null
assignee: unassigned
---

# Task 111 — Shared step-boundary helper for graceful `infra-error` terminals at every model-calling step

**Status:** Accepted — 2026-07-12 (QA gate PASS 100/100; all DoD criteria verified)
**Review:** ✅ All review recommendations from `task.111.review.1.step-boundary-helper-scope.md` implemented 2026-07-12
**GitHub Issue:** [#415](https://github.com/Gamaroff/syntact/issues/415)
**Source:** review of [task.110](../task.110.review-agent-empty-object-resilience/task.110.review-agent-empty-object-resilience.md) (§ "Out of Scope") — Q1 decision scoped task.110 to review-story only and deferred the rest here.
**Siblings:** [task.96](../task.96.pipeline-transport-error-resilience/task.96.pipeline-transport-error-resilience.md) (transport-error, qa-loop-body), [task.110](../task.110.review-agent-empty-object-resilience/task.110.review-agent-empty-object-resilience.md) (empty-object, review-story).

## Overview

task.96 and task.110 each closed the `terminalReason=null` crash at **one** pipeline step — the qa-loop-body
execute boundary and the review-story step, respectively — by catching a classified exhaustion, writing
`terminalReason='infra-error'` (the inconclusive third class, out of `NON_ACCEPT_TERMINAL_REASONS`), and
returning a valid step output instead of letting a fatal throw propagate.

Every **other** step that calls `generateStructuredResilient` still lacks that boundary. Grep-verified — zero
`isTransportError` / `terminalReason:'infra-error'` boundaries in any of:

| Step file | Model-calling seam | Exposure |
|---|---|---|
| `src/mastra/pipeline/steps/finalise-step.ts` (~L182) | finalise judge/DoD | empty **and** transport exhaustion → `terminalReason=null` |
| `src/mastra/pipeline/steps/create-pr-step.ts` (~L123) | PR-description agent | same |
| `src/mastra/pipeline/steps/commit-step.ts` (~L98) | commit-message agent | same |
| `src/mastra/pipeline/steps/resume-detector-gate-step.ts` (~L198) | resume detector | same |
| `src/mastra/pipeline/loops/develop-loop-body-step.ts` (~L262/388/418) | surface-map / develop / … | same |

The two prior fixes duplicated the same inline `catch (err) { if (!isTransportError(err)) throw err; …
setState({terminalReason:'infra-error'}) … return valid output }` shape. A third and fourth copy would be
copy-paste; extract it once.

## Motivation

- **Close the whole class, not one instance at a time.** A provider blip at finalise/create-pr/commit/etc.
  today still ends `terminalReason=null` — mis-reported as `status=failed` with no graceful terminal, exactly
  the symptom task.96/task.110 fixed elsewhere.
- **De-duplicate.** The catch-and-set pattern now exists inline in two places (qa-loop-body L1793–1828,
  review-story per task.110). A shared helper is the correct abstraction and prevents drift.

## Key seams

- **New helper** (co-located with the classifiers, e.g. `src/mastra/pipeline/agents/require-agent-object.ts`
  or a small `step-infra-boundary.ts`): wrap a step's model call so that a classified **empty-exhaustion**
  (task.110's `isEmptyStructuredOutputExhaustion` / `EmptyStructuredOutputError`) OR a
  classified **transport-exhaustion** (`isTransportError`) is caught, mapped to a caller-supplied
  `setState({ …, terminalReason: 'infra-error' })` + a valid halted step output, while ANY other throw
  rethrows unchanged. Must NOT import `@mastra/core` if placed alongside the strip-types-safe classifiers.
- **Refactor the two existing inline boundaries** (qa-loop-body, review-story) onto the shared helper — same
  behaviour, one implementation. Behaviour-preserving; guard with the existing specs/harnesses.
- **Wire the five remaining steps** onto the helper.
- **Reuse (do not reinvent):** `INFRA_ERROR_TERMINAL_REASON` + `classifyRunOutcome` (`run-outcome.ts`),
  `isTransportError`, and task.110's empty-exhaustion classifier.

## Carried-over cleanups from the task.110 QA review (advisory → folded here)

task.110's adversarial diff review (gate PASS, 0 correctness bugs) surfaced three advisory cleanups in the
exact code this task refactors. They are non-blocking for task.110 but are the natural home for this task,
which already touches `generateStructured`'s backoff and the two inline boundaries:

1. **Extract a shared `computeBackoff(base, cap, jitter, random, attempt)` helper.** `generateStructured`'s
   task.110 empty-retry backoff (`Math.min(cap, base*2**(attempt-1))` + jitter) is byte-identical to
   `withTransportRetry`'s backoff formula (`require-agent-object.ts`). Dedupe into one helper used by both —
   this fits SC1's "single implementation" theme.
2. **Tighten the `emptyRetryBaseMs` JSDoc (or drive off a dedicated empty-retry counter).** The empty-retry
   backoff exponent tracks the overall `attempt` index, so in a MIXED schema-invalid+empty run the first
   *empty* retry may not start at `base` (pure-empty runs — the actual target — are unaffected). Either
   correct the JSDoc to say the exponent tracks the overall attempt index, or use a dedicated empty-retry
   counter so the doc's "first empty retry starts at base" promise holds in mixed runs too.
3. **`review-story-step.harness.ts` real-timer sleep (~1.5s).** Scenario A drives the production call site,
   which injects no clock, so the harness sleeps the real empty-retry backoff. When the SC2 refactor threads
   the step call through the shared boundary helper, expose an injectable clock (or a test seam) so the
   harness runs instantly; otherwise leave the documented slow-path harness as-is.

## Success Criteria

- **SC1 — Shared helper.** A single step-boundary helper maps both empty- and transport-exhaustion to a
  graceful `infra-error` terminal + valid step output; every other throw rethrows unchanged. Unit-tested
  for all three branches (empty → infra-error, transport → infra-error, substantive/schema-invalid → rethrow).
- **SC2 — Existing boundaries refactored (with an INTENTIONAL widening).** qa-loop-body and review-story use
  the shared helper. Note this is **not** behaviour-preserving: the two boundaries are asymmetric today —
  `qa-loop-body-step.ts` catches **transport only** (`isTransportError`, rethrows empty), `review-story-step.ts`
  catches **empty only** (`isEmptyStructuredOutputExhaustion`, rethrows transport). Wiring both onto the
  both-catching SC1 helper **deliberately widens** each to catch both classes, unifying behaviour across every
  seam (the whole point — "close the whole class, not one instance"). Because existing specs exercise only the
  currently-caught class, they cannot detect the new catch paths — so add a **NEW test at each refactored seam
  for its previously-uncaught class**: qa-loop-body under empty-exhaustion → `infra-error`, and review-story
  under transport-exhaustion → `infra-error`. All existing specs/harnesses must also stay green.
- **SC3 — Remaining seams wired.** finalise, create-pr, commit, resume-detector, develop-loop each degrade to
  `infra-error` (not `terminalReason=null`) on an exhausted empty/transport miss. Harness-proven at ≥1
  representative seam per pipeline (story + task).
- **SC4 — Tier fallback-failover (evaluate + decide).** Decide whether to escalate repeated 200-with-empty
  objects to the tier's committed google fallback BEFORE degrading to `infra-error` (the router won't fail
  over on a 200). Implement if cheap and it measurably cuts the inconclusive-run rate; otherwise document why
  not. This is the SC4 descoped from task.110.
- **SC5 — No regression.** Happy path, fence-recovery, substantive non-acceptance, and genuine
  schema-invalid fast-fail all unchanged. `npm test`, `npm run typecheck`, `biome check` clean.
- **SC6 — Fold task.110 review cleanups.** (a) Extract a shared `computeBackoff(...)` helper used by both
  `generateStructured`'s empty-retry backoff and `withTransportRetry`; (b) fix the `emptyRetryBaseMs` JSDoc /
  mixed-run counter nuance; (c) give `review-story-step.harness.ts` an injectable clock (or keep the
  documented slow path). See "Carried-over cleanups" above. Purely quality — no behaviour change on the
  pure-empty target path; unit tests for `computeBackoff` and the existing suites stay green.

## Testing Strategy

- **Unit (SC1):** drive the helper with a stub step fn that throws (a) an empty-exhaustion, (b) a
  transport-exhaustion, (c) a schema-invalid/substantive error — assert (a)+(b) call `setState` with
  `terminalReason='infra-error'` and return the halted output, (c) rethrows.
- **Unit (SC2):** the refactored qa-loop-body / review-story boundaries preserve their pre-refactor outputs
  for their currently-caught class (reuse existing specs). PLUS two NEW cases covering the intentional
  widening: qa-loop-body driven with an **empty-exhaustion** → `infra-error` (previously rethrown), and
  review-story driven with a **transport-exhaustion** → `infra-error` (previously rethrown).
- **Harness (SC3):** inject empty/transport exhaustion at a finalise (or create-pr) seam on both pipelines;
  assert `classifyRunOutcome` → inconclusive, `terminalReason='infra-error'`, clone preserved.
- **SC4:** if implemented, a stub tier whose primary returns empty N times and whose fallback returns a valid
  object → the run completes accepted via the fallback (no infra-error); if descoped, a note + rationale.

## Rollback Plan

- **Trigger:** the shared boundary masks a genuine persistent empty/transport failure across a whole step as
  a transient blip, hiding a real defect (same hazard as task.96/task.110, now broader).
- **Revert:** drop the shared helper wiring at the five new seams; restore qa-loop-body/review-story to their
  inline boundaries (kept in git history). task.96/task.110 enums + specs untouched.
- **Verification after revert:** `run-outcome.spec.ts`, `require-agent-object.spec.ts`, and the two existing
  boundary harnesses green.

## Progress Tracking

- [x] SC1 — shared step-boundary helper (empty + transport → infra-error; else rethrow), unit-tested
- [x] SC2 — qa-loop-body + review-story refactored onto the helper (existing specs green) + two NEW tests for the intentional widening (qa-loop-body↔empty, review-story↔transport → infra-error)
- [x] SC3 — finalise / create-pr / commit / resume-detector / develop-loop wired; harness-proven both pipelines
- [x] SC4 — tier fallback-failover **documented as descoped** (with rationale — see Implementation Record)
- [x] SC5 — no happy-path/fence/substantive-non-accept/schema-invalid regression; gates green (`npm test` 1732/1732, `npm run typecheck` clean, `biome check` clean)
- [x] SC6 — fold task.110 review cleanups: shared `computeBackoff` helper + `emptyRetryBaseMs` JSDoc fix + harness slow-path documented

## Implementation Record

**Completed:** 2026-07-12 · **Status:** Ready for Review

### Approach

- **SC1 — shared helper.** Added `withStepInfraBoundary<T>(body, onInfraError)` to `agents/require-agent-object.ts` (kept `@mastra/core`-free so it loads under `--experimental-strip-types`): runs `body()`; on throw, `isTransportError` → `onInfraError(err,'transport')`, `isEmptyStructuredOutputExhaustion` → `onInfraError(err,'empty')`, else rethrow. Each seam supplies its own `onInfraError` that writes `terminalReason='infra-error'` and returns that step's valid halted output. Unit-tested all three branches (empty→degrade, transport→degrade, schema-invalid/substantive→rethrow) in `require-agent-object.spec.ts`.
- **SC2 — widened refactor.** Both inline boundaries now route through the shared helper: `qa-loop-body-step.ts` (was transport-only) and `review-story-step.ts` (was empty-only) both catch BOTH classes now — the intended widening ("close the whole class"). Existing harnesses stay green; added the two required NEW widening tests: `qa-loop-body / H2` (empty→infra-error, previously rethrown) and `review-story / C` (transport→infra-error, previously rethrown).
- **SC3 — five seams wired.** `finalise-step.ts`, `create-pr-step.ts`, `commit-step.ts`, `resume-detector-gate-step.ts`, and `develop-loop-body-step.ts` (all 3 model seams: surface-map / develop / test-triage) each wrap their `generateStructuredResilient` call in the helper and degrade to `infra-error` + a valid halted output. `resume-detector-gate` uses `bail()` (it sits before Stage 1) so its degrade bails; the rest plain-return. New `finalise-step.harness.ts` proves the degrade on BOTH pipelines (empty→story, transport→task) with `classifyRunOutcome` → inconclusive.
- **SC6 — cleanups.** Extracted `computeBackoff(baseMs, capMs, jitter, random, attempt)` used by BOTH `generateStructured`'s empty-retry backoff and `withTransportRetry` (was byte-duplicated) — unit-tested. Corrected the `emptyRetryBaseMs` JSDoc to state the exponent tracks the overall `attempt` index (not a dedicated empty counter) — cheaper than a new counter and the pure-empty target path is unaffected either way. The `review-story-step.harness` slow real-timer path is left documented as-is (the production call site injects no clock; threading one purely for tests would change the production step signature).

### SC4 decision — DESCOPED (tier fallback-failover), with rationale

**Decision: do not implement; degrade-to-inconclusive (SC1–SC3) is the shipped behaviour.**

- **Not cheap.** The tier fallback is a `ModelWithRetries[]` chain baked into each Agent at construction (`agents/model-config.ts`); Mastra's router only fails over to the `google/*` entry on transport-level retry-exhaustion, never on a 200-with-empty-object. Forcing the Google fallback on an empty-200 would need either per-call model-override plumbing into all ~20 agents or a parallel Google-bound agent set — neither is a small change.
- **Benefit unproven / likely nil.** The empty-structured-output failure is frequently prompt/schema-shaped, not purely provider-transient: task.110's own classifier JSDoc notes the **Gemini (Google) agents under `jsonPromptInjection: true` share the same empty-object failure mode**. Failing over from a DeepSeek-empty to Google is therefore not expected to measurably cut the inconclusive-run rate — the fallback provider has the same failure surface.
- **Residual risk is already bounded.** An empty-exhaustion is the narrow tail after `generateStructured`'s in-loop retries; it now degrades gracefully to a re-runnable `infra-error` inconclusive terminal rather than a `terminalReason=null` crash. Adding a forced Google call per empty-exhaustion would add latency, cost, and a new failure surface for no proven gain.

This is the SC4 "implement if cheap, else document why not" branch (review Q3 bounded decision-gate). If future eval data shows Google materially succeeds where DeepSeek returns empty on the same input, revisit via a dedicated follow-up.

## Files Summary

**Modified**
- `src/mastra/pipeline/agents/require-agent-object.ts` — new `withStepInfraBoundary` + `computeBackoff`; both retry layers use `computeBackoff`; `emptyRetryBaseMs` JSDoc corrected.
- `src/mastra/pipeline/agents/require-agent-object.spec.ts` — unit tests for `computeBackoff` (4) + `withStepInfraBoundary` (4).
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — inline transport-only boundary refactored onto the widened shared helper.
- `src/mastra/pipeline/steps/review-story-step.ts` — inline empty-only boundary refactored onto the widened shared helper.
- `src/mastra/pipeline/steps/finalise-step.ts` — model seam wrapped (SC3).
- `src/mastra/pipeline/steps/create-pr-step.ts` — PR-body seam wrapped (SC3).
- `src/mastra/pipeline/steps/commit-step.ts` — commit-message seam wrapped (SC3).
- `src/mastra/pipeline/steps/resume-detector-gate-step.ts` — resume-detector seam wrapped (SC3; bail-based degrade).
- `src/mastra/pipeline/loops/develop-loop-body-step.ts` — all 3 model seams (surface-map/develop/test-triage) wrapped (SC3).
- `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` — new widening test (H2: empty→infra-error).
- `src/mastra/pipeline/steps/review-story-step.harness.ts` — new widening test (C: transport→infra-error).

**Added**
- `src/mastra/pipeline/steps/finalise-step.harness.ts` — SC3 proof (empty→story, transport→task → infra-error, `classifyRunOutcome` inconclusive).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-12
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.111.qa.1.step-boundary-helper.md](./task.111.qa.1.step-boundary-helper.md)
- **Gate File**: [task.111.gate.1.step-boundary-helper.yml](./task.111.gate.1.step-boundary-helper.yml)

### Test Coverage Summary
- **Tests Executed**: 1732 (all pass) + 27 boundary/finalise harness tests
- **Phases Verified**: 6/6 (SC1–SC6)
- **Critical Issues**: 0
- **Code Review (Step 3b)**: 0 findings (blocking mode)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Adversarial diff code review returned zero findings; the change closes the `terminalReason=null` crash class at 7 seams while preserving all other behaviour.

## Definition of Done — PASSED ✅

**Status:** ACCEPTED

**QA Report**: `task.111.qa.1.step-boundary-helper.md` · **Gate**: `task.111.gate.1.step-boundary-helper.yml` (PASS, 100/100)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 6/6 (SC1–SC3, SC5, SC6 implemented; SC4 documented descope)
- ✅ **Tests:** `npm test` 1732/1732 + 27 boundary/finalise harness tests; typecheck + biome clean
- ✅ **PR Review:** PR #418 → develop; blocking diff code review 0 findings
- ✅ **Documentation:** Implementation Record + Files Summary + implementation report (CHANGELOG N/A — internal refactor)
- ✅ **Security Review:** PASS — no credential/secret/auth surface touched
- ⚠️ **Compliance:** N/A — internal pipeline-resilience refactor
- ✅ **NFR:** Security PASS · Performance PASS · Reliability PASS · Maintainability PASS

**Detailed Verification Log:** See `task.111.dod.1.step-boundary-helper.md`.

**Task marked as ACCEPTED on:** 2026-07-12
