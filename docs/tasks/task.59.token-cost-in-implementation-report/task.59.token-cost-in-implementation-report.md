---
id: task.59
title: "Document per-run token cost in the implementation report"
type: task
description: "Add a durable Token Cost row to the pipeline's generated implementation report so every committed run record shows its token cost, stamped on every terminal."
category: tooling
status: accepted
priority: Medium
created: 2026-06-30
updated: 2026-06-30
completed_date: 2026-06-30
pr_number: 303
estimated_effort_hours: 4
risk_level: low
epic: null
assignee: unassigned
github_issue: 300
---

# Task 59 — Document per-run token cost in the implementation report

**Status:** Accepted · **GitHub issue:** [#300](https://github.com/Gamaroff/syntact/issues/300)

**Review**: ✅ All review findings from `task.59.review.1.token-cost-in-implementation-report.md` addressed 2026-06-30 (verdict: READY TO IMPLEMENT)

> Detailed implementation guide: [task.59.plan.token-cost-in-implementation-report.md](task.59.plan.token-cost-in-implementation-report.md)
>
> Natural sibling of PR #297 (runner terminal-outcome reconciliation + token-usage on non-commit
> terminals). That PR made the runner *print* the token total correctly on every terminal; this task makes
> it *durable* by recording it in the committed run artifact.

## 1. Overview

**One-sentence description.** Add a `Token Cost` row to the pipeline's generated implementation report
header so every committed run record shows what the run cost in tokens.

**Scope.** The implementation-report tooling and its stamping at run finalisation (all terminals).
Reuses the existing `formatRunTokenUsage` / `readRunTokenUsage`; no new accounting.

**Key deliverables.**
1. A `Token Cost` row in the report's header metadata table, seeded `⏳ Pending` and stamped at
   finalisation.
2. Wiring at the success terminal (commit step) and the failure/halt/abort/non-acceptance terminal
   (lifecycle cleanup hook) so the row is populated for **every** outcome.
3. Unit tests across the three affected specs.

**Expected outcome.** Opening any run's `task.N.implementation.M.md` (which already ships in the PR diff)
shows a populated `Token Cost` cell matching the runner's stdout total — durable, reviewable cost
visibility per run.

## 2. Motivation

**Current problems.**
- The per-run token total is **ephemeral**: the counter on `requestContext['pipelineTokenUsage']` (fed by
  every agent call via `recordAgentResultUsage`, `require-agent-object.ts:200`) is copied into
  `state.tokenUsage` at the terminal steps and printed **once** to the runner stdout (`scripts/pipeline.ts:229`).
- After the process exits, the total survives only inside the Mastra LibSQL workflow snapshot — there is
  **no human-readable on-disk artifact**. Nothing in the repo or the PR records what a run cost.
- There is therefore no way to review cost trends across runs, or to attribute cost to a specific work
  item after the fact, without re-deriving from the DB.

**Benefits.**
- Durable, committed, per-run cost visibility — in the artifact reviewers already read (the report ships
  in the PR diff).
- Coverage on **every** terminal, including failed/halted/not-accepted runs (where cost matters most and
  the runner stdout may be lost).
- Zero new accounting — reuses the existing formatter and counter.

## 3. Technical Background

**Current.** `formatRunTokenUsage(usage)` (`usage-accounting.ts:107-120`) renders the one-line summary
`Token usage: {total} total ({in} in + {out} out) across {N} agent call(s)` (with a partial-usage warning
suffix and an `unavailable (no agent calls recorded)` sentinel). `state.tokenUsage` is written at three
terminal sites — `commit-step.ts:210` (success), `finalise-step.ts:272` (non-acceptance bail),
`finalise-step.ts:335` (halt/promotion-fail) — and read only by the runner.

The implementation report (`implementation-report.ts`) is a pure, injected-I/O module. `reportSkeleton`
(:55-81) seeds the header table (`Started` / `Finished` / `Final Status`). `finaliseReport` (:373-398)
stamps `Finished` + `Final Status` and flips leftover `⏳ Pending` Pipeline-Progress rows to `n/a` — the
last report write on a run. It is called from `commit-step.ts:129` (success) and the lifecycle hook
`createReportFinalisationHooks` in `cleanup.ts:178-201` (failure/halt/abort/non-acceptance → `Failed`/
`Halted`/`Aborted`).

