---
id: task.25
title: "Implement runTestRunnerGate() — deterministic test execution gate before LLM QA judge"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-20
updated: 2026-06-21
completed_date: 2026-06-21
pr_number: 226
estimated_effort_hours: 4
github_issue: 229
---

# Task 25 — Implement `runTestRunnerGate()` — Deterministic Test Execution Gate Before LLM QA Judge

**Review**: ✅ All critical + important recommendations from `task.25.review.1.test-runner-gate.md` implemented 2026-06-20 (injected async runner for NFR9 compliance; compose `classifyTestRun()`; strip-types-safe specs). ✅ review.2 consistency fixes applied 2026-06-20 — see `task.25.review.2.test-runner-gate.md` (Scope block realigned to injected-runner design; plan insertion anchor corrected).

## Overview

Introduce a pure, `@mastra/core`-free function `runTestRunnerGate()` in a new file `src/mastra/pipeline/gates/test-runner-gate.ts`, plus an additive-only `testCommand` field on `workItemStateExtensionSchema`. This is the second of three tasks addressing the "Failure Mode 3 (Blind Verification)" gap identified in the agent-loops.md convergence audit.

**Key Deliverables:**
- `src/mastra/pipeline/gates/test-runner-gate.ts` — pure, `@mastra/core`-free function + zod schema. Executes tests through an **injected async runner** (never host `node:child_process`) and derives the verdict by composing the existing `classifyTestRun()` / `looksLikeNoTests()` helpers from `run-tests.ts`.
- `src/mastra/pipeline/gates/test-runner-gate.spec.ts` — unit tests using a fake injected runner (strip-types-safe)
- Add optional `testCommand: z.array(z.string()).optional()` to `src/mastra/pipeline/state/work-item-extension.ts` (additive-only, CR2-safe)

**Expected Outcome:** A callable `async` gate that runs the repo's test suite through a caller-supplied runner — in production the sandbox seam `runRepoCommand` (NFR9-compliant), in tests a fake — returns literal stdout/stderr on failure, and can be wired into `qa-loop-body-step.ts` (Task 26) to short-circuit LLM invocation when tests are deterministically failing.

> **Review correction (2026-06-20, review.1):** The original spec ran tests via host `execFileSync(testCommand[0], …, { cwd: workingDir })`. That violates **NFR9** — every target-repo command MUST route through `runRepoCommand` → `sandbox.executeCommand`, never host `node:child_process` (`src/mastra/pipeline/workspace/sandbox.ts:48`; `run-tests-tool.ts:10`). It would also be unwireable into the sandbox-based QA loop Task 26 targets and would break the remote-sandbox provider swap. The gate now takes an **injected async runner** and composes the existing `run-tests.ts` verdict helpers.

---

## Motivation

### Current Problems

1. **LLM interpretation variance on test failures** — When tests fail, `qaTaskAgent` reads tool output through LLM interpretation. Different model responses to identical test failure output can produce different severity scores and routing decisions, creating cycle instability and wasted qa-fix iterations.

2. **Failure Mode 3 violation (agent-loops.md §Hybrid Architecture)** — The reference architecture's Runtime Sandbox Gate executes code and returns a literal pass/fail with execution trace. Our QA loop has no mandatory execution gate; the `qaTaskAgent` may or may not run tests via tools, and the LLM decides when.

3. **Token waste on fixable test failures** — If tests fail due to a compile error or broken import, the system invokes the LLM qa-agent, which interprets the failure, writes a finding, and then passes it to `qaFixAgent`. A deterministic gate would pass the raw stack trace directly to `qaFixAgent`, eliminating one full LLM turn.

4. **No independently verifiable test baseline** — There is currently no discrete function that can run the test suite and return a structured result the pipeline can contract against programmatically.

### Benefits of Solution

