---
id: task.46
title: "Pipeline runner: surface token cost + fix Stage-8 commit epic-less id-display glitch"
status: accepted
category: enhancement
priority: Low
created: 2026-06-26
updated: 2026-06-27
completed_date: 2026-06-27
estimated_effort_hours: 6
risk_level: low
epic: null
assignee: unassigned
depends_on: null
github_issue: 266
pr_number: 268
---

# Task 46 — Runner token-cost accounting + Stage-8 epic-less id-display fix

> **Source:** FIX-5 from the task.39 controlled dogfood run.

**GitHub Issue**: [#266](https://github.com/Gamaroff/syntact/issues/266)

**Review**: ✅ Review #1 recommendations implemented 2026-06-26. Re-reviewed in `task.46.review.2.runner-token-cost-and-log-glitch.md` and `task.46.review.3.runner-token-cost-and-log-glitch.md` (2026-06-26) — all technical claims re-verified against live source; Phase 2 reuses the existing tested `pr-title.ts` kind/label helper. Status promoted to `ready-for-development`.

## 1. Overview

Two small observability gaps the task.39 run surfaced:
1. The interactive runner (`scripts/pipeline.ts`) does not surface **token cost** for a run — there is no per-run total to budget an unattended multi-item sweep against. (Its final summary currently prints only the run `status` — see `scripts/pipeline.ts:217`; not even wall-clock is recorded.)
2. The Stage-8 commit step rendered `commit — ?.1 on feature/task.1.eslint-prettier-config`. **This is not a missing work-item-id interpolation** — the `.1` *is* the correctly-interpolated work-item id. The leading `?` comes from `${state.epicId ?? '?'}` (`src/mastra/pipeline/steps/commit-step.ts:67`): tasks legitimately have no parent epic, so the epic segment falls back to `?`. The real defect is the **display format for the epic-less (task) case** — a task should not render a meaningless `?.` prefix.

   The same `${state.epicId ?? '?'}.${...}` expression also feeds the **commit-message prompt** at `commit-step.ts:72` (``Compose the final Conventional-Commit message for story ${state.epicId ?? '?'}.${...}``), so for a task the prompt literally reads *"for story ?.1"* — both the wrong id format **and** the word "story" applied to a task. This shapes the real commit message, not just a log line. (Related to task.44's id-bleed; this task fixes only the epic-less display in the shared commit step.)

## 2. Motivation

- Without a token total, the sweep go/no-go cost gate (task.39 §9 performance) can't be evaluated programmatically.
- The `?.1` rendering is a correctness signal that the shared commit step has no epic-less display path — it leaks an empty epic segment into both the Stage-8 log **and** the actual commit message, and miscalls a task a "story".

## 3. Technical Background

- Runner: `scripts/pipeline.ts` — add a per-run token total to the final summary. **Mastra's `WorkflowResult` does not expose token usage** (verified: the result discriminated union carries `status`/`result`/`input`/`steps`/tracing only — no `usage`/`totalTokens`). Usage *is* available inside individual agent/model calls but is not propagated to the workflow result contract, so a total must be **actively aggregated** — wire a counter that the agent calls feed (e.g. via `requestContext` accumulation or a per-call usage hook). This is not a one-line additive log; see Phase 1.
- Stage-8 commit step: the affected line is in the **shared** factory step `src/mastra/pipeline/steps/commit-step.ts` (parameterized and used by **both** the story and task pipelines — *not* under `src/mastra/pipelines/develop-task/`). Two interpolation sites to fix:
  - **L67** — the `[pipeline:stage-8] commit — ${state.epicId ?? '?'}.${...} on ${storyBranch}` log line.
  - **L72** — the commit-message prompt (``... for story ${state.epicId ?? '?'}.${...}``).
  Introduce an epic-less display path that renders `task.{workItemId}` for a task and `{epicId}.{workItemId}` for a story, and use it in both sites; replace the hard-coded "story" wording with a work-item-kind-aware label. **Reuse the existing tested helper** `src/mastra/pipeline/tools/pr-title.ts`, which already solves exactly this for the create-pr title: `resolveWorkItemKind({ workItemKind, epicId })` (with the `workItemKind ?? (epicId ? 'story' : 'task')` fallback) plus `kind === 'task' ? workItemId : ` + "`${epicId}.${workItemId}`" + ` and a `'Task'`/`'Story'` label. It is a pure module (strip-types-safe, co-located `pr-title.spec.ts`) — import `resolveWorkItemKind` directly or factor out a tiny shared `workItemLabel`/number helper so the commit step and the PR title share one source of truth. Coordinate with task.44 if the same id source feeds both.

## 4. Scope

**In scope.** Print a per-run token total (and ideally per-stage) in the runner's final output; fix the epic-less id display in the shared Stage-8 commit step at **both** the log line (`commit-step.ts:67`) and the commit-message prompt (`commit-step.ts:72`), including the "story"→work-item-kind-aware wording.

**Out of scope.** Cost dashboards/persistence; the broader id-bleed fix (task.44). Note: because the fix lives in the *shared* commit step, it necessarily affects the story pipeline's output too — that is intended (the epic-less branch is a no-op for stories, which always have an `epicId`), not a regression.

## 5. Breaking Changes

None — additive logging + a log-string fix.

## 6. Implementation Plan

### Phase 1 — Token accounting (Risk: Medium)
Usage is **not** on `WorkflowResult`, so this phase wires real aggregation, not a log add:
- [x] Choose the seam: accumulate per-call usage into a `requestContext` counter (or a per-call usage hook) that each agent/model invocation in the pipeline feeds. → **Pure `agents/usage-accounting.ts`** holds a counter keyed on the run's shared `requestContext`. Capture is at the universal `generateStructured` choke point (12/14 prod call sites) + the 2 direct `.generate()` calls (`surfaceMapAgent` re-map, `loopAuditAgent`) that bypass it. `requestContext` is the same instance across every step, so it accumulates run-wide.
- [x] Aggregate across the run; expose the total (and per-stage if cheaply available) back to `scripts/pipeline.ts`. → The Stage-8 commit step copies `readRunTokenUsage(requestContext)` into the new optional `state.tokenUsage`, which the single-process runner reads off `RunResult.state`. (Per-stage deferred — not cheaply available without per-stage state writes.)
- [x] Print the per-run token total in the runner's final summary (`scripts/pipeline.ts:217`). → `formatRunTokenUsage(state.tokenUsage)` printed after the status line.
- [x] If a given call genuinely returns no usage, count it as 0 and surface a one-line "partial usage" note rather than a silent undercount. → `callsWithoutUsage` counter; the formatter appends a `⚠ partial: N call(s) reported no usage` note when > 0.

### Phase 2 — Epic-less id display (Risk: Low)
- [x] Reuse `src/mastra/pipeline/tools/pr-title.ts` — it already exports `resolveWorkItemKind` and the exact kind-aware number/label logic. → Added a pure `resolveWorkItemDisplay()` alongside `buildPrTitle`, reusing `resolveWorkItemKind` (one source of truth for kind resolution); covered by 4 new `pr-title.spec.ts` cases.
- [x] In `src/mastra/pipeline/steps/commit-step.ts`, build the kind-aware id (`task.{workItemId}` vs `{epicId}.{workItemId}`) via that helper and use it at L67 (log) and L72 (commit-message prompt); replace the hard-coded "story" wording with the kind-aware term. → `logId` at the log line, `messageRef` (`task.{id}` / `story {epicId}.{id}`) in the commit-message prompt. Story output byte-identical.

### Phase 3 — Verify (Risk: Low)
- [x] Pure-logic verified: `pr-title.spec.ts` asserts `task.{id}` (no `?.`, no "story") vs `story {epicId}.{id}`; `usage-accounting.spec.ts` asserts accumulation + partial-usage + thousands-formatting. Full suite 1163/1163, `tsc --noEmit` clean, Biome lint+format clean.
- [ ] End-to-end harness/live **task** run shows a non-empty token total + Stage-8 `task.{id}`; **story** run unchanged — **deferred to QA/manual** (requires model env + a full pipeline run; the agent-call wiring is harness/manual per §8). The wiring compiles across the whole tree (typecheck green).

## 7. Files Summary

**Added**
- `src/mastra/pipeline/agents/usage-accounting.ts` — pure, strip-types-safe per-run token accumulator (`recordRunTokenUsage` / `recordAgentResultUsage` / `readRunTokenUsage` / `formatRunTokenUsage`; `RUN_TOKEN_USAGE_KEY`).
- `src/mastra/pipeline/agents/usage-accounting.spec.ts` — 12 unit tests.

**Modified**
- `scripts/pipeline.ts` — prints `formatRunTokenUsage(state.tokenUsage)` after the status line.
- `src/mastra/pipeline/steps/commit-step.ts` — Phase 2 (epic-less id via `resolveWorkItemDisplay` at log + commit-message prompt) **and** Phase 1 (writes `readRunTokenUsage(requestContext)` into `state.tokenUsage`).
- `src/mastra/pipeline/tools/pr-title.ts` — added `resolveWorkItemDisplay()` (reuses `resolveWorkItemKind`).
- `src/mastra/pipeline/tools/pr-title.spec.ts` — 4 new `resolveWorkItemDisplay` cases.
- `src/mastra/pipeline/agents/require-agent-object.ts` — `generateStructured` now folds each generate result's usage into the per-run counter when a `requestContext` option is passed (extensionless import → `./usage-accounting.ts` for the strip-types test runner).
- `src/mastra/pipeline/state/work-item-extension.ts` — added optional `tokenUsage` field to the pipeline state schema.
- Threaded `requestContext` into `generateStructured` opts at: `steps/review-story-step.ts`, `steps/resume-detector-gate-step.ts`, `steps/create-pr-step.ts`, `steps/finalise-step.ts`, `loops/develop-loop-body-step.ts` (surface-map, develop, test-triage), `loops/qa-loop-body-step.ts` (code-review, traceability, qa-story, test-triage, qa-fix).
- `loops/develop-loop-body-step.ts` — `recordAgentResultUsage` after the 2 direct `.generate()` calls (surface-map re-map, loop-audit).

## 8. Testing Strategy

Manual/harness run inspecting the runner summary (token total present) and the Stage-8 output. Cover **both** work-item kinds: a task run (expect `task.{id}`, no `?.`, no "story") and a story run (expect `{epicId}.{workItemId}`, unchanged). Where the aggregation seam is unit-testable in isolation (a type-strip-safe helper that sums usage), add a spec; the agent-call wiring itself remains harness/manual. **Phase 2 also gains unit coverage for free**: if the kind-aware label comes from the pure `pr-title.ts` helper (or a small extraction of it), extend `pr-title.spec.ts` to assert the `task.{id}` / `{epicId}.{id}` cases rather than relying solely on the harness for the display fix.

## 9. Success Criteria

- [x] The runner prints a per-run token total in its final summary. (`formatRunTokenUsage(state.tokenUsage)` at `scripts/pipeline.ts`.)
- [x] For a task run, the Stage-8 log line **and** the commit-message prompt render `task.{id}` (no `?.` prefix) and do not call the task a "story". (`resolveWorkItemDisplay`: `logId='task.1'`, `messageRef='task.1'`; asserted in `pr-title.spec.ts`.)
- [x] For a story run, the Stage-8 output is unchanged (`{epicId}.{workItemId}`, still "story"). (`logId='10.1'`, `messageRef='story 10.1'` — byte-identical to pre-task.46; asserted in `pr-title.spec.ts`.)
- [ ] Verified on a harness or live run for both work-item kinds. — **deferred to QA/manual** (model env required). Unit + typecheck + lint green; the wiring compiles tree-wide.

## Implementation Notes (2026-06-26)

**Approach.** Phase 2 first (mechanical reuse of `pr-title.ts`), then Phase 1. The token seam choice: `generateStructured` is the pipeline's universal structured-output choke point (12/14 production agent calls), so instrumenting it once — with `requestContext` threaded in as an option — covers most call sites; the 2 direct `.generate()` calls that bypass it (surface-map re-map, loop-audit) get an explicit `recordAgentResultUsage`. `requestContext` is the same instance across every step in a run, so it accumulates run-wide; the final commit stage copies the total into `state.tokenUsage` (the only surface the single-process runner can read). Per-call honesty via `callsWithoutUsage` → "partial usage" note.

**Verification.** Full suite **1163/1163**, `tsc --noEmit` exit 0, Biome lint + format clean. New unit coverage: `usage-accounting.spec.ts` (12), `pr-title.spec.ts` +4. End-to-end token total on a live task run is QA/manual (the agent-call wiring is harness-only per §8).

**Known limitation.** `state.tokenUsage` is written only on the success path (commit stage); a run that suspends/fails before commit prints "Token usage: unavailable" — acceptable for the sweep-budgeting use case, which runs to completion.

## 10. Risk Assessment

**LOW–MEDIUM** — Phase 2 (id display) is observability-only with no control-flow change. Phase 1 (token aggregation) is **Medium**: it touches every agent/model call site to capture usage and threads a counter through `requestContext`, so a missed call site silently undercounts. The shared commit-step edit also runs in the story pipeline — verify the story path is unchanged (the epic-less branch is a no-op when `epicId` is set).

## 11. Rollback Plan

Revert the commit-step display change and the runner's token-summary additions. Phase 1's aggregation seam is additive (a counter feeding a summary line) and can be reverted independently of Phase 2.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-27
**Quality Score**: 90/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.46.qa.1.runner-token-cost-and-log-glitch.md](./task.46.qa.1.runner-token-cost-and-log-glitch.md)
- **Gate File**: [task.46.gate.1.runner-token-cost-and-log-glitch.yml](./task.46.gate.1.runner-token-cost-and-log-glitch.yml)

### Test Coverage Summary
- **Tests Executed**: full suite 1163/1163 (78 suites); +16 new (usage-accounting 12, pr-title 4)
- **Phases Verified**: 2/2 implementation (Phase 3 = verification; SC4 deferred to manual)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No defects. Adversarial diff code review found no bugs/cleanups. Story output byte-identical; task renders `task.{id}`. SC4 (live/harness run for both kinds) deferred to manual per the task testing strategy — recorded as a non-blocking future action.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All applicable Definition of Done criteria verified:

✅ **Success Criteria:** SC1–SC3 met (token total printed; `task.{id}` for tasks; story unchanged). SC4 (live/harness run) deferred-by-design as a non-blocking follow-up.
✅ **Tests:** full suite 1163/1163; +16 new unit tests; `tsc --noEmit` clean; Biome clean.
✅ **PR Review:** PR #268 → develop; QA gate PASS (90/100) — autonomous-pipeline approval.
✅ **Documentation:** task doc + report + review×3 + QA + gate + DoD updated. CHANGELOG N/A (internal tooling).
✅ **Security:** PASS — no secrets/auth surface; counter holds integer token counts only.
⚠️ **Compliance:** N/A — internal pipeline/dev-tooling change.

**Detailed Verification Log:** See [task.46.dod.1.runner-token-cost-and-log-glitch.md](./task.46.dod.1.runner-token-cost-and-log-glitch.md).

**Task marked as ACCEPTED on:** 2026-06-27
