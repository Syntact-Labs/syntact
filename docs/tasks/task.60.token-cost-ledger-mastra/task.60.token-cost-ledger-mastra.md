---
id: task.60
title: "Cross-task token-cost ledger for the Mastra develop pipeline"
type: task
description: "Roll up each develop-task/develop-story Mastra-workflow run's already-captured (vendor-neutral) token cost into a cross-task ledger, and harden the per-run report so every terminal — success, failure, halt, and hard error — records a real figure."
category: tooling
status: accepted
priority: Medium
created: 2026-06-30
updated: 2026-06-30
completed_date: 2026-06-30
estimated_effort_hours: 6
risk_level: low
epic: null
assignee: unassigned
github_issue: 304
pr_number: 305
---

# Task 60 — Cross-task token-cost ledger for the Mastra develop pipeline

**Status:** Accepted · **GitHub issue:** [#304](https://github.com/Gamaroff/syntact/issues/304) · **PR:** [#305](https://github.com/Gamaroff/syntact/pull/305)
**Review**: ✅ All review recommendations from `task.60.review.1.token-cost-ledger-mastra.md` implemented 2026-06-30
**DoD**: ✅ Accepted 2026-06-30 — see `task.60.dod.1.token-cost-ledger-mastra.md` (QA gate PASS 95/100)

> Detailed implementation guide: [task.60.plan.token-cost-ledger-mastra.md](task.60.plan.token-cost-ledger-mastra.md)
>
> **Direction change (2026-06-30).** This task was originally scoped to instrument the **Claude Code skill
> orchestrator** via a transcript-reading hook. That approach was dropped during review for two reasons:
> (1) it hard-codes one AI vendor (Claude transcript format, `.claude/` paths, Claude hook events) into a
> durable workflow; (2) it reinvents capture the **Mastra workflow already does vendor-neutrally**. We now
> target the Mastra develop pipeline (`npm run pipeline` / `mastra dev`) — the surface we standardise on.

## 1. Overview

**One-sentence description.** The Mastra develop-task/story workflow already captures total token usage
per run across **every** LLM provider it drives (task.46 counter; task.59 report cell). This task rolls
that per-run total up into a cross-task **ledger** and **hardens** the per-run report so the cost is
recorded on **every** terminal, including hard errors.

**Scope.** The Mastra programmatic pipeline only — native syntact TypeScript under `src/mastra/`. No
skills, no `.claude/` coupling, no cross-repo (agent-skills) work.

**Key deliverables.**
1. A `docs/development/token-cost-ledger.md` cross-task roll-up — one row per work item (id, title, total
   tokens summed across runs, run count, last-run date), upserted at commit and committed with the PR.
2. Every-terminal hardening — the failure/halt/abort report-finalisation hook reads the live
   `requestContext` token counter so a run that hard-errors **before** the commit/finalise terminals still
   stamps a real `Token Cost` figure instead of `unavailable`.

**Expected outcome.** Opening `docs/development/token-cost-ledger.md` shows what each task/story cost in
tokens to completeness; every implementation report carries a real cost line regardless of how the run
ended.

## 2. Motivation

**Current state.**
- The Mastra workflow already aggregates per-run token usage vendor-neutrally: every agent call flows
  through one seam (`generateStructured` → `recordAgentResultUsage`, `require-agent-object.ts`), and usage
  is read structurally as `{inputTokens, outputTokens, totalTokens}` — identical for Gemini (native),
  DeepSeek/GLM/Qwen (OpenModel, Anthropic protocol), and OpenRouter (OpenAI-compatible).
- task.59 already writes that total into each run's implementation-report `Token Cost` row, stamped on the
  success path (`commit-step.ts`) and the graceful failure/halt path (`cleanup.ts`).

**Gaps this task closes.**
- There is **no cross-task roll-up** — you cannot scan what every work item cost to completeness.
- A run that **hard-errors before** commit/finalise leaves the counter on `requestContext` but never copies
  it into `state.tokenUsage`, so its report shows `unavailable` even though usage was tracked.

**Benefits.** Vendor-neutral by construction (Mastra normalises all providers); durable, committed,
cross-task cost visibility; honest cost figures on every terminal.

## 3. Technical Background

**Capture (already built, no change).**
- `src/mastra/pipeline/agents/usage-accounting.ts` — `RunTokenUsage`, `recordRunTokenUsage`,
  `recordAgentResultUsage`, `readRunTokenUsage`, `formatRunTokenCost`; counter held on `requestContext`
  key `pipelineTokenUsage`.
- `src/mastra/tools/develop-story/implementation-report.ts` — `reportSkeleton` seeds the `Token Cost` row;
  `finaliseReport` stamps it (defaults to `unavailable`).

**New / changed.**
- `src/mastra/tools/develop-story/token-cost-ledger.ts` — strip-safe, injectable-I/O, no-throw upsert
  writer. Authoritative per-run records live in a hidden data block (keyed by report stem, idempotent on
  resume); the visible table is rendered from them and aggregated per work item.
- `src/mastra/pipeline/steps/commit-step.ts` — upsert the ledger after `finaliseReport` on the success
  path; push its path onto the staging `scope` so it commits with the PR.
- `src/mastra/pipeline/workspace/cleanup.ts` — the report-finalisation hook reads the live `requestContext`
  counter (already in the hook's `info`) so every non-success terminal stamps a real figure.

## 4. Scope

**In scope.**
- ✅ Cross-task ledger writer + its invocation at the success/commit terminal (committed with the PR).
- ✅ Every-terminal report-cost hardening (read `requestContext` in the finalisation hook).
- ✅ Unit tests (ledger create / upsert-no-dup / multi-run sum / malformed-tolerant; hardening path).

**Out of scope.**
- ❌ The Claude Code skill-orchestrator surface (interactive `/develop-task` runs) — deliberately dropped.
- ❌ Any change to how token usage is **captured** (task.46/task.59 already do it).
- ❌ Real-money (USD) conversion / per-model pricing — tokens only (a possible later task).
- ❌ Committing the ledger on a **failed** run (failure terminals don't commit; the per-run *report*
  already carries the hardened figure, and the committed ledger aggregates committed runs).

## 5. Breaking Changes

None. The ledger is a new generated file. The hardening only changes which source the failure hook reads
the (already-rendered) cost cell from; `readRunTokenUsage` is narrowed to a read-only store (additive).

## 6. Implementation Plan

> Detailed implementation guide: [task.60.plan.token-cost-ledger-mastra.md](task.60.plan.token-cost-ledger-mastra.md)

**Phase 1 — Ledger writer (Low risk).**
- [x] `token-cost-ledger.ts`: `upsertTokenCostLedger` (strip-safe, injectable I/O, no-throw). Hidden data
      block keyed by `runId` (report stem) → idempotent on resume; visible table aggregated per work item.

**Phase 2 — Wire success-path upsert (Low risk).**
- [x] `commit-step.ts`: upsert after `finaliseReport`; add the ledger path to the staging `scope` so it
      commits with the PR. Best-effort (never fails the commit).

**Phase 3 — Every-terminal hardening (Low risk).**
- [x] `cleanup.ts` `createReportFinalisationHooks`: read `readRunTokenUsage(info.requestContext)` (the live
      counter) with a `state.tokenUsage` fallback, so hard-error terminals stamp a real figure.

**Phase 4 — Tests (Low risk).**
- [x] `token-cost-ledger.spec.ts` (create / upsert / multi-run sum / idempotent resume / malformed / pipe
      sanitisation / round-trip). `cleanup.spec.ts` hardening test (requestContext path).

**Phase 5 — Docs (Low risk).**
- [x] Note the ledger under `docs/development/pipeline-runner.md` (the ledger file also self-documents).

## 7. Files Summary

**Core implementation**
- ✅ `src/mastra/tools/develop-story/token-cost-ledger.ts` — new ledger writer
- ✅ `src/mastra/pipeline/steps/commit-step.ts` — success-path upsert + staging
- ✅ `src/mastra/pipeline/workspace/cleanup.ts` — every-terminal hardening (hook reads requestContext)
- ✅ `src/mastra/pipeline/agents/usage-accounting.ts` — `readRunTokenUsage` narrowed to a read-only store
- ✅ `docs/development/token-cost-ledger.md` — new roll-up (generated on first pipeline run)

**Tests**
- ✅ `src/mastra/tools/develop-story/token-cost-ledger.spec.ts`
- ✅ `src/mastra/pipeline/workspace/cleanup.spec.ts` — added the requestContext-hardening case

## 8. Testing Strategy

**Unit.** Ledger: create / upsert-no-duplicate / multi-run sum / idempotent same-runId / malformed-file
tolerance / pipe sanitisation / parse-render round-trip. Hardening: failure terminal with no
`state.tokenUsage` but a live `requestContext` counter → real figure. All strip-safe (`node
--experimental-strip-types --test`).

**Integration / manual.** `npm run pipeline -- --kind task --file <ref>` on a trivial task → report
`Token Cost` populated + a ledger row appears; re-run → the row updates (Runs=2, summed) not duplicated.
Force an early hard error → report still shows a real figure. Run once with `MODEL_TIER_CODE=openmodel/<id>`
to confirm provider-neutral summing.

**Performance.** N/A — one small file read/write at finalisation.

## 9. Success Criteria

**Functional**
- [x] A cross-task ledger has one row per work item; `Total tokens` is summed across its runs.
- [x] Re-running a work item upserts (no duplicate row); a resumed commit stage does not double-count.
- [x] Every non-success terminal (incl. hard error) stamps a real `Token Cost` in the report (not
      `unavailable`) when usage was tracked.

**Code quality**
- [x] Ledger module is strip-safe (`@mastra/core`-free, injectable I/O) and never throws on finalisation.
- [x] Full unit suite green (1322 tests); `tsc --noEmit` clean.

**Migration / compatibility**
- [x] Additive — existing reports/behaviour unaffected; the ledger is a new file.

## 10. Risk Assessment

**LOW — ledger write/stage churn.** The ledger sits outside the work-item dir; its path is explicitly added
to the staging scope. *Mitigation:* idempotent upsert (keyed by report stem); best-effort try/catch so a
ledger hiccup never fails the commit.

**LOW — failed-run ledger persistence.** Failed runs don't commit, so the cross-task ledger only persists
committed (success) runs. *Mitigation (accepted):* the per-run *report* carries the hardened cost on every
terminal; the ledger is explicitly a committed-runs roll-up (documented in Scope).

## 11. Rollback Plan

**Immediate (< 1 hour).** Revert the three `src/mastra/` edits + remove `token-cost-ledger.ts`; the report
cost (task.59) and the per-run counter (task.46) are untouched, so behaviour returns to HEAD. The generated
`docs/development/token-cost-ledger.md` can be deleted.

**Forward fix.** Prefer adjusting the writer's parse/degradation path over reverting — it already
re-bootstraps on a malformed file and never throws.

## QA Testing Results

**QA Status**: PASS · **QA Engineer**: QA Engineer · **Testing Date**: 2026-06-30
**Quality Score**: 95/100 · **Gate Decision**: PASS

> Post-merge review — PR [#305](https://github.com/Gamaroff/syntact/pull/305) was already merged before QA ran; review performed against the merged change-set.

### QA Report
- **Full Report**: [task.60.qa.1.token-cost-ledger-mastra.md](./task.60.qa.1.token-cost-ledger-mastra.md)
- **Gate File**: [task.60.gate.1.token-cost-ledger-mastra.yml](./task.60.gate.1.token-cost-ledger-mastra.yml)

### Test Coverage Summary
- **Tests Executed**: full unit suite — 1322/1322 pass; `tsc --noEmit` 0 errors; lint warnings-only
- **Phases Verified**: 5/5
- **Critical Issues**: 0 (1 LOW advisory — caller-dependent write no-throw, non-blocking)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No correctness bugs. Hardening seam confirmed regression-free (empty counter still degrades to `unavailable` via the `calls === 0` guard). One non-blocking future recommendation: wrap the ledger `write()` in try/catch internally to make the no-throw guarantee self-contained.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED · **Accepted:** 2026-06-30

All Definition of Done criteria verified:

- ✅ **Success Criteria:** all functional + code-quality criteria met (ledger upsert/sum/idempotency; every-terminal hardening; strip-safe module)
- ✅ **Tests & PR:** PR [#305](https://github.com/Gamaroff/syntact/pull/305) merged; full unit suite 1322/1322; `tsc --noEmit` 0 errors; lint warnings-only
- ✅ **Documentation:** `docs/development/pipeline-runner.md` updated; ledger self-documents
- ✅ **Security:** PASS — token counts only (no prompt content); pipe/newline sanitisation
- ⚠️ **Compliance:** N/A — internal developer tooling (no GDPR/PCI/WCAG surface)
- ✅ **QA Gate:** PASS (95/100)

**Detailed Verification Log:** [task.60.dod.1.token-cost-ledger-mastra.md](./task.60.dod.1.token-cost-ledger-mastra.md)
