---
id: task.115.plan
title: "Implementation Plan: Behavior-preserving decomposition of the QA-loop body god-function"
type: plan
task-ref: task.115.qa-loop-body-decomposition.md
---

# Implementation Plan: QA-loop body decomposition

> Requirements and success criteria: [task.115.qa-loop-body-decomposition.md](task.115.qa-loop-body-decomposition.md)

## Overview

This is a **move-lines-not-rewrite-lines** refactor of a single file, `src/mastra/pipeline/loops/qa-loop-body-step.ts`. The `execute` closure inside `createQaLoopBodyStep` (declared L396; `execute` spans **L419–L1893 — 1,475 lines, 78% of the 1,894-line file**) is lifted into **12 named phase functions** in dependency-safe order — the contiguous commit block first, the suspend/resume control flow last. Every unit is one commit, each gated on the full test surface staying green. No logic, ordering, or terminal behavior changes.

The golden rule: if a diff hunk *changes* a line rather than *relocating* it, stop and justify it. The only permitted new code is the `QaCycleContext` type + the `PhaseResult` union (Phase 1) and the thin orchestrator wiring (Phase 6).

**The orchestrator sketch in the task's §3 Target Architecture is NORMATIVE** — it is the control-flow contract. Names may change; the shape may not.

## Landmarks in the current body (measured 2026-07-14 against L396–L1894)

| Region | Lines | Note |
|---|---|---|
| `createQaLoopBodyStep` decl | L396 | 3rd param `testTriageAgent` (L399) defaults to `defaultTestTriageAgent`; the factory passes only 2 args (`create-develop-pipeline.ts:131`) |
| `execute` opens | L419 | closes L1893 |
| Prologue | L419–L596 | arg destructure, per-cycle locals, `qaClarGate` (L462), `resumingClar` (L464–466) |
| `onHaltAt` closure | **L503** | → `suspendOnHalt` (L522). **7 call sites** (re-counted 2026-07-15 — an earlier "8" miscounted this same list): L678 → unit 1, L802 → unit 2, L1454 + L1599 → unit 8, L1657 + L1714 → unit 9, **L1807 → unit 10 `commitPhase`**. Spread across 5 units — *not* concentrated in the gate region (only L678/L802 are). |
| `persistGateOnce(num)` closure | **L580** | → `writeGateFile`. 5 call sites: L1408, L1465, L1506, L1733, L1816 |
| `withStepInfraBoundary(...)` | **L597–L1892** | wraps **the ENTIRE remainder of `execute`** — all gates, git I/O, commits, both suspends. **Not** just the model-calling work. Degrade callback L1857–L1891 → `terminalReason:'infra-error'` |
| Resume demux | L609 / L640 / L669 | `if (qa-gate) / else if (qa-fix) / else (first pass)`. **Inside** the boundary, not at the top of `execute` |
| └ `resumeData = undefined` | L638, L667 | consumed — downstream on-halt sites must suspend fresh (AC4) |
| └ `skipToCommit = true` | **L668** | qa-fix resume only — jumps past Steps 4–8 |
| **First pass = the `else` branch** | **L669–L1397** | ~729 lines. Steps 1, 2, 2b–2f, 3 |
| qa-gate suspend | L1345–L1385 | `suspendForApproval`, returns sentinel `as never` (L1384) |
| `if (!skipToCommit)` | **L1405** | gates Steps 4–8 (L1405–L1733) |
| Steps 4–8 | L1438–L1733 | incl. qa-fix suspend L1666 |
| Steps 9–10 (commit) | L1734–L1814 | runs on **both** paths |
| Steps 11–12 (report tail) | L1815–L1856 | the only contiguous report region |

**`// Step` inventory: 12 numbered steps + 8 sub-steps** (2b, 2c, 2d, 2e, 2f, 5a, 5b, 8b) + 2 suspend markers — not 4. `Step 3` appears **twice** (L1053 guard region, L1278 agent invocation); no numbered `Step 6` distinct from the L1573 escape.