**Target.** `reportSkeleton` seeds a `Token Cost` row; `finaliseReport` gains an optional `tokenCost`
arg and stamps that cell; the two finalisation call sites pass the cost (from the live `requestContext`
counter on the success path, from `state.tokenUsage` in the hook). A shared `formatRunTokenCost` helper
renders the cell (the existing formatter minus the `Token usage: ` label).

## 4. Scope

**In scope.**
- ✅ `formatRunTokenCost` helper in `usage-accounting.ts`.
- ✅ Seed + stamp the `Token Cost` header row in `implementation-report.ts`.
- ✅ Pass the cost at the commit (success) and cleanup-hook (non-success) finalisation sites.

**Out of scope.**
- ❌ Surfacing cost in the finalise **DoD artifact** / PR comment (`buildDodBody`) — an acceptance-only
  surface that misses failed/halted runs and needs a larger threaded change. Deferred follow-up.
- ❌ Any change to token *accounting* (the counter, the agent-call folding) — only its *presentation*.
- ❌ `finalise-step.ts` — confirmed unnecessary (the non-acceptance bail already writes `state.tokenUsage`
  and the hook already finalises that run's report).

## 5. Breaking Changes

None — API-stable. `finaliseReport`'s new `tokenCost` arg is **optional**; when omitted the cell resolves
to `unavailable`, so existing callers and tests are unaffected. The new seeded header row is additive.

## 6. Implementation Plan

> Detailed implementation guide: [task.59.plan.token-cost-in-implementation-report.md](task.59.plan.token-cost-in-implementation-report.md)

**Phase 1 — Shared formatter (Low risk).**
- [x] Add `formatRunTokenCost(usage)` to `usage-accounting.ts` (reuses `formatRunTokenUsage`, strips the
      `Token usage: ` prefix). Co-located test.

**Phase 2 — Report tooling (Low risk).**
- [x] `reportSkeleton`: seed `| Token Cost | ⏳ Pending |` after the `Final Status` row.
- [x] `finaliseReport`: add optional `tokenCost?: string`; stamp the cell (always fires, defaults to
      `'unavailable'`) before the Pipeline-Progress flip.

**Phase 3 — Wire both terminals (Low risk).**
- [x] `commit-step.ts`: pass `formatRunTokenCost(readRunTokenUsage(requestContext))` into `finaliseReport`.
- [x] `cleanup.ts`: pass `formatRunTokenCost(info.state?.tokenUsage as RunTokenUsage | undefined)`.

**Phase 4 — Tests (Low risk).**
- [x] Update/extend the three specs (see Testing Strategy).

## 7. Files Summary

**Core implementation**
- ✅ `src/mastra/pipeline/agents/usage-accounting.ts` — `formatRunTokenCost` helper
- ✅ `src/mastra/tools/develop-story/implementation-report.ts` — seed + stamp the row
- ✅ `src/mastra/pipeline/steps/commit-step.ts` — pass cost on the success terminal
- ✅ `src/mastra/pipeline/workspace/cleanup.ts` — pass cost on the non-success terminal

**Tests**
- ✅ `src/mastra/pipeline/agents/usage-accounting.spec.ts`
- ✅ `src/mastra/tools/develop-story/implementation-report.spec.ts`
- ✅ `src/mastra/pipeline/workspace/cleanup.spec.ts`

## 8. Testing Strategy

**Unit (`node --experimental-strip-types --test`):**
- `usage-accounting.spec.ts` — `formatRunTokenCost`: prefix stripped for a populated usage;
  `unavailable (no agent calls recorded)` for `undefined`.
- `implementation-report.spec.ts` — skeleton seeds `| Token Cost | ⏳ Pending |`; new test that
  `finaliseReport` stamps a provided cost; existing omitted-arg finalise + idempotency tests stay green
  (row resolves to `unavailable`).
- `cleanup.spec.ts` — Halted/Failed fixture: set `state.tokenUsage` and assert the stamped cell; assert
  `unavailable` when absent.

**Integration / regression.** No fullspine/harness spec asserts report *body* content, so the change is
contained to the three unit specs. Run `npm run harness` (or the develop-task fullspine harness in
isolation) to confirm no regression.

**Performance.** N/A — no hot-path change (a single string render at finalisation).

## 9. Success Criteria

**Functional**
- [x] Every generated report (success and non-success) shows a populated `Token Cost` header cell.
- [x] The success-path cell matches the runner's stdout total for the same run.
- [x] A run with no recorded usage shows `unavailable (no agent calls recorded)`.

**Code quality**
- [x] `npm run typecheck` clean; `npm test` green (1313/1313, incl. the three specs).
- [x] `implementation-report.ts` stays a pure, relative-import-free, strip-types-safe module.

**Migration / compatibility**
- [x] `finaliseReport` omitted-`tokenCost` behaviour is unchanged for existing callers/tests.
- [x] `assertReportFinalised` success gate is unaffected (it scans only Finished/Final-Status/Pipeline-
      Progress, and `finaliseReport` runs before it).

## 10. Risk Assessment

**LOW — table-cell formatting.** The cost string could contain a `|` and corrupt the markdown table.
*Mitigation:* `formatRunTokenUsage` output is pipe-free (numbers + fixed words); reuse it verbatim. A
spec asserts the rendered cell.

**LOW — leftover placeholder.** A seeded row left as `⏳ Pending` would break the post-finalisation
`doesNotMatch(/⏳ Pending/)` assertions (`implementation-report.spec.ts:283`, `cleanup.spec.ts:213`).
*Mitigation:* the stamp **always** fires (defaults to `'unavailable'`), mirroring how leftover
Pipeline-Progress rows flip to `n/a`.

**LOW — terminal not covered.** A terminal path that doesn't reach commit or the cleanup hook would miss
the cost. *Mitigation:* the hook fires on `onFinish`/`onError` (incl. `bail()`); `state.tokenUsage` is
written on the pre-commit terminals; `undefined` degrades to `unavailable`. Covers all five `FinalStatus`
values.

## 11. Rollback Plan

**Immediate (< 1 hour).** Revert the four source edits; the report loses the row and behaviour returns to
HEAD. *Trigger:* any report-tooling spec regression, or a malformed report table in a live run.

**Partial.** If only the cleanup-hook wiring misbehaves, drop that one call site (success-path coverage
remains) and finish the hook separately.

**Forward fix.** Prefer adjusting the cell render / regex over reverting if the issue is cosmetic.

**Triggers.** Critical: a corrupted report table that breaks `assertReportFinalised` / commit. Non-critical:
the cell shows `unavailable` when a total existed (a wiring gap) — fix forward.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-30
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.59.qa.1.token-cost-in-implementation-report.md](./task.59.qa.1.token-cost-in-implementation-report.md)
- **Gate File**: [task.59.gate.1.token-cost-in-implementation-report.yml](./task.59.gate.1.token-cost-in-implementation-report.yml)

