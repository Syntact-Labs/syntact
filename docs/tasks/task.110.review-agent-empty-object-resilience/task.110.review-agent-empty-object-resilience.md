---
id: task.110
title: "generateStructured resilience to a transient EMPTY structured output — don't kill a live run (terminalReason=null) when a model returns 200-with-no-object N times in a row"
type: task
description: "Cross-family eval batch 2026-07-12 (docs/testing/eval-matrix-2026-07-12-crossfamily.md): two cells crashed at step.review-story with `reviewAgent (after 3 attempt(s)): agent returned no structured output (result.object was undefined)`. review-story runs the FIXED deepseek-v4-pro review tier upstream of develop, so this was not a code-model signal — it was a transient DeepSeek empty-structured-output flake during a provider-unstable window (the matrix grader ate an EPIPE in the same window). The whole ~3-40 min run died with terminalReason=null. This is a DISTINCT failure mode from task.96 (which classified/retried TRANSPORT errors): a 200-with-empty-object is neither a transport error (so task.96's isTransportError/withTransportRetry never engages) nor a provider error (so the model tier's maxRetries never fails over to the committed google fallback). generateStructured retries `attempts` times but with NO backoff between empty retries, so a short blip is likely to span all 3 rapid attempts. Fix: add bounded backoff between empty-object retries; on exhaustion of repeated EMPTY (not schema-invalid) objects, degrade gracefully — reuse task.96's infra-error inconclusive terminal state and/or fail over to the tier's committed fallback — rather than a fatal throw that ends the run terminalReason=null."
tags: [pipeline, resilience, structured-output, review-story, qa-loop, dogfood-regression, terminal-reason, eval-harness]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-12
updated: 2026-07-12
completed_date: 2026-07-12
pr_number: 416
estimated_effort_hours: 5
risk_level: medium
github_issue: 414
epic: null
assignee: unassigned
---

# Task 110 — `generateStructured` resilience to a transient empty structured output

**Status:** Accepted
**Review:** ✅ All review recommendations from `task.110.review.1.empty-object-resilience.md` implemented 2026-07-12
**Source:** cross-family eval batch `docs/testing/eval-matrix-2026-07-12-crossfamily.md` (§ "Reliability finding").
**Sibling of:** [task.96](../task.96.pipeline-transport-error-resilience/task.96.pipeline-transport-error-resilience.md) — reuses its `infra-error` inconclusive-terminal machinery for a **different failure mode**.
**Trigger runs:** `dogfood-story1` runIds `9866d1e9-…` (code=glm-5.2) and `6f70658d-…` (code=kimi-k2.7-code), 2026-07-12 — both crashed identically at `step.review-story`.

## Overview

A cross-family eval matrix run surfaced this: two cells crashed at **`step.review-story`** with

```
Error executing step workflow.develop-story-workflow.step.review-story:
  review-story/reviewAgent (after 3 attempt(s)): agent returned no structured output
  (result.object was undefined) — the model produced no schema-valid object
[pipeline] finished — status=failed
✓ dogfood-story1: accepted=false terminalReason=null … (190266ms / 85365ms)
```

`review-story` runs the **fixed `deepseek-v4-pro` review tier** and executes **before** `develop`, so the code
model had done no work (`qaCycleCount=0`, `tokenUsage=null`, no PR). The crash was therefore **not** a
code-model quality signal — it was a transient DeepSeek **empty-structured-output** flake during a
provider-unstable window (the matrix's grader independently ate an `EPIPE` at the same time and rode it out
via `withTransportRetry`). Re-running the two cells produced clean acceptances. But a one-cell provider blip
should not kill a whole run.

The network flake itself is environmental. This task fixes the framework's **handling** of it — a real,
provable gap — mirroring task.96's approach for the transport-error case.

## Why task.96 does not already cover this — a distinct failure mode

| | task.96 (transport error) | **task.110 (empty object)** |
|---|---|---|
| Symptom | `AI_APICallError: … ETIMEDOUT / EPIPE` thrown from the call | call **succeeds** (HTTP 200) but `result.object == null` and no recoverable fenced JSON |
| Classified by `isTransportError`? | ✅ yes → `withTransportRetry` engages | ❌ no — it is not a thrown transport error |
| Tier `maxRetries` failover to google fallback? | ✅ on the thrown error | ❌ a 200-with-empty is not an error the router fails over on |
| `generateStructured` behaviour | n/a (throws before object check) | retries `attempts` times **with no backoff**, then a fatal `requireAgentObject` throw |
| Terminal state today | `infra-error` (task.96) | **`terminalReason=null`** — the fatal throw propagates to the top of the workflow uncaught |

So the empty-object path slips between both existing safety nets: not a transport error, not a router-visible
provider error, and — because the 3 retries fire back-to-back with no delay — very likely to span the whole
short blip.