- **Zero-interpretation test verdict** — `runTestRunnerGate()` returns literal `stdout`/`stderr` (truncated to 4000 chars) on failure; `qaFixAgent` gets the exact compiler/test output without LLM filtering.
- **`SKIP` for repos without runnable tests** — The gate returns `SKIP` when `testCommand` is empty/absent **and** when the suite is empty (`classifyTestRun` → `testStatus: 'none'`, via `looksLikeNoTests`). In both cases the QA loop proceeds to the LLM judge as before. Zero behavioral change for unconfigured/empty repos.
- **Single source of truth for pass/fail** — the verdict is derived from the already-tested `classifyTestRun()` (`pass`/`fail`/`none`) rather than re-implementing exit-code interpretation.
- **Independently testable without host processes** — unit tests inject a fake async runner; no `execFileSync` mocking, no ESM-binding fragility.
- **Additive state field (CR2-safe)** — `testCommand` is optional in the schema; existing LibSQL snapshots without the field deserialize cleanly.

---

## Technical Background

### Current QA Loop Flow (Step 2 → Step 3)

```
Step 2: Cap check
         ↓
Step 3: await qaTaskAgent({ ... })  ← LLM invoked unconditionally
         ↓
         qaTaskAgent optionally uses run-command tool
         ↓ interprets output through LLM
         ↓ produces QaGate with findings
```

### `extractTestCommand()` — Existing Utility

`src/mastra/pipeline/tools/run-tests.ts` exports `extractTestCommand(packageJsonText): string | null`. This function reads the `scripts.test` field from `package.json` text and returns the command string (e.g. `"node --import tsx --test"`). The qa-loop already calls this at Step 2 (line 120 of `qa-loop-body-step.ts`) to run tests inline. However, this is only used by the LLM agents' internal triage step — not as a mandatory pre-judge gate.

### Target Flow (after Tasks 25 + 26)

```
Step 2d: await runTestRunnerGate(runner, state.testCommand)
          (runner = (cmd, args) => runRepoCommand(sandbox, cmd, args)  ← NFR9 sandbox seam, injected by Task 26)
          │
          ├─ SKIP → no testCommand OR empty suite (classifyTestRun → 'none') → fall through to LLM judge
          │
          ├─ PASS → all tests green → fall through to LLM judge
          │
          └─ FAIL → literal test output captured
                   → synthesize QaGate with RUNTIME_GATE finding + rawOutput
                   → skip LLM judge (Step 3) entirely
                   → jump to Step 8 (qaFixAgent receives raw error output)
```

### `testCommand` State Field

The `testCommand: string[]` field will be written by `resolveTaskStep` / `resolveStoryStep` after parsing `package.json` via `extractTestCommand()`. Splitting the command string into segments (e.g. `["node", "--import", "tsx", "--test"]`) is the responsibility of the resolve step (Task 26 wires this); this task only defines the field and the gate function.

### Existing Pattern Reference

- `src/mastra/pipeline/loops/qa-loop-diff.ts` — the closest existing pattern: a pure, `@mastra/core`-free helper co-located in the loops layer. Note: its git execution lives in `qa-loop-body-step`, not in the helper — mirror that separation. `test-runner-gate.ts` owns verdict logic + an injected runner; the sandbox-backed runner is supplied by the caller (Task 26).
- `src/mastra/pipeline/tools/run-tests.ts` → `classifyTestRun()` / `looksLikeNoTests()` — **compose these** for the PASS/FAIL/SKIP verdict (single source of truth). These are zod-free pure helpers, safe to import from `test-runner-gate.ts`.
- `src/mastra/pipeline/tools/run-tests.ts` → `extractTestCommand()` — the upstream source of the command string. Do NOT import it from `test-runner-gate.ts`; the resolve step (Task 26) calls it and writes `state.testCommand`.
- `src/mastra/pipeline/workspace/sandbox.ts` → `runRepoCommand(sandbox, cmd, args)` — the NFR9 execution seam the Task 26 caller wraps as the injected runner. Imported by Task 26's wiring, **not** by this file (keeps the gate `@mastra/core`-free and strip-types-safe).

---

## Scope