### Test Coverage Summary
- **Tests Executed**: 1313 full suite (53 across the 3 affected specs)
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Adversarial diff code review (Step 3b) returned zero findings and confirmed backward-compatibility of the optional `tokenCost` arg, schema-shape match, sentinel survival, and no double-stamp between terminals. Full regression green (unit 1313/1313, deny-teardown + fullspine harnesses pass).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.59.qa.1.token-cost-in-implementation-report.md`
**Gate File**: `task.59.gate.1.token-cost-in-implementation-report.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** All 7 trace to code + tests (4/4 implementation phases)
✅ **Tests:** Full suite 1313/1313; 3 affected specs 53/53; typecheck + lint clean; deny-teardown + fullspine harnesses pass
✅ **PR:** #303 → develop (QA gate authoritative; autonomous run)
✅ **Documentation:** Task doc updated; JSDoc on new helper + arg; CHANGELOG N/A (internal dev tooling)
✅ **Security:** PASS — pipe-free numeric cell, no secrets, no external-input injection
✅ **Compliance:** N/A — internal dev tooling, no GDPR/PCI/WCAG/HIPAA/SOC2 surface

**Detailed Verification Log:** See [task.59.dod.1.token-cost-in-implementation-report.md](./task.59.dod.1.token-cost-in-implementation-report.md) for complete evidence.

**Task marked as ACCEPTED on:** 2026-06-30