## Key seams

Two seams change — the classifier (SC1/SC2) and the calling-step boundary (SC3). The single-seam framing
was wrong: fixing `generateStructured` alone makes the exhausted-empty condition *classifiable* but does
NOT set a terminal — the throw still propagates uncaught from the step.

1. **`src/mastra/pipeline/agents/require-agent-object.ts`** — `generateStructured`'s retry loop
   (~L258–301). The `result?.object != null` check, the fence/prose fallback (`extractJsonObject`), the
   `attempt < attempts` warn (currently **no `sleep`/backoff**), and the terminal
   `requireAgentObject(result ?? {})` throw. `lastValidationErr` distinguishes **schema-invalid** (a real
   bad shape — keep failing fast) from **empty** (`result.object == null` with no error — the transient-flake
   signature this task targets). **SC1** adds injected-clock backoff on the *empty* branch only. **SC2** must
   replace the anonymous `requireAgentObject` throw on exhausted-empty with a **classified** error
   (predicate/subclass, e.g. `isEmptyStructuredOutputExhaustion` / `EmptyStructuredOutputError`) — today that
   throw is a plain `Error` matched by **neither** `isStructuredOutputValidationError` (message is
   `"…no structured output (result.object was undefined)…"`, which the `/structured[- ]output (validation|schema)/`
   regex does NOT match) **nor** `isTransportError`, so no existing catch can single it out.

2. **`src/mastra/pipeline/steps/review-story-step.ts`** — the `generateStructuredResilient` call (~L128,
   `${stageId}/reviewAgent`) has **no `try/catch`**, so an exhausted throw propagates uncaught →
   `status=failed, terminalReason=null` (the exact crash). **SC3** must add a catch boundary here that maps
   the SC2-classified empty-exhaustion to `terminalReason='infra-error'`. Model this on the existing
   `out.halt.shouldHalt` branch in the same step (L152: `setState({…, terminalReason:'halt'})` then
   `return { ok:false, blockingIssues }`) — the identical shape works for `infra-error`.
   Scope is **review-story only** (both trigger runs crashed there) — see Out of Scope for the other latent
   seams.

- **task.96 machinery to reuse (enum + classifier, NOT the boundary):** `INFRA_ERROR_TERMINAL_REASON` +
  `classifyRunOutcome` (`run-outcome.ts`) already treat `infra-error` as the inconclusive third class
  (out of `NON_ACCEPT_TERMINAL_REASONS`), and `withTransportRetry` / `isTransportError` are reusable. **But
  the terminal-SET boundary itself is NOT reusable as-is** — it is implemented inline **only** in
  `qa-loop-body-step.ts` (the execute-boundary `catch (err) { if (!isTransportError(err)) throw err; …
  setState({terminalReason:'infra-error'}) }`, ~L1793–1828), which `review-story-step` does not share.
  "Reuse the enum + classifier; replicate the catch-and-set pattern at review-story" — do not assume a
  shared helper exists.

## Success Criteria

- **SC1 — Backoff between empty retries.** `generateStructured` waits a bounded, capped backoff between
  attempts when the miss is **empty** (not schema-invalid), so a short provider blip is unlikely to span all
  `attempts`. Injected clock; unit-tested (retries-then-succeeds within the window).
- **SC2 — Distinguish empty from schema-invalid on exhaustion.** On exhausted **empty** objects the failure
  is raised as a **classified inconclusive/infra condition**, not an anonymous fatal throw; a genuinely
  **schema-invalid** exhaustion keeps failing fast as today (do not mask a real bad-shape bug).
- **SC3 — Graceful terminal, not `terminalReason=null`.** An unrecoverable empty-object exhaustion at the
  **review-story step** degrades to the `infra-error` inconclusive terminal — the run is NOT recorded as a
  substantive `accepted=false` and does NOT trip the `[high]` structural-regression detector as a quality
  miss. Concretely: **reuse** task.96's `INFRA_ERROR_TERMINAL_REASON` enum + `classifyRunOutcome` (already
  treat it as inconclusive), but **add a new catch boundary** in `review-story-step.ts` (the qa-loop-body
  execute-boundary catch is NOT shared — see Key seams). The boundary catches ONLY the SC2-classified
  empty-exhaustion; any other throw rethrows unchanged. Scope: review-story only.
- **SC4 — Fallback failover — DESCOPED to a follow-up task.** Escalating repeated empty objects to the tier's
  committed fallback (e.g. google) before giving up is deliberately **out of scope** here: SC1–SC3 provably
  close the `terminalReason=null` crash, and failover couples this change to tier-router internals. File a
  separate follow-up task if the inconclusive-run rate proves too high after SC1–SC3 land. See Out of Scope.
