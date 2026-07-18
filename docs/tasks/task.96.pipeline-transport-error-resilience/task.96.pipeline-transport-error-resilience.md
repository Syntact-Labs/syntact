---
id: task.96
title: "Pipeline resilience to transient model-API transport errors — don't crash a live run (or mis-report it as a QA FAIL) on ETIMEDOUT mid-QA-loop"
type: task
description: "Live dogfood run 2026-07-10 (--kind all, framework 9f153c2): the story pipeline crashed during QA cycle 3/5 when the qaStoryAgent model call hit a burst of ~8 ETIMEDOUT / ConnectTimeoutError connection failures to the model-API host (216.239.x.x, timeout 10000ms). Retries were exhausted and the AI_APICallError propagated to the top of the pipeline, ending status=failed with terminalReason=null and tokenUsage=null ('no agent calls recorded'). ~21 min of live work was discarded even though the run was progressing normally (cycle 3 of 5, routinely-fixable finding). Two gaps: (1) transport/infra errors past the model tier's maxRetries have no stage-level retry/backoff and no graceful terminal state — the whole run is lost; (2) the crash is recorded as accepted=false and trips the [high] structural-regression detector identically to a genuine QA non-acceptance, and the findings stub mis-labels it 'QA gate returned FAIL (substantive)' by rendering the STALE cycle-2 gateReason. Distinguish transport errors from substantive model outputs; retry with bounded backoff; on unrecoverable infra error set an explicit inconclusive terminalReason that trend/structural-regression/findings treat as NOT accepted=false."
tags: [pipeline, resilience, transport-error, qa-loop, dogfood-regression, observability, terminal-reason]
category: infrastructure
status: accepted
priority: High
created: 2026-07-10
updated: 2026-07-10
completed_date: 2026-07-10
estimated_effort_hours: 6
risk_level: medium
epic: null
assignee: unassigned
github_issue: 387
pr_number: 388
---

# Task 96 — Pipeline resilience to transient model-API transport errors

**Status:** Accepted
**Review:** ✅ All review recommendations from `task.96.review.1.transport-error-resilience.md` implemented 2026-07-10; re-verified (no drift) in `task.96.review.2.transport-error-resilience.md` 2026-07-10
**GitHub Issue:** [#387](https://github.com/Gamaroff/syntact/issues/387)
**Source:** dogfood run report `docs/testing/dogfood-run-2026-07-10.md`, Issues 1 & 2.
**Trigger run:** `dogfood-story1` runId `d38229bd-ccf5-4f7e-9f07-1d5cb72b2541`, framework `9f153c2`.

## Overview

A live `--kind all` dogfood run had a **clean, accepted task path** but the **story path crashed**.
During **QA cycle 3/5**, the `qaStoryAgent` model call hit a burst of transport failures:

```
AI_APICallError: Failed to process successful response: terminated: read ETIMEDOUT
AI_APICallError: Cannot connect to API: Connect Timeout Error
  (attempted addresses: 216.239.36.223:443, 216.239.38.223:443, …, timeout: 10000ms)
ConnectTimeoutError: Connect Timeout Error …
  at onConnectTimeout (node:internal/deps/undici/undici:1946:23)
[pipeline] finished — status=failed
[pipeline] error — status=failed
```

The `AI_APICallError` propagated to the top of the workflow and ended the run
`status=failed`, `terminalReason=null`, `tokenUsage=null` ("Token usage: unavailable — no agent
calls recorded"). ~21 minutes of live work was discarded even though the run was healthy (cycle 3 of
a max 5, with a routinely-fixable cycle-2 finding).

The **network outage itself is environmental** (not reproducible on demand). This task fixes the
framework's **handling** of it, which is a real and provable gap.

## Two distinct gaps

### Gap A — no survivable degradation for transport/infra errors

`src/mastra/pipeline/agents/require-agent-object.ts` documents (lines ~54): *"Genuine transport/API
errors (timeouts, 5xx past the model tier's own `maxRetries`, auth) are NOT [handled by
`generateStructured`]"* — `generateStructured` only retries **empty structured output**; transport
errors rely solely on the model tier's `maxRetries`. When that budget is exhausted (as here — an
extended connectivity blackout across all resolved addresses), the error propagates and crashes the
entire pipeline. There is no stage-level retry-with-backoff and no graceful terminal state.

### Gap B — an infra crash is reported identically to a genuine QA non-acceptance