### In Scope
- ✅ `src/mastra/pipeline/gates/test-runner-gate.ts` — new file
- ✅ `src/mastra/pipeline/gates/test-runner-gate.spec.ts` — new file
- ✅ Add `testCommand: z.array(z.string()).optional()` to `workItemStateExtensionSchema` in `src/mastra/pipeline/state/work-item-extension.ts`
- ✅ Unit tests (fake injected runner): SKIP (undefined/empty/empty-suite), PASS, FAIL with captured output, 4000-char truncation, runner-args
- ✅ (Optional) Integration test: real `runRepoCommand`/`LocalSandbox` runner in a `.harness.ts` (PASS for `['node','--version']`, FAIL for `['node','-e','process.exit(1)']`)

### Out of Scope
- ❌ Writing `testCommand` to state in resolve steps — Task 26
- ❌ Wiring `runTestRunnerGate()` into `qa-loop-body-step.ts` — Task 26
- ❌ The `StaticGate` (separate Task 24)
- ❌ Parallel test-file-scoped execution (single suite run only)

---

## Breaking Changes

**One additive schema change:** `testCommand: z.array(z.string()).optional()` added to `workItemStateExtensionSchema`.

- **Before:** Field absent from schema; LibSQL snapshots do not contain it
- **After:** Field is optional; existing snapshots without `testCommand` deserialize cleanly (zod `optional()` + LibSQL additive-column semantics — CR2 pattern established by prior additive fields)
- **Impact on consumers:** None — the field is `optional()`. Existing steps that do not write it see `undefined` on read; no behavior change
- **Migration path:** None required. Existing running workflows resume correctly.

---

## Implementation Plan

> Detailed implementation guide: [task.25.plan.test-runner-gate.md](task.25.plan.test-runner-gate.md)

### Phase 1 — Add `testCommand` to state schema (Risk: Low)

**Files to modify:**
- `src/mastra/pipeline/state/work-item-extension.ts`

**Changes:**
- [x] Add `testCommand: z.array(z.string()).optional().describe('Resolved test command segments written by the Phase-0 resolve step. Absent = Test Runner Gate skipped.')` to `workItemStateExtensionSchema` after the existing fields (additive-only, never insert before existing fields)
- [x] Confirm `tsc --noEmit` passes with the new field
- [x] Confirm existing snapshot deserialization is unaffected (optional field, no default) — full suite 959/959 pass

**Dependencies:** None

### Phase 2 — Create `test-runner-gate.ts` (Risk: Low)

**Files to create:**
- `src/mastra/pipeline/gates/test-runner-gate.ts`

