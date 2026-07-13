---
id: task.26
title: "Wire StaticGate + TestRunnerGate into QA loop with anti-stagnation indicator"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-20
updated: 2026-06-21
completed_date: 2026-06-21
estimated_effort_hours: 8
github_issue: 228
pr_number: 227
---

# Task 26 — Wire `StaticGate` + `TestRunnerGate` into QA Loop with Anti-Stagnation Indicator

**Review**: ✅ All review recommendations from `task.26.review.1.qa-loop-pre-judge-gates.md` implemented 2026-06-21 (3 hallucinated APIs corrected: `QaGate` shape, `runTestRunnerGate` signature, `docHeadings` source; gates moved before the mapper; Static FAIL → direct HALT).

## Overview

Modify `src/mastra/pipeline/loops/qa-loop-body-step.ts` to insert three new sub-steps (2b, 2c, 2d) between the existing Step 2 (cycle cap check) and Step 3 (LLM qa-agent invocation). These sub-steps implement the agent-loops.md Hybrid Architecture's two programmatic code gates and an anti-stagnation indicator, completing the convergence work begun in Tasks 24 and 25.

**Key Deliverables:**
- `qa-loop-body-step.ts` modified: three new inline sub-steps (2b anti-stagnation, 2c Static Gate, 2d Test Runner Gate), inserted on the first-pass path **after `storyText` is read and BEFORE the lite-mode/traceability-mapper block** (so a gate FAIL also skips the mapper LLM call)
- Static Gate FAIL → **direct terminal HALT** via the existing `onHaltAt(...)` helper (a missing doc section is operator/dev-owned, not LLM-fixable; routing it into qa-fix dead-ends at the Step 8b empty-diff HALT)
- Test Runner Gate FAIL → synthesize a **full valid `QaGate`** (`gate: 'FAIL'`, populated `top_issues`) and skip the LLM judge (Step 3); the literal test output reaches `qaFixAgent` via `top_issues[0].finding`
- Both gates PASS/SKIP → LLM judge invoked as before (zero behavioral change)
- Penultimate cycle warning written to implementation report
- `testCommand` resolved from the **sandbox** `package.json` (via `runRepoCommand`) and passed to the Test Runner Gate's injected runner (NFR9 seam)
- Test harness or spec covering the three new paths

**Expected Outcome:** A QA cycle on a structurally broken document HALTs immediately at zero token cost. A cycle with failing tests skips the `qaStoryAgent` judge (and the traceability mapper), routing the literal test output straight to `qaFixAgent` — eliminating ≥1 LLM turn per such cycle. The anti-stagnation indicator alerts operators at cycle 4 (of 5) before the hard cap fires.

---

## Motivation

### Current Problems

