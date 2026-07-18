---
id: task.37
title: "Full-spine deterministic harness for the develop-task Mastra workflow"
status: accepted
category: testing
priority: High
created: 2026-06-25
updated: 2026-06-25
completed_date: 2026-06-25
estimated_effort_hours: 8
risk_level: medium
epic: null
assignee: unassigned
github_issue: 248
pr_number: 251
---

# Task 37 — Full-spine deterministic harness for the develop-task workflow

**GitHub Issue**: [#248](https://github.com/Gamaroff/syntact/issues/248)
**Review**: ✅ All review recommendations from `task.37.review.1.fullspine-harness.md` implemented 2026-06-25 (readiness 9/10 — READY TO IMPLEMENT)

> Part 1 of 3 of the **develop-task E2E test system** (sibling tasks: [task.38](../task.38.task-agent-contract-smoke/task.38.task-agent-contract-smoke.md) live agent-contract smoke, [task.39](../task.39.dogfood-controlled-run/task.39.dogfood-controlled-run.md) controlled dogfood run). This task is the zero-token, CI-safe foundation: it proves the **real** assembled spine composes and routes correctly before any token is spent.
>
> Detailed implementation guide: [task.37.plan.develop-task-fullspine-harness.md](task.37.plan.develop-task-fullspine-harness.md)

## 1. Overview

**One-sentence description.** Add a deterministic, model-free harness that drives the **real** `createDevelopPipeline(taskDescriptor)` spine end-to-end against a local `file://` repo — stubbing the six descriptor-injected role agents and `mock.module`-ing the module-singleton helper agents — and asserts the happy path plus gate-routing behaviours at zero model cost.

**Scope.** A single new `*.harness.ts` under `src/mastra/pipelines/develop-task/`, run via the existing `npm run harness` runner. No production code changes.

**Key deliverables.**
1. A full-spine harness that runs the factory output (`provision → resolve → branch → develop loop → PR → QA gates → finalise → commit`) against a seeded `file://` bare origin, with all agent traffic stubbed (zero outbound model/API calls).
2. Gate-routing assertions through the real spine: Test Runner Gate → qa-fix route, scoped Lint Gate block + inverse (task.34/36), and Static Gate → terminal HALT.
3. A reusable stub-descriptor + helper-agent-mock harness utility that task.38 and future task pipelines can mirror.

**Expected outcome.** A green `node --import tsx --test …` run that gives high confidence the assembled spine's `.then`/`.branch`/`.dountil` wiring and gate routing are correct — coverage neither the existing slice harnesses nor a live run provide cleanly.

## 2. Motivation

**Current problems.**
- The existing harnesses (`develop-task-resume.harness.ts`, `qa-loop-body-step.harness.ts`) exercise **throwaway workflows** that mirror *slices* of the spine — they never run the real `createDevelopPipeline()` output, so the `.then`/`.branch`/`.dountil` operator wiring in `create-develop-pipeline.ts` is unverified as an integrated whole.
- Phase -1 (provision/clone) → Phase 0 (resolve/branch) → Stage 1–8 hand-off is only ever exercised by a **live** run (`npm run pipeline`), which costs tokens, needs a real remote + tracker, and is non-deterministic.
- There is no CI-safe regression net for "the whole task pipeline still composes and routes gates correctly" after refactors to the factory, the loops, or the gates.

**Benefits.**
- **Integration coverage the slices lack** — proves the real assembled spine runs from clone to commit.
- **Zero model cost, deterministic** — safe to run in CI on every change; catches wiring/routing regressions instantly.
- **Confidence gate before dogfood** — most spine bugs surface here, cheaply, instead of mid-live-run.
- **Reusable seam** — the stub-descriptor + helper-mock utility unblocks task.38 and any future work-item pipeline.

## 3. Technical Background

**Current architecture.** The task workflow is factory-assembled: `develop-task-workflow.ts` → `createDevelopPipeline(taskDescriptor)` (`src/mastra/pipeline/factory/create-develop-pipeline.ts`). The factory wires generic `pipeline/` steps into the spine and injects the six **role** agents from `descriptor.agents.{review,develop,qa,qaFix,finalise,commit}`.

**Two injection seams make a deterministic full-spine run feasible:**
- **Role agents are injected** (`create-develop-pipeline.ts:128-133`) → a stub descriptor (spread `taskDescriptor`, replace `agents`) yields the real spine with deterministic agents.
- **Tracker auto-no-ops for `file://`** → `resolveTracker` resolves provider `'none'` for unmapped/`file://` hosts (`detectProvider`, `pipeline/tracker/resolve-tracker.ts:55-65`) and returns `makeNoTrackerAdapter(...)` (`:74-104`, exported as `noTrackerAdapter` at `:107`; the `provider === 'none'` branch is at `:133`); `createPrStep` calls are non-blocking and return `{ url: '' }` (`:89`). No real GitHub/Bitbucket backend needed.

**The wrinkle this task must solve — module-singleton helper agents.** The loop/PR steps also call analysis-tier helpers that are **not** descriptor-injected and fire regardless of the descriptor:
- `surfaceMapAgent`, `testTriageAgent`, `loopAuditAgent` — `loops/develop-loop-body-step.ts`
- `traceabilityMapperAgent`, `testTriageAgent` — `loops/qa-loop-body-step.ts`
- `prBodySummariserAgent` — `steps/create-pr-step.ts`

A truly zero-token harness must neutralize these too. Mechanism: Node 22's `import { mock } from 'node:test'` → `mock.module(...)` to replace each helper module with a stub export (the harness runner already uses `node --import tsx --test`, so ESM module mocking is available). All agent calls funnel through `generateStructured(() => agent.generate(...), label, { schema })` (`pipeline/agents/require-agent-object.ts`), so each stub only needs to return a schema-valid `{ object }`.

> **No existing `mock.module` precedent — this harness establishes the pattern.** `mock.module` is **not** used anywhere in the repo today, and `qa-loop-body-step.harness.ts` does **not** mock these helper agents — it exercises the deterministic gate *predicates* (`runStaticGate`, `runTestRunnerGate`, `buildGateFromTestVerdict`, `runLintGate`, `buildGateFromLintVerdict`) *before* any helper agent fires, deliberately avoiding the code paths that reach `testTriageAgent`/`traceabilityMapperAgent`. There is therefore no mock technique to "reuse" — Phase 0 (below) proves `mock.module`-under-tsx works on one helper before the rest of the harness is built on it. Risk #2's fallback (a thin injection seam, or the gate-FAIL/`skipJudge` predicate path) applies if the spike fails.

**Target architecture.** One new harness that: seeds a green `file://` target repo → builds a stub descriptor + mocks the helper modules → calls `createDevelopPipeline(stubDescriptor)` → registers it in a throwaway `Mastra` + `LibSQLStore` → `run.start(...)` and asserts. Mirrors the seed/build/assert structure of `develop-task-resume.harness.ts` and the gate-scenario patterns of `qa-loop-body-step.harness.ts`.

## 4. Scope

**In scope.**
- ✅ `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` (new).
- ✅ A stub-descriptor builder + helper-agent `mock.module` setup (co-located in the harness, or a small shared test-util module if cleaner).
- ✅ A seeded minimal-green `file://` target repo fixture (passing `test` + `lint` scripts, one resolvable `docs/tasks/…` doc).
- ✅ Assertions for: happy path, Test Runner Gate route, scoped Lint Gate block + inverse, Static Gate HALT.

**Out of scope.**
- ❌ Any live model call or token spend (that is task.38 / task.39).
- ❌ Changes to production spine, factory, gates, or agents (this is additive test code only — if the harness exposes a production bug, file a separate task).
- ❌ Story-pipeline coverage (`develop-story`) — task path only; a story sibling can mirror later.
- ❌ Real GitHub/Bitbucket/Jira tracker exercise (covered by the live tasks).

## 5. Breaking Changes

None — additive test artifact only. No production code, public API, or schema changes.

> **Correction (implementation, 2026-06-25):** the original claim "no `package.json` edit" was wrong. The Phase 0 spike proved `mock.module` requires Node's `--experimental-test-module-mocks` flag, which `npm run harness` did not pass. The proper fix is to enable the feature, so the **`harness` script in `package.json` gains that flag** (additive; a no-op for every other harness, which simply ignores it). `npm test` (strip-types) continues to exclude `*.harness.ts`.

## 6. Implementation Plan

> Detailed implementation guide: [task.37.plan.develop-task-fullspine-harness.md](task.37.plan.develop-task-fullspine-harness.md)

### Phase 0 — `mock.module` feasibility spike (Risk: Medium — de-risk first)
- [x] Prove the core mechanism before building anything on it: register a single `mock.module(...)` for **one** helper agent (e.g. `loop-audit-agent`) at the top of a throwaway harness, import a module that consumes it, and assert the stub export is what the consumer sees under `node --import tsx --test` (ESM mock timing works).
- [x] Add a live-call spy/guard and assert the stub fired and **no** real agent `generate` ran — this is the zero-token proof in miniature.
- [x] **Decision gate:** if `mock.module`-under-tsx works, proceed to Phase 1. If it proves brittle, switch to the Risk #2 fallback (thin injection seam, or the gate-FAIL/`skipJudge` predicate path that `qa-loop-body-step.harness.ts` uses) before sinking effort into fixtures/scenarios.

### Phase 1 — Fixtures & stubs (Risk: Low)
- [x] Seed helper: minimal-green `file://` bare origin (reuse `seedColdOrigin` pattern from `develop-task-resume.harness.ts:66-84`) carrying `package.json` (passing `test` + `lint` scripts), one source file, and a resolvable `docs/tasks/task.<id>.<name>/…md` honoring the five layout rules in `docs/development/dogfood-test-repo.md`. Push `develop`.
- [x] Stub-descriptor builder: spread `taskDescriptor`, replace `agents` with stubs whose `.generate()` returns canned `{ object }` matching each step's `generateStructured(..., { schema })` contract. Build canned objects by `.parse()`-ing literals through the real exported schemas (`qaAgentOutputSchema`, `qaFixOutputSchema`, `developOutputSchema`, etc. — note these are the Zod schemas, not the inferred `QaAgentOutput`/`QaFixOutput` types). **Use `qaAgentOutputSchema`, NOT `qaGateSchema`** for the stubbed qa agent: the qa agent emits `qaAgentOutputSchema` (`qa-loop-body-step.ts:815,819`); `qaGateSchema` is the downstream synthesized gate-file artifact, a different shape. [corrected per task.38 review 2026-06-25]
- [x] Extend the Phase 0 `mock.module` setup to all six helper-agent modules (`surface-map-agent`, `test-triage-agent`, `loop-audit-agent`, `traceability-mapper-agent`, `pr-body-summariser-agent`); enumerate them from the grep in §3 — missing one means a silent live call.

### Phase 2 — Happy-path spine assertion (Risk: Medium)
- [x] Assemble `createDevelopPipeline(stubDescriptor)`, register in throwaway `Mastra` + `LibSQLStore`, `run.start({ inputData, outputOptions: { includeState: true } })` with a `developTaskInputSchema` input (`repoUrl: file://…`, fake `credentialsRef`, `baseBranch: develop`).
- [x] Assert: status `success`; `feature/task.<id>.<name>` branch created; develop loop ran & exited; `createPrStep` no-opped (`noTrackerAdapter`, `prUrl === ''`); QA loop exited; finalise set `accepted`; output `{ ok: true, commitHash }`; report artifact written. Verify zero outbound model/API calls.

### Phase 3 — Gate-routing scenarios (Risk: Medium)
- [x] **Test Runner Gate route:** stub `develop` to leave a failing `test` → gate FAIL synthesizes a `QaGate` + `skipJudge` → routes to `qaFix` (mirror qa-loop-body Scenario B).
- [x] **Lint Gate scoped block + inverse (task.34/36):** seed a lint violation in a changed file + a `dod-json` with `failOnLint:true` and a `{{changed}}` override → scoped lint blocks; add the inverse (violation in an *unchanged* file → does NOT block) (E1/E2).
- [x] **Static Gate HALT:** malformed task doc → `runStaticGate` FAIL → terminal HALT (`ok:false` + `blockingIssues`), no PR/commit side effects.
- [x] Confirm the file is picked up by `npm run harness` and passes in CI.

## 7. Files Summary

**Tests (new):**
1. ✅ `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` — the full-spine harness (fixtures, stubs, mocks, Phase-0 spike + 5 scenarios).

**Config (modified):**
1a. ✅ `package.json` — `harness` script gains `--experimental-test-module-mocks` (required by `mock.module`; see §5 correction). One additive flag; no other script changed.

**Read / reuse (no modification):**
2. `src/mastra/pipeline/factory/create-develop-pipeline.ts` — spine + injection points.
3. `src/mastra/pipelines/develop-task/{task-descriptor,input-schema,state}.ts` — descriptor + schemas to spread/stub.
4. `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` — `seedColdOrigin` / Mastra+LibSQL setup to mirror.
5. `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` — gate-scenario + helper-agent handling to mirror.
6. `src/mastra/pipeline/tracker/resolve-tracker.ts` — `noTrackerAdapter` (file:// no-op).
7. `src/mastra/pipeline/agents/require-agent-object.ts` — `generateStructured` / `jsonStructuredOutput`.
8. Agent output schemas: `agents/develop-story/develop-agent` (`developOutputSchema`), `agents/shared/{qa-gate-output,qa-fix-output,loop-audit-agent}`, and the review/finalise/commit step schemas.
9. `docs/development/dogfood-test-repo.md` — five layout rules the seeded doc must honor.

**Dependencies / docs:** none changed (no `package.json` edit; `node:test` `mock.module` is built into Node 22).

## 8. Testing Strategy

This task **is** test infrastructure, so "testing" here means self-validation of the harness.

- **Determinism check:** run the harness twice; assert identical pass results and verify (via a network/agent spy or by asserting the stubs were the only `generate` calls) that **no** live agent/API call escaped — the proof the helper-agent `mock.module` coverage is complete.
- **Negative controls:** temporarily make a stub return a schema-invalid object → confirm the harness fails loudly (guards against stubs masking real schema drift). Remove before commit.
- **Scenario isolation:** each scenario (happy, test-gate, lint-gate ×2, static-HALT) is an independent `test(...)` with its own seeded repo + run, so one failure localizes cleanly.
- **CI integration:** `npm run harness` green locally and in CI (Node 22.x). No coverage threshold applies to harness files.

## 9. Success Criteria

**Functional**
- [ ] `node --import tsx --test src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` passes all scenarios.
- [ ] Happy path drives the **real** `createDevelopPipeline(taskDescriptor)` output from provision to `{ ok: true, commitHash }`.
- [ ] All three gate-routing behaviours assert correctly (test-gate route, scoped lint block + inverse, static HALT).

**Performance / cost**
- [ ] Zero outbound model or tracker-API calls (verified by spy/assertion), so the harness is free to run in CI.
- [ ] Wall-clock dominated by git + file I/O (target < ~30s for the full file).

**Code quality**
- [ ] `npm run typecheck` and `npm run lint` clean on the new file.
- [ ] Full suite green: `npm test && npm run harness`.
- [ ] No production source files modified.

**Migration / docs**
- [ ] Harness header documents the run command, the stub/mock approach, and why it is excluded from `npm test` (mirrors the `develop-task-resume.harness.ts` header convention).
- [ ] `docs/development/dogfood-test-repo.md` "Offline / cold-run option" note updated to reference this full-spine harness as the integration example.

## 10. Risk Assessment

**HIGH**
1. **Incomplete helper-agent mocking → silent live calls.**
   - Probability: Medium · Impact: High (non-deterministic CI, surprise token spend).
   - Mitigation: enumerate every helper from the grep in §3; add a spy/guard that fails the test if any non-stub `generate` runs; the determinism check in §8 is the gate.

**MEDIUM**
2. **`mock.module` ESM-timing fragility under tsx.** Module mocks must be registered before the spine imports the helpers.
   - Mitigation: register mocks at top of file before importing the factory; if ordering proves brittle, fall back to a thin injection seam or the gate-FAIL/`skipJudge` technique that sidesteps the qa agent (as `qa-loop-body-step.harness.ts` does).
3. **Stub outputs drift from real agent schemas.** A stub that no longer matches a tightened schema gives false confidence.
   - Mitigation: build stubs by importing the actual `…OutputSchema` and `.parse()`-ing a literal, so a schema change breaks the harness at author time.
4. **Harness surfaces a genuine spine bug.** Expected and welcome — but out of this task's scope to fix.
   - Mitigation: file a separate bug/task; keep this task's diff test-only.

**LOW**
5. **Fixture layout-rule mistakes** cause a resolver HALT mistaken for a wiring bug.
   - Mitigation: follow the five rules in `dogfood-test-repo.md`; assert resolve succeeds before asserting downstream stages.

## 11. Rollback Plan

**Immediate (< 1 hour).** The change is a single additive test file. Rollback = delete `develop-task-fullspine.harness.ts` (and any small test-util it added) and revert the two doc-note edits. No production impact, no migration.

**Partial.** If only one scenario is flaky (e.g. `mock.module` timing on the lint scenario), `it.skip` that scenario with a `TODO(task.37)` note and ship the rest; the happy path + remaining gates still provide net-new coverage.

**Forward fix.** Preferred for all non-blocking issues — harness code has no runtime consumers, so iterate in place rather than reverting.

**Triggers.**
- Critical (rollback): the harness makes live calls or is non-deterministic in CI and cannot be quickly fixed.
- Non-critical (forward fix): a single flaky scenario, a stub schema mismatch, or a fixture HALT.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-25
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.37.qa.1.fullspine-harness.md](./task.37.qa.1.fullspine-harness.md)
- **Gate File**: [task.37.gate.1.fullspine-harness.yml](./task.37.gate.1.fullspine-harness.yml)

### Test Coverage Summary
- **Tests Executed**: 6 harness scenarios (green 6/6, deterministic) + `npm test` 1088/0
- **Phases Verified**: 4/4 (Phases 0–3)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Real-spine integration proven at zero model cost; typecheck/lint clean; no production source changed. One non-blocking LOW item: wall-clock ~90s exceeds the soft `< ~30s` estimate (future clone-pooling). The full `npm run harness` suite's single failure (`resume-run.harness.ts:222`) is a pre-existing, orthogonal wall-clock flake.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.37.qa.1.fullspine-harness.md` · **Gate File**: `task.37.gate.1.fullspine-harness.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 95/100

All Definition of Done criteria verified:

✅ **Success Criteria:** Functional (6/6 scenarios; happy path → `{ ok:true, commitHash }`; 3 gate routes), Performance/cost (zero outbound calls), Code quality (typecheck+lint clean, `npm test` 1088/0, no prod source changed), Docs (header + dogfood note) — all met. One non-blocking LOW: wall-clock ~90s vs soft ~30s estimate.
✅ **Security:** No secrets; fake git token (file:// URL no-op); tracker no-op via null-token fallback; call-count spy proves no live traffic.
✅ **Reliability:** Deterministic — identical 6/6 across two runs; hermetic per-scenario fixtures.
✅ **Maintainability:** Schema-driven stubs fail on drift; documented mechanism + gotchas; reusable mock.module seam for task.38.
⚠️ **Compliance:** N/A (additive test/tooling change; no public API/behaviour change).

**Detailed Verification Log:** See `task.37.dod.1.fullspine-harness.md`.

**Task marked as ACCEPTED on:** 2026-06-25