**Changes:**
- [x] Define `TestRunnerVerdictSchema` — zod object with `status: z.enum(['PASS','FAIL','SKIP'])`, `actionableFeedback: z.string()`, `rawOutput: z.string().optional()`
- [x] Define `TestRunnerVerdict` type via `z.infer<>`
- [x] Define the runner contract: `export type TestRunner = (cmd: string, args: string[]) => Promise<{ exitCode: number; stdout: string; stderr: string }>` (structurally compatible with `runRepoCommand`'s `CommandResult`; type alias form per biome `useShorthandFunctionType`)
- [x] Implement `async function runTestRunnerGate(runner: TestRunner, testCommand: string[] | undefined): Promise<TestRunnerVerdict>`
  - [x] Empty / absent `testCommand` → return `{ status: 'SKIP', actionableFeedback: 'No test command configured — gate skipped.' }`
  - [x] `const result = await runner(testCommand[0], testCommand.slice(1))`
  - [x] `const summary = classifyTestRun(result)` (compose existing helper)
  - [x] `summary.testStatus === 'none'` → return `{ status: 'SKIP', actionableFeedback: 'No tests found in suite — gate skipped.' }`
  - [x] `summary.testStatus === 'pass'` → return `{ status: 'PASS', actionableFeedback: '' }`
  - [x] `summary.testStatus === 'fail'` → truncate `summary.rawOutput` to 4000 chars; return `{ status: 'FAIL', actionableFeedback: '...literal error output...', rawOutput: truncated }`
- [x] The runner owns timeout/isolation — the gate does NOT call `execFileSync` or set a timeout
- [x] Ensure no `import ... from '@mastra/core'` anywhere in the file (use `import type` only if a `@mastra/core/workspace` type is referenced)
- [x] Imports: `zod`, and `classifyTestRun` from `../tools/run-tests.ts` only — **no `node:child_process`**

**Dependencies:** None (can run in parallel with Phase 1)

### Phase 3 — Create `test-runner-gate.spec.ts` (Risk: Low)

**Files to create:**
- `src/mastra/pipeline/gates/test-runner-gate.spec.ts`

All tests inject a **fake async runner** — `const runner = (cmd, args) => Promise.resolve({ exitCode, stdout, stderr })`. No `execFileSync`, no `node:test` mocking of `node:child_process`. The spec imports only the gate + `zod` → loads cleanly under `node --experimental-strip-types` (the `npm test` runner).

- [x] Unit test — SKIP (no command): `await runTestRunnerGate(neverCalledRunner, undefined)` → `status: 'SKIP'` (runner not invoked)
- [x] Unit test — SKIP (empty array): `await runTestRunnerGate(neverCalledRunner, [])` → `status: 'SKIP'`
- [x] Unit test — SKIP (empty suite): fake runner returns exit 0 + a `looksLikeNoTests` stdout (e.g. `"no test files found"`) → `status: 'SKIP'`
- [x] Unit test — PASS: fake runner returns `{ exitCode: 0, stdout: 'ok', stderr: '' }` → `status: 'PASS'`, empty `actionableFeedback`
- [x] Unit test — FAIL: fake runner returns `{ exitCode: 1, stdout: 'FAIL: test-a', stderr: 'assertion failed' }` → `status: 'FAIL'`, `rawOutput` contains both streams
- [x] Unit test — FAIL truncation: fake runner returns >10k chars of stdout → `rawOutput` ≤ ~4100 chars
- [x] Unit test — runner args: assert the gate calls the runner with `(testCommand[0], testCommand.slice(1))`
- [ ] (Optional) Integration test: drive a real `LocalSandbox` runner (`runRepoCommand`) against a temp dir — PASS for `['node','--version']`, FAIL for `['node','-e','process.exit(1)']`. Lives in a `.harness.ts` if it pulls `@mastra/core` (strip-types cannot load that). _(Deferred — optional; 7 unit tests give 100% branch coverage of `runTestRunnerGate()`.)_
- [x] Validate each result against `TestRunnerVerdictSchema.parse()`

**Dependencies:** Phase 2 complete

---

## Files Summary

### New Files
1. ✅ `src/mastra/pipeline/gates/test-runner-gate.ts` — async gate function (injected runner) + zod schema; composes `classifyTestRun()`
2. ✅ `src/mastra/pipeline/gates/test-runner-gate.spec.ts` — 7 unit tests with a fake injected runner (strip-types-safe); optional real-sandbox integration test in a `.harness.ts` if it pulls `@mastra/core`

### Modified Files
3. ✅ `src/mastra/pipeline/state/work-item-extension.ts` — add `testCommand` field (additive-only, ~3 lines)

---

## Testing Strategy

### Unit Tests (fake injected runner)
- **Scope:** All `runTestRunnerGate()` branches — SKIP (undefined/empty/empty-suite), PASS, FAIL, truncation, runner-args
- **Approach:** Inject a fake async `runner` returning fixed `{ exitCode, stdout, stderr }`; no `node:child_process`, no `mock.method`
- **Command (canonical):** `node --experimental-strip-types --test src/mastra/pipeline/gates/test-runner-gate.spec.ts` — the spec MUST pass under strip-types because `npm test` uses it. (`node --import tsx --test …` also works but is not the regression gate.)
- **Strip-types constraint:** the spec imports only the gate + `zod`; the gate imports only `zod` + `classifyTestRun` (no `@mastra/core` value import). [Source: test-runner-strip-types-constraints]
- **Target:** 100% branch coverage of `runTestRunnerGate()`

### Optional Integration Test (real sandbox runner)
- **Scope:** drive a real `runRepoCommand`/`LocalSandbox` runner — PASS for `['node','--version']`, FAIL for `['node','-e','process.exit(1)']`
- **Placement:** if it imports `@mastra/core/workspace`, it lives in `test-runner-gate.harness.ts` (run via `npm run harness`), NOT the strip-types spec
- **Purpose:** confirm the gate composes correctly with the production runner end-to-end

### Type Checking
- **Command:** `npx tsc --noEmit`
- **Key verification:** `testCommand` field in `workItemStateExtensionSchema` is optional and `string[]` typed; downstream consumers that read `state.testCommand` get correct type inference

### Full Suite Regression
- **Command:** `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"`)
- **Target:** full suite green — no regression from the schema addition; the new spec loads under strip-types