1. **Token waste on structural and test failures** — Every QA cycle invokes `qaStoryAgent` (the LLM judge — the factory's generic qa-agent param, used on task runs too) regardless of whether the task document is structurally broken or tests are failing. Tasks 24 and 25 created the gate primitives; this task inserts them into the critical path.

2. **No routing distinction between gate types** — All non-PASS outcomes route identically to `qaFixAgent`. The graph does not distinguish a structural failure (Static Gate → terminal HALT) from a test failure (Test Runner Gate → qa-fix with literal output) from a semantic failure (LLM Judge), meaning `qaFixAgent` receives LLM-interpreted feedback instead of literal error output even for deterministically-detectable test problems.

3. **Silent stagnation before hard cap** — If `qaFixAgent` repeatedly applies ineffective patches, cycles 1–4 complete with no intermediate signal. The operator receives a single `qa-cap` HALT at cycle 5 with no prior warning that stagnation was detected. The reference architecture (agent-loops.md) explicitly logs an anti-loop indicator at the penultimate cycle.

4. **Tasks 24 and 25 are unconnected** — `runStaticGate()` and `runTestRunnerGate()` exist but are not yet called by anything.

### Benefits of Solution

- **Static FAIL → zero-token HALT** — A missing-section/static failure HALTs via `onHaltAt(...)` *before* Step 4, so no LLM (judge, mapper, or triage) runs on that cycle.
- **Test FAIL → ≥1 LLM turn eliminated** — The Static + Test gates run before the `qaStoryAgent` judge AND the `traceabilityMapperAgent` (line ~501); a test FAIL skips both. (Note: a test-FAIL cycle still continues into Step 4 `testTriageAgent` and Step 8 `qaFixAgent` — those remain LLM calls; this is not a zero-token path.)
- **Literal error output to `qaFixAgent`** — When the Test Runner Gate fails, the synthesized `QaGate.top_issues[0].finding` carries the raw (truncated) test output, not an LLM-interpreted summary. This reduces fix hallucinations.
- **Operator early-warning at cycle 4** — Anti-stagnation indicator written to the implementation report and console before the hard cap fires at cycle 5.
- **Zero behavioral change on PASS/SKIP** — When both gates pass or skip, the loop body is byte-behavior-identical to the current implementation.

---

## Technical Background

### Current Step 2 → Step 3 Boundary (qa-loop-body-step.ts)

```typescript
// Step 2 — cycle cap (existing)
if (cycleNum > MAX_QA_CYCLES) {
  return onHaltAt('qa-cap', `...`, '');
}

// Step 3 — LLM qa-agent (existing, always invoked)
const gateOutput = await generateStructured(
  qaStoryAgent, { ... }, qaAgentOutputSchema, requestContext
);
gate = gateOutput;
```

### Target Step Sequence (after this task)

The new sub-steps are inserted **inside the first-pass `else` block**, immediately after `storyText = readFileSync(storyFileAbs, ...)` (current line ~475) and **before** the lite-mode/traceability-mapper block (current line ~477) — so a gate FAIL skips the mapper LLM too:

```typescript
// (inside the first-pass else block — Step 2 cap check already ran above; cycleNum/storyFileAbs/storyText set)

// Step 2b — Anti-stagnation indicator (NEW)
if (cycleNum === MAX_QA_CYCLES - 1) {
  console.warn('[qa-loop] Anti-Loop Indicator ...');
  appendToReport(reportPath, `⚠️ Stagnation warning: cycle ${cycleNum}/${MAX_QA_CYCLES} ...`);
}

// Step 2c — Static Gate (NEW). FAIL → direct terminal HALT (no QaGate synthesized).
const docHeadings = requestContext.get('docHeadings') as Record<string, string> | undefined;
const staticVerdict = runStaticGate(storyFileAbs, {
  requiredDocSections: docHeadings
    ? Object.values(docHeadings)
    : ['Success Criteria', 'Implementation Record', 'Status'],
});
if (staticVerdict.status === 'FAIL') {
  return (await onHaltAt(
    'qa-static-gate',
    `## QA Escalation — Cycle ${cycleNum}: Static Gate FAIL — ${staticVerdict.actionableFeedback}`,
    'FAIL',
  )) as never;
}

// Step 2d — Test Runner Gate (NEW, async, sandbox seam). FAIL → synthesize a FULL QaGate + skip judge.
let skipJudge = false;
const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
if (sandbox) {
  const pkg = await runRepoCommand(sandbox, 'cat', ['package.json']);
  const cmdStr = extractTestCommand(pkg.stdout);            // null when no/stub test script
  const testCmd = cmdStr ? cmdStr.split(/\s+/) : undefined;
  const testVerdict = await runTestRunnerGate(
    (cmd, args) => runRepoCommand(sandbox, cmd, args),       // NFR9 seam — gate spawns no host process
    testCmd,
  );
  if (testVerdict.status === 'FAIL') {                       // status is 'PASS' | 'FAIL' | 'SKIP'
    gate = buildGateFromTestVerdict(testVerdict, cycleNum);  // full valid QaGate (see below)
    skipJudge = true;
  }
}

