---
id: task.25.review.1
title: "Task Review Report: Task 25 — runTestRunnerGate() Deterministic Test Execution Gate"
type: review
task-ref: task.25.test-runner-gate.md
reviewed: 2026-06-20
review-depth: standard
---

# Task Review Report: Task 25 — `runTestRunnerGate()`

> **Implementation Status**: ✅ All critical + important recommendations implemented in `task.25.test-runner-gate.md` and `task.25.plan.test-runner-gate.md` — 2026-06-20. Optional items (tracker linkage, "≥926" baseline) left as notes.

**Reviewed:** 2026-06-20
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** NEEDS REVISION (core execution model conflicts with NFR9 — fixes scoped and applied)

---

## Executive Summary

The task is well-structured (template-complete, strong risk/rollback sections, clear scope boundaries with Tasks 24/26). However, its central design — running the target repo's test suite via **host `execFileSync`** — directly violates the codebase's **NFR9 sandbox-isolation invariant** and makes the gate unwireable into the very QA-loop flow Task 26 is meant to wire it into. A secondary issue: the gate's PASS/FAIL/SKIP logic re-implements already-tested code in `run-tests.ts`. Both were resolved interactively and the corrected design is recorded below.

**Critical Issues:** 1 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 5/10 (as-written) → 8/10 (with applied fixes)
**Recommendation:** NEEDS REVISION → READY after the applied corrections

---

## User Decisions & Clarifications

### Q1 (Execution model — Critical): The gate runs target-repo tests via host `execFileSync`, violating NFR9 and blocking Task 26 sandbox wiring. How should it execute?
- **User Decision:** **Injected async runner.** `runTestRunnerGate(runner, testCommand)` where `runner: (cmd, args) => Promise<{ exitCode; stdout; stderr }>`. Stays pure & strip-types-safe (no `node:child_process` import), async. Task 26 injects a `runRepoCommand`/sandbox-backed runner; unit tests inject a fake.
- **Impact:** Gate becomes `async`, returns `Promise<TestRunnerVerdict>`. No host process execution. The entire `execFileSync` mocking-fragility risk the plan flagged disappears. The gate now matches the established "pure logic helper + sandbox execution in the body step" split.

### Q2 (Reuse — Important): How should the gate relate to existing `classifyTestRun()` / `looksLikeNoTests()` in `run-tests.ts`?
- **User Decision:** **Compose existing helpers.** Verdict derives from `classifyTestRun()`; the gate adds only gate-specific shaping (SKIP, 4000-char `rawOutput` truncation, `actionableFeedback` wrapper).
- **Impact:** Eliminates a second source of truth for "did tests pass". The gate's `none` → SKIP mapping reuses `looksLikeNoTests()` semantics rather than re-deriving them.

### Q3 (Output): Comprehensive report vs action plan?
- **User Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** PASS (with one metadata gap)

### Important
- **`github_issue: ~`** — the task has no linked tracker issue. Per the review protocol this is an Important gap. Tracker sync is opt-in; not created during this review. Run `/sync-github-task` (or `/create-task` linkage) when ready.

### Optional
- None. All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, QA Artifacts). Filename follows `task.25.test-runner-gate.md` convention. No unfilled placeholders.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (all cited files/utilities exist) — but one **architectural conflict** and one **duplication**.

### 🚨 Critical — NFR9 violation (host `execFileSync` for target-repo tests)

- **Location:** Overview; Technical Background "Target Flow"; Phase 2 (task lines 144–151); plan Phase 2 code (lines 61–95); Success Criteria; Risk Assessment.
- **Issue:** The gate executes the target repo's test command via `execFileSync(testCommand[0], testCommand.slice(1), { cwd: workingDir })` — host `node:child_process`. The codebase enforces a hard invariant: **every target-repo command (tests/build/install/lint) MUST route through `runRepoCommand` → `sandbox.executeCommand`, never host `node:child_process` (NFR9)**.
- **Evidence:**
  - `src/mastra/pipeline/workspace/sandbox.ts:48` — *"EVERY target-repo command (tests/build/install/lint) must call this … never host `node:child_process` (NFR9: untrusted repo code never runs in the Mastra host process)."*
  - `src/mastra/pipeline/tools/run-tests-tool.ts:10` — the existing test tool *"routes execution through runRepoCommand (never host child_process)."*
  - `src/mastra/pipeline/loops/qa-loop-body-step.ts` `runRepoTests()` — runs the suite via `runRepoCommand(sandbox, cmd, args)`, **not** host exec. This is the exact function Task 26 would wire the gate beside.
  - `instruction-baselines.ts:126/187/222` — agents are told they "hold NO host node:child_process."
  - A host-exec gate also breaks the remote-sandbox provider swap (`SYNTACT_SANDBOX_PROVIDER`) — for untrusted repos there is no host clone to `execFileSync` against.
- **Recommendation (per Q1):** Inject an async `runner`. Gate signature:
  ```typescript
  export interface TestRunner { (cmd: string, args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>; }
  export async function runTestRunnerGate(
    runner: TestRunner,
    testCommand: string[] | undefined,
  ): Promise<TestRunnerVerdict>
  ```
  Task 26 injects `(cmd, args) => runRepoCommand(sandbox, cmd, args)`. No `node:child_process` import in the gate. Unit tests pass a fake runner.

### ⚠️ Important — Duplication with `run-tests.ts`

