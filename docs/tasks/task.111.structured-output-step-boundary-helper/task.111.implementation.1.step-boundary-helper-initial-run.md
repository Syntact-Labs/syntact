# Implementation Report: Shared step-boundary helper for graceful `infra-error` terminals

**Task**: `task.111.structured-output-step-boundary-helper.md`
**Run Number**: 1
**Started**: 2026-07-12 20:05
**Status**: Completed

---

## Summary

Extract the inline qa-loop-body/review-story catch-and-set pattern into a single shared step-boundary helper (classify empty- + transport-exhaustion → `terminalReason='infra-error'` → valid halted output) and wire it at all remaining pre-qa-loop model-calling seams, so the whole class of provider-blip crashes degrades to the inconclusive third class rather than `terminalReason=null`. Plus SC4 tier-fallback evaluation and SC6 task.110 review cleanups.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | medium |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.111.*` exists in git | Branch `feature/task.111.structured-output-step-boundary-helper` created from develop at `cef9763`; pushed; issue #415 commented + board → In Progress | — |
| 2. review-task | ✅ Done | `task.111.review.2.pipeline-validation.md` | READY TO IMPLEMENT 9/10, 0 critical/0 important; all seam claims re-verified; status Planned → In Progress; issue #415 commented | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | SC1–SC3/SC5/SC6 implemented; SC4 descoped w/ rationale; npm test 1732/1732, typecheck+biome clean, 27 harness tests green | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | [PR #418](https://github.com/Gamaroff/syntact/pull/418) → develop at `7d40335`; impl report excluded (Step 8); issue #415 commented; board → In Review; no scope leak | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.111.qa.1.*.md`; `task.111.gate.1.*.yml`; PR comment posted | Cycle 1: **PASS** (100/100), 0 issues, blocking code review 0 findings → no qa-fix; loop exited at cycle 1 | — |
| 7. finalise | ✅ Done | `task.111.dod.1.*.md`; task `status: accepted` | DoD PASS; status→accepted (frontmatter+body); DoD body + canonical summary posted to PR #418; issue #415 closed (verified CLOSED) + board → Done; sprint-review-summary written | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final artifacts (QA report, gate, DoD, sprint-review, task doc, registry, impl report) committed + pushed to PR #418 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-12
- Feature branch base: develop — user-confirmed (Phase 0d Q1)
- PR target branch: develop — user-confirmed (Phase 0d Q2)
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard — lite-mode CLI: risk_level=medium, phase_count=6, single_module=true → risk_ok=false → standard (boolean recompute agrees with CLI)
- Phase 0 agents dispatched: tracker poller (issue #415 OPEN, Backlog, priority:medium, 1 comment), lite-mode detector (both succeeded); resolver skipped (file resolved inline)
- Task status `planned` — noted; Step 2 review-task will validate/promote autonomously (review.1 already exists, READY TO IMPLEMENT)

### Step 2 — review-task — 2026-07-12
- Output format: Comprehensive report (auto — pipeline audit trail)
- Step 8.5 auto-answered: Yes, apply all critical + important fixes — 0 outstanding (review.1 already implemented all)
- Step 9 auto-answered: Yes, fixes complete — promoted `planned` → `in progress` (frontmatter uses registry vocabulary, NOT "Ready for Development" which breaks sync-registry --check)
- Review report: `task.111.review.2.pipeline-validation.md` (validation pass; all seam claims re-verified against branch base cef9763)
- Registry row 111 updated 📋 Planned → 🔄 In Progress

### Step 3 — develop — 2026-07-12
- No plan file (`task.111.plan.*.md` absent) — proceeded without.
- Explore surface-map subagent hit repeated transport blips (`Connection closed mid-response`) ×2 — built the surface map directly in main context instead (targeted reads). Logged for the record; ironic given the task's subject.
- **Pre-develop surface map (built directly):**
  - `agents/require-agent-object.ts` — strip-types-safe, `@mastra/core`-free (imports only `./usage-accounting.ts`). Home for the new helper. Contains: `isTransportError` (L184), `isEmptyStructuredOutputExhaustion` (L88) + `EmptyStructuredOutputError` (L62), `withTransportRetry` (L454), `generateStructured` (L312), `generateStructuredResilient` (L507). **SC6a duplication**: empty-retry backoff L374 `Math.min(emptyRetryCapMs, emptyRetryBaseMs*2**(attempt-1))` + jitter L375; withTransportRetry backoff L479 `Math.min(capMs, baseMs*2**(attempt-1))` + jitter L480 — byte-identical → extract `computeBackoff(base,cap,jitter,random,attempt)`. **SC6b**: `emptyRetryBaseMs` JSDoc L291-296 says "Base for the first empty retry" but exponent uses overall `attempt` index (mixed-run nuance).
  - `agents/run-outcome.ts` — strip-types-safe. `INFRA_ERROR_TERMINAL_REASON='infra-error'` (L43), `classifyRunOutcome` (L77, infra branch L89), `NON_ACCEPT_TERMINAL_REASONS` (L26, infra deliberately absent), `TerminalReason` type (L45).
  - **Boundary 1** `loops/qa-loop-body-step.ts` catch L1793-1828 — catches **transport only** (`if(!isTransportError(err))throw err` L1796); `setState({...resolved,qaCycleCount:cycle,qaHalted:true,terminalReason:'infra-error',tokenUsage,...withStageEvent})`; returns `{qaCycleCount,qaHalted:true,lastQaGate}`.
  - **Boundary 2** `steps/review-story-step.ts` catch L167-187 — catches **empty only** (`if(!isEmptyStructuredOutputExhaustion(err))throw err` L168); `setState({...state,terminalReason:INFRA_ERROR_TERMINAL_REASON,...withStageEvent(state,stageId)})`; returns `{ok:false,blockingIssues:[...]}`. (File imports `@mastra/core` — fine; only the helper must stay `@mastra/core`-free.)
  - **5 seams to wire** (each `generateStructuredResilient`, needs its own valid halted output + setState): `steps/finalise-step.ts` ~L182, `steps/create-pr-step.ts` ~L123, `steps/commit-step.ts` ~L98, `steps/resume-detector-gate-step.ts` ~L198, `loops/develop-loop-body-step.ts` ~L262/388/418.
  - Tests: co-located `.spec.ts` (`run-outcome.spec.ts`, `require-agent-object.spec.ts`); harnesses `review-story-step.harness.ts` (SC6c ~1.5s real-timer empty-retry sleep), qa-loop-body harness.
- **Design decision**: shared helper = thin generic `withStepInfraBoundary<T>(body, onInfraError:(err,kind:'empty'|'transport')=>Promise<T>)` in `require-agent-object.ts` — run body; catch; `isTransportError`→onInfraError('transport'); `isEmptyStructuredOutputExhaustion`→onInfraError('empty'); else rethrow. Each seam supplies its own `onInfraError` (its setState + valid halted output). This keeps the seam-specific state/output at the call site while unifying the classify-and-degrade decision.
- **Implemented** SC1 (helper + `computeBackoff` SC6a + `emptyRetryBaseMs` JSDoc SC6b) → SC2 (both boundaries refactored + 2 widening tests) → SC3 (5 seams wired + `finalise-step.harness.ts`) → SC4 **descoped** (Google fallback shares the empty-object failure mode per task.110 JSDoc → unproven benefit + not cheap; documented in task Implementation Record).
- Ironic side-note: the Explore surface-map subagent itself died twice on `Connection closed mid-response` transport blips — exactly the failure class this task hardens the pipeline against.
- Gates: `npm test` 1732/1732 pass, `npm run typecheck` clean, `biome check` clean (auto-formatted), 27 boundary/finalise harness tests green.
- Status set to `Ready for Review` (registry-sync maps `ready for review` → 🔄 In Progress, matching the registry row — safe; NOT the invalid "ready for development").

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-07-12
**Gate Result**: PASS (quality score 100/100)
**Issues Found**: none (HIGH 0 / MEDIUM 0 / LOW 0)
**Code Review (Step 3b, blocking)**: 0 findings — reviewer verified the shared helper, both widened boundaries, all 5 new seams, resume-detector `bail()` path, and `computeBackoff` equivalence
**Action**: Proceeding to finalise — loop exited at cycle 1 (clean PASS, no qa-fix)

---

## Completion

**Finished**: 2026-07-12 21:35
**Final Status:** Completed
**Branch**: feature/task.111.structured-output-step-boundary-helper
**PR**: [#418](https://github.com/Gamaroff/syntact/pull/418) → develop
**QA Iterations**: 1 (PASS at cycle 1)
**DoD Summary**: task.111.dod.1.step-boundary-helper.md

### Completion Summary

Implemented task.111 end-to-end through the develop-task pipeline. Extracted a single shared `withStepInfraBoundary` helper (`require-agent-object.ts`, `@mastra/core`-free) that classifies an exhausted structured-output miss — empty (task.110 class) OR transport (task.96 class) — and maps it to `terminalReason='infra-error'` + a valid halted step output, rethrowing everything else. Refactored the two divergent inline boundaries (qa-loop-body transport-only, review-story empty-only) onto it as an intentional widening (both now catch both classes) with two new widening tests, and wired it at the five remaining pre-qa-loop model-calling seams (finalise, create-pr, commit, resume-detector, develop-loop×3), proving the degrade on both pipelines via a new `finalise-step.harness`. SC4 (tier fallback-failover) was descoped with a documented rationale — the Google fallback shares the empty-object failure mode under `jsonPromptInjection`, so the benefit is unproven and the plumbing is not cheap. SC6 folded the task.110 review cleanups (shared `computeBackoff`, corrected `emptyRetryBaseMs` JSDoc). QA passed at cycle 1 (gate PASS 100/100, blocking diff code review 0 findings). Gates: `npm test` 1732/1732, typecheck + biome clean, 27 boundary/finalise harness tests green. Notable: the Explore surface-map subagent died twice on transport blips mid-run — the exact failure class this task hardens against — so the surface map was built directly in the main context.