// Step 3 — LLM qa-agent (GUARDED — only when the Test Runner Gate did not FAIL)
if (!skipJudge) {
  // ... existing lite-mode/mapper block, then qaStoryAgent.generate(...) → gate = out.gate ...
}
// Steps 4–12: unchanged — consume `gate` identically (the synthesized gate is a valid QaGate)
```

### `storyFileAbs` / `state.resolvedStoryFile`

The sub-steps run **after** `storyFileAbs` is assigned (first-pass body, line ~473 `storyFileAbs = maybeStoryFile`). Pass `storyFileAbs` directly to `runStaticGate` — no need to re-read `state.resolvedStoryFile`. (`state.resolvedStoryFile` is the same underlying field, generic over story/task runs.)

### `docHeadings` — read from `requestContext`, NOT `state`

There is **no `state.docHeadings` field**. `docHeadings` is a **request-context** value (`requestContext.set('docHeadings', ...)` in `resolve-task-step.ts:67`; read via `requestContext.get('docHeadings')` in `dev-record-tool.ts:71`). Read it with `requestContext.get('docHeadings')` and `Object.values(...)` the labels, falling back to the hardcoded section list. (Confirm the `DocHeadings` shape — values are the heading-label strings.)

### `testCommand` Resolution

The Test Runner Gate runner reads `package.json` **through the sandbox** (`runRepoCommand(sandbox, 'cat', ['package.json'])`), exactly like the existing `runRepoTests()` helper (line ~119) — NOT host `readFileSync(path.join(workingDir, 'package.json'))`. `extractTestCommand()` returns `null` for an absent or stub (`"no test specified"`) script; in that case pass `testCmd = undefined` and the gate returns `SKIP`. The `state.testCommand` field (added in Task 25) exists but is not yet populated; using it as a cache is deferred.

### Synthesized `QaGate` for the Test Runner Gate FAIL

The Static path no longer synthesizes a gate (it HALTs). The **Test Runner** path must build a **full, valid `QaGate`** — the real type (`qa-gate-output.ts:28-61`) requires every field below, and Step 11 `writeGateFile → serializeGateYaml(gate)` reads all of them. The verdict field is **`gate`** (not `status`), issues live in **`top_issues`** (not `findings`), and `SEVERITY` is **`low | high | medium`** (no `'critical'`):

```typescript
function buildGateFromTestVerdict(v: TestRunnerVerdict, cycleNum: number): QaGate {
  return {
    schema: 1,
    story: `${epicId}.${storyId}`,
    story_title: 'Test Runner Gate failure',
    gate: 'FAIL',
    status_reason: 'Deterministic Test Runner Gate failed before the LLM judge.',
    reviewer: 'Test Runner Gate',
    updated: new Date().toISOString(),
    top_issues: [{
      id: `TEST-${cycleNum}`,
      severity: 'high',
      finding: v.actionableFeedback,              // literal (truncated) test output → reaches qa-fix
      suggested_action: 'Fix the failing tests; see the literal output above.',
      suggested_owner: 'dev',
    }],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 0,
    evidence: { tests_reviewed: 0, risks_identified: 1, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: { status: 'PASS', notes: '' },
      performance: { status: 'PASS', notes: '' },
      reliability: { status: 'FAIL', notes: 'Tests failing' },
      maintainability: { status: 'PASS', notes: '' },
    },
  } satisfies QaGate;
}
```

Validate with `satisfies QaGate` (or `qaGateSchema.parse(...)`). `prioritizeIssues(gate.top_issues, gate.nfr_validation)` (Step 8) will surface `top_issues[0]` to `qaFixAgent`.

---

## Scope

### In Scope
- ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — add Steps 2b, 2c, 2d; guard Step 3; add imports
- ✅ Anti-stagnation warning at `cycleNum === MAX_QA_CYCLES - 1`
- ✅ Static Gate (Task 24) wired in **before** the lite-mode/mapper block; FAIL → direct terminal HALT via `onHaltAt(...)`
- ✅ Test Runner Gate (Task 25) wired in via the sandbox runner seam; FAIL → synthesize full `QaGate` + `skipJudge = true`
- ✅ Gate-type differentiated routing: Static FAIL → HALT; Test FAIL → skip Step 3 (and mapper) → qa-fix with literal output
- ✅ Both gates PASS/SKIP → existing Step 3 behaviour unchanged
- ✅ Test coverage for the three new paths (harness or spec extension)
- ✅ Synthesized `QaGate` validated with `satisfies QaGate` against the real `qa-gate-output.ts` shape (`gate`, `top_issues`, `nfr_validation`, …)

### Out of Scope
- ❌ Populating `state.testCommand` from resolve steps (deferred; Task 26 reads `package.json` via the sandbox inline)
- ❌ Modifying `resolveTaskStep` or `resolveStoryStep`
- ❌ The `TaskDoD` schema seam (separate Task 27)
- ❌ Changes to `qa-loop-check.ts`, factory, or agent definitions
- ❌ Changing `MAX_QA_CYCLES` value

---

## Breaking Changes

No external API changes. `qa-loop-body-step.ts` is an internal step; its `inputSchema`, `outputSchema`, `stateSchema`, and `resumeSchema` are unchanged. The new code is additive sub-steps within the existing `execute` function.

**Behavioral change (intentional):** A cycle with a structurally broken doc HALTs before any agent runs; a cycle with failing tests no longer invokes `qaStoryAgent` (the LLM judge) or the traceability mapper. This is the desired behavior.

---

## Implementation Plan

> Detailed implementation guide: [task.26.plan.qa-loop-pre-judge-gates.md](task.26.plan.qa-loop-pre-judge-gates.md)

### Phase 1 — Add imports and `skipJudge` variable (Risk: Low)

**Files to modify:**
- `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Changes:**
- [x] Add `import { runStaticGate } from '../gates/static-gate';` at the top import block (after existing gate imports)
- [x] Add `import { runTestRunnerGate } from '../gates/test-runner-gate';` after the static-gate import; also `import type { TestRunnerVerdict } from '../gates/test-runner-gate';` (used by the exported `buildGateFromTestVerdict` helper)
- [x] Verify `extractTestCommand` is already imported from `'../tools/run-tests'` (line 15) — it is, no new import needed
- [x] Verify `runRepoCommand` is already imported from `'../workspace/sandbox'` (line 14) — it is; used for the sandbox seam + package.json read
- [x] Verify `WorkspaceSandbox` type is already imported from `'@mastra/core/workspace'` (line 4) — it is, for the `requestContext.get('sandbox')` cast
- [x] `readFileSync` (line 7) is NOT used for package.json here (sandbox path) — no change