**`resolve*Policy` is a 4-member family resolved at 4 different points**, each interleaved with the gate it governs: `resolveLintPolicy` (L842), `resolveFormatPolicy` (L1032), `resolveCodeReviewPolicy` (L1322), `resolveQaEarlyAcceptPolicy` (L1501). **Do not hoist them into the context** — that changes evaluation timing (the task's MEDIUM RISK #3).

**Reporting is cross-cutting, not a tail block**: `appendToReport` × 10 (L512, 700, 727, 767, 939, 1011, 1018, 1024, 1043, 1137 — most inside the *gate* region), `appendQaCycleLog` × 5 (L1466, 1507, 1549, 1598, 1819), tracker comments L1131/1427/1790, bug reports L1415/1628, `appendGitLedgerRow` L1000/1779. There is **no liftable `reportPhase`**.

> Line numbers are from the 2026-07-14 reading and **will drift** — per project convention (`docs-truth-pass-decay`), re-anchor against the live file at implementation time; treat these as a map, not coordinates.

## Control flow (the contract)

See the flowchart in the task's §3 Technical Background. The two invariants an extraction must not break:

1. **The gate phase IS the `else` branch** — not an unconditional call after a resume. Resume branches set `gate`/`resolved`/`cycleNum` and **fall through to Step 4**; they never return. Calling the gate phase after a resume re-increments the counter (L672) and re-runs the agents — the exact corruption the in-code comment at L600–L608 exists to prevent, and HIGH RISK #1 in the task.
2. **Halt/suspend-capable phases return `PhaseResult`, never a bare `QaGate` — and never `void`.** Seven `onHaltAt` returns (`return (await onHaltAt(...)) as never` — a return from **`execute`**) and two suspend sentinels (L1362, L1680) are spread across units 1, 2, 7, 8, 9 and **10**. A `Promise<QaGate>` has nowhere to put them; dropping them changes terminal behavior, and throwing changes the boundary interaction (non-infra throws are rethrown unchanged, L594–L596).

   > **`commitPhase` is the trap.** Steps 9–10 read like a fire-and-forget tail, but L1807 is `return (await onHaltAt('qa-pr-diverged', ...)) as never`. `commitPhase` must return `Promise<PhaseResult>` and the orchestrator must propagate `halt` — a `Promise<void>` signature silently drops that terminal. This halt has **zero test coverage** (verified 2026-07-15: `qa-pr-diverged` appears nowhere else in the repo; `fetchPrState` at L356 is module-private), so nothing in the suite would catch the mistake. Characterize it in Phase 0.

```ts
export type PhaseResult =
  | { kind: 'gate' }                                  // continue — ctx.gate is set
  | { kind: 'halt';    sentinel: unknown }            // onHaltAt(...) result, propagated verbatim
  | { kind: 'suspend'; sentinel: unknown }            // suspendForApproval(...) sentinel
  | { kind: 'terminal'; statePatch: Partial<WorkItemPipelineState> };  // budget/time-cap preserve-RETURN
```

> **`unknown`, not `never`** (corrected 2026-07-15 while landing it). `never` is uninhabitable — `{kind:'halt', sentinel: x}` is unconstructable for any `x`, so the type would not compile at its first use. The existing `as never` casts apply to the **`execute` return**, not to a field. `unknown` matches the `OnHaltOutcome` precedent (`suspend: unknown`) and the real signatures (`onHaltAt` → `Promise<unknown>`; `suspendForApproval` → `Promise<ApprovalOutcome | unknown>`). **LANDED** — exported from `qa-loop-body-step.ts` above `createQaLoopBodyStep`.

## Extraction map (12 units)

Sized against the measured regions so each lands under the ~250-line cap. `runGatePhase` is the **composition of units 1–7**, not a single ~729-line function.

| # | Unit | Region | ~Lines | Phase |
|---|---|---|---|---|
| 1 | `runPreGateGuards` (Steps 1, 2, 2b) | L669–L773 | 103 | 3 |
| 2 | `runStaticGatePhase` (2c) | L774–L808 | 35 | 3 |
| 3 | `runTestGatePhase` (2d) | L809–L830 | 22 | 3 |
| 4 | `runLintGatePhase` (2e) | L831–L948 | 118 | 3 |
| 5 | `runFormatGatePhase` (2f) | L949–L1052 | 104 | 3 |
| 6 | `runCodeReviewPhase` (Step 3 mapper) | L1053–L1277 | 225 | 3 |
| 7 | `runJudgePhase` (Step 3 judge + qa-gate suspend) | L1278–L1385 | 108 | 3 |
| 8 | `evaluateDecision` (Steps 4, 5, 5a, 5b, 6) | L1438–L1607 | 170 | 4 |
| 9 | `runQaFixPhase` (Steps 7, 8, 8b + qa-fix suspend) | L1608–L1733 | 126 | 4 |
| 10 | `commitPhase` (Steps 9–10) | L1734–L1814 | 81 | **2** |
| 11 | `reportTailPhase` (Steps 11–12) | L1815–L1856 | 42 | 3 |
| 12 | `resumeQaGate` / `resumeQaFix` | L609–L668 | 60 | **5** |

## Phase-by-Phase Implementation Guide

### Phase 0 — Baseline the invariant

**Files to modify:** none (measurement only).

**Exact steps:**
1. Run the **full** test surface and capture output:
   - `qa-loop-body-step.harness.ts` (1,270 lines — the contract)
   - `qa-loop-check.spec.ts` (506), `qa-loop-diff.spec.ts` (202), `qa-decision-ledger.spec.ts` (177), `ledger-debug-gate.spec.ts` (51)
   - **THREE runners gate this file, not two** (settled in Phase 0, 2026-07-15 — the task named the wrong Phase-5 gate twice; only 3 files in `src/` reference `createQaLoopBodyStep`: the factory, `qa-loop-body-step.harness.ts`, and the step itself):
     - ✅ **`npm run e2e:file -- --check`** (`scripts/e2e/run-e2e-file.ts`, CI: `.github/workflows/e2e.yml`) — **THIS is the Phase-5 gate.** `story-qa-clarifications-waiver` (L309) drives `resumeQaGate` + `applyWaiverDecision`; `story-qa-clarifications-fix` (L331) drives `resumeQaFix` + `skipToCommit`. Both round-trip the production spine via `resumeDevelopStoryRun` against committed baselines in `src/mastra/evals/e2e/*.baseline.json`.
     - ✅ `src/mastra/pipelines/develop-story/develop-story-fullspine.harness.ts` (2 tests: a mock spike + the happy path) and `develop-task-fullspine.harness.ts` (16 tests: gate-authoritative, test/lint/static gates, code-review, task.58 escapes) — gate **composition/routing** through the real spine. **Verified NOT to drive resume** — neither references `resumeDevelopStoryRun` or `atSuspend`.
     - ✅ `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts` — the **machinery** shared by the harness and the e2e runner (`createDevelopPipeline` L910, `resumeDevelopStoryRun` L261, `atSuspend` L836–L838). **Declares zero tests; never runs standalone.**
     - ⚠️ `src/mastra/pipelines/develop-story/qa-clarifications-gate.harness.ts` — a **stub replica** ("composes a gate stub that **replicates** `qaLoopBodyStep`'s Task-4 two-suspend-point logic … over STUB qa-story/qa-fix outputs", its L9–L11). It does **not** import the production step, so it **cannot fail on a Phase-5 regression**. Keep it green; do **not** treat it as the gate.
     - ⚠️ `src/mastra/pipeline/gates/on-halt-gate-step.harness.ts` (L161) — "**Mirrors** the uniform 4-branch edit in qa-loop-body-step.ts" (its L93–L94). Gates the shared `suspendOnHalt` primitive, not this file's 7 call sites.
   - Runners: `npm run harness` (`RESUME_WARM_BUDGET_MS=15000 node --import tsx --experimental-test-module-mocks --test "src/**/*.harness.ts"`) and `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`). **Both are glob-wide** — no file-scoped script exists, so each per-unit gate is a full-suite run. Budget for ~12 of them.
