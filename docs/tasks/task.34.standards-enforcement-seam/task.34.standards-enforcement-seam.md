---
id: task.34
title: "Lint gate — run the target repo's own lint/typecheck as a deterministic QA-loop gate"
status: accepted
category: tooling
priority: Medium
created: 2026-06-24
updated: 2026-06-24
completed_date: 2026-06-24
pr_number: 244
estimated_effort_hours: 6
epic: 14
github_issue: 243
implements_adr: adr.0003.library-skill-standards-enforcement-seam
---

# Task 34 — Lint Gate

> Implements [ADR 0003](../../architecture/decisions/adr.0003.library-skill-standards-enforcement-seam.md) (see its **Alternatives considered** section). Read it first.

> **Reframed 2026-06-24 (premise review).** Originally a bespoke standards-check engine (hand-coded checks, then rule definitions). That reinvented linting: `test-colocation`, import boundaries, wrapper-usage rules are exactly what ESLint / Biome / dependency-cruiser / tsc already express — better, and already in the target repo's CI and editors. The single source of truth for these rules is **the repo's own lint config**, not a bespoke engine. So task.34 is now: **run the target repo's existing lint/typecheck command as a QA-loop gate**, mirroring `runTestRunnerGate`. The bespoke rule engine is demoted to [task.35](../task.35.repo-authored-standards-rules/task.35.repo-authored-standards-rules.md) — reserved only for genuinely *non-lintable* repo-supplied rules. See [review 1](task.34.review.1.standards-enforcement-seam.md) (tool→gate) and its addendum (engine→lint-gate).

## Overview

**One-sentence description.** Add `runLintGate` — a deterministic QA-loop gate that runs the target repo's own lint/typecheck script (e.g. `npm run lint`) before the LLM judge, and (when set to block) synthesizes a failing `QaGate` that routes to `qaFixAgent` for auto-remediation — the direct sibling of `runTestRunnerGate`.

**Key deliverables.**
1. A pure, type-strip-safe core (`run-lint.ts`): `extractLintCommand(packageJson)` (prefer `lint`, optionally `typecheck`) + `classifyLintRun(exitCode, stdout, stderr)` → `PASS|FAIL|SKIP` + truncated output.
2. `runLintGate(runner, lintCommand)` (`src/mastra/pipeline/gates/lint-gate.ts`) — injected `runner` seam (NFR9), returns a verdict; sibling of `runTestRunnerGate`.
3. Wiring into `qa-loop-body-step.ts` as **Step 2e** (after the test-runner gate, before the judge): FAIL + block → synthesize `QaGate` + `skipJudge=true` (recovery via `qaFixAgent`); advisory → record, don't gate.
4. A `lintCommandOverride` on the **task.27 DoD seam** (sibling of `testCommandOverride`) + a `failOnLint` policy resolved descriptor-fallback + per-doc `dod-json` override.

**Expected outcome.** A QA cycle runs the repo's own linter deterministically before spending the judge; a blocking lint failure routes to `qaFixAgent` and re-checks next cycle. The single source of truth is the repo's lint config — zero drift, broad coverage, no bespoke rules. With no lint script present, the gate `SKIP`s and the loop is byte-equivalent.

## Motivation

### Current Problems
1. **Standards reach a run only as advisory prose** an agent may skip (`workspace-skill`, task.28). No deterministic enforcement.
2. **No lint/typecheck gate.** The QA loop has `runStaticGate` (doc structure) and `runTestRunnerGate` (tests) but never runs the repo's linter — the one tool that already encodes its code standards.
3. **The autonomous pipeline opens PRs that then fail the repo's lint CI** — caught late, by a human, instead of auto-fixed by `qaFixAgent` in-loop.

### Benefits
- **Real enforcement, zero drift** — runs the *same* linter the repo runs; the rules live in the repo's own config, maintained by its developers. No bespoke rule engine to drift from the source.
- **Broad coverage for ~⅓ the cost** — the repo's whole ruleset, not 3 hand-built checks; no schema/evaluator/loader.
- **Auto-remediation** — mirrors the test-runner gate: a blocking failure synthesizes a `QaGate` and routes to `qaFixAgent`, re-checked each cycle.
- **One constraint channel** — reuses the task.27 DoD seam (like `testCommandOverride`); `pipeline/` stays generic (no product strings).

## Technical Background