---

## Success Criteria

### Functional
- [x] `await runTestRunnerGate(runner, undefined)` → `{ status: 'SKIP' }` (runner not invoked)
- [x] `await runTestRunnerGate(runner, [])` → `{ status: 'SKIP' }` (runner not invoked)
- [x] Empty suite (runner exit 0 + `looksLikeNoTests` output) → `{ status: 'SKIP' }`
- [x] Passing suite → `{ status: 'PASS', actionableFeedback: '' }`
- [x] Failing suite → `{ status: 'FAIL', rawOutput: <literal stderr/stdout>, actionableFeedback: <human-readable wrapper> }`
- [x] `rawOutput` capped at 4000 characters (no unbounded string in state)
- [x] Gate invokes the runner with `(testCommand[0], testCommand.slice(1))`
- [x] Verdict derives from `classifyTestRun()` (no re-implemented exit-code interpretation)
- [x] `testCommand` field added to `workItemStateExtensionSchema` as `z.array(z.string()).optional()`

### Code Quality
- [x] `node --experimental-strip-types --test test-runner-gate.spec.ts` → all 7 tests PASS
- [x] `tsc --noEmit` → 0 errors
- [x] `biome lint` → 0 errors, 0 warnings (new files diagnostic-clean)
- [x] Zero `import ... from '@mastra/core'` **and zero `node:child_process` import** in the gate
- [x] `TestRunnerVerdictSchema.parse(result)` succeeds for every return path

### Migration
- [x] `npm test` (full suite) → no regressions; existing snapshot tests unaffected by schema addition (959/959 pass)

---

## Risk Assessment

### LOW RISK
1. **Schema additive field breaks existing snapshots**
   - Risk: LibSQL snapshot row does not contain `testCommand`; deserialization fails
   - Probability: Very Low (`z.optional()` without a default means Zod treats missing key as `undefined`, which is correct behaviour)
   - Impact: Medium (would block any resuming workflow run)
   - Mitigation: Follow the CR2 pattern established by all prior additive fields (see `workItemStateExtensionSchema` field history); test with a synthetic snapshot that omits `testCommand`
   - Rollback: Remove the field (single line deletion); revert via git

2. **Injected runner has no timeout / blocks indefinitely**
   - Risk: a long-running test suite never returns because the supplied runner enforces no timeout
   - Probability: Low (the production runner `runRepoCommand`/sandbox owns timeout + isolation)
   - Impact: Medium (workflow step appears hung)
   - Mitigation: the **runner contract owns timeout/isolation**; the gate does not. Task 26 supplies a runner with an appropriate `ExecuteCommandOptions` timeout. Because execution is `await`-ed off the host through the sandbox seam, it never blocks the Node event loop with a sync call.
   - Rollback: N/A (timeout is a runner concern)

3. **(Removed) Windows `execFileSync` splitting** — no longer applicable: the gate calls no `execFileSync`. `testCommand` is pre-split by the resolve step; the injected runner handles platform execution.

---

## Rollback Plan

### Immediate Rollback (< 10 minutes)
- **Trigger:** CI failure after merging
- **Steps:**
  1. `git revert <commit-sha>` — removes both new files
  2. Revert the one-line addition to `work-item-extension.ts` (or it is included in the same commit and reverted automatically)
- **Validation:** `npm test` passes; `tsc --noEmit` passes

