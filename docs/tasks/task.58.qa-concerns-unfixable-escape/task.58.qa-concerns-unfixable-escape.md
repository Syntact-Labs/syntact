---
id: task.58
title: "QA loop: escape an advisory CONCERNS with no fixable issues (stop unfixable dead-ends)"
type: task
description: "Give the bounded QA loop a legible outcome when the judge returns an advisory CONCERNS that carries no dev-fixable issue, instead of dead-ending at the generic empty-diff HALT and blocking acceptance forever."
tags: [pipeline, qa-loop, finalise, terminal-reason]
category: tooling
status: accepted
priority: Medium
created: 2026-06-30
updated: 2026-06-30
completed_date: 2026-06-30
pr_number: 302
estimated_effort_hours: 8
risk_level: medium
epic: null
assignee: unassigned
github_issue: 298
---

# Task 58 — QA loop: escape an advisory CONCERNS with no fixable issues

**Status:** Accepted · **GitHub issue:** [#298](https://github.com/Gamaroff/syntact/issues/298) · **PR:** [#302](https://github.com/Gamaroff/syntact/pull/302)
**Review:** ✅ All recommendations from [`task.58.review.1.qa-concerns-unfixable-escape.md`](task.58.review.1.qa-concerns-unfixable-escape.md) and [`task.58.review.2.qa-concerns-unfixable-escape.md`](task.58.review.2.qa-concerns-unfixable-escape.md) implemented 2026-06-30

> Detailed implementation guide: [task.58.plan.qa-concerns-unfixable-escape.md](task.58.plan.qa-concerns-unfixable-escape.md)
>
> Origin: Finding 3 (F-QA1) of the 2026-06-30 develop-task dogfood run —
> [task.39.review.4.dogfood-rerun-2026-06-30.md](../task.39.dogfood-controlled-run/task.39.review.4.dogfood-rerun-2026-06-30.md).

## 1. Overview

**One-sentence description.** Give the bounded QA loop a legible, correct outcome when the QA judge
returns an *advisory* `CONCERNS` verdict whose `top_issues` contain nothing a dev/qa-fix can act on —
instead of routing it through the generic "qa-fix produced no changes — unfixable" HALT and leaving a
clean deliverable permanently un-accepted.

**Scope.** The QA-loop exit/halt routing and the finalise acceptance interaction for the
*advisory-CONCERNS-with-no-fixable-issue* case only. Acceptance stays gate-authoritative; genuinely
failing work (FAIL, real high/medium issues, failing deterministic gates) is unaffected.

**Key deliverables.**
1. A decision (recorded in the plan + an option chosen) on how the loop should treat a non-actionable
   `CONCERNS`.
2. The chosen routing implemented in `qa-loop-body-step.ts` (and finalise/acceptance if the chosen
   option touches it), behind clear, tested predicates.
3. Tests proving a non-actionable `CONCERNS` reaches a deterministic, legible terminal — and that a
   genuinely-failing run is NOT short-circuited.

**Expected outcome.** An autonomous (no-gate) run of a clean work item can no longer be blocked
indefinitely by judge variance, and when the loop cannot converge the operator sees *why* (a distinct
reason), not the generic empty-diff "unfixable".

## 2. Motivation

**Current problems.**
- A QA judge `CONCERNS` whose `top_issues` are all advisory / non-dev-owned drives `qaFixAgent` to a
  no-op diff → the Step 8b empty-diff guard fires `onHaltAt('qa-empty-diff', …, 'CONCERNS')`.
- finalise then sees `gate=CONCERNS` (not PASS/WAIVED) and correctly declines acceptance — but there is
  **no path forward** for an autonomous run: the `qa-clarifications` waiver gate is not armed, so the
  item is stuck at `ready-for-review` with a clean, mergeable deliverable.
- The terminal is mislabelled: a "concerns we can't auto-fix" outcome is reported through the same
  `qa-empty-diff` "unfixable" HALT used for a genuine stuck fix — so the cause is not legible.
- Observed live on 2026-06-30 for `task.1.eslint-prettier-config` (a config-only task); a *second*
  re-run of the identical input PASSed, confirming this is judge variance, not a bad deliverable.

**Benefits.**
- Removes a class of false negatives (clean work blocked by judge variance) without weakening QA.
- Makes the non-converging outcome legible (distinct terminal reason) for operators and sweeps.
- Keeps the gate-authoritative acceptance contract (task.43/52) intact and explicit.

## 3. Technical Background

**Current routing** (`src/mastra/pipeline/loops/qa-loop-body-step.ts`):
- Deterministic gates (Static / Test Runner / Lint / Format) run first; a FAIL synthesizes a gate and
  routes to qa-fix.
- Otherwise the LLM judge (`qaStoryAgent`) returns a `QaGate`. `isQaGateExit` (`qa-loop-check.ts`) exits
  only on `PASS`+empty-issues or `WAIVED`+attributed. `CONCERNS` is never an exit.
- A `CONCERNS` routes to `qaFixAgent`; if the fix changes nothing outside the work-item dir, Step 8b
  (`hasWorkingDiff`) fires `onHaltAt('qa-empty-diff', …)` → `qaHalted=true`, `terminalReason='halt'`.
- `finalise-step.ts` (`acceptByGate`) accepts only PASS/WAIVED → `CONCERNS` ⇒ `non-acceptance`.

**Target (one of — to be decided in the plan, NOT pre-decided here):**
- **Option A — severity-floored auto-resolution.** When a `CONCERNS`'s `top_issues` are *all* below a
  severity floor (e.g. all `low`, no dev-owned action), treat it as an advisory pass: either promote to
  an auto-`WAIVED` (with a synthetic, attributed, audited waiver reason) or accept-as-PASS-equivalent.
  Must be conservative: any medium/high issue, or any real deterministic-gate signal, still blocks.
- **Option B — distinct legible terminal.** Keep blocking, but route the non-actionable `CONCERNS` to a
  DISTINCT `terminalReason` (e.g. `concerns-unfixable`) instead of the generic empty-diff HALT, so the
  outcome is legible (and the runner — already terminal-reason-aware after the PR-297 fix — names it).
- **Option C — hybrid.** Auto-waive only when fully advisory AND arm the `qa-clarifications`/`on-halt`
  gate path when issues are ambiguous, falling back to a distinct terminal otherwise.

## 4. Scope

**In scope.**
- ✅ Classifying a judge `CONCERNS` as actionable vs non-actionable (pure predicate, unit-tested).
- ✅ The chosen routing in `qa-loop-body-step.ts` (and `finalise`/`acceptByGate` if Option A is chosen).
- ✅ A distinct terminal reason if Option B/C is chosen (extend the `terminalReason` enum +
  `NON_ACCEPT_TERMINAL_REASONS` in `run-outcome.ts`).

**Out of scope.**
- ❌ Changing the deterministic gates (Static/Test/Lint/Format) or FAIL routing.
- ❌ Changing how PASS/WAIVED accept (task.43/52 contract holds).
- ❌ Re-tuning the judge agent prompt/model (a separate concern; this is about loop *routing*).
- ❌ The two observability defects from the same dogfood run — already fixed in PR #297.

## 5. Breaking Changes

None expected for PASS/WAIVED/FAIL runs (the common paths are untouched). If Option B/C adds a new
`terminalReason`, that is additive — existing consumers treat unknown reasons conservatively. The plan
must confirm no PASS/WAIVED/FAIL run changes behaviour (regression guard).

## 6. Implementation Plan

> Detailed implementation guide: [task.58.plan.qa-concerns-unfixable-escape.md](task.58.plan.qa-concerns-unfixable-escape.md)

**Phase 1 — Decide the policy (Low risk).**
- [x] Evaluate Options A/B/C against the gate-authoritative contract; record the decision + rationale in the plan. → **Option B chosen** (distinct legible terminal `concerns-unfixable`); Option A (auto-waive) deferred — `acceptByGate` untouched, lowest risk.
- [x] Define "non-actionable CONCERNS" precisely (severity floor; dev-owned vs advisory; deterministic-gate clean) — encoded in `isNonActionableConcerns` (all-low + non-dev-owned + non-code-edit) + call-site `!hadDeterministicGateSignalThisCycle`.
- [x] **Default if unresolved:** Option B (distinct legible terminal `concerns-unfixable`) is the floor — implemented as the chosen option.

**Phase 2 — Predicate + routing (Medium risk).**
- [x] Add a pure, `@mastra/core`-free predicate (`isNonActionableConcerns(gate)` + `isDevOwned`/`mapsToCodeEdit`) with co-located spec.
- [x] Wire it into `qa-loop-body-step.ts` at the post-judge / pre-qa-fix decision (Step 6, after Step 5 gate-exit, before the qa-fix backward-edge), guarded by `!hadDeterministicGateSignalThisCycle`.
- [x] ~~If Option A: extend `acceptByGate`~~ — Option A deferred; `acceptByGate` untouched. **Instead** (Option B integration gap found at implementation time): `finalise-step.ts` non-accept branch now PRESERVES `concerns-unfixable` instead of flattening it to `non-acceptance` (the spine runs finalise after the qa-halt, which otherwise overwrote the reason — confirmed by PR #297's header). Acceptance contract unchanged (still not accepted, still bail, exit 1).
- [x] Add the distinct `terminalReason` `concerns-unfixable` to the enum (`pipeline-state.ts`) + `NON_ACCEPT_TERMINAL_REASONS` + a dedicated `classifyRunOutcome` phrase (`run-outcome.ts`); thread an optional `terminalReason` through `onHaltAt`.

**Phase 3 — Tests + regression guard (Medium risk).**
- [x] Unit: non-actionable CONCERNS → chosen terminal; actionable CONCERNS (medium/high or dev-owned) → unchanged qa-fix routing; empty `top_issues` pinned non-actionable; dual-declaration sync assertion (`run-outcome.spec.ts`).
- [x] Harness: two fullspine scenarios (non-actionable escape + actionable regression guard); full fullspine suite re-run to confirm PASS/WAIVED/FAIL runs unchanged.

## 7. Files Summary

**Core implementation** (Option B)
- ✅ `src/mastra/pipeline/loops/qa-loop-check.ts` — `isNonActionableConcerns` + `isDevOwned`/`mapsToCodeEdit` pure predicates
- ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — Step-6 escape branch + `hadDeterministicGateSignalThisCycle` guard + optional `terminalReason` threaded through `onHaltAt`
- ✅ `src/mastra/pipeline/state/pipeline-state.ts` — `concerns-unfixable` added to the `terminalReason` enum
- ✅ `src/mastra/pipeline/agents/run-outcome.ts` — `concerns-unfixable` in `NON_ACCEPT_TERMINAL_REASONS` + dedicated `classifyRunOutcome` phrase
- ✅ `src/mastra/pipeline/steps/finalise-step.ts` — non-accept branch PRESERVES `concerns-unfixable` (integration gap found at implementation time; see Implementation Record). `finalise-output.ts`/`acceptByGate` deliberately **untouched** (Option A deferred).

**Tests**
- ✅ `src/mastra/pipeline/loops/qa-loop-check.spec.ts` — predicate truth table (incl. pinned empty-issues row)
- ✅ `src/mastra/pipeline/agents/run-outcome.spec.ts` — `concerns-unfixable` demotion + dual-declaration sync assertion
- ✅ `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` — `qaOut` stub override + 2 scenarios (escape + actionable regression)

## 8. Testing Strategy

- **Unit:** the new predicate across severity combinations; `acceptByGate`/terminal mapping for the chosen option. `node --experimental-strip-types --test`.
- **Integration (harness):** drive the fullspine with a stubbed judge returning a non-actionable CONCERNS; assert the legible terminal + that a high-severity CONCERNS still routes to qa-fix. `npm run harness`.
- **Regression:** assert PASS / WAIVED / FAIL / real-issue CONCERNS runs are unchanged.

## 9. Success Criteria

**Functional**
- [x] A non-actionable `CONCERNS` reaches a deterministic, legible terminal (`concerns-unfixable`, Option B) — never the generic `qa-empty-diff` "unfixable". Verified by the fullspine `concerns-unfixable` scenario.
- [x] A `CONCERNS` with any medium/high or dev-owned issue still routes to qa-fix (no weakening). Verified by the actionable-CONCERNS regression scenario + predicate truth table.
- [x] An empty-`top_issues` `CONCERNS` is handled by an explicit, tested decision (non-actionable → same legible terminal). Pinned spec row.
- [x] Acceptance stays gate-authoritative; no PASS/WAIVED/FAIL behaviour change. Full fullspine suite re-run; `acceptByGate` untouched.

**Code quality**
- [x] New predicate is pure + unit-tested; `npm run typecheck` clean; unit specs green (36/36).
- [x] Fullspine harness green (incl. the two new scenarios).

**Migration / observability**
- [x] New `terminalReason` `concerns-unfixable` — the runner names it (`classifyRunOutcome` dedicated phrase + `run-outcome.spec.ts` case).
- [x] Decision + rationale recorded in the plan; review.1 I1/I2 + review.2 §6 + review.4 F-QA1 cross-referenced.

## 10. Risk Assessment

**MEDIUM — weakening QA.** Auto-accepting any CONCERNS risks letting real issues through.
*Mitigation:* a conservative severity floor + dev-owned check; any deterministic-gate signal or
medium/high issue blocks; default toward Option B (legible block) if the floor cannot be made safe.

**MEDIUM — acceptance-contract drift.** Touching `acceptByGate` (Option A) could regress task.43/52.
*Mitigation:* keep PASS/WAIVED/FAIL paths byte-unchanged; add explicit regression tests; prefer
extending the gate verdict (synthetic WAIVED) over a new accept path.

**LOW — terminal-reason enum growth.** A new reason must be added to every consumer
(`NON_ACCEPT_TERMINAL_REASONS`, cleanup hooks). *Mitigation:* grep all `terminalReason` consumers; the
`run-outcome.ts` set already centralises the runner mapping.

## 11. Rollback Plan

**Immediate (< 1 hour).** Revert the routing change in `qa-loop-body-step.ts` (and the predicate);
behaviour returns to the current empty-diff HALT. *Trigger:* any PASS/WAIVED/FAIL regression, or a real
issue accepted in QA.

**Partial.** If Option A's auto-resolution misbehaves but the distinct terminal (Option B) is fine,
keep the legible terminal and drop the auto-accept leg.

**Forward fix.** Tighten the severity floor / actionability predicate rather than reverting, when the
issue is over-broad classification rather than a structural fault.

**Triggers.** Critical: a genuinely-failing item accepted. Non-critical: an advisory CONCERNS still
dead-ends (predicate too narrow) — fix forward.

## 12. Implementation Record

**Status:** Ready for Review · **Start Date:** 2026-06-30 · **Completion Date:** 2026-06-30

### Implementation Summary

Option B implemented: a pure `isNonActionableConcerns` predicate classifies a judge `CONCERNS` whose
`top_issues` are all low-severity, non-dev-owned, and non-code-edit (or empty) as carrying nothing
`qaFixAgent` can act on. The QA loop routes that case (Step 6, after the Step 5 gate-exit, before the
qa-fix backward-edge) to a DISTINCT `concerns-unfixable` terminal via `onHaltAt`, instead of routing to a
no-op qa-fix that dead-ends at the generic `qa-empty-diff` "unfixable" HALT. Acceptance stays
gate-authoritative (`acceptByGate` untouched); the run is still NOT accepted and exits 1 — only the
operator-facing terminal label is now legible.

### Implementation Approach

- **Predicate** (`qa-loop-check.ts`): `isNonActionableConcerns` mirrors `isQaGateExit`'s pure,
  `@mastra/core`-free, co-located-spec pattern. `isDevOwned(owner)` = `owner === 'dev'` — the same
  code-actionability signal `prioritizeIssues` (qa-fix-output.ts) uses. `suggested_action` has no schema
  taxonomy (free-text `z.string()`), so `mapsToCodeEdit` is a CONSERVATIVE heuristic erring toward
  "actionable" (a low/non-dev issue whose action names a code verb is NOT short-circuited).
- **Call-site routing** (`qa-loop-body-step.ts`): the third definitional condition ("all deterministic
  gates PASS/SKIP this cycle") cannot live in the pure predicate (it can't see gate state), so it is
  enforced via a new `hadDeterministicGateSignalThisCycle` flag set at every Test/Lint/Format FAIL site
  (blocking OR advisory). The advisory lint/format FAIL case is the one that matters — it leaves the
  judge's CONCERNS intact yet is a real dev-actionable signal, so such a cycle keeps routing to qa-fix.
- **Terminal plumbing**: `onHaltAt` gained an optional 4th `terminalReason` param (default `'halt'`, so
  all 6 existing call sites are byte-unchanged); only the new escape passes `'concerns-unfixable'`. The
  value was added to BOTH independent declarations — the `pipeline-state.ts` `z.enum` and
  `run-outcome.ts` `NON_ACCEPT_TERMINAL_REASONS` — with a sync-assertion test guarding future drift, and
  a dedicated `classifyRunOutcome` phrase ("the QA judge raised only advisory concerns it could not
  auto-resolve").
- **Integration gap (not in the original plan)**: the spine runs `finaliseStep` unconditionally after the
  QA loop, and its non-accept branch overwrote `terminalReason` with `non-acceptance` (confirmed by PR
  #297's own header). So Option B needed a small `finalise-step.ts` change: the non-accept branch now
  PRESERVES a pre-existing `concerns-unfixable` reason rather than flattening it. Acceptance behaviour is
  unchanged (still bail, still un-accepted). This is why the Files Summary lists `finalise-step.ts`
  (not the plan's `finalise-output.ts`, which is Option A's surface and stayed untouched).

### Testing Results

- **Unit** (`node --experimental-strip-types --test`): 36/36 pass — `qa-loop-check.spec.ts` predicate
  truth table (all-low non-dev → true; empty `top_issues` pinned true; medium/high → false; low+dev →
  false; low+non-dev+code-edit-action → false; non-CONCERNS → false) and `run-outcome.spec.ts`
  (`concerns-unfixable` demotion + the dual-declaration drift guard).
- **Typecheck**: `npm run typecheck` (`tsc --noEmit`) clean.
- **Harness** (`develop-task-fullspine`): the `concerns-unfixable` escape scenario asserts
  `terminalReason === 'concerns-unfixable'`, `qaHalted`, `lastQaGate === 'CONCERNS'`, and qa-fix NOT
  invoked (proving the escape + finalise preservation end-to-end); the regression scenario asserts an
  actionable (dev-owned, medium) CONCERNS DOES invoke qa-fix and does NOT reach `concerns-unfixable`.
  Full fullspine suite re-run to confirm PASS/WAIVED/FAIL scenarios are unchanged.

### Change Log

| Date | Change |
|------|--------|
| 2026-06-30 | Reviewed (review.1 + review.2 → READY TO IMPLEMENT); status Planned → Ready for Development. |
| 2026-06-30 | Implemented Option B: predicate + call-site routing + distinct `concerns-unfixable` terminal + finalise preservation; unit + harness tests green; typecheck clean. Status → Ready for Review. |
| 2026-06-30 | QA PASS (100/100). Adversarial code review surfaced 2 advisory findings (CR-1 first-pass resume guard; CR-2 stale comment) — both fixed. |

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-30
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.58.qa.1.qa-concerns-unfixable-escape.md](./task.58.qa.1.qa-concerns-unfixable-escape.md)
- **Gate File**: [task.58.gate.1.qa-concerns-unfixable-escape.yml](./task.58.gate.1.qa-concerns-unfixable-escape.yml)

### Test Coverage Summary
- **Tests Executed**: 38 unit (incl. predicate truth table + dual-declaration sync assertion) + 16 fullspine harness + typecheck
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No gating issues. Two advisory code-review findings (CR-1: escape now first-pass-only to survive a qa-clarifications resume; CR-2: stale docblock variable name) were fixed during review. Change is additive and conservative — PASS/WAIVED/FAIL behaviour byte-unchanged; acceptance stays gate-authoritative.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `task.58.gate.1.qa-concerns-unfixable-escape.yml`

All Definition of Done criteria verified:
- ✅ **Success Criteria:** 8/8 traced to code + test evidence (AC-traceability DoD agent)
- ✅ **Tests:** 38 unit (predicate truth table + dual-declaration sync) + 16 fullspine harness + typecheck — all green
- ✅ **Security:** PASS — no secrets/exec/secret-logging; auth/crypto/DB/network surface N/A
- ⚠️ **Compliance:** N/A — internal routing; no GDPR/PCI/WCAG/HIPAA surface
- ⚠️ **Docs/Changelog:** N/A — no public API/CLI change; CHANGELOG skipped per convention (matches task.57/PR #297); task doc fully documented
- ✅ **Acceptance:** gate-authoritative (QA gate PASS); `acceptByGate` untouched

**Detailed Verification Log:** See [`task.58.dod.1.qa-concerns-unfixable-escape.md`](./task.58.dod.1.qa-concerns-unfixable-escape.md).

**Task marked as ACCEPTED on:** 2026-06-30