- The run is recorded `accepted=false` and trips the **`[high]` structural-regression detector**
  (`accepted: expected true, got false`) exactly like a "code can't pass QA" outcome — polluting the
  accept-rate trend (`dogfood-story1` dropped 90% → 81.8% on an infra event) and the anomaly list.
- The auto-drafted findings stub (`scripts/e2e/findings-to-task-stub.ts`, `gateReasonSection` reading
  `findings[0].gateReason`) renders the **stale cycle-2** `gateReason` and states *"The QA gate
  returned **FAIL (substantive)**"* + lists the `handleSubmit` code finding — misdirecting a fixer to
  a code bug when the terminal cause was a network crash. (Minor: `handleSubmit` appears **twice** in
  `topFindings` — a QA `topFindings` de-dup nit.)

## Success Criteria

- [x] **SC1 — Transport-error classification.** A shared helper classifies an error as *transport/infra*
      (`ETIMEDOUT`, `ECONNRESET`, `ConnectTimeoutError`, `AI_APICallError: Cannot connect…` /
      `Failed to process successful response: terminated`, undici connect timeouts) vs a *substantive*
      failure. Covered by unit tests over representative error shapes. → `isTransportError` in
      `require-agent-object.ts` (code/name-first, message + bounded `cause`-chain fallback); 7 unit tests
      including ZodError/substantive/empty negatives.
- [x] **SC2 — Bounded stage-level retry (new wrapper above the shared seam).** A **thin retry-with-backoff
      wrapper layered ABOVE `generateStructured`** (NOT inside it — its structured-output-only contract and
      "transport errors propagate immediately" doc stay intact) retries a transport-classified error with
      bounded exponential backoff (small, capped attempt count + jitter), distinct from and layered above
      the model tier's own `maxRetries`. Applied to **all** model-calling stages that route through the seam
      (qa, develop, qa-fix, review, code-review, traceability, triage) — not just the QA loop body — so the
      same ETIMEDOUT in `develop`/`finalise`/`review` is covered too. Latency bound documented (worst-case
      added wall-clock = Σ backoff over the capped attempts). → `withTransportRetry` (injectable
      clock/RNG; default attempts=4, base 500ms, cap 8000ms ⇒ ~3.5s worst case) + `generateStructuredResilient`
      composition; applied at all 12 seams across qa-loop-body (×5), develop-loop-body (×3), review-story,
      finalise, create-pr, commit, resume-detector. 8 unit tests (fake clock, backoff schedule, cap).
- [x] **SC3 — Graceful inconclusive terminal state.** When transport retries are exhausted, the run
      terminates with an explicit `terminalReason='infra-error'` instead of an unhandled throw. `infra-error`
      is added to the `terminalReason` z.enum in `src/mastra/pipeline/state/pipeline-state.ts` but **NOT** to
      `NON_ACCEPT_TERMINAL_REASONS` in `src/mastra/pipeline/agents/run-outcome.ts` — it is a *third*,
      inconclusive class, distinct from both `completed` (accepted) and the non-accept reasons. The
      `run-outcome.spec.ts` enum-sync assertion is updated to expect `infra-error` as enum-only. The
      RunReport carries this reason and any partial `tokenUsage` recorded so far (best-effort). → enum +
      `INFRA_ERROR_TERMINAL_REASON` + `classifyRunOutcome` inconclusive branch (`RunOutcome.inconclusive`);
      QA-loop `execute` boundary try/catch → `setState({terminalReason:'infra-error', tokenUsage: …})` +
      preserve-return; enum-sync spec updated (`infra-error` enum-only, asserted OUT of the non-accept set).
- [x] **SC4 — Trend/regression treats infra-error as inconclusive, not `accepted=false` (pre-gate branch).**
      `run-e2e-live.ts` detects `terminalReason='infra-error'` **BEFORE** `classifyRunOutcome` / the tolerant
      structural gate — mirroring the existing **task.82 suspended-terminal precedent** (`result.status ===
      'suspended'` branch, exit 4) — logging an `[inconclusive]` line, exiting with a dedicated code (e.g.
      `CYCLE_EXIT.inconclusive = 5` in `dogfood-cycle-core.ts`), and **skipping** the `accepted` /
      structural-regression check entirely. An environmental blip therefore no longer registers as a
      `[high]` regression or drags the accept-rate. → pre-gate branch added; `CYCLE_EXIT.inconclusive = 5`
      (severity ranked WITH `suspended`, below `regression`); contract tests added.