### Partial Rollback
- If only the schema change causes issues: revert `work-item-extension.ts` only; keep `test-runner-gate.ts` and `.spec.ts` (they have no runtime effect until wired in Task 26)

### Forward Fix
- **When to use:** Timeout too short for a large test suite
- **Approach:** Have the Task 26 caller inject a runner with a longer `ExecuteCommandOptions` timeout (timeout is a runner concern, not the gate's); no change to `runTestRunnerGate(runner, testCommand)` and no consumers to update until Task 26

---

## Progress Tracking

### Phase 1: Add `testCommand` to state schema
- [x] Field added to `workItemStateExtensionSchema` (additive-only position)
- [x] `tsc --noEmit` clean after addition
- [x] `npm test` shows no snapshot deserialization errors

### Phase 2: Create `test-runner-gate.ts`
- [x] `TestRunnerVerdictSchema` defined
- [x] `TestRunnerVerdict` type defined
- [x] `TestRunner` runner-contract type defined (type alias per biome `useShorthandFunctionType`)
- [x] `async` signature `(runner, testCommand) => Promise<TestRunnerVerdict>`
- [x] SKIP branch implemented (undefined/empty command AND `classifyTestRun` → 'none')
- [x] PASS branch implemented (`classifyTestRun` → 'pass')
- [x] FAIL branch implemented ('fail', stdout/stderr capture, 4000-char truncation)
- [x] Composes `classifyTestRun()`; zero `@mastra/core` AND zero `node:child_process` imports confirmed

### Phase 3: Create `test-runner-gate.spec.ts`
- [x] Unit test: SKIP (undefined)
- [x] Unit test: SKIP (empty array)
- [x] Unit test: SKIP (empty suite — `looksLikeNoTests` output)
- [x] Unit test: PASS (fake runner exit 0)
- [x] Unit test: FAIL with output capture (fake runner non-zero exit)
- [x] Unit test: FAIL output truncated to ≤ ~4100 chars
- [x] Unit test: runner invoked with `(cmd, args.slice(1))`
- [ ] (Optional) Harness: real sandbox runner PASS/FAIL _(Deferred — optional)_

### Quality Gates
- [x] `node --experimental-strip-types --test test-runner-gate.spec.ts` → all 7 PASS
- [x] `tsc --noEmit` clean
- [x] `biome lint` clean
- [x] `npm test` (full suite) → no regressions (959/959 pass)

---

## Dev Agent Record

**Start Date:** 2026-06-21
**Completion Date:** 2026-06-21
**Status:** Ready for Review

### Implementation Summary

Implemented `runTestRunnerGate()` — a pure, `@mastra/core`-free deterministic test-execution gate — plus an additive `testCommand` field on `workItemStateExtensionSchema`. The gate executes the repo test suite through an **injected async runner** (NFR9-compliant: the production caller wraps `runRepoCommand`/sandbox; tests inject a fake) and derives PASS/FAIL/SKIP by composing the existing `classifyTestRun()` helper — no re-implemented exit-code interpretation.

### Implementation Approach

- **Phase 1 — schema:** Added `testCommand: z.array(z.string()).optional()` to `workItemStateExtensionSchema` as the new last field (after `qaClarificationAnswers`, before the closing `});`). Additive-only/CR2-safe: optional with no default, so existing LibSQL snapshots deserialize cleanly (verified — full suite green).
- **Phase 2 — gate:** `test-runner-gate.ts` exports `TestRunnerVerdictSchema` (zod), `TestRunnerVerdict` (z.infer), `TestRunner` (the runner-contract type), and `async runTestRunnerGate(runner, testCommand)`. Branches: absent/empty `testCommand` → SKIP (runner not invoked); `classifyTestRun().testStatus === 'none'` → SKIP; `'pass'` → PASS; `'fail'` → FAIL with `rawOutput` truncated to 4000 chars + a `... (output truncated)` marker. Runner invoked as `runner(testCommand[0], testCommand.slice(1))`. Timeout/isolation are the runner's concern. Imports: `zod` + `classifyTestRun` from `../tools/run-tests.ts` only.
- **Phase 3 — spec:** 7 unit tests with a fake async runner (no `node:child_process`, no module mocking). Loads cleanly under `node --experimental-strip-types` (the `npm test` runner). Every assertion validates the result against `TestRunnerVerdictSchema.parse()`.

### Key Decisions

- **`TestRunner` is a `type` alias, not an `interface`.** The plan specified an interface with a call signature, but the project's biome config flags that with `useShorthandFunctionType` (a safe-fix `info`). Converted to a type alias to keep the new code fully diagnostic-clean; the call-signature contract is identical, and `import { type TestRunner }` works unchanged.
- **`.ts` relative-import extensions** used in both new files, matching the adjacent strip-types gates layer (`static-gate.ts`, `run-tests.ts`) — required for `node --experimental-strip-types`. This intentionally differs from the general `coding-standards.md` "no extensions" rule, which targets the bundler-resolution Mastra code.
- **Optional integration/harness test deferred.** The 7 unit tests give 100% branch coverage of `runTestRunnerGate()`; the real-`LocalSandbox` harness was explicitly optional in the plan and is left for Task 26's end-to-end wiring.

### Testing Results

- `node --experimental-strip-types --test test-runner-gate.spec.ts` → **7/7 pass**
- `tsc --noEmit` → **0 errors**
- `biome lint` (new files) → **0 errors, 0 warnings, 0 infos**
- `npm test` (full suite) → **959/959 pass**, 0 regressions (schema addition does not break snapshot deserialization)

### Files Created / Modified

- **Created:** `src/mastra/pipeline/gates/test-runner-gate.ts`
- **Created:** `src/mastra/pipeline/gates/test-runner-gate.spec.ts`
- **Modified:** `src/mastra/pipeline/state/work-item-extension.ts` (+`testCommand` field)

### Deferred Work

- Optional real-sandbox integration harness (`test-runner-gate.harness.ts`) — superseded by Task 26 wiring.

### Change Log

- 2026-06-21 — Implemented `runTestRunnerGate()` + `TestRunner` contract + `TestRunnerVerdictSchema`; added `testCommand` schema field; 7 unit tests. All quality gates green. Status → Ready for Review.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
- **QA Report**: `task.25.qa.1.test-runner-gate.md`
- **Gate File**: `task.25.gate.1.test-runner-gate.yml`
- **Gate Status**: ✅ PASS
- **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 15/15 met (functional, code-quality, migration) — full spec→src traceability
✅ **Unit Tests:** 7 tests via fake injected runner; strip-types-safe; + full suite 959/959
✅ **PR:** #226 (base develop) — QA-approved
✅ **Documentation:** Dev Agent Record complete (CHANGELOG N/A — internal, not yet wired)
✅ **Security Review:** PASS — NFR9 enforced (injected runner, no `node:child_process`), no secrets, bounded output
⚠️ **Compliance Review:** N/A — internal pipeline infra, no GDPR/PCI/WCAG surface
✅ **Performance / Reliability / Maintainability:** PASS

**Detailed Verification Log:** See `task.25.dod.1.test-runner-gate.md`.

**Task marked as ACCEPTED on:** 2026-06-21

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-21
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.25.qa.1.test-runner-gate.md](./task.25.qa.1.test-runner-gate.md)
- **Gate File**: [task.25.gate.1.test-runner-gate.yml](./task.25.gate.1.test-runner-gate.yml)

### Test Coverage Summary
- **Tests Executed**: 7 unit tests (+ full suite 959/959)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Injected-runner design is NFR9-compliant; verdict composes `classifyTestRun()`; additive schema field is CR2-safe with no regression.

---

## QA Artifacts

- QA report: `task.25.qa.1.test-runner-gate.md` ✅
- Quality gate: `task.25.gate.1.test-runner-gate.yml` ✅

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                        |
|------------------|---------------------------------------------------------------|
| 2026-06-21 01:50 | Initial GitHub issue created (#229) — retroactive link; board → Done, Priority P2; merged via PR #226 |
<!-- github-sync-changelog-end -->
