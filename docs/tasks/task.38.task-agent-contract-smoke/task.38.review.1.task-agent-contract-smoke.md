---
id: task.38.review.1
title: "Review Report: Live agent-contract smoke for the develop-task agents"
type: review
task-ref: task.38.task-agent-contract-smoke.md
reviewed: 2026-06-25
review-depth: thorough
---

# Task Review Report: Task 38 — Live agent-contract smoke

**Reviewed:** 2026-06-25
**Review Depth:** Thorough (verified against live codebase)
**Task Status:** planned
**Overall Assessment:** GOOD (needs targeted revision)

> **Implementation Status**: ✅ All 6 recommendations (I1–I3 + O1–O3) implemented — 2026-06-25. Task doc + plan updated; O1 correction also applied to task.37 line 99.

---

## Executive Summary

Task 38 is well-conceived and sits cleanly in the 3-part E2E system (task.37 = zero-token wiring, task.38 = live agent contract, task.39 = dogfood). Its core premise is **verified**: the six `develop-task` role agents are real, descriptor-injected, and are the agents the spine actually runs — so exercising them directly through the production `generateStructured` wrapper is a valid, cheap isolation of the #1 dogfood risk (structured-output fencing).

Three substantive issues would bite an implementer who follows the doc literally: (1) five of the six agents carry **tools that throw without a `workingDir`**, so the "tiny inline stub context / no infra needed" plan does not hold; (2) the **schema names and source paths are inaccurate** (the doc invents `qaGateSchema`/`reviewSchema`/etc. and calls them "step schemas"); (3) the smoke must **mirror the real per-agent `generate` options** (notably `maxSteps:50` for the code-writing agents) or `develop`/`qaFix` will false-FAIL on a documented gotcha.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 7/10 (→ 9/10 after the three Important fixes)
**Recommendation:** ⚠️ NEEDS REVISION (small, well-scoped edits — then ready)

---

## User Decisions & Clarifications

**Q1 — Tool-bearing agents throw without a `workingDir`. How should the smoke handle them?**
- **Decision:** **Seed a throwaway `workingDir`** on the requestContext (reuse task.37's seed helper) so tools no-op gracefully and the smoke exercises a faithful tool surface.
- **Impact:** Resolves I1. Requires updating §2/§3/§6 to drop the "no infra needed / tiny stub context" framing and add a minimal-seed fixture step. Creates a soft sequencing dependency on task.37's seed utility (see O3).

**Q2 — Output format.**
- **Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance — PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan). Frontmatter complete: `status`, `priority: High`, `estimated_effort_hours: 4`, `risk_level: medium`, `github_issue: 249`, body cross-reference link present and consistent. Filename follows `task.38.<name>.md` convention. Co-located plan file present and correctly back-linked.

No placeholders or TBD markers. No issues.

---

## 2. Technical Accuracy — Mostly accurate, 1 inaccuracy

**Verified against the codebase:**
- ✅ Six role agents exist at `src/mastra/agents/develop-task/` exactly as named.
- ✅ `generateStructured`, `jsonStructuredOutput`, `extractJsonObject` exported from `src/mastra/pipeline/agents/require-agent-object.ts` (lines 156, 139, 89). The 3× retry + fence-fallback behaviour is real.
- ✅ Tier model + `MODEL_TIER_{CODE,REVIEW,ANALYSIS}` overrides in `model-config.ts`; tier→agent mapping (develop/qaFix → code; review/qa/finalise → review; helpers + commit → analysis) matches the file's own header.
- ✅ Premise: generic steps consume the **descriptor-injected** agents (`createDevelopLoopBodyStep(descriptor.agents.develop)` etc., `create-develop-pipeline.ts:128-133`), and the task workflow supplies the six task agents — so the smoke exercises the real agents the pipeline runs.
- ✅ `scripts/pipeline.ts` runner shape + `node --env-file-if-exists=.env --import tsx …` wiring exist; `package.json` `pipeline` script confirmed.
- ✅ `docs/development/dogfood-test-repo.md` exists.