2. Run a live dogfood `--kind all`; archive the run report (`docs/testing/`) + `live-trend.jsonl` slice. Record: terminal reasons (task + story), per-cycle gate decisions, qaCycle counts, token/time envelope.
3. Build a coverage checklist of the branches that MUST be exercised before extraction:

   Record **which file** covers each branch, and whether that file drives the **production step** or a replica — a replica ticking the box is a false green.

   | Branch | Covered? | Covered by | Blocks unit |
   |---|---|---|---|
   | First-pass PASS | ? | | 1–7 |
   | CONCERNS→PASS multi-cycle | ? | | 8 |
   | early-accept (residualLow) | ? | | 8 |
   | anti-loop / anti-stagnation guard | ? | | 1 |
   | approval suspend + resume | ? | | **12** |
   | clarifications suspend + resume | ? | | 7, **12** |
   | waiver apply (WAIVED) | ? | | **12** |
   | budget cap HALT (task.105) | ? | | 1 |
   | time cap HALT | ? | | 1 |
   | infra-error terminal (task.96/111) | ? | | 6, 7 |
   | on-halt gate suspend (Story 13.4) | ? | | all (7 sites) |
   | `skipToCommit` bypass of Steps 4–8 | ? | | **12**, 10 |
   | **`qa-pr-diverged` halt (L1807)** | ✅ **CLOSED 2026-07-15** | `qa-loop-body-step.harness.ts` — 4 new `task.115 / Step 10` tests | **10** |
   | **Production resume branches (L609–L668)** | ✅ **COVERED** (not a gap) | `npm run e2e:file` — `story-qa-clarifications-{waiver,fix}` | **12** |

   Both were resolved in Phase 0 (2026-07-15):
   - **`qa-pr-diverged`** was genuinely untested repo-wide. **Closed** with 4 characterization tests stubbing `globalThis.fetch` (`fetchPrState` calls global `fetch` — no module mock or additive export needed), reaching Step 10 via a CONCERNS→qa-fix→commit continue cycle modelled on the task.99 ledger scenario. MERGED/CLOSED→halt vs OPEN/indeterminate→continue is a controlled experiment isolating Step 10. **Phase 2 unblocked.**
   - **Resume branches** are NOT a gap: `qa-loop-body-step.harness.ts` sets `resumeData: undefined` in all 6 fixtures and never enters the demux, and the fullspine harnesses do not drive resume either — but the **e2e suite** does, through the real spine. **Phase 5 unblocked; gate on `npm run e2e:file -- --check`.**

   For every other `?` that resolves to **no**, write a characterization test that pins current behavior **before** that unit is touched. Log any branch you deliberately leave uncovered.