- [x] **SC5 — Findings stub does not mis-label an infra crash.** For an infra-terminated run,
      `findings-to-task-stub` / `run-e2e-live` does NOT render a stale substantive `gateReason` as the
      terminal reason; it labels the run as infra-terminated (inconclusive). `topFindings` is de-duped.
      → `isInfraTerminated` (tolerant of dotted `stable.terminalReason`) relabels `gateReasonSection` to an
      INCONCLUSIVE block; `topFindings` de-duped via `[...new Set(...)]`; 3 spec tests. (Defence-in-depth:
      the SC4 pre-gate branch already prevents infra findings from being emitted at all.)
- [x] **SC6 — Tests green.** New unit tests for SC1/SC2/SC5 pass; `npm test` / `npm run typecheck` /
      `biome lint` clean (biome `check`/import-sort is not CI-gated; `lint` is). A harness/fixture injects a
      transport error mid-QA-loop and asserts the run degrades to `infra-error` rather than throwing
      (SC2/SC3). → `qa-loop-body-step.harness.ts` scenario H drives the REAL `execute` with an injected
      ETIMEDOUT judge (lite mode skips the non-injectable mapper/code-review) → asserts
      `terminalReason='infra-error'`, no throw, no bail.

## Key files / seams

- `src/mastra/pipeline/agents/require-agent-object.ts` — `generateStructured` + the exported
  `isStructuredOutputValidationError` classifier (mirror this shape for the new `isTransportError`
  classifier, SC1). The transport-retry wrapper wraps calls to `generateStructured` here; it does **not**
  change `generateStructured`'s structured-output-only contract.
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — where the crashing `qaStoryAgent` call lives
  (`generateStructured(qaStoryAgent.generate(...))` at ~line 1149); one of several call sites the wrapper
  covers.
- `src/mastra/pipeline/agents/run-outcome.ts` — **primary SC3/SC4 seam.** `classifyRunOutcome(status,
  terminalReason)` + the `NON_ACCEPT_TERMINAL_REASONS` set + the `TerminalReason` type. `infra-error` is
  added to the enum but kept OUT of `NON_ACCEPT_TERMINAL_REASONS` (inconclusive third class). Co-located
  `run-outcome.spec.ts` asserts the enum ↔ set stay in sync — update it for the new enum-only member.
- `src/mastra/pipeline/state/pipeline-state.ts` — the `terminalReason` z.enum (line ~70;
  `['completed','deny','abort','halt','non-acceptance','concerns-unfixable']`) that MUST gain `infra-error`
  and stay in sync with `run-outcome.ts` (spec-enforced).
- `src/mastra/pipeline/gates/approval-gate-step.ts` — `classifyCleanup` / `terminalReason` teardown-vs-preserve
  precedent (FR23/D2). Decide infra-error cleanup disposition (recommend **preserve** — don't destroy a
  possibly-recoverable run; matches the `absent ⇒ preserve` default documented in `pipeline-state.ts`).
- `scripts/e2e/run-e2e-live.ts` — the `result.status === 'suspended'` pre-gate branch (~line 352, task.82)
  is the exact precedent for the new `infra-error` pre-gate branch; plus the structural-regression
  `accepted` check + RunReport assembly it must sit before.
- `scripts/e2e/dogfood-cycle-core.ts` — `CYCLE_EXIT` (`suspended: 4`); add an `inconclusive` exit code.
- `scripts/e2e/findings-to-task-stub.ts` — `gateReasonSection` reading `findings[0]?.gateReason` (line
  ~62; Gap B stub attribution — skip/relabel the substantive `gateReason` when the run is infra-terminated,
  and de-dup `topFindings`).

## Implementation Plan

Phases are ordered so each is independently testable and the risky terminal-state change lands last.

### Phase 1 — Transport-error classifier (SC1) · Risk: Low

- **`src/mastra/pipeline/agents/require-agent-object.ts`** — add exported `isTransportError(err): boolean`
  next to `isStructuredOutputValidationError`. Match: `ETIMEDOUT`, `ECONNRESET`, `ConnectTimeoutError`,
  undici connect timeouts, `AI_APICallError` with "Cannot connect to API" / "Failed to process successful
  response: terminated". Match on stable `code`/`name` first, message fallback second.
- **`require-agent-object.spec.ts`** (or co-located spec) — unit tests over representative error shapes,
  including a substantive `ZodError`/validation error that must classify as **not** transport.
- Depends on: none.

### Phase 2 — Bounded retry wrapper above the seam (SC2) · Risk: Medium

