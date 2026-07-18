---
id: task.24
title: "Implement runStaticGate() — zero-token structural validator before LLM QA agent"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-20
updated: 2026-06-20
completed_date: 2026-06-20
estimated_effort_hours: 4
github_issue: 224
pr_number: 225
---

# Task 24 — Implement `runStaticGate()` — Zero-Token Structural Validator Before LLM QA Agent

**GitHub Issue**: [#224](https://github.com/Gamaroff/syntact/issues/224)
**Review**: ✅ All review recommendations from `task.24.review.1.static-gate-structural-validator.md` implemented 2026-06-20 · Re-review `task.24.review.2.static-gate-structural-validator.md` (2026-06-20) — READY TO IMPLEMENT, promoted to `Ready for Development`

## Overview

Introduce a pure, `@mastra/core`-free function `runStaticGate()` and its companion `StaticGateVerdictSchema` in a new file `src/mastra/pipeline/gates/static-gate.ts`. This is the first of three tasks addressing the "Failure Mode 2 (Deterministic Verification via LLM)" and "Failure Mode 3 (Blind Verification)" gaps identified in the agent-loops.md convergence audit.

**Key Deliverables:**
- `src/mastra/pipeline/gates/static-gate.ts` — pure function + zod schema, no side effects, no `@mastra/core` dependency
- `src/mastra/pipeline/gates/static-gate.spec.ts` — 6 unit tests covering all code paths
- Zero changes to any existing file

**Expected Outcome:** A callable, independently testable gate function that can be wired into `qa-loop-body-step.ts` (Task 26) to short-circuit LLM invocation when a work-item document is structurally broken.

---

## Motivation

### Current Problems

1. **Token waste on structural failures** — If the task/story document is missing a required section (e.g., `## Implementation Record`), the `qaTaskAgent` (LLM) must invoke tools, read the document, and produce a finding before the problem is detected. This burns ≥1 LLM call per cycle for a failure detectable in 0 tokens by a regex scan.

2. **Failure Mode 2 violation (agent-loops.md §Hybrid Architecture)** — The reference architecture mandates that structural constraints (section presence, file existence) are validated by deterministic code, not LLM. Our current QA loop sends every artifact directly to the LLM judge with no prior code gate.

3. **Failure Mode 3 violation (Blind Verification)** — Without a static gate, the LLM judge "guesses" whether the document structure is correct rather than having it confirmed by a direct filesystem read.

4. **No independently testable validation unit** — Structural validation logic is currently implicit in the LLM's behaviour. There is no discrete function that can be unit-tested, mocked, or replaced.

### Benefits of Solution

- **Zero token cost** for structural failures — `runStaticGate()` is a synchronous pure function; failures return immediately with no I/O beyond `fs.existsSync` and `fs.readFileSync`.
- **Precise, actionable feedback** — Returns a `failedCheck` key (e.g. `'missing-section:Implementation Record'`) and human-readable `actionableFeedback` string that can be passed directly to `qaFixAgent` without LLM interpretation.
- **Independently testable** — 6 unit tests run under `node --import tsx --test` in under 100ms; no Mastra runtime required.
- **Composable** — Designed to be called from `qa-loop-body-step.ts` Step 2c (Task 26) as a thin synchronous check before the LLM agent step.

---

## Technical Background

### Current Architecture

```
qa-loop-body-step.ts (Step 2 → Step 3)

Step 2: Cap check (cycleNum > MAX_QA_CYCLES → HALT)
         ↓
Step 3: await qaTaskAgent({ ... })   ← LLM invoked unconditionally
         ↓ QaGate verdict
Step 4: Truncation check
...
```

All structural validation (missing doc sections, absent output files) is performed by the `qaTaskAgent` via tool calls inside Step 3. The LLM reads the document, identifies structural gaps, and reports them as findings. This costs at least one full LLM turn per cycle.

### Target Architecture (after Tasks 24 + 26)

```
qa-loop-body-step.ts (Step 2 → Step 2c → Step 3)

Step 2:  Cap check (cycleNum > MAX_QA_CYCLES → HALT)
          ↓
Step 2c: runStaticGate(docPath, constraints)  ← pure fn, zero tokens
          │
          ├─ FAIL → synthesize QaGate with STATIC_GATE finding
          │          → skip Step 3 (LLM judge) entirely
          │          → jump to Step 8 (qaFixAgent with structural feedback)
          │
          └─ PASS ↓
Step 3:  await qaTaskAgent({ ... })   ← LLM invoked only on structural PASS
```

### Existing Gate Pattern to Follow

`src/mastra/pipeline/gates/on-halt-gate-step.ts` and `src/mastra/pipeline/gates/approval-gate-step.ts` are the two existing gate primitives. `static-gate.ts` follows the same co-location convention but is simpler: no Mastra runtime imports, no async, no state mutations — purely in/out.

### Key Constraint (from Task 23 / resolve-work-item-common.ts)

The recent Task 23 refactor established the pattern that pure, `@mastra/core`-free helpers live as standalone modules with co-located `.spec.ts` files runnable via `node --import tsx --test` (no Mastra runner). `static-gate.ts` follows this pattern exactly.

---

## Scope

### In Scope
- ✅ `src/mastra/pipeline/gates/static-gate.ts` — new file
- ✅ `src/mastra/pipeline/gates/static-gate.spec.ts` — new file
- ✅ `StaticGateVerdictSchema`, `StaticGateConstraints`, `runStaticGate()` exports
- ✅ 6 unit tests covering: doc-not-found, missing-section, missing-file, all-pass, empty-constraints, case-insensitive heading match

### Out of Scope
- ❌ Wiring `runStaticGate()` into `qa-loop-body-step.ts` — this is Task 26
- ❌ Changes to any existing source file
- ❌ The `TestRunnerGate` (separate Task 25)
- ❌ The `TaskDoD` schema seam (separate Task 27)
- ❌ Integration tests that touch a real Mastra workflow

---

## Breaking Changes

None. This task creates two new files only and does not modify any existing exports or interfaces.

---

## Implementation Plan

> Detailed implementation guide: [task.24.plan.static-gate-structural-validator.md](task.24.plan.static-gate-structural-validator.md)

### Phase 1 — Create `static-gate.ts` (Risk: Low)

**Files to create:**
- `src/mastra/pipeline/gates/static-gate.ts`

**Changes:**
- [x] Define `StaticGateVerdictSchema` — zod object with `status: z.enum(['PASS','FAIL'])`, `failedCheck: z.string().optional()`, `actionableFeedback: z.string()`
- [x] Define `StaticGateVerdict` type via `z.infer<typeof StaticGateVerdictSchema>`
- [x] Define `StaticGateConstraints` interface — `{ requiredDocSections: string[], requiredFiles?: string[] }`
- [x] Implement `runStaticGate(docPath: string, constraints: StaticGateConstraints): StaticGateVerdict`
  - [x] Check `existsSync(docPath)` → return FAIL with `failedCheck: 'doc-exists'` if absent
  - [x] Read file with `readFileSync(docPath, 'utf8')`
  - [x] For each heading in `requiredDocSections`: test `/^#{2,3}\s+<heading>/im` → return FAIL with `failedCheck: 'missing-section:<heading>'` on first miss
  - [x] For each path in `requiredFiles`: test `existsSync(path)` → return FAIL with `failedCheck: 'missing-file:<path>'`
  - [x] Return `{ status: 'PASS', actionableFeedback: '' }` if all pass
- [x] Define a private (non-exported) `escapeRegExp()` helper for the heading regex — duplicated locally rather than imported from `resolve-work-item-common.ts`, to keep imports limited to `node:fs` + `zod`
- [x] Ensure no `import ... from '@mastra/core'` anywhere in the file
- [x] Ensure all imports are from `node:fs` and `zod` only (the `escapeRegExp` helper is defined inline, not imported)

**Dependencies:** None

### Phase 2 — Create `static-gate.spec.ts` (Risk: Low)

**Files to create:**
- `src/mastra/pipeline/gates/static-gate.spec.ts`

**Changes:**
- [x] Import `{ test, describe }` from `'node:test'` and `assert` from `'node:assert/strict'`
- [x] Import `runStaticGate` and `StaticGateVerdictSchema` from `'./static-gate.ts'` (explicit `.ts` extension — required by the `node --experimental-strip-types` full-suite runner; see Implementation Record)
- [x] Use `tmp` directory via `mkdtempSync` for file-based tests
- [x] Test a: `runStaticGate('/nonexistent/path.md', {...})` → `status: 'FAIL'`, `failedCheck: 'doc-exists'`
- [x] Test b: doc exists but missing heading → `status: 'FAIL'`, `failedCheck: 'missing-section:X'`
- [x] Test c: doc exists, sections present, but `requiredFiles` path absent → `status: 'FAIL'`, `failedCheck: 'missing-file:...'`
- [x] Test d: all constraints satisfied → `status: 'PASS'`, `actionableFeedback: ''`
- [x] Test e: `requiredDocSections: []`, no `requiredFiles` → `status: 'PASS'` regardless of content
- [x] Test f: heading in doc is uppercase, constraint is lowercase → still matches (case-insensitive flag)
- [x] Validate each result against `StaticGateVerdictSchema.parse()` to confirm schema alignment
- [x] Clean up temp files in teardown

**Dependencies:** Phase 1 complete

---

## Files Summary

### New Files
1. ✅ `src/mastra/pipeline/gates/static-gate.ts` — pure gate function + zod schema
2. ✅ `src/mastra/pipeline/gates/static-gate.spec.ts` — 6 unit tests

### Unchanged Files (reference only)
- `src/mastra/pipeline/gates/on-halt-gate-step.ts` — co-location reference
- `src/mastra/pipeline/gates/approval-gate-step.ts` — co-location reference
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — consumer (wired in Task 26)

---

## Testing Strategy

### Unit Tests
- **Scope:** All 6 branches of `runStaticGate()` — doc-not-found, missing-section, missing-file, all-pass, empty-constraints, case-insensitive match
- **Command:** `node --import tsx --test src/mastra/pipeline/gates/static-gate.spec.ts`
- **Target:** 100% branch coverage of `runStaticGate()` (it has no external dependencies to mock)
- **Runtime:** < 100ms (pure filesystem, no network)

### Type Checking
- **Command:** `npx tsc --noEmit`
- **Scope:** Entire project — confirms `StaticGateConstraints` interface and `StaticGateVerdict` type are correctly exported and usable by consumers

### Lint
- **Command:** `npx biome lint src/mastra/pipeline/gates/static-gate.ts src/mastra/pipeline/gates/static-gate.spec.ts`
- **Target:** Zero warnings, zero errors

### Integration (deferred to Task 26)
- Wire into `qa-loop-body-step.ts` and run `npm test` to confirm 926+ tests still pass

---

## Success Criteria

### Functional
- [x] `runStaticGate('/nonexistent.md', {requiredDocSections:[]})` returns `{ status: 'FAIL', failedCheck: 'doc-exists', actionableFeedback: <non-empty string> }`
- [x] `runStaticGate(docPath, { requiredDocSections: ['Missing Section'] })` returns `{ status: 'FAIL', failedCheck: 'missing-section:Missing Section' }` when that heading is absent
- [x] `runStaticGate(docPath, { requiredDocSections: ['Present Section'], requiredFiles: ['/nonexistent'] })` returns `{ status: 'FAIL', failedCheck: 'missing-file:/nonexistent' }`
- [x] All constraints satisfied → `{ status: 'PASS', actionableFeedback: '' }`
- [x] Empty constraints → always `{ status: 'PASS' }`
- [x] Heading match is case-insensitive

### Code Quality
- [x] `node --import tsx --test static-gate.spec.ts` → all 6 tests PASS (also verified under the `--experimental-strip-types` full-suite runner)
- [x] `tsc --noEmit` → 0 errors
- [x] `biome lint` → 0 errors, 0 warnings
- [x] Zero `import ... from '@mastra/core'` in new files (verified by grep)
- [x] `StaticGateVerdictSchema.parse(result)` succeeds for every return path

### Migration
- [x] No existing tests broken — full suite `npm test` → 952 pass / 0 fail after file creation

---

## Risk Assessment

### LOW RISK
1. **Regex false-negative on heading variants**
   - Risk: A heading like `## ## Implementation Record` or leading whitespace could evade the regex
   - Probability: Low (task docs follow a consistent format established by `taskWritableSections`)
   - Impact: Low (false-negative means gate passes; LLM judge catches it instead — no regression)
   - Mitigation: Use `/^#{2,3}\s+<heading>/im` with multiline + case-insensitive flags; test with realistic document fixtures
   - Rollback: N/A (false-negative is safe; fix the regex in a follow-up)

2. **`readFileSync` on large documents**
   - Risk: Task documents rarely exceed a few KB; no performance concern
   - Probability: Negligible
   - Impact: Negligible
   - Mitigation: None required

3. **Type-strip safety**
   - Risk: A future change adds a `@mastra/core` import, breaking the `node --experimental-strip-types` runner
   - Probability: Low (the pattern is established by Task 23's `resolve-work-item-common.ts`)
   - Impact: Low (caught immediately by CI)
   - Mitigation: Enforce via spec: `grep '@mastra/core' static-gate.ts` must return empty

---

## Rollback Plan

### Immediate Rollback (< 5 minutes)
- **Trigger:** Any CI failure after merging
- **Steps:**
  1. `git revert <commit-sha>` — removes both new files
  2. No other files were modified; revert is complete immediately
- **Validation:** `npm test` passes; `tsc --noEmit` passes

### Partial Rollback
- Not applicable — both files are created together and either both exist or neither does.

### Forward Fix
- **When to use:** Regex produces a false-negative on an unusual heading format
- **Approach:** Update regex in `static-gate.ts` and add a test case for the variant; no consumers to update (Task 26 not yet merged)

---

## Progress Tracking

### Phase 1: Create `static-gate.ts`
- [x] `StaticGateVerdictSchema` defined
- [x] `StaticGateConstraints` interface defined
- [x] `runStaticGate()` implemented (doc-exists check)
- [x] `runStaticGate()` implemented (section heading check loop)
- [x] `runStaticGate()` implemented (required-files check loop)
- [x] `runStaticGate()` implemented (PASS return)
- [x] Confirmed: zero `@mastra/core` imports

### Phase 2: Create `static-gate.spec.ts`
- [x] Test a: doc-not-found → FAIL/doc-exists
- [x] Test b: missing section → FAIL/missing-section
- [x] Test c: missing required file → FAIL/missing-file
- [x] Test d: all pass → PASS/empty feedback
- [x] Test e: empty constraints → always PASS
- [x] Test f: case-insensitive heading match

### Quality Gates
- [x] `node --import tsx --test static-gate.spec.ts` → all 6 PASS
- [x] `tsc --noEmit` clean
- [x] `biome lint` clean
- [x] `npm test` (full suite) → no regressions (952 pass / 0 fail)

---

## Implementation Record

**Implemented**: 2026-06-20 — via `/develop-task` pipeline Step 3 (`/develop`).
**Status**: Ready for Review.

### Files created
- `src/mastra/pipeline/gates/static-gate.ts` — pure `runStaticGate()` + `StaticGateVerdictSchema` + `StaticGateConstraints` (imports `node:fs` + `zod` only; private inline `escapeRegExp`).
- `src/mastra/pipeline/gates/static-gate.spec.ts` — 6 unit tests (a–f), each validated against `StaticGateVerdictSchema.parse()`.

### Implementation notes / deviations from plan
- **Spec import extension**: the plan specified `import … from './static-gate'` (extensionless, per the `moduleResolution: bundler` coding standard). This **failed** under the project's full-suite runner `node --experimental-strip-types --test` with `ERR_MODULE_NOT_FOUND` — that runner requires explicit `.ts` extensions. Changed to `'./static-gate.ts'`, matching every sibling spec in `src/mastra/pipeline/gates/` (`on-halt-decision.spec.ts`, `approval-decision.spec.ts`, `resolve-work-item-common.spec.ts`). The source module needs no change (no relative imports). This is the single deviation; behaviour and exports match the plan verbatim.

### Validation results
- Unit tests: 6/6 PASS under both `tsx` and `--experimental-strip-types` runners.
- `tsc --noEmit`: 0 errors. `biome lint`: 0 errors/warnings.
- `@mastra/core` grep guard: zero matches in both files.
- Full suite `npm test`: 952 pass / 0 fail / 57 suites.

### Deferred work
- None. Wiring into `qa-loop-body-step.ts` is out of scope (Task 26), as specified.

---

## QA Artifacts (to be created by QA)

- QA report: `task.24.qa.1.static-gate-structural-validator.md`
- Quality gate: `task.24.gate.1.static-gate-structural-validator.yml`

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-20
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.24.qa.1.static-gate-structural-validator.md](./task.24.qa.1.static-gate-structural-validator.md)
- **Gate File**: [task.24.gate.1.static-gate-structural-validator.yml](./task.24.gate.1.static-gate-structural-validator.yml)

### Test Coverage Summary
- **Tests Executed**: 6 unit (100% branch coverage of `runStaticGate()`); full suite 952 pass / 0 fail
- **Phases Verified**: 2/2
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. All 12 success criteria met; zero `@mastra/core` imports; tsc + biome clean.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Acceptance/Success Criteria:** 12/12 met (6 functional + 5 code quality + 1 migration) — each mapped to code + test evidence
✅ **Unit Tests:** 6/6 pass under both `tsx` and `--experimental-strip-types`; full suite 952 pass / 0 fail
✅ **PR Review:** PR #225 → develop (commit `011d689`); `Closes #224`
✅ **Documentation:** Implementation Record + QA Results in task doc; static-gate pattern already documented in `docs/architecture/concepts/agent-loops.md` (CHANGELOG N/A — internal-only change)
✅ **Security Review:** PASS — no secrets, no network/auth surface, safe fs validation, regex-injection guarded
✅ **Compliance Review:** N/A — internal pipeline tooling, no regulated surface
✅ **NFRs:** Security ✅ · Performance ✅ · Reliability ✅ · Maintainability ✅

**Quality Gate:** PASS (100/100) — `task.24.gate.1.static-gate-structural-validator.yml`
**Detailed Verification Log:** See `task.24.dod.1.static-gate-structural-validator.md`.

**Task marked as ACCEPTED on:** 2026-06-20