**Exit gate:** all listed tests green; dogfood reference archived; coverage checklist complete **with a named covering file per row**; the two pre-resolved gaps closed.

### Phase 1 — Introduce `QaCycleContext` + `PhaseResult`

**Files to modify:** `qa-loop-body-step.ts`.

**Exact changes:**
1. Define the types near the top of the module:
   ```ts
   interface QaCycleContext {
     // step-execute args (verbatim from the destructured `execute` signature)
     state: WorkItemPipelineState;
     setState: /* existing type */;
     suspend: /* existing type */;
     resumeData: unknown;            // consumed (set undefined) by resume branches — keep that semantic
     // per-cycle derived values currently living as closure locals:
     cycleNum: number;
     workItemKind: 'story' | 'task';
     qaClarGate: /* gatesForStage return */;   // L462
     resumingClar: boolean;                     // L464–466
     storyFileAbs: string; storyDirAbs: string; storyText: string;
     tracker: { postIssueComment: typeof postIssueCommentHook; postPRComment: typeof postPRCommentHook; /* wireQa* */ };
     // policy INPUTS only — NOT resolved policies (see step 2)
     // mutable across the cycle:
     gate?: QaGate;
     resolved?: WorkItemPipelineState;
     skipToCommit: boolean;                     // L668 — qa-fix resume bypasses Steps 4–8
   }
   ```
   Use the **actual** types from the current destructuring — do not invent shapes.