**Dependencies:** Tasks 24 and 25 merged

### Phase 2 — Insert Steps 2b, 2c, 2d (Risk: Medium)

**Files to modify:**
- `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Changes:**
- [x] Locate the insertion point: inside the first-pass `else` block, **after** `storyText = readFileSync(storyFileAbs, 'utf8')` (line 529) and **before** the lite-mode/mapper block. This placement ensures a gate FAIL skips the `traceabilityMapperAgent` LLM call as well as `qaStoryAgent`.
- [x] Declare `let skipJudge = false;` at the start of the inserted block (the Static path returns via HALT and never reaches Step 3)
- [x] Insert **Step 2b** (anti-stagnation warning):
  ```typescript
  // ── Step 2b ── Anti-stagnation indicator ──────────────────────────────────
  if (cycleNum === MAX_QA_CYCLES - 1) {
    console.warn(
      `[qa-loop] Anti-Loop Indicator: stagnant failure pattern at cycle ` +
      `${cycleNum}/${MAX_QA_CYCLES} — escalation imminent on next cap.`,
    );
    appendToReport(
      reportPath,
      `⚠️ Stagnation warning: QA cycle ${cycleNum} of ${MAX_QA_CYCLES} — ` +
      `escalation is imminent if this cycle does not PASS.`,
    );
  }
  ```
- [x] Insert **Step 2c** (Static Gate → direct HALT on FAIL):
  ```typescript
  // ── Step 2c ── Static Gate (zero tokens) ─────────────────────────────────
  const docHeadings = requestContext.get('docHeadings') as Record<string, string> | undefined;
  const staticVerdict = runStaticGate(storyFileAbs, {
    requiredDocSections: docHeadings
      ? Object.values(docHeadings)
      : ['Success Criteria', 'Implementation Record', 'Status'],
  });
  if (staticVerdict.status === 'FAIL') {
    // A missing doc section is operator/dev-owned, not LLM-fixable — HALT directly
    // (routing to qa-fix dead-ends at the Step 8b empty-diff HALT). [review.1 Q2]
    return (await onHaltAt(
      'qa-static-gate',
      `## QA Escalation — Cycle ${cycleNum}: Static Gate FAIL — ${staticVerdict.actionableFeedback}`,
      'FAIL',
    )) as never;
  }
  ```
  - [x] `runStaticGate` returns `{ status: 'PASS' | 'FAIL', failedCheck?, actionableFeedback }` — matched exactly
- [x] Insert **Step 2d** (Test Runner Gate → synthesize full `QaGate` on FAIL):
  ```typescript
  // ── Step 2d ── Test Runner Gate (async; NFR9 sandbox seam) ────────────────
  const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  if (sandbox) {
    const pkg = await runRepoCommand(sandbox, 'cat', ['package.json']);
    const cmdStr = extractTestCommand(pkg.stdout);          // null on absent/stub script
    const testCmd = cmdStr ? cmdStr.split(/\s+/) : undefined;
    const testVerdict = await runTestRunnerGate(
      (cmd, args) => runRepoCommand(sandbox, cmd, args),     // gate spawns no host process
      testCmd,
    );
    if (testVerdict.status === 'FAIL') {                     // 'PASS' | 'FAIL' | 'SKIP'
      console.log(`[qa-loop] Test Runner Gate FAIL (cycle ${cycleNum})`);
      gate = buildGateFromTestVerdict(testVerdict, cycleNum); // full valid QaGate — see Technical Background
      skipJudge = true;
    }
  }
  ```
  - [x] Implement `buildGateFromTestVerdict` per the Technical Background literal — verdict field is `gate: 'FAIL'`, issues in `top_issues`, `nfr_validation` populated, `severity: 'high'` (no `'critical'`); exported for the harness
  - [x] Use `satisfies QaGate` to catch field-name mismatches at compile time
- [x] Guard Step 3 (the lite-mode/mapper block + `qaStoryAgent.generate(...)` + qa-gate suspend) with `if (!skipJudge) { ... }`
  - The `gate` variable is `let gate!: QaGate` (definite-assignment assertion). When `skipJudge` is true, `gate` holds the synthesized verdict; when false it is assigned `out.gate` in Step 3 as before
  - Step 4 onward consumes `gate` identically (the synthesized object is a valid `QaGate`, so `writeGateFile`/`serializeGateYaml`/`prioritizeIssues` all work)

**Dependencies:** Phase 1 complete

### Phase 3 — Test coverage (Risk: Low)

**Files to create/modify:**
- `src/mastra/pipeline/loops/qa-loop-body-step.spec.ts` (new) OR extend existing harness if one exists

**Changes:**
- [x] Prefer the existing `*.harness.ts` pattern (sibling gates use it) — `qa-loop-body-step.ts` imports `@mastra/core/workflows`, which does NOT load under the strip-types `npm test` runner; driven via `node --import tsx --test` and kept out of the strip-types glob. [project memory: test-runner-strip-types-constraints, harness-runner-needs-tsx]
- [x] Test scenario A: Static Gate FAIL path — full-execute integration test with `resolvedStoryFile` → temp doc missing `## Implementation Record`; `qaStoryAgent`/`qaFixAgent` stubs throw if called (judge + same-block mapper bypassed); asserts the step returns `qaHalted === true`, `lastQaGate === 'FAIL'`, `terminalReason === 'halt'`
- [x] Test scenario B: Test Runner Gate FAIL path — Static Gate passes (all sections present); failing fake runner → `runTestRunnerGate` FAIL; `buildGateFromTestVerdict` asserted schema-valid with `gate.gate === 'FAIL'`, `gate.top_issues[0].id === 'TEST-3'`, and `finding` carrying the literal output
- [x] Test scenario C: Both gates PASS/SKIP — complete doc passes Static Gate; absent test command → `runTestRunnerGate` SKIP (never sets `skipJudge`), so the judge path is retained