### Current architecture (verified)
- **Deterministic QA-loop gates** — `runStaticGate` (FAIL → terminal HALT, `qa-loop-body-step.ts:562-595`) and `runTestRunnerGate` (FAIL → synthesize `QaGate` + `skipJudge=true` → `qaFixAgent`, `qa-loop-body-step.ts:597-617`); both before the judge (`if (!skipJudge)`).
- **Two-surface precedent** — `run-tests.ts` (`extractTestCommand` + `classifyTestRun`) is shared by `runTestRunnerGate` (enforcement) and `runTestsTool` (agent self-check). `run-lint.ts` mirrors this. The test gate runs via `npm test` so `node_modules/.bin` is on PATH (`run-tests-tool.ts:59`); the lint gate runs `npm run lint` for the same reason.
- **DoD seam (task.27)** — `WorkItemDoDSchema.deterministicConstraints` already carries `testCommandOverride?` (`work-item-dod.ts:20`); a `lintCommandOverride?` is the natural sibling, resolved like `resolveStaticGateConstraints` (descriptor fallback + per-doc override).
- **Type-strip split** — pure `run-lint.ts` (no `@mastra/core`); gate wrapper imports only `zod`/types; runs under `--experimental-strip-types`.

### Target architecture
```mermaid
flowchart TD
  pkg["target repo package.json scripts.lint / .typecheck<br/>(single source of truth = repo lint config)"] --> cmd[extractLintCommand]
  dod["DoD seam: lintCommandOverride? + failOnLint (descriptor fallback + dod-json)"] --> gate
  cmd --> gate["runLintGate(runner, lintCommand)<br/>(QA-loop Step 2e, before judge)"]
  gate -->|PASS/SKIP| judge[LLM QA judge]
  gate -->|FAIL + block| synth["buildGateFromLintVerdict + skipJudge=true"] --> qafix[qaFixAgent recovery]
  gate -.->|FAIL advisory| rec[record findings, continue]
```
> No product strings enter `pipeline/` — the gate is fully generic; the rules live in the *target repo's* lint config.

## Scope

### In Scope
- ✅ `run-lint.ts` — pure `extractLintCommand` + `classifyLintRun` (+ `.spec.ts`).
- ✅ `runLintGate(runner, lintCommand)` (`gates/lint-gate.ts`) + `buildGateFromLintVerdict` (mirror `buildGateFromTestVerdict`).
- ✅ Wiring into `qa-loop-body-step.ts` Step 2e (after test-runner gate, before judge) with block/advisory branches.
- ✅ `lintCommandOverride?` on the DoD seam + a `failOnLint` policy (descriptor fallback + `dod-json` override) via a `resolveLintPolicy` helper.
- ✅ Unit + QA-loop harness tests; `failOnLint:false` (advisory) as the shipped default.