- Add a `withTransportRetry(fn, { attempts, baseMs, capMs, jitter })` wrapper (small, capped attempts;
  exponential backoff + jitter) that re-invokes `fn` only when `isTransportError` is true; otherwise
  rethrows immediately. Layer it **around** `generateStructured` call sites (or provide a
  `generateStructuredResilient` helper) — do not fold retry into `generateStructured` itself.
- Apply at the model-calling seams: `qa-loop-body-step.ts` (qaStoryAgent, qaFixAgent, qaCodeReview,
  traceability, triage), and the develop / review / finalise agent calls.
- Unit test the wrapper with a fake clock: N transport throws then success → resolves; > attempts →
  rethrows the last transport error. Document the worst-case added latency.
- Depends on: Phase 1.

### Phase 3 — Graceful `infra-error` terminal state (SC3) · Risk: Medium

- **`pipeline-state.ts`** — add `'infra-error'` to the `terminalReason` z.enum.
- **`run-outcome.ts`** — add `'infra-error'` to `TerminalReason` but **not** to `NON_ACCEPT_TERMINAL_REASONS`;
  give `classifyRunOutcome` an explicit inconclusive branch (accepted:false is fine for the runner's exit
  semantics, but it must be distinguishable — see Phase 4). Update `run-outcome.spec.ts` enum-sync assertion.
- Catch the exhausted-retry transport error at the QA-loop / pipeline boundary and terminate by setting
  `terminalReason='infra-error'` (bail/teardown path), preserving any partial `tokenUsage`. Preserve the
  branch on cleanup (do not teardown a recoverable run).
- Depends on: Phase 2.

### Phase 4 — Trend/regression + findings-stub treat infra-error as inconclusive (SC4, SC5) · Risk: Medium

- **`run-e2e-live.ts`** — add an `infra-error` pre-gate branch modeled on the `status === 'suspended'`
  branch (~line 352): log `[inconclusive]`, print partial token usage, exit `CYCLE_EXIT.inconclusive`,
  skip the structural-regression `accepted` check and `buildRunReport` accept-class assumptions.
- **`dogfood-cycle-core.ts`** — add `inconclusive` to `CYCLE_EXIT` (e.g. `5`).
- **`findings-to-task-stub.ts`** — when the run is infra-terminated, do not render a stale substantive
  `gateReason`; emit an infra-terminated (inconclusive) label. De-dup `topFindings`.
- Depends on: Phase 3.

## Testing Strategy

- **Unit (SC1):** `isTransportError` over representative transport shapes + negative cases (ZodError,
  schema-validation, empty-object miss) proving substantive errors are not misclassified.
- **Unit (SC2):** retry wrapper with an injected clock — retries-then-succeeds, exhausts-then-rethrows,
  non-transport-error-rethrows-immediately; assert bounded attempt count and backoff schedule.
- **Unit (SC3):** `classifyRunOutcome('failed'|'success', 'infra-error')` → inconclusive (not a
  non-acceptance); `run-outcome.spec.ts` enum-sync updated.
- **Unit (SC5):** `findings-to-task-stub` given an infra-terminated findings input → no substantive
  `gateReason`, inconclusive label, de-duped `topFindings`.
- **Harness/fixture (SC2/SC3):** inject a transport error into a model-call seam mid-QA-loop and assert
  the run degrades to `terminalReason='infra-error'` rather than throwing — no reliance on a live outage.
- **Gates:** `npm test`, `npm run typecheck`, `biome check` clean (SC6).

## Rollback Plan

- The change is additive: a new classifier + a retry wrapper + one new enum member (`infra-error`) with a
  new pre-gate branch. No existing `accepted=false` / `non-acceptance` semantics change.
- **Trigger to roll back:** the retry wrapper masks a genuine substantive failure as transport (false
  positive in `isTransportError`), or the `infra-error` branch is entered on a healthy run.
- **Revert steps:** remove `withTransportRetry` at the call sites (restores prior propagate-immediately
  behaviour) and drop the `infra-error` enum member + pre-gate branch. Because `infra-error` is enum-only
  (not in `NON_ACCEPT_TERMINAL_REASONS`), removal cannot silently flip a run to `accepted`.
- **Verification after revert:** `run-outcome.spec.ts` enum-sync test passes; QA-loop unit tests green.

## Progress Tracking