**Issue (Important — I2): schema names and source paths are wrong.**
- §7 item 6 calls them *"review/finalise/commit step schemas."* They are **agent output schemas**, not step schemas. The `*-step.ts` files define separate `*StepOutputSchema` discriminated unions (the step's return envelope) — **not** what the agent emits. Using those would be incorrect.
- The plan pseudocode (lines 56–63) invents identifiers that do not exist: `reviewSchema`, `qaGateSchema`, `finaliseSchema`, `commitSchema`.
- **Reality (verified):** the canonical schemas live in `src/mastra/agents/shared/*-output.ts` and are named `reviewOutputSchema`, `developOutputSchema`, `qaAgentOutputSchema`, `qaFixOutputSchema`, `finaliseOutputSchema`, `commitOutputSchema`.
- **Cleanest seam (not currently used by the doc):** **each task agent re-exports its own schema** —
  ```ts
  import { reviewTaskAgent,   reviewOutputSchema }   from '../src/mastra/agents/develop-task/review-task-agent.ts';
  import { developTaskAgent,  developOutputSchema }  from '../src/mastra/agents/develop-task/develop-task-agent.ts';
  import { qaTaskAgent,       qaAgentOutputSchema }  from '../src/mastra/agents/develop-task/qa-task-agent.ts';
  import { qaFixTaskAgent,    qaFixOutputSchema }    from '../src/mastra/agents/develop-task/qa-fix-task-agent.ts';
  import { finaliseTaskAgent, finaliseOutputSchema } from '../src/mastra/agents/develop-task/finalise-task-agent.ts';
  import { commitTaskAgent,   commitOutputSchema }   from '../src/mastra/agents/develop-task/commit-task-agent.ts';
  ```
  One import per agent, agent + schema co-located, and a schema rename breaks the smoke at author time. This replaces the scattered `develop-story` / `shared` / "step schema" references in §7 and the plan.

---

## 3. Implementation Plan Completeness — Gaps found

**Issue (Important — I1): tool-bearing agents need a `workingDir`; the "no infra" framing is inaccurate.**
- Only `commitTaskAgent` has `tools: {}`. The other five carry tools: `develop` has `runTestsTool`, `writeFileTool`, `editFileTool`, `readFileTool`, `alwaysLoadContextTool`, …; `review` uses `reviewTools`; `qa`/`qaFix`/`finalise` carry tool sets too.
- Those tools resolve paths via `repoRoot(requestContext)` which **throws** when `workingDir` is unset: `repo-root.ts:24-28` — *"workingDir not set on requestContext — Phase -1 provisioning has not run."*
- Therefore §3 ("a tiny inline stub context"), §6 Phase 1 ("no provisioned repo needed"), and §2 Benefits ("No infra needed — no clone…; just model credentials") do **not** hold for the five tool-bearing agents: the first tool call the model makes will throw, making the run unrepresentative.
- **Resolution (per Q1):** seed a minimal throwaway `workingDir` on the requestContext (a small green temp dir — reuse task.37's seed helper / `seedColdOrigin` pattern) so tools no-op gracefully. Update §2/§3/§6 Phase 1 and plan Phase 1 accordingly; soften "no infra needed" to "no clone/PR/tracker; a minimal local working dir is seeded so agent tools resolve."
- **Safety note (in our favour):** because `repoRoot` throws rather than defaulting to `process.cwd()`, there is no risk of `writeFileTool`/`editFileTool` mutating the real syntact checkout during a smoke run. Still, seed an isolated temp dir, not the repo root.

**Issue (Important — I3): per-agent `generate` options must be mirrored, not just the prompt.**
- The plan pseudocode (lines 68–83) calls `agent.generate(prompt, { structuredOutput })` with no other options. The **real** develop call passes `maxSteps: 50` with a documented rationale (`develop-loop-body-step.ts:342-352`): without it the tool loop exhausts the engine's low default step budget *before* the structured turn, yielding an `undefined` `object` — *"observed on BOTH Gemini and DeepSeek."* It also uses `attempts: 2`.
- A smoke that omits `maxSteps` for `develop` (and likely `qaFix`, the other code-writing/tool-looping agent) will produce a **false FAIL** that looks like a fencing failure but is really a step-budget exhaustion.
- **Fix:** derive each smoke case's `generate` options from the real step call (esp. `maxSteps` for the code-tier agents), not only the prompt. Extend Risk #2's "prompt fidelity" mitigation to cover **generate-option fidelity**.

---

## 4. Consistency & Completeness — Consistent

- Guard design (`--run` / `SMOKE=1`, first statement in `main()`, exit 0 otherwise) is sound and matches the §9 "zero token spend unless `--run`" criterion and the §8 "no CI wiring" check.
- Scope boundaries vs task.37 (wiring/stubbed) and task.39 (provisioned dogfood) are clean and non-overlapping; the Part 1/2/3 framing in both docs is accurate.
- Success criteria are measurable. Negative-control test (§8) is a genuine discriminator and well chosen.
- Tier-matrix testing (Gemini default + OpenModel gateway per memory `openmodel-gateway-routing`) is the right call and doubles as a tier-swap gate.

---

## 5. Risk & Rollback Assessment — Adequate

Risks are well-identified (the #1 risk — a model genuinely failing the contract — is exactly what the task exists to surface). Rollback is trivially correct (additive tooling; delete script + one `package.json` line). One enhancement folded into I3: Risk #2 should explicitly include **generate-option** divergence (maxSteps), not just prompt divergence.

---

## Summary of Recommendations

### Should Fix (Important) — 3

1. **I1 — Seed a throwaway `workingDir` for tool-bearing agents.** Update §2 Benefits, §3 Target architecture, §6 Phase 1, and plan Phase 1: drop "no infra needed / tiny inline stub context"; add a minimal-green seeded temp dir on the requestContext (reuse task.37's seed helper). _Per Q1 decision._
2. **I2 — Correct schema names and import seam.** Replace "review/finalise/commit step schemas" and the invented `reviewSchema`/`qaGateSchema`/`finaliseSchema`/`commitSchema` with the real names (`reviewOutputSchema`, `developOutputSchema`, `qaAgentOutputSchema`, `qaFixOutputSchema`, `finaliseOutputSchema`, `commitOutputSchema`), imported `{ agent, schema }` from each task-agent module. Update §7 item 6 and plan lines 53–63.
3. **I3 — Mirror real `generate` options per agent.** Add `maxSteps` (and `attempts`) fidelity for the code-tier agents to Phase 2 and the plan pseudocode; broaden Risk #2 to "prompt + generate-option fidelity."

### Consider (Optional) — 3

1. **O1 — Cross-task naming bug (sharper than first thought).** `qaGateSchema` *does* exist — but it is the downstream **gate-file** artifact, NOT the qa agent's output (`qaAgentOutputSchema`, `qa-loop-body-step.ts:815,819`). task.37 line 99 lists `qaGateSchema` for the stubbed qa agent, which would mis-shape the stub. Corrected in both docs to `qaAgentOutputSchema`.
2. **O2 — Prefer canonical schema source.** §7 lists `developOutputSchema` via `agents/develop-story/develop-agent` (a re-export). Import from the task-agent module (or canonical `agents/shared/develop-output`) for consistency with the other five.
3. **O3 — Note the task.37 seed-helper reuse / soft sequencing.** With Q1's decision, task.38 now depends on the seed fixture that task.37 introduces. Add a one-line note that task.38 should land after (or reuse) task.37's seed utility to avoid duplicating fixture logic.

---

## Implementation Readiness Assessment

**Score:** 7/10 (→ 9/10 after I1–I3)

- Template Compliance: 10/10
- Technical Accuracy: 7/10 (schema names/paths wrong; tool/workingDir reality missed)
- Implementation Clarity: 6/10 (Phase 1 stub-context plan won't run for 5/6 agents)
- Consistency: 9/10
- Risk Management: 8/10

**Confidence:** High that the task is the right thing to build and that the fixes are small and mechanical.

**Recommendation:** ⚠️ **NEEDS REVISION** — apply I1–I3, then READY TO IMPLEMENT.

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-06-25
- **Task File:** docs/tasks/task.38.task-agent-contract-smoke/task.38.task-agent-contract-smoke.md
- **Sources consulted:** `require-agent-object.ts`, `model-config.ts`, `create-develop-pipeline.ts`, `develop-loop-body-step.ts`, `repo-root.ts`, all six `develop-task/*-agent.ts`, `agents/shared/*-output.ts`, `steps/{commit,finalise}-step.ts`, `scripts/pipeline.ts`, `package.json`, task.37 doc.