2. **Do NOT hoist the `resolve*Policy` family into the context.** It has 4 members resolved at 4 different points — `resolveLintPolicy` (L842), `resolveFormatPolicy` (L1032), `resolveCodeReviewPolicy` (L1322), `resolveQaEarlyAcceptPolicy` (L1501) — each interleaved with the gate it governs. Hoisting them changes evaluation timing, which is the task's own MEDIUM RISK #3: this phase would *cause* the risk it exists to avoid. The context carries policy **inputs**; each policy stays resolved at its current call site.
3. Define `PhaseResult` (see "Control flow" above). Every phase that can halt or suspend returns it.
4. ~~At the top of `execute`, construct the context from the step args. **Leave every existing statement reading the original locals** — this phase only *adds* the context; it does not yet route anything through it.~~ **SUPERSEDED 2026-07-15 — do NOT do this.** The "additive binding" is only safe for the *immutable* fields. The context also holds **mutable** per-cycle state (`gate`, `resolved`, `cycleNum`, `skipToCommit`); constructing it while ~1,475 lines still read/reassign the closure `let`s means **two sources of truth for the same mutable state**, which silently diverge the moment one side writes. Build `QaCycleContext` **together with `commitPhase`** (Phase 2) — its first consumer — so no such window exists. `PhaseResult` carries no state and was safely landed alone (Phase 1, done).
5. **Watch the type coupling**: `qa-loop-body-step.harness.ts` reaches into `ReturnType<typeof createQaLoopBodyStep>['execute']` (L83/693/1174). An `initCycleContext(args)` that reshapes the destructured `execute` arg is a compile-time break even with identical runtime behavior.
6. Green the full test surface. Commit.

**Why first:** establishes the data-flow vocabulary the later extractions consume, with zero risk (nothing is moved yet).

### Phase 2 — Extract `commitPhase` (unit 10 — contiguous, lowest risk)

**Files to modify:** `qa-loop-body-step.ts`.

**Exact changes:**
0. **Write the `qa-pr-diverged` characterization test first** (Phase-0 carry-over). Drive `fetchPrState` → `MERGED`/`CLOSED` and assert the halt terminal. `fetchPrState` (L356) is module-private, so either `mock.module` the seam it calls or export it additively for the test. **Without this test the whole phase is unguarded** — see step 4.
1. Lift the Step 9–10 block (**L1734–L1814**) verbatim into:
   ```ts
   async function commitPhase(ctx: QaCycleContext): Promise<PhaseResult> { /* moved lines */ }
   ```
   Contents: `workItemCommitScope`, `stageChanges`, `stageFormatHeal`, `buildCommitMessage`, `commitAndPush`, `reportOutOfScopeUntracked`, `appendExcludedUntracked` (L1779 `appendGitLedgerRow`, L1790 `wireQaFixComment`), and the Step 10 PR-diverged check.
2. **Preserve the callback wiring exactly**: the tracker config keeps `postIssueComment: postIssueCommentHook` and `postPRComment: postPRCommentHook` (two of the three real INFERRED indirect edges — passed as values, never called directly). Do not "simplify" them into direct calls.
3. Note this block runs on **both** the normal and `skipToCommit` paths — it sits *outside* the `if (!skipToCommit)` guard (L1405). Keep it there.
4. **`Promise<PhaseResult>`, NOT `Promise<void>`.** L1807 is `return (await onHaltAt('qa-pr-diverged', ...)) as never` — a return from `execute`. Replace the inline block with:
   ```ts
   const c = await commitPhase(ctx);
   if (c.kind === 'halt') return c.sentinel;
   ```
   A `void` signature drops that terminal silently, and (per step 0) **no existing test would catch it**. Green + commit.

**Why second:** it is the **most** contiguous block in the body — no suspend, no branches — so it validates the extraction pattern at low risk. But it is **not** risk-free: it owns one `onHaltAt` return (L1807) with zero pre-existing coverage. Do step 0 first and it becomes the safe pattern-validator it's meant to be.

> **Why not a `reportPhase` first?** Because there isn't one. Reporting is cross-cutting across all 12 steps (see Landmarks) — `appendToReport` alone fires at 10 sites, most inside the *gate* region. Extracting it would mean rewriting 25+ call sites to funnel through a new function, which violates the move-don't-rewrite rule and voids the zero-behavior-change safety argument. Only the Steps 11–12 tail is liftable (unit 11, Phase 3).

### Phase 3 — Extract `reportTailPhase` + the gate units (units 11, 1–7)

**Files to modify:** `qa-loop-body-step.ts`.