- [x] Phase 1 — `isTransportError` classifier + unit tests (SC1)
- [x] Phase 2 — bounded retry wrapper above the seam (`withTransportRetry` + `generateStructuredResilient`) applied to all model-calling seams + unit tests (SC2)
- [x] Phase 3 — `infra-error` terminal state + enum + run-outcome update + QA-loop boundary transition (SC3)
- [x] Phase 4 — pre-gate inconclusive branch + `CYCLE_EXIT.inconclusive` + findings-stub relabel/de-dup (SC4, SC5)
- [x] `npm test` / `npm run typecheck` / `biome lint` clean (SC6) — new unit/spec suites green; typecheck adds zero errors (one pre-existing `phase-spine-input.harness.ts` error on develop is unrelated); `biome lint .` clean
- [x] Mid-QA-loop transport-error injection harness asserts graceful `infra-error` (SC2/SC3) — `qa-loop-body-step.harness.ts` scenario H

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**Final QA Gate:** ✅ PASS (`task.96.gate.2.transport-error-resilience.yml`, quality 100/100; 2 cycles)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 6/6 met and traced to code + tests (`.summaries/qa-traceability-matrix.md`)
- ✅ **Tests & PR:** PR #388; full suite 1615/1615 + qa-loop harness 14/14; `biome lint` clean; typecheck adds 0 errors
- ✅ **Documentation:** task doc, impl report, 2 review + 2 QA reports, DoD, inline comments (CHANGELOG N/A — internal pipeline change)
- ✅ **Security Review:** PASS — no new external surface, no credential handling
- ⚠️ **Compliance:** N/A — internal pipeline resilience infrastructure

**Task marked as ACCEPTED on:** 2026-07-10
**Detailed Verification Log:** [task.96.dod.1.transport-error-resilience.md](./task.96.dod.1.transport-error-resilience.md)

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-10
**Quality Score**: 100/100
**Gate Decision**: PASS (cycle 2, after qa-fix of 2 cycle-1 concerns)

### QA Reports
- Cycle 1 (CONCERNS): [task.96.qa.1.transport-error-resilience.md](./task.96.qa.1.transport-error-resilience.md) · [gate.1](./task.96.gate.1.transport-error-resilience.yml)
- Cycle 2 (PASS): [task.96.qa.2.transport-error-resilience.md](./task.96.qa.2.transport-error-resilience.md) · [gate.2](./task.96.gate.2.transport-error-resilience.yml)

### Test Coverage Summary
- **Tests**: full suite 1615/1615 + qa-loop harness 14/14
- **Phases Verified**: 4/4 · **Success Criteria**: 6/6 (traceability matrix)
- **Critical Issues**: 0 · **Concerns fixed**: 2 (CR-1, CR-2)
- **NFR Status**: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS

### Key Findings
Adversarial diff code review found no high-confidence blocking bug; one classifier-boundary robustness hole (CR-1) + one defensive guard (CR-2) fixed and locked with tests. Feature complete.

## Dev Agent Record

**Start / Completion Date**: 2026-07-10 (single develop session)

### Implementation Summary

Four additive phases, risky terminal-state change last. A transport classifier (`isTransportError`) and a
bounded-backoff wrapper (`withTransportRetry`) were added ABOVE the existing `generateStructured` seam,
composed into a drop-in `generateStructuredResilient` and applied at all 12 model-calling seams. A new
inconclusive `infra-error` terminal reason (enum-only, deliberately OUT of `NON_ACCEPT_TERMINAL_REASONS`)
is written by a QA-loop `execute` boundary catch when transport retries are exhausted (preserve-return,
not a throw). The e2e runner catches it in a pre-gate branch (mirroring the task.82 suspended precedent),
exits `CYCLE_EXIT.inconclusive`, and skips the structural-regression/accept check; the findings stub
relabels an infra-terminated run and de-dups `topFindings`.

### Implementation Approach / key decisions

- **Wrapper ABOVE the seam, not inside** (SC2/Q1): `generateStructured`'s structured-output-only contract
  and "transport errors propagate immediately" doc are untouched. `withTransportRetry` re-invokes the whole
  call only when `isTransportError` is true; a substantive/structured error is rethrown immediately.
- **Terminal transition via a full-body `try/catch` in `qa-loop-body-step.execute`** (not a throw): the
  codebase convention is preserve-`return`/`bail`, never throw-to-terminate — a `setState` before a throw
  is not guaranteed to persist. The catch writes `terminalReason='infra-error'` + partial `tokenUsage` and
  returns a valid halted output so the workflow completes `status=success` with the reason readable by the
  e2e pre-gate branch and `classifyRunOutcome`. (A HOF wrapper was rejected — it fought Mastra's execute
  context-type inference.)