**Dependencies:** Phase 2 complete

---

## Files Summary

### Modified Files
1. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — add imports, Steps 2b/2c/2d, guard Step 3

### New Files
2. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` — 3 new test scenarios (`.harness.ts`, not `.spec.ts`: the file imports `@mastra/core` via the step under test, so it runs under `npm run harness` / `node --import tsx --test`, not the strip-types `npm test` glob)

### Unchanged Files (consumed)
- `src/mastra/pipeline/gates/static-gate.ts` — imported from Task 24
- `src/mastra/pipeline/gates/test-runner-gate.ts` — imported from Task 25
- `src/mastra/pipeline/state/work-item-extension.ts` — `testCommand` field from Task 25 available but not yet written (deferred)

---

## Testing Strategy

### Unit/Integration Tests (Phase 3)
- **Approach:** Create a lightweight spec or harness that drives the `createQaLoopBodyStep` factory with a synthetic state, using mocked agents and real gate functions
- **Command:** `node --import tsx --test src/mastra/pipeline/loops/qa-loop-body-step.spec.ts`
- **Key assertions:** Static FAIL → HALT (no agent called); Test FAIL → `qaStoryAgent` NOT called + `gate.top_issues[0].id` starts `'TEST-'`; correct `skipJudge` routing

### Full Suite Regression
- **Command:** `npm test`
- **Target:** ≥ 926 tests pass + new spec tests pass
- **Key concern:** Existing QA loop tests must not regress — all PASS-path behavior is unchanged

### Type Checking
- **Command:** `npx tsc --noEmit`
- **Key verification:** `gate = { ... } satisfies QaGate` catches any field name mismatches; `skipJudge` is correctly typed as `boolean`

### Manual Smoke (optional)
- Trigger a QA cycle on a task doc missing `## Implementation Record` — confirm console shows `[qa-loop] Static Gate FAIL` and no LLM call is made

---

## Success Criteria

### Functional
- [x] Static Gate FAIL → neither `qaStoryAgent` nor `traceabilityMapperAgent` is invoked; the step returns a terminal HALT (`qaHalted === true`, `lastQaGate === 'FAIL'`) with a `## QA Escalation — … Static Gate FAIL` report entry — *harness scenario A (full execute; judge stub throws if called)*
- [x] Test Runner Gate FAIL (Static Gate PASS) → `qaStoryAgent` is not invoked; synthesized `gate.gate === 'FAIL'`; `gate.top_issues[0].id` starts with `'TEST-'`; `gate.top_issues[0].finding` contains the literal test output; loop continues into qa-fix — *harness scenario B (`buildGateFromTestVerdict` + `qaGateSchema.parse`)*
- [x] Both gates PASS/SKIP → `qaStoryAgent` invoked exactly as before (zero behavioral change on happy path) — *Step 3 guarded only by `if (!skipJudge)`; harness scenario C confirms SKIP keeps `skipJudge=false`*
- [x] Anti-stagnation warning appears in `console.warn` output and in implementation report when `cycleNum === MAX_QA_CYCLES - 1` (cycle 4 of 5)
- [x] Test Runner Gate SKIP (no `package.json`, no `test` script, or stub script) → falls through to `qaStoryAgent`