- **SC5 — No regression to the happy path or the fence-recovery path.** DeepSeek prose+```json fence recovery
  (`extractJsonObject`) still works; a first-attempt valid object still returns with no added latency.
- **SC6 — Gates green.** `npm test`, `npm run typecheck`, `biome check` clean.

## Out of Scope (explicit follow-ups)

- **The other pre-qa-loop model-calling steps.** `review-story-step` is fixed here, but the identical
  uncaught-throw exposure exists at **every** step that calls `generateStructuredResilient` outside the
  qa-loop and lacks the execute-boundary catch: `finalise-step`, `create-pr-step`, `commit-step`,
  `resume-detector-gate-step`, and `develop-loop-body-step`. (An exhausted **transport** error at those seams
  is the same latent gap for task.96.) A shared step-boundary helper that maps both empty- and
  transport-exhaustion to `infra-error` is the right eventual abstraction — tracked as
  **[task.111](../task.111.structured-output-step-boundary-helper/task.111.structured-output-step-boundary-helper.md)**
  (GitHub #415). This task intentionally does the review-story seam inline first.
- **SC4 fallback failover** (see Success Criteria) — deferred to task.111 (#415).

## Testing Strategy

- **Unit (SC1/SC2/SC5):** drive `generateStructured` with a stub `generate()` that returns empty objects for
  the first N attempts then a valid one — assert backoff elapsed (injected clock) and the object returns;
  a stub that returns schema-invalid every attempt still throws the fast "validation failed" error; a stub
  that returns fenced JSON still recovers.
- **Unit (SC3):** exhausted-empty raises the classified inconclusive condition;
  `classifyRunOutcome('failed', 'infra-error')` → inconclusive (reuse task.96's spec).
- **Harness (SC3):** inject empty-object exhaustion into the **review-story step** seam (the crash site) and
  assert the step's new catch boundary sets `terminalReason='infra-error'` and returns a valid halted output,
  so the run ends `infra-error` (inconclusive), not `terminalReason=null`, and no substantive findings stub
  is drafted. Assert a non-empty **schema-invalid** exhaustion at the same seam still fails fast (SC2 — the
  boundary must not swallow it).

## Rollback Plan

- **Trigger to roll back:** the backoff/inconclusive path masks a genuine persistent empty-object bug (a real
  prompt/schema mismatch) as a transient flake, hiding a defect.
- **Revert steps:** remove the backoff + inconclusive classification from `generateStructured`; restore the
  immediate fatal throw. task.96's `infra-error` enum + specs are untouched.
- **Verification after revert:** `require-agent-object.spec.ts` + `run-outcome.spec.ts` green.

## Progress Tracking

- [x] SC1 — bounded backoff between empty retries (injected clock)
- [x] SC2 — empty vs schema-invalid distinguished on exhaustion
- [x] SC3 — graceful `infra-error` terminal via a NEW catch boundary in `review-story-step.ts` (reuse task.96 enum+classifier), not `terminalReason=null`
- [x] SC4 — fallback-failover decision: **DESCOPED to a follow-up task** (see Out of Scope)
- [x] SC5 — happy-path + fence-recovery non-regression
- [x] SC6 — gates green (test / typecheck / biome)

## Implementation Record

**Completed:** 2026-07-12 · **Status:** Ready for Review

### Implementation Summary

Closed the `terminalReason=null` crash from the 2026-07-12 cross-family eval by making a transient EMPTY
structured-output flake survivable end-to-end. Two seams changed (classifier + calling-step boundary), as
the review predicted:

1. **`generateStructured` (SC1/SC2)** — `src/mastra/pipeline/agents/require-agent-object.ts`
   - **SC1**: added bounded exponential backoff (base 500ms, cap 8000ms, ±0.25 jitter, injected
     `sleep`/`random`) between retries **on the EMPTY branch only**, mirroring `withTransportRetry`'s
     formula. A per-attempt `schemaInvalidThisAttempt` flag ensures a schema-invalid *shape* miss still
     retries immediately (no delay) — fail-fast preserved. Empty-retry clock is deliberately SEPARATE
     from the transport-retry clock (they are distinct layers).
   - **SC2**: replaced the anonymous `requireAgentObject(result ?? {})` exhaustion throw with a classified
     `EmptyStructuredOutputError` + `isEmptyStructuredOutputExhaustion(err)` predicate. The message is
     byte-identical to the old throw (existing "…no structured output…" assertions unaffected) and is
     matched by **neither** `isStructuredOutputValidationError` nor `isTransportError`, so a step boundary
     can single it out. A schema-invalid exhaustion keeps throwing the ordinary fast-fail validation error.

2. **review-story boundary (SC3)** — `src/mastra/pipeline/steps/review-story-step.ts`
   - Wrapped the `generateStructuredResilient` reviewAgent call in a `try/catch`. On
     `isEmptyStructuredOutputExhaustion(err)` it `setState`s `terminalReason='infra-error'`
     (reusing `INFRA_ERROR_TERMINAL_REASON` from `run-outcome.ts`; enum already in
     `state/pipeline-state.ts`) and returns `{ ok:false, blockingIssues:[…] }` — modeled on the existing
     `out.halt.shouldHalt` branch and the qa-loop-body execute-boundary catch (task.96; replicated inline,
     not shared — the other pre-qa-loop seams are deferred to task.111). Any other error rethrows unchanged.

**SC4** (fallback failover) descoped per review — tracked in task.111 (#415). **SC5** non-regression: the
DeepSeek fence-recovery path and the first-attempt-valid happy path (no added latency) are both covered by
tests and unchanged.

### Testing Results

- **Unit** (`require-agent-object.spec.ts`, +9 tests, existing empty-retry tests migrated to injected
  clocks): SC1 backoff schedule (exponential + capped, empty branch only; schema-invalid retries with no
  backoff), SC2 classified `EmptyStructuredOutputError` (instance + predicate + NOT
  validation/transport; null-vs-undefined message; schema-invalid exhaustion is NOT empty-exhaustion),
  SC5 first-attempt happy path no sleep. **45/45 pass.**
- **Harness** (new `review-story-step.harness.ts`, run via `npm run harness`): (A) empty-object
  exhaustion at the review-story seam → `terminalReason='infra-error'` + valid halted output (NOT
  terminalReason=null); (B) schema-invalid exhaustion at the same seam still fails fast (boundary
  rethrows). **2/2 pass** (A exercises the real 500+1000ms backoff end-to-end).
- **Regression**: full `npm test` **1724/1724 pass**; `tsc --noEmit` clean; `biome check` clean on all
  changed files (repo-wide biome red is pre-existing, non-PR-gating).

### Files Summary

| File | Change |
|------|--------|
| `src/mastra/pipeline/agents/require-agent-object.ts` | SC1 empty-retry backoff (injected clock) + SC2 `EmptyStructuredOutputError` class + `isEmptyStructuredOutputExhaustion` predicate; classified exhaustion throw |
| `src/mastra/pipeline/agents/require-agent-object.spec.ts` | Hoisted shared `makeClock`; migrated empty-retry tests to injected clocks; +9 SC1/SC2/SC5 tests |
| `src/mastra/pipeline/steps/review-story-step.ts` | SC3 try/catch boundary → `infra-error` terminal on empty-exhaustion; imports predicate + `INFRA_ERROR_TERMINAL_REASON` |
| `src/mastra/pipeline/steps/review-story-step.harness.ts` | New — SC3 harness (empty→infra-error; schema-invalid→fail-fast) |

### Change Log

- 2026-07-12 — Implemented SC1–SC3, SC5; SC6 gates green. Status Planned → Ready for Review.
- 2026-07-12 — QA cycle 1: gate PASS (100/100); no bugs, 3 advisory cleanups.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-12
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.110.qa.1.empty-object-resilience.md](./task.110.qa.1.empty-object-resilience.md)
- **Gate File**: [task.110.gate.1.empty-object-resilience.yml](./task.110.gate.1.empty-object-resilience.yml)

### Test Coverage Summary
- **Tests Executed**: 47 (changed spec 45 + harness 2); full-suite regression 1724/1724
- **Phases Verified**: 5/5 (SC1–SC3, SC5, SC6; SC4 descoped→task.111)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Adversarial diff review found zero correctness bugs; 3 advisory cleanups
(JSDoc nuance, optional shared-backoff-helper dedupe, slow harness path) recorded as non-blocking future work.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (`task.110.gate.1.empty-object-resilience.yml`, 100/100)

All Definition of Done criteria verified (parallel DoD checks — see
`task.110.dod.1.empty-object-resilience.md` for full evidence):

- ✅ **Success Criteria:** 5/5 in-scope met (SC1 backoff, SC2 classified error, SC3 infra-error boundary, SC5 non-regression, SC6 gates); SC4 N/A — descoped to task.111 (#415).
- ✅ **Tests & PR:** PR #416 (APPROVED); spec 45/45 + harness 2/2 + full suite 1724/1724; tsc + biome (changed files) clean.
- ✅ **Documentation:** Implementation Record complete; new symbols carry JSDoc; SC3 boundary commented. CHANGELOG N/A (internal change).
- ✅ **Security:** No secret/PII leakage; no new I/O; infra-error terminal narrowly catches the classified empty-exhaustion, rethrows all else.
- ✅ **Compliance:** Coding standards followed; `sync-registry --check` clean.

**Detailed Verification Log:** See `task.110.dod.1.empty-object-resilience.md`.

**Task marked as ACCEPTED on:** 2026-07-12