**Exact changes:**
1. `reportTailPhase(ctx)` — lift **L1815–L1856** (Steps 11–12: `persistGateOnce`, `appendQaCycleLog`, the continue-path `setState`). This is the **only** contiguous report region; the other 20+ report call sites stay in place and read from the context.
2. Lift units 1–7 (the gate phase, L669–L1385) **one at a time**, in map order. Contents: the static/test/lint/format gates (`runStaticGate`, `runTestRunnerGate`/`runRepoTests`+`buildGateFromTestVerdict`, `runLintGate`+`buildGateFromLintVerdict`+`changedLintFiles`, `runFormatGate`+`buildGateFromFormatVerdict`), the code-review mapping (`mapCodeReviewToTopIssues`, `serializeCodeReview`, `shouldRunCodeReview`), and the judge (`generateStructuredResilient`).
3. **Each returns `PhaseResult`, never a bare `QaGate`.** The gate region holds **2** `onHaltAt` early-returns (L678 → unit 1, L802 → unit 2) and the L1362 suspend sentinel (unit 7) — all returns from **`execute`**, not from the helper. Units 3–6 own no halt/suspend site but still return `PhaseResult` for a uniform composition contract. On `{kind:'gate'}` the caller reads `ctx.gate`; on `halt`/`suspend` it propagates `sentinel` verbatim.
4. The budget/time-cap preserve-RETURN terminals (`return { qaCycleCount, qaHalted:true, lastQaGate:'NONE' }`) belong to unit 1 (`runPreGateGuards`) and surface as `{kind:'terminal', statePatch}`.
5. Green + commit **per unit**.

### Phase 4 — Extract `evaluateDecision` + `runQaFixPhase` (units 8–9)

**Files to modify:** `qa-loop-body-step.ts`.

**Exact changes:**
1. `evaluateDecision(ctx): Promise<PhaseResult>` — lift **L1438–L1607** (Steps 4, 5, 5a, 5b, 6): `isQaGateEarlyAccept`, `isQaGateExit`, `isNonActionableConcerns`, `isGeneratedArtifactFormatConcern(gate, isGeneratedArtifact)` (**keep this HOF call verbatim** — the third real INFERRED edge), `distilGateReason`, and the decision-ledger writes (`buildQaLedgerEntry`, `appendQaLedgerEntry`, `renderDecisionLedger`).
2. `runQaFixPhase(ctx): Promise<PhaseResult>` — lift **L1608–L1733** (Steps 7, 8, 8b + the qa-fix suspend at L1666).
3. **Preserve the `if (!skipToCommit)` guard at L1405** that gates this whole region — the qa-fix resume bypasses it entirely and jumps to Step 9.
4. **Keep the pre-Step-4 side effects in place and in order**: `persistGateOnce` (L1408), `upsertBugReports` (L1415), `wireQaCycleComment` (L1427). They sit inside the guard, before the Step 4/5/8 `onHaltAt` returns can fire, deliberately — so a WAIVED-with-issues exit or a truncated halt still leaves the bug trail on disk.
5. Do not collapse or reorder cases — the descriptor must carry **exactly** what the current inline code decides. Green + commit per unit.

### Phase 5 — Extract the resume branches (unit 12 — highest risk)

**Files to modify:** `qa-loop-body-step.ts`.

**Exact changes:**
1. `resumeQaGate(ctx)` — lift **L609–L639**: `suspendForApproval` + `onResolve`, then `applyWaiverDecision(state.qaStoryGateDraft, resumeData)` → WAIVED-aware `gate`.
2. `resumeQaFix(ctx)` — lift **L640–L668**: `suspendForApproval` + `onResolve`, `gate = state.qaStoryGateDraft`, `skipToCommit = true`.
3. **Preserve verbatim** — this is the idempotency-critical area (Story 13.4/13.8; suspend-from-inside-a-`.dountil` re-executes `execute` from the top on resume):
   - the `if (resumingClar && qaResumePoint === 'qa-gate') / else if (... === 'qa-fix') / else { first pass }` shape — **the gate phase IS the `else`**;
   - the **fall-through to Step 4** — resume branches never return (L638: `// FALL THROUGH to Step 4 onward`);
   - `resumeData = undefined` consumption (L638, L667 — AC4, keeps downstream on-halt sites suspending fresh);
   - `skipToCommit = true` (L668);
   - the demux position **before Step 1** (the counter increment at L672 and the agent runs must not re-fire — see the in-code rationale at L600–L608).