### Code Quality
- [x] `npm test` → exit 0 (full spec suite passes); new harness adds 3 tests via `npm run harness`
- [x] `tsc --noEmit` → 0 errors (incl. `satisfies QaGate` + `gate` definite-assignment)
- [x] `biome lint` → 0 errors, 0 warnings (+ `biome format` clean)
- [x] `gate` variable is never read-before-assignment — definite-assignment assertion `let gate!: QaGate;` documents the invariant; `tsc` clean

### Migration
- [x] No regressions in QA loop behavior on the PASS path (`npm test` exit 0)
- [x] No regressions in circuit-breaker behavior at `cycleNum > MAX_QA_CYCLES` (cap check unchanged, runs before new steps)
- [x] No regressions in resume handling (Steps 2b/2c/2d are inside the first-pass `else`, AFTER the resume branch check, so resumes are unaffected)

---

## Risk Assessment

### HIGH RISK
1. **`QaGate` shape mismatch for the synthesized gate** *(primary rework item)*
   - Risk: The real `QaGate` (`qa-gate-output.ts:28-61`) requires `gate` (verdict), `top_issues`, `nfr_validation`, `waiver`, `evidence`, `story`, `story_title`, `status_reason`, `reviewer`, `updated`, `quality_score`, `schema` — NOT `status`/`findings`/`truncated_count`/`clarifications`, and `SEVERITY` has no `'critical'`. A wrong shape fails `tsc` AND throws at runtime in Step 11 `writeGateFile → serializeGateYaml`.
   - Probability: High if the literal is not built field-for-field against the real type.
   - Impact: High (compile failure; runtime throw on `serializeGateYaml`).
   - Mitigation: Use the `buildGateFromTestVerdict` literal in the Technical Background, asserted with `satisfies QaGate` (or `qaGateSchema.parse(...)`). The Static path avoids this entirely by HALTing instead of synthesizing a gate.
   - Rollback: Revert the synthesized gate literal to match the correct schema.

2. **Resume branch not protected from Steps 2b/2c/2d**
   - Risk: On a qa-clarifications resume, the cycle counter (`cycleNum`) may not be set yet when Steps 2b/2c/2d are reached
   - Probability: Low — the resume branch (`if (resumingClar && state.qaResumePoint === 'qa-gate') { ... }`) returns or sets `cycleNum` before falling through to the first-pass body
   - Impact: High (runtime error if `cycleNum` is undefined in Step 2b)
   - Mitigation: Verify that ALL resume code paths either return early or set `cycleNum` before reaching Step 2b; Steps 2b/2c/2d must be inside the `else` block of the resume check, NOT at the outer scope
   - Rollback: Move Steps 2b/2c/2d inside the first-pass `else` block if not already there

3. **Sandbox availability for the Test Runner Gate**
   - Risk: `requestContext.get('sandbox')` is undefined in some run context; the Test Runner Gate cannot execute.
   - Probability: Low — the QA loop already relies on the sandbox (`runRepoTests` at line ~116 reads it the same way).
   - Impact: Low (guard `if (sandbox)`; absence simply skips the gate and falls through to the judge — no regression).
   - Mitigation: Guard on `sandbox` presence; read `package.json` and run tests via `runRepoCommand(sandbox, …)` (NFR9 seam) — never host `readFileSync`/`child_process`.
   - Rollback: N/A — skipping the gate is the safe fallback.
   - *(Note: the earlier "`readFileSync` on a sandbox path" concern is obsolete — the gate is designed for the injected sandbox runner, so there is no host-path read to fail.)*

### LOW RISK
4. **`satisfies QaGate` introduces TS 4.9+ dependency**
   - Risk: `satisfies` keyword requires TypeScript ≥ 4.9; project may use an older version
   - Probability: Very Low (Task 6 wired CI on Node 22.x; TypeScript version is almost certainly ≥ 5.x)
   - Mitigation: Check `package.json` `devDependencies.typescript` before using `satisfies`; fall back to a cast if needed

---

## Rollback Plan