- **Location:** Phase 2 verdict logic (PASS/FAIL/SKIP branching).
- **Issue:** `classifyTestRun(result, coverageConfigText)` already maps `{exitCode, stdout, stderr}` → `testStatus: 'pass' | 'fail' | 'none'`, and `looksLikeNoTests()` already detects empty suites. The task re-implements this from scratch.
- **Recommendation (per Q2):** Compose: call `classifyTestRun()` to get `testStatus`, then map `pass→PASS`, `fail→FAIL`, `none→SKIP`; layer the gate-specific `rawOutput` truncation (4000) and `actionableFeedback` wrapper on top. Single source of truth for pass/fail.

### ⚠️ Important — `SKIP` semantics: "no command" vs "no tests"

- **Issue:** As written, SKIP means only "no `testCommand` configured." But `classifyTestRun` yields `none` when a command exists yet the suite is empty (`looksLikeNoTests`). After composing (Q2), the gate should map **both** "absent/empty `testCommand`" **and** `testStatus: 'none'` → SKIP, so an empty-but-configured suite does not register as PASS or FAIL.
- **Recommendation:** State both SKIP triggers explicitly in Phase 2 and Success Criteria.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (resolved by Q1/Q2 rework)

### Important
- **Phase 2 sync signature** — `runTestRunnerGate(workingDir, testCommand): TestRunnerVerdict` (synchronous) is incompatible with the async sandbox seam. Must become `async (runner, testCommand): Promise<TestRunnerVerdict>`.
- **Phase 3 tests** — the plan itself flags (lines 194, 207) that `t.mock.method` on `node:child_process` may not intercept the ESM binding, with a wrapper/injectable-executor fallback. The injected-runner design (Q1) **removes this risk entirely**: tests inject a fake async runner; the integration tests become "fake runner returning exit 0 / exit 1" or a real `runRepoCommand` against a temp sandbox. Update Phase 3 accordingly — drop the `execFileSync` mock tests.

### Optional
- The integration tests `['node', '--version']` / `['node', '-e', 'process.exit(1)']` were valid only under host exec. With an injected runner they become unnecessary at the unit level; an optional integration test can drive a real `LocalSandbox` runner.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

### Important
- **Test run-command vs regression gate mismatch** — the task's per-file command is `node --import tsx --test …` (lines 189, 218), but `npm test` (the full-suite regression gate, Success Criteria line 225) runs `node --experimental-strip-types --test "src/**/*.spec.ts"`. The spec **must load under `--experimental-strip-types`** (the stricter runner), which forbids `@mastra/core` value imports. The injected-runner design keeps the gate/spec zod-only (runner typed via a local interface, or `import type` for any `@mastra/core/workspace` types) → strip-types-safe. Make the strip-types constraint explicit and prefer it as the canonical run command.

### Optional
- **"≥ 926 tests"** baseline (lines 203, 225) is a brittle absolute count that decays. Recommend "full suite green — no regression from the schema addition" instead of a fixed number.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (one risk reframed)

- The three documented LOW risks are reasonable. **Risk 2 (`execFileSync` timeout blocks the workflow thread)** is moot under the injected-runner design — the sandbox runner owns timeout/isolation, and execution is `await`-ed off the host. Replace it with: *"runner contract — the injected runner must enforce its own timeout; the gate does not."* **Risk 3 (Windows `execFileSync`)** is also moot once the gate no longer calls `execFileSync`.
- Schema-additive risk (Risk 1) and the rollback plan are accurate and well-aligned with the CR2 pattern (verified against `workItemStateExtensionSchema` — the field is the next additive extension, correctly placed last).

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. Replace host `execFileSync` with an **injected async runner**; gate becomes `async runTestRunnerGate(runner, testCommand): Promise<TestRunnerVerdict>`, no `node:child_process` import. (Q1)

### Should Fix (Important) — 3
1. **Compose `classifyTestRun()` / `looksLikeNoTests()`** instead of re-implementing PASS/FAIL/SKIP. (Q2)
2. Map **both** absent `testCommand` **and** `testStatus: 'none'` → SKIP.
3. Make the spec **`--experimental-strip-types`-safe**; drop the `execFileSync` mock tests in favour of fake-runner injection; standardise the documented run command.

### Consider (Optional) — 2
1. Replace the "≥ 926 tests" baseline with "no regression."
2. Link a tracker issue (`github_issue: ~` → run `/sync-github-task`).

---

## Implementation Readiness Assessment

**Score (as-written):** 5/10 — **Score (with applied fixes):** 8/10

| Dimension | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 4/10 (NFR9 conflict) |
| Implementation Clarity | 6/10 |
| Consistency | 6/10 |
| Risk Management | 8/10 |

**Confidence after fixes:** High. The corrections are well-scoped — the schema change, file layout, and test intent are sound; only the execution mechanism and verdict-sourcing change.

**Recommendation:** ⚠️ **NEEDS REVISION** as-written; **READY TO IMPLEMENT** with the applied corrections below.

---

## Next Steps

1. Implement the gate with the injected-runner signature, composing `classifyTestRun()`.
2. Write strip-types-safe specs using a fake runner (no `execFileSync` mock).
3. Keep the additive `testCommand` schema field exactly as planned (verified correct).
4. (Optional) Link a tracker issue before development.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standard depth)
- **Review Date:** 2026-06-20
- **Task File:** `docs/tasks/task.25.test-runner-gate/task.25.test-runner-gate.md`
- **Sources Consulted:** `work-item-extension.ts`, `run-tests.ts`, `run-tests-tool.ts`, `qa-loop-body-step.ts`, `workspace/sandbox.ts`, `qa-loop-diff.ts`, `instruction-baselines.ts`, sibling tasks 24/26/27.
</content>
</invoke>