- **`infra-error` is the inconclusive third class**: enum-only in both `pipeline-state.ts` and
  `run-outcome.ts`, never in `NON_ACCEPT_TERMINAL_REASONS` (adding it there would flip an infra blip to
  `accepted=false` — the exact trend pollution SC4 prevents). `classifyRunOutcome` gained an explicit
  inconclusive branch so the non-e2e runner (`scripts/pipeline.ts`) also never mis-reports it as accepted.
- **`CYCLE_EXIT.inconclusive` ranked WITH `suspended`** (severity tier below `regression`) so a real
  regression in a sibling `--kind all` scenario is never masked by an infra blip.

### Files Summary

**Modified (source):**
- `src/mastra/pipeline/agents/require-agent-object.ts` — `isTransportError`, `withTransportRetry`, `generateStructuredResilient`
- `src/mastra/pipeline/agents/run-outcome.ts` — `INFRA_ERROR_TERMINAL_REASON`, `TerminalReason` union, `RunOutcome.inconclusive`, `classifyRunOutcome` branch
- `src/mastra/pipeline/state/pipeline-state.ts` — `infra-error` added to the `terminalReason` z.enum + doc note
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — 5 seams → `generateStructuredResilient`; `execute` boundary catch → infra-error terminal
- `src/mastra/pipeline/loops/develop-loop-body-step.ts` — 3 seams → `generateStructuredResilient`
- `src/mastra/pipeline/steps/{review-story,finalise,create-pr,commit,resume-detector-gate}-step.ts` — seam → `generateStructuredResilient`
- `scripts/e2e/run-e2e-live.ts` — `infra-error` pre-gate branch
- `scripts/e2e/dogfood-cycle-core.ts` — `CYCLE_EXIT.inconclusive = 5` + `EXIT_SEVERITY`
- `scripts/e2e/findings-to-task-stub.ts` — `isInfraTerminated` relabel + `topFindings` de-dup

**Modified (tests):**
- `src/mastra/pipeline/agents/require-agent-object.spec.ts` — `isTransportError` (7) + `withTransportRetry` (5) + `generateStructuredResilient` (3) tests
- `src/mastra/pipeline/agents/run-outcome.spec.ts` — enum-sync update + 3 infra-error classification tests
- `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` — scenario H (transport injection → graceful infra-error)
- `scripts/e2e/dogfood-cycle-core.spec.ts` — `inconclusive` exit-contract test
- `scripts/e2e/findings-to-task-stub.spec.ts` — de-dup + infra-relabel (2) tests

### Testing Results

- New/affected unit + spec suites: **all green** (`require-agent-object.spec.ts` 46/46, `run-outcome.spec.ts` 11/11, `dogfood-cycle-core.spec.ts` + `findings-to-task-stub.spec.ts` 29/29).
- Harness: `qa-loop-body-step.harness.ts` **14/14** (scenario H proves SC2/SC3 end-to-end via the real `execute`, ~2.95s incl. real backoff).
- `npm run lint` (biome lint .) — exit 0 (warnings are pre-existing `noExplicitAny`, kept `warn`).
- `npm run typecheck` — zero errors introduced by this task; one pre-existing unrelated error in `phase-spine-input.harness.ts` exists on `develop` (see Issues, out of scope).

## Non-goals

- Preventing the network outage itself (environmental).
- Retrying indefinitely — retries are strictly bounded; a genuine sustained outage still ends the run,
  but *gracefully* (SC3) and *inconclusively* (SC4/SC5), not as a false QA `FAIL`.
- Changing genuine substantive QA-FAIL handling (a real "code can't pass QA" run must still record
  `accepted=false`).
- Extending the **graceful `infra-error` terminal transition** (SC3) beyond the QA-loop boundary. The
  bounded transport **retry** (SC2) is applied broadly to all 12 model-calling seams (develop, review,
  finalise, etc.), so the common transient blip is ridden out everywhere; but the preserve-return
  `infra-error` terminal is intentionally QA-loop-scoped (that is where the 2026-07-10 crash occurred). A
  sustained blackout that exhausts the bounded retry in `develop`/`finalise`/`review` still ends the run
  (per the "a genuine sustained outage still ends the run" non-goal above) — just not yet via the
  inconclusive terminal. Extending the terminal to those stages is a documented future follow-up.

## Risk

Medium — touches the shared agent-call seam and the terminal-state classification that the
structural-regression detector depends on. Mitigated by: bounded retries, an additive `infra-error`
terminal reason (no change to existing `accepted=false` semantics for substantive failures), and
fixture-injected transport-error tests rather than reliance on a live outage.