### Immediate Rollback (< 10 minutes)
- **Trigger:** CI failure after merging
- **Steps:**
  1. `git revert <commit-sha>` — reverts all changes to `qa-loop-body-step.ts` and the new spec file
  2. Task 24 and Task 25 files remain (they have no runtime effect without this wiring)
- **Validation:** `npm test` passes; `tsc --noEmit` passes

### Partial Rollback
- Steps 2b, 2c, 2d can be reverted independently (each is a self-contained block). Revert only the problematic step, leave others in place.

### Forward Fix
- **Gate shape mismatch:** Update the synthesized gate literal to match the correct `QaGate` fields; re-run `tsc --noEmit`
- **package.json unreadable via sandbox:** confirm `requestContext.get('sandbox')` is set; `runRepoCommand(sandbox, 'cat', ['package.json'])` mirrors the existing `runRepoTests` read. (There is no `state.repoDir` field; the host clone root is `state.storyDir` / `repoRoot(requestContext)` if a host read is ever needed.)

---

## Progress Tracking

### Phase 1: Add imports and `skipJudge` variable
- [x] `import { runStaticGate }` added
- [x] `import { runTestRunnerGate }` added (+ `type TestRunnerVerdict`)
- [x] `let skipJudge = false` declared at correct scope (first-pass body)

### Phase 2: Insert Steps 2b, 2c, 2d
- [x] Steps inserted after `storyText` read, BEFORE the lite-mode/mapper block (first-pass `else` only)
- [x] Step 2b (anti-stagnation) — console.warn + appendToReport at `cycleNum === MAX_QA_CYCLES - 1`
- [x] Step 2c (Static Gate) — `runStaticGate(storyFileAbs, …)` with sections from `requestContext.get('docHeadings')` (fallback list)
- [x] Step 2c — FAIL path returns `await onHaltAt('qa-static-gate', …)` (no QaGate synthesized)
- [x] Step 2d (Test Runner Gate) — sandbox `cat package.json` → `extractTestCommand` → `split` → `await runTestRunnerGate((cmd,args)=>runRepoCommand(sandbox,…), testCmd)`
- [x] Step 2d — FAIL path builds a full `QaGate` (`satisfies QaGate`) via `buildGateFromTestVerdict` and sets `skipJudge = true`
- [x] Step 3 (mapper block + qaStoryAgent + qa-gate suspend) guarded with `if (!skipJudge)`
- [x] Resume branch confirmed: Steps 2b/2c/2d only execute on first-pass `else` path

### Phase 3: Test coverage
- [x] Test scenario A (Static Gate FAIL → judge bypassed) — full-execute integration test
- [x] Test scenario B (Test Runner Gate FAIL → judge bypassed) — synthesized-gate + verdict assertions
- [x] Test scenario C (both gates PASS/SKIP → judge invoked) — routing-predicate assertions

### Quality Gates
- [x] `tsc --noEmit` clean (incl. `satisfies QaGate` + `gate` definite-assignment)
- [x] `biome lint` + `biome format` clean
- [x] `npm test` → exit 0 (full spec suite passes; new harness adds 3, run via `npm run harness`)
- [x] Anti-stagnation warning implemented at `cycleNum === MAX_QA_CYCLES - 1` (cycle 4 of 5)

---

## Implementation Record

**Completed**: 2026-06-21 · **Status**: Ready for Review

### Summary
Wired the Task 24 Static Gate and Task 25 Test Runner Gate into the QA loop critical path in
`qa-loop-body-step.ts`, plus an anti-stagnation indicator — all as additive first-pass-only sub-steps
inserted after `storyText` is read and **before** the lite-mode/traceability-mapper block, so a gate FAIL
also skips the mapper LLM call.

### Approach (as built — follows the task's corrected Technical Background, not the stale plan file)
- **Imports** (Phase 1): added `runStaticGate`, `runTestRunnerGate`, and `type TestRunnerVerdict`. All
  other deps (`runRepoCommand`, `extractTestCommand`, `WorkspaceSandbox`, `appendToReport`) were already
  present.
- **Step 2b — anti-stagnation**: at `cycleNum === MAX_QA_CYCLES - 1` (cycle 4/5), emit `console.warn` +
  `appendToReport` so operators are warned one cycle before the hard cap.
- **Step 2c — Static Gate**: `requiredDocSections` from `requestContext.get('docHeadings')` (a
  request-context value, **not** a state field), falling back to `['Success Criteria','Implementation
  Record','Status']`. FAIL → **direct terminal HALT** via `onHaltAt('qa-static-gate', …)` (no `QaGate`
  synthesized — a missing section is operator/dev-owned, not LLM-fixable). [review.1 Q2]