### Out of Scope
- ❌ **A bespoke standards-check engine / hand-coded checks / rule definitions** — superseded by the repo's own linter. The narrow residue (non-lintable, repo-supplied architectural rules) is [task.35](../task.35.repo-authored-standards-rules/task.35.repo-authored-standards-rules.md), to build only when such a rule concretely exists.
- ❌ Changed-file scoping of lint output (run the repo's lint script as-is for v1; scoping is a noted refinement — see Risks).
- ❌ A doc-review-stage check (no code pre-develop) — lint lives in the **QA** loop.
- ❌ An optional develop-loop lint self-check tool (a nice-to-have sibling of `runTestsTool`; defer).
- ❌ Judgment-only validators (`nestjs-patterns`, `error-handling`) — QA-judge rubric guidance (ADR 0003 REPLACE), unchanged by this task.

## Breaking Changes

**None — additive.** No lint script → `SKIP` → QA loop byte-equivalent. The gate slots in alongside the existing two; `failOnLint` defaults to advisory; `lintCommandOverride?` is optional on the existing DoD seam.

## Implementation Plan

> Detailed implementation guide: [task.34.plan.standards-enforcement-seam.md](task.34.plan.standards-enforcement-seam.md)

### Phase 1 — Pure core + gate (Risk: Low)
- Files: `src/mastra/pipeline/gates/run-lint.ts`, `gates/lint-gate.ts` (+ `.spec.ts`)
- [x] `extractLintCommand(packageJsonText)` — detect `scripts.lint` (lint-only; typecheck deferred per v1 decision); return null when absent.
- [x] `classifyLintRun(exitCode, stdout, stderr)` → pure exit-code classifier; the gate maps to `PASS|FAIL|SKIP` + truncates output (mirrors `classifyTestRun`).
- [x] `runLintGate(runner, lintCommand)` (injected seam) + `buildGateFromLintVerdict(...)` synthesizing a `QaGate`.

### Phase 2 — QA-loop wiring + DoD policy (Risk: Medium)
- Files: `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/state/work-item-dod.ts`, `src/mastra/pipelines/develop-story/story-descriptor.ts`
- [x] Add `lintCommandOverride?: string[]` + `failOnLint?` to `WorkItemDoDSchema.deterministicConstraints`; add `resolveLintPolicy(workItemDod, fallback)` (override + `failOnLint`).
- [x] Wire **Step 2e** after the test-runner gate, guarded by `if (!skipJudge)`: resolve lint command (override → `npm run lint` from package.json), run via the same `(cmd,args)=>runRepoCommand(sandbox,…)` seam; FAIL+block → synthesize gate + `skipJudge=true`; advisory → log.
- [x] Lint-policy fallback (`failOnLint:false`) supplied as a **local literal** in the qa-loop body (not `storyDescriptor` — YAGNI; see Files Summary §5), overridable per-doc via `dod-json`.

### Phase 3 — Tests (Risk: Low)
- [x] Unit: `extractLintCommand` (present/absent), `classifyLintRun` (exit 0/non-zero/no-cmd), gate verdict + `buildGateFromLintVerdict` via injected runner.
- [x] QA-loop harness scenario D: blocking lint FAIL → schema-valid gate; advisory default does not gate; absent lint script → `SKIP`.

## Files Summary

### Core (new)
1. ✅ `src/mastra/pipeline/gates/run-lint.ts` — pure `extractLintCommand` + `classifyLintRun`
2. ✅ `src/mastra/pipeline/gates/lint-gate.ts` — `runLintGate` + `buildGateFromLintVerdict`

### Core (modified)
3. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — Step 2e wiring (mirror Step 2d)
4. ✅ `src/mastra/pipeline/state/work-item-dod.ts` — `lintCommandOverride?` + `failOnLint?` + `resolveLintPolicy`
5. ⬜ ~~`src/mastra/pipelines/develop-story/story-descriptor.ts` — `failOnLint` fallback~~ — **not modified.** The `failOnLint:false` fallback is a local literal in the qa-loop body (mirroring the static-gate `{ requiredDocSections: [] }` fallback at `qa-loop-body-step.ts:576`), overridden per-doc via `dod-json` (`resolveLintPolicy`). Threading a constant `false` through `WorkItemDescriptor` was deferred (YAGNI) — add the descriptor field only when story vs task pipelines need different lint defaults.

### Tests (new)
6. ✅ `run-lint.spec.ts`, `lint-gate.spec.ts`
7. ✅ QA-loop harness scenario D (blocking lint FAIL → schema-valid gate via `buildGateFromLintVerdict`; advisory default does not gate; absent script SKIP)

## Testing Strategy
- **Unit (strip-types):** `extractLintCommand`/`classifyLintRun` pure; gate via an injected fake `runner` (mirror `test-runner-gate.spec`) — no sandbox.
- **Integration:** QA-loop harness against a fixture repo with a seeded lint error → gate FAIL, `skipJudge`, `qaFixAgent`; advisory + SKIP paths covered.
- **Byte-equivalence:** no `scripts.lint` → `SKIP`; QA loop unchanged.

## Success Criteria

### Functional
- [x] `runLintGate` runs the repo's lint command before the judge and returns `PASS|FAIL|SKIP`.
- [x] FAIL + `failOnLint` → synthesized `QaGate` + `skipJudge=true` → `qaFixAgent`; re-checked next cycle.
- [x] Advisory (`failOnLint:false`) records output without gating; no lint script → `SKIP`, byte-equivalent.
- [x] Lint command resolves via override (DoD seam) → `npm run lint` (package.json) — one channel, mirroring tests.

### Code Quality
- [x] Pure core loads under `--experimental-strip-types`; gate unit-testable via injected runner (no `requestContext`).
- [x] Biome/typecheck pass; runs only through the sandbox `runner` (NFR9), never host `child_process`.
- [x] No product strings in `src/mastra/pipeline/` (the gate is generic by construction — it runs the repo's command).

### Migration
- [x] ADR 0003 (Alternatives considered) referenced; bespoke-engine residue tracked as task.35.

## Risk Assessment

### MEDIUM
1. **Pre-existing lint debt in the target repo blocks legitimate work.** A whole-repo lint gate can FAIL on violations the change didn't introduce. *Mitigation*: ship `failOnLint:false` (advisory) as the default; offer changed-file-scoped linting as a refinement (run `npm run lint -- <changed files>` when the linter accepts file args); document the limitation. *Probability*: Medium *Impact*: Medium.
2. **QA-loop wiring regression.** *Mitigation*: mirror the proven `runTestRunnerGate` branch exactly; byte-equivalence test with no lint script (`SKIP`).

### LOW
3. **Non-standard lint script names** (e.g. `lint:ci`). *Mitigation*: `lintCommandOverride` on the DoD seam; default detection prefers `lint`.

## Rollback Plan
- **Immediate (<1h):** set `failOnLint:false` (advisory) or remove the override → gate `SKIP`/advisory, QA loop byte-equivalent.
- **Forward fix:** adjust detection/scoping in place; keep the gate.

## Progress Tracking
### Phase 1: pure core + gate
- [x] `run-lint.ts` (`extractLintCommand` + `classifyLintRun`), `runLintGate`, `buildGateFromLintVerdict`
### Phase 2: QA-loop wiring + DoD policy
- [x] Step 2e + `lintCommandOverride` + `failOnLint` + `resolveLintPolicy` (local fallback, not descriptor — see Files Summary)
### Phase 3: tests
- [x] unit (`run-lint.spec`, `lint-gate.spec`, `resolveLintPolicy` in `work-item-dod.spec`) + harness scenario D (block/advisory/SKIP)

### Quality Gates
- [x] `npm test` (35 lint specs green) · `npm run harness` (5/5) · `npm run typecheck` clean · `npm run lint` exit 0
- [ ] documentation-standards-validator passes

## Implementation Record

Built 2026-06-24 as the approved increment, with two scope confirmations from the build review:

- **Advisory-first, changed-file scoping deferred.** Generic per-file lint scoping is not the cheap reuse first assumed: a repo's `lint` script hardcodes its target (e.g. `biome lint .`), so passing changed files (`npm run lint -- <files>`) does not narrow it (`eslint . <file>` still lints `.`). True scoping needs either tool-specific command rewriting (breaks the genericity guard) or output-filtering (best-effort parsing). Both deferred; v1 ships advisory (`failOnLint:false`) — a lint FAIL is recorded, not gated. Blocking is opt-in per-doc via `dod-json` `failOnLint:true`, which is only safe today on a repo with no pre-existing lint debt.
- **Lint-only.** `extractLintCommand` detects `scripts.lint` only; typecheck (`tsc`, slower/noisier) is a separate deferred concern.
- **No host process / genericity preserved.** The gate runs only through the injected sandbox `runner` (`runRepoCommand`, NFR9); `src/mastra/pipeline/` carries no product strings — the rules are the target repo's own lint config (ADR 0003/0004).

Lint is classified as a **maintainability** signal: the synthesized gate uses the `MNT-` issue prefix and sets `nfr_validation.maintainability: FAIL` (the test gate's sibling uses `TEST-`/`reliability`).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-24
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.34.qa.1.lint-gate.md](./task.34.qa.1.lint-gate.md)
- **Gate File**: [task.34.gate.1.lint-gate.yml](./task.34.gate.1.lint-gate.yml)

### Test Coverage Summary
- **Tests Executed**: full suite 1068/1068; lint-gate suite 35/35; harness scenario D 5/5; typecheck exit 0; biome lint exit 0
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Faithful sibling of the proven `runTestRunnerGate`; NFR9-safe (injected sandbox runner only), generic (no product strings), additive (no lint script → SKIP → byte-equivalent). Two non-blocking future recommendations (changed-file scoping; optional develop-loop self-check tool).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
- **QA Report**: `task.34.qa.1.lint-gate.md` · **Gate File**: `task.34.gate.1.lint-gate.yml`
- **Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** all 8 met (Functional ×4, Code Quality ×3, Migration ×1)
✅ **Tests:** full suite 1068/1068; lint-gate 35/35; harness scenario D 5/5; typecheck 0; biome lint 0
✅ **PR:** #244 → develop (open, pending merge)
✅ **Security (NFR9):** runs only via the injected sandbox runner; pure core touches no `child_process`/fs
✅ **Genericity:** no product strings in `pipeline/`
⚠️ **Compliance:** N/A (internal developer-tooling change)

**Detailed Verification Log:** see [task.34.dod.1.lint-gate.md](./task.34.dod.1.lint-gate.md).

**Task marked ACCEPTED on:** 2026-06-24

## References
- ADR: [adr.0003](../../architecture/decisions/adr.0003.library-skill-standards-enforcement-seam.md) (Alternatives considered: lint-gate vs bespoke engine); [adr.0004](../../architecture/decisions/adr.0004.skills-single-source-of-truth.md) (single source = repo lint config)
- Review: [task.34.review.1.standards-enforcement-seam.md](task.34.review.1.standards-enforcement-seam.md) (tool→gate; addendum: engine→lint-gate)
- Gate pattern to mirror: `src/mastra/pipeline/gates/test-runner-gate.ts` + Step 2d wiring `qa-loop-body-step.ts:597-617`
- Two-surface precedent: `src/mastra/pipeline/tools/run-tests.ts` (`extractTestCommand`/`classifyTestRun`)
- DoD seam: `src/mastra/pipeline/state/work-item-dod.ts:20` (`testCommandOverride`), `:99-114` (`resolveStaticGateConstraints`)
- Residue (non-lintable rules only): [task.35](../task.35.repo-authored-standards-rules/task.35.repo-authored-standards-rules.md)
- Plan: [task.34.plan.standards-enforcement-seam.md](task.34.plan.standards-enforcement-seam.md)
- GitHub Issue: [#243](https://github.com/Gamaroff/syntact/issues/243)