4. Extract **one branch at a time**, re-running **`npm run e2e:file -- --check`** after each micro-move — its `story-qa-clarifications-waiver` / `story-qa-clarifications-fix` scenarios are the ONLY tests that drive these branches through the production spine (settled in Phase 0). **Not** `qa-clarifications-gate.harness.ts` (a stub replica that never imports the step) and **not** the fullspine harnesses (verified: they don't drive resume). Commit per branch so any regression reverts to a working intermediate.

**Do not** change: suspend sentinel propagation (`return (await suspendForApproval(...)) as never`), the spread of the reconstructed `resolved` (markers cleared + `approvalLog` appended via `appendApprovalLog`) vs stale `state`, or the `suspendSchema`/`onResolve` shapes.

### Phase 6 — Thin the orchestrator + verify

**Files to modify:** `qa-loop-body-step.ts`.

**Exact changes:**
1. Reduce `execute` to the **normative orchestrator in the task's §3** — reproduced here as the contract:
   ```ts
   execute: async (args) => {
     const ctx = initCycleContext(args);
     return withStepInfraBoundary(async () => {       // L597–L1892 — wraps EVERYTHING below
       let r: PhaseResult;
       if (ctx.resumingClar && ctx.state.qaResumePoint === 'qa-gate') {
         r = await resumeQaGate(ctx);
       } else if (ctx.resumingClar && ctx.state.qaResumePoint === 'qa-fix') {
         r = await resumeQaFix(ctx);                  // sets ctx.skipToCommit = true
       } else {
         r = await runGatePhase(ctx);                 // the ELSE branch — units 1–7
       }
       if (r.kind === 'halt' || r.kind === 'suspend') return r.sentinel;

       if (!ctx.skipToCommit) {                       // L1405
         const d = await evaluateDecision(ctx);
         if (d.kind === 'halt' || d.kind === 'suspend') return d.sentinel;
         if (d.kind === 'terminal') return d.statePatch;
         const f = await runQaFixPhase(ctx);
         if (f.kind === 'halt' || f.kind === 'suspend') return f.sentinel;
         if (f.kind === 'terminal') return f.statePatch;
       }
       const c = await commitPhase(ctx);              // runs on BOTH paths
       if (c.kind === 'halt') return c.sentinel;      // L1807 qa-pr-diverged — MUST propagate
       return reportTailPhase(ctx);
     }, degradeToInfraError);                         // L1857–L1891
   }
   ```
   **The `withStepInfraBoundary` wrapper is not optional decoration** — it wraps L597–L1892, i.e. every phase call. The orchestrator body *is* the boundary callback.
2. Full test surface green — including the two fullspine harnesses (the real Phase-5 gate) and the two characterization tests added in Phase 0.
3. Second live dogfood `--kind all`; diff against the Phase-0 reference: identical terminal reasons, gate decisions, qaCycle counts within historical variance ({1,2,4,6}), token/time envelope comparable.
4. Record the before/after structure + the dogfood diff in the implementation report. **Do not run `graphify --update` as an acceptance check** — it has a known open defect (replace-on-re-extract silently deletes referenced files' nodes) and would risk corrupting the graph. A manual count of the orchestrator's outbound calls is the safe route; cohesion is a whole-graph metric, so record it as an observation, not a gate.

## Key Patterns and References

- **Move, don't rewrite.** The safety argument rests entirely on relocation. Any semantic edit voids the "zero behavior change" claim and demands its own test.
- **`withStepInfraBoundary` scope** (task.96/111): the boundary opens at **L597** and closes at **L1892** — it wraps the *entire* remainder of `execute`, not just the model-calling work. Every phase function is therefore called from **inside** it, and the orchestrator body *is* the boundary callback. There is no "move a phase inside/outside" decision to make: staying inside is the only correct answer. Its degrade callback (L1857–L1891) emits `terminalReason:'infra-error'`; non-infra errors are rethrown unchanged (L594–L596), so a phase must never convert an early-return into a throw.
- **Resume idempotency** (Story 13.4/13.8): Mastra re-runs `execute` from the top on resume; the `state.qaResumePoint` demux (L609/L640) is the guard, and **the gate phase is its `else` branch**. Resume branches fall through to Step 4 — they never return. This is the one place where "it's just moving lines" is most dangerous — treat Phase 5 with the most care, and gate it on the **fullspine harnesses** (see Phase 5 step 4).
- **A replica is not a gate.** Only 3 files in `src/` reference `createQaLoopBodyStep` (the factory, `qa-loop-body-step.harness.ts`, the step itself). `qa-clarifications-gate.harness.ts` and `on-halt-gate-step.harness.ts` *replicate/mirror* this step's logic over stubs — valuable as pattern documentation, useless as a regression net for this refactor, because they cannot fail when the production step changes. Always ask which tests **import or compose the real step** before trusting a green run.
- **Early-returns are returns from `execute`.** The **7** `onHaltAt` sites and the 2 suspend points return *through* every enclosing phase. This is why phases return `PhaseResult` rather than their nominal value (`QaGate`) — a bare return type silently drops them. **This includes `commitPhase`** (L1807), whose block otherwise looks like a `void` tail.
- **The three INFERRED edges to preserve**: `postIssueCommentHook`, `postPRCommentHook` (callback values in the tracker config), `isGeneratedArtifact` (HOF arg to `isGeneratedArtifactFormatConcern`). These are real indirect wirings AST can't see; a "cleanup" that inlines them would change behavior.
- **The defaulted third param**: `createQaLoopBodyStep(qaAgent, qaFixAgent, testTriageAgent = defaultTestTriageAgent)` (L399) — **`create-develop-pipeline.ts:131`** passes only 2 args (corrected 2026-07-15 from `:176`, which is the `.dountil` wiring). Task.99 made this injectable deliberately; preserve both the param and its default.
- **The `num()` phantom**: ignore — it is a graphify INFERRED false-positive off the `num: number` parameter in `writeGateFile`/`persistGateOnce`. No code corresponds to it.

## Testing Approach

- **Runners — THREE, all glob-wide** (no file-scoped script; every per-unit gate runs whole suites — budget ≈10–12 min per gate × ~12 units). Phase-0 baseline at `4d1b481`, all green:
  - `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"` — **1801/1801**, ~154s. CI: `ci.yml`.
  - `npm run harness` → `RESUME_WARM_BUDGET_MS=15000 node --import tsx --experimental-test-module-mocks --test "src/**/*.harness.ts"` — **77/77** (81 with the task.115 additions), ~450s. CI: `harness.yml`. (see memory `harness-runner-needs-tsx`)
  - `npm run e2e:file -- --check` → drives the real spine vs committed baselines — **PASSED**, 16 scenarios. CI: `e2e.yml`. **The only runner covering the resume branches — do not skip it on Phase 5.**
  - During iteration, scope the harness to one file: `RESUME_WARM_BUDGET_MS=15000 ./node_modules/.bin/tsx --test --test-name-pattern="…" src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` (seconds, not minutes). Run the full three before each commit.
- **Strip-types scope** (memory `test-runner-strip-types-constraints`): `qa-loop-body-step.ts` imports `@mastra/core` (`createStep`), which does **not** load under `--experimental-strip-types` — this file is harness-only (tsx) regardless. The constraint applies to the `*.spec.ts` siblings and any helper they import, **not** to the extracted phase functions. Do not contort the phase signatures for a constraint that doesn't bind here.
  - **Consequence, stated deliberately** (task §4 "Out of scope"): the 12 units land in `npm run harness`, **not** in the per-PR `npm test`. `tech-stack.md`/`coding-standards.md` name pure `@mastra/core`-free siblings as the documented remedy, and this directory is the precedent (`qa-loop-check.ts`, `qa-decision-ledger.ts`). Taking that seam is a *logic* reshaping, not a move-lines lift, so it is out of scope here and left as a natural follow-up once phase boundaries are stable.
- **Per-unit gate**: no unit commit merges without **all three runners** green (`npm test` + `npm run harness` + `npm run e2e:file -- --check`). The replicas (`qa-clarifications-gate.harness.ts`, `on-halt-gate-step.harness.ts`) run under the harness glob — keep them green, but never read their green as evidence about this file.
- **Characterization tests**: any Phase-0 coverage gap is pinned before its branch is touched; these are additive and stay after the refactor. Phase 0 closed the one real gap (`qa-pr-diverged`, L1807 — 4 tests) and established that the resume branches were already covered by e2e.
- **Live invariant**: Phase-0 vs Phase-6 dogfood `--kind all` diff is the final acceptance signal — behavior identity on a real run, not just unit green.
