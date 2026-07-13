# Task Review Report: Task 38 — Live agent-contract smoke for the develop-task agents

**Reviewed:** 2026-06-25
**Review Depth:** Standard (pipeline Step 2/8, codebase-verified)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

> **Implementation Status**: This is the 4th review pass (review.1–3 already applied; readiness 7→10/10). This pass re-verified every concrete technical claim against the live codebase ahead of `/develop`. No new critical/important issues found.

---

## Executive Summary

Task 38 is a well-scoped, additive smoke-test tooling task. All concrete technical claims (agent module/schema export names, the `generateStructured` signature, model tiers, the `repoRoot` throw-without-`workingDir` behaviour, the `maxSteps: 50` gotcha, and the `scripts/pipeline.ts` invocation pattern) were independently verified against the live codebase and match exactly. The new artifacts (`scripts/agent-contract-smoke.ts`, `smoke:agents` npm script) do not yet exist — correctly, since this task creates them.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 0 (pipeline mode — autonomous)
**Implementation Readiness:** 10/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Codebase Verification (Anti-Hallucination Pass)

A read-only Explore agent verified each claim against the actual files:

| # | Claim | Verdict | Evidence |
|---|-------|---------|----------|
| 1 | Six role agents under `src/mastra/agents/develop-task/`, each re-exporting `{ agent, schema }` | ✅ VERIFIED | `reviewTaskAgent`/`reviewOutputSchema`, `developTaskAgent`/`developOutputSchema`, `qaTaskAgent`/`qaAgentOutputSchema`, `qaFixTaskAgent`/`qaFixOutputSchema`, `finaliseTaskAgent`/`finaliseOutputSchema`, `commitTaskAgent`/`commitOutputSchema` — all present; schemas re-exported from `agents/shared/*-output.ts`. Only `commitTaskAgent` has `tools: {}`. |
| 2 | `require-agent-object.ts` exports `generateStructured`/`jsonStructuredOutput`/`extractJsonObject` | ✅ VERIFIED | `generateStructured(generate, agentLabel, optsOrAttempts?)` — default attempts 3, retries + `extractJsonObject` fallback. |
| 3 | `model-config.ts` defines `code`/`review`/`analysis` tiers w/ primary+fallback + `MODEL_TIER_*` overrides | ✅ VERIFIED | code: gemini-2.5-pro→flash; review/analysis: gemini-2.5-flash→pro; `MODEL_TIER_CODE/REVIEW/ANALYSIS`. |
| 4 | `repo-root.ts` `repoRoot()` throws without `workingDir` (lines 22-30) | ✅ VERIFIED | L24-28 throws `"repoRoot: workingDir not set on requestContext — Phase -1 provisioning has not run"`; returns dir string as-is (no git validation). |
| 5 | `maxSteps: 50` gotcha at `develop-loop-body-step.ts` (~342-352) | ✅ VERIFIED | Comment L344-349 (engine default ~5 steps exhausted → undefined `result.object`, observed on Gemini + DeepSeek). Real options: develop `maxSteps:50, attempts:2`; qaFix `maxSteps:50, attempts:2`; **finalise `maxSteps:50`**; create-pr/commit no maxSteps, attempts default 3. |
| 6 | `scripts/pipeline.ts` uses `node --env-file-if-exists=.env --import tsx` + arg parsing | ✅ VERIFIED | Header L14; `parseArgs()` L59-81 with `--key value`/`--key=value`. |
| 7 | `scripts/agent-contract-smoke.ts` + `smoke:agents` script already exist? | ✅ NOT FOUND (expected) | Neither exists — these are the new artifacts this task creates. No duplication. |
| 8 | task.40 `qaCodeReviewAgent` (review-tier, 7th core check) | ✅ VERIFIED | `src/mastra/agents/shared/qa-code-review-agent.ts` — `qaCodeReviewAgent`, output schema `qaCodeReviewOutputSchema` (from `analysis-outputs.ts`), uses `reviewModelConfig`, `tools: {}`. |

**Architecture alignment:** `aligned` — `scripts/` placement, the `tsx`/`--env-file` invocation, ESM-only, and reuse of the production `generateStructured` path all match repo conventions (`pipeline.ts` is the canonical pattern; `source-tree.md` lists `scripts/` as repo tooling). No drift or conflict.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan). Frontmatter complete: `status`, `priority: High`, `risk_level: medium`, `estimated_effort_hours: 4`, `github_issue: 249` (verified OPEN). Filename follows `task.{id}.{name}.md` dotted convention. No placeholders/TBDs.

## 2. Technical Accuracy

**Status:** ACCURATE — Hallucinations Detected: 0. See verification table above; every path, symbol, and line reference checks out.

## 3. Implementation Plan Completeness

**Status:** COMPLETE. Three phases (scaffold+guard / per-agent checks / report+tier matrix), each with concrete files and the critical `maxSteps`/`attempts` mirroring guidance. The instruction to "derive each smoke prompt and its `generate` options from the actual call the corresponding step builds (read `develop-loop-body-step.ts`, `qa-loop-body-step.ts`, `create-pr-step.ts`, `finalise-step.ts`, `commit-step.ts`)" is the correct, drift-proof approach.

## 4. Consistency & Completeness

**Status:** CONSISTENT. Success Criteria (functional/cost/quality/docs) are measurable and map to the plan. task.40 cross-task scope (qaCodeReviewAgent as a 7th CORE review-tier check, not in the `--helpers` analysis bucket) is internally consistent and matches the codebase (the agent is review-tier).

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE. The headline risk (a configured model genuinely failing the structured-output contract) is the signal the task exists to surface; mitigation correctly defers remediation to a follow-up task. Rollback is trivial (delete script + package.json line). Risk #2 (prompt/options divergence) is well-mitigated by the "read the real step" instruction and the `maxSteps` callout.

---

## Optional Improvement (non-blocking)

💡 **`maxSteps: 50` is not strictly code-tier-only.** Phase 2 frames `maxSteps: 50` as a requirement for the code-tier agents (`develop`, `qaFix`). Verification shows `finalise-step.ts` (review-tier, tool-bearing) *also* passes `maxSteps: 50` in its real call. The task already instructs reading each step file (which surfaces this), so no edit is required — but the implementer should mirror `maxSteps`/`attempts` **per step** rather than assuming only the two code-tier agents need it. Captured here so it isn't lost.

---

## Implementation Readiness Assessment

**Score:** 10/10 — Template 10, Technical Accuracy 10, Implementation Clarity 10, Consistency 10, Risk Management 9. **Confidence: High.**

**Recommendation:** ✅ READY TO IMPLEMENT — score ≥ 8, zero critical/important issues, all claims codebase-verified.

## Next Steps

Proceed to `/develop`. Implement Phases 1→3; when building each per-agent check, read the corresponding `*-step.ts` to copy its exact `generate` options (esp. `maxSteps`/`attempts`).

---

## Review Metadata

- **Reviewer:** review-task (develop-task pipeline Step 2/8)
- **Review Date:** 2026-06-25
- **Review Depth:** Standard + full codebase verification
- **Task File:** docs/tasks/task.38.task-agent-contract-smoke/task.38.task-agent-contract-smoke.md
- **Verification method:** read-only Explore agents (claim verification + architecture-alignment pre-pass)