- **Step 2d — Test Runner Gate**: reads `package.json` and runs the suite **through the sandbox**
  (`runRepoCommand(sandbox, …)` — NFR9 seam; never host `child_process`). FAIL → `buildGateFromTestVerdict`
  synthesizes a full, schema-valid `QaGate` (`gate:'FAIL'`, `top_issues[0].id='TEST-{cycle}'`, literal
  truncated test output in `finding`, `severity:'high'`, `suggested_owner:'dev'`) and sets `skipJudge=true`.
  SKIP (no/stub script, or no sandbox) falls through to the judge.
- **Step 3 guard**: the lite-mode/mapper block + `qaStoryAgent.generate(…)` + the qa-gate suspend point
  are wrapped in `if (!skipJudge) { … }`; `resolved` is set on both paths. `let gate: QaGate;` became
  `let gate!: QaGate;` (definite-assignment assertion — TS can't correlate `skipJudge` with the synthesis).
- **New helper**: `buildGateFromTestVerdict(v, cycleNum, epicId, storyId)` is an **exported** module
  function so the harness can assert the synthesized shape directly.

### Files
- Modified: `src/mastra/pipeline/loops/qa-loop-body-step.ts` (imports; `buildGateFromTestVerdict`;
  Steps 2b/2c/2d; `if (!skipJudge)` guard; `let gate!: QaGate;`).
- New: `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` (3 scenarios).

### Verification
- `tsc --noEmit` → 0 errors. `biome lint` + `biome format` → 0 issues.
- `npm test` → exit 0 (full strip-types spec suite, no regressions).
- `node --import tsx --test …/qa-loop-body-step.harness.ts` → 3/3 pass (A: Static FAIL full-execute HALT
  with judge bypassed; B: Test FAIL synthesized-gate shape; C: SKIP keeps judge path).

### Notes / Deferred
- Scenarios B and C assert the deterministic routing predicates (`runStaticGate`/`runTestRunnerGate`/
  `buildGateFromTestVerdict`) rather than a full execute: a non-HALT cycle reaches Step 4's
  `testTriageAgent` (a module-level LLM agent, not injectable) before the Step-5 exit, so it can't be
  isolated without a live model + sandbox + git. Scenario A covers the consuming wiring end-to-end.
- `state.testCommand` (Task 25) remains unpopulated and unused here (out of scope — package.json is read
  inline via the sandbox each cycle).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified (see `task.26.dod.1.qa-loop-pre-judge-gates.md`):

✅ **Success Criteria:** 12/12 met (Functional 5, Code Quality 4, Migration 3) — traceability matrix mapped all to code/test evidence
✅ **Tests & PR:** PR #227 (→ develop, OPEN/MERGEABLE); new harness 3/3; full `npm test` exit 0
✅ **QA Gate:** PASS (95/100) — `task.26.gate.1.qa-loop-pre-judge-gates.yml`
✅ **Documentation:** task doc Implementation Record + QA Results updated (CHANGELOG N/A — internal QA-loop change, no external API)
✅ **Security:** NFR9 sandbox seam preserved; no secrets
⚠️ **Compliance:** N/A — internal pipeline-orchestration code (no GDPR/PCI/WCAG surface)
✅ **NFRs:** Security/Performance/Reliability/Maintainability all PASS

**Detailed Verification Log:** See `task.26.dod.1.qa-loop-pre-judge-gates.md`.

**Task marked as ACCEPTED on:** 2026-06-21

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-21
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.26.qa.1.qa-loop-pre-judge-gates.md](./task.26.qa.1.qa-loop-pre-judge-gates.md)
- **Gate File**: [task.26.gate.1.qa-loop-pre-judge-gates.yml](./task.26.gate.1.qa-loop-pre-judge-gates.yml)

### Test Coverage Summary
- **Tests Executed**: 3 new harness scenarios + full `npm test` (exit 0)
- **Phases Verified**: 3/3
- **Critical Issues**: 0 (1 LOW observation, non-blocking)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Implementation matches the corrected (review.1) spec; quality gates clean; deterministic-gate routing covered by the new harness.

## QA Artifacts

- QA report: `task.26.qa.1.qa-loop-pre-judge-gates.md` ✅
- Quality gate: `task.26.gate.1.qa-loop-pre-judge-gates.yml` ✅

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                        |
|------------------|---------------------------------------------------------------|
| 2026-06-21 01:45 | Initial GitHub issue created (#228) — retroactive link; board → Done, Priority P2; linked to PR #227 |
<!-- github-sync-changelog-end -->
