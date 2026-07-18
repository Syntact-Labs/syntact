# Task Review Report: Task 101 — Self-hosted / OpenAI-compatible model-provider fit

**Reviewed:** 2026-07-13
**Review Depth:** Standard (pipeline-invoked, autonomous)
**Task Status:** planned → Ready for Development
**Overall Assessment:** GOOD

---

## Executive Summary

Task 101 adds a portable, env-driven OpenAI-compatible model-provider seam (`openai-compatible/<id>` prefix + `viaOpenAiCompatible` keyless-default mapper) mirroring the proven `viaOpenRouter`/`viaDeepSeek` mappers, plus a deploy-time contract doc and provider-prefix enumeration updates. A read-only pre-pass verified every technical claim against the live codebase: all named templates, seams, scripts, and npm scripts exist exactly as described, and the additive baseline is clean (nothing implemented yet). The one substantive finding is a forward-reference: `docs/deployment/` does not yet exist, so the contract doc must create that tree and avoid hard-linking sibling docs owned by tasks 103/104/105.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (autonomous pipeline run — no interactive Q&A)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Pre-pass Findings

### Agent B — Architecture alignment: `drift` (single medium finding)
- ✅ `model-config.ts` contains `viaOpenModel` (:98), `viaDeepSeek` (:152, inline config :159-164), `viaOpenRouter` (:189, inline config :201-206), `resolveTierModel` (:223), `resolveScorerModel` (:263). Inline `{ providerId, modelId, url, apiKey }` shape exact. Mapper chain is 3-deep on both resolvers — task correctly adds `viaOpenAiCompatible` as a 4th wrapper.
- ✅ Provider-prefix enumerations exist and are extendable: `tech-stack.md:96` (deepseek/openrouter direct provider seams), `coding-standards.md:49` (structured-output provider list).
- ✅ Structured-output / tool-call / transport seams all present: `require-agent-object.ts` (`extractJsonObject`, `jsonStructuredOutput`, `generateStructured`, `generateStructuredResilient`, `isTransportError`, `withTransportRetry`), `tool-call-repair.ts` (`PIPELINE_TOOLCALL_REPAIR` gate).
- ✅ `scripts/show-models.ts`, `scripts/list-openmodel.ts`, and `npm run models:show`/`models:list`/`lite-mode` all exist.
- ⚠️ **MEDIUM:** `docs/deployment/` directory does **not** exist. The task authors `docs/deployment/model-provider-contract.md` into a not-yet-created tree and its References cross-link `docs/deployment/index.md` and `deployment-contract.md` (owned by sibling tasks 103/104/105, not yet landed) — those links would dangle.

### Agent C — Implementation status: `not-implemented` (clean additive baseline)
- All six proposed artifacts (`viaOpenAiCompatible` mapper, `list-openai-compatible.ts`, `model-provider-contract.md`, `.env.example` vars, arch-doc enumeration edits, co-located spec) are **not-found** in production code — every reference lives only in the task's own planning docs. Template files to extend all exist. No scope-down or close-as-done needed.

---

## 1. Template Structure Compliance — PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan with phased checkboxes, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References). Filename follows `task.{id}.{name}.md` DOT convention. OKF frontmatter conformant: `type: task` ✅, `description` ✅, `github_issue: 398` ✅. No placeholders/TBDs. No issues.

## 2. Technical Accuracy — ACCURATE (0 hallucinations)

Every technology, file path, seam, and script referenced by the task was verified present in the codebase by pre-pass Agent B. The seam design is a faithful clone of proven code. No invented libraries or paths.

## 3. Implementation Plan Completeness — COMPLETE

Four phases, each with explicit files, concrete checkboxed changes, and risk levels. Phase 3 (live capability run) is correctly de-scoped as PENDING/follow-up gated on a deployer endpoint; the autonomously-finalisable scope (Phases 1, 2, 4) is unambiguous. Success Criteria are split into "autonomously finalisable" vs "PENDING/follow-up" groups — the finalise gate can distinguish them.

## 4. Consistency & Completeness — CONSISTENT (1 forward-ref)

Files Summary matches per-phase files. Testing Strategy covers the seam (unit + connectivity smoke + provider-neutrality regression). The only inconsistency is the forward-reference to the not-yet-existent `docs/deployment/` tree (see Important issue below).

## 5. Risk & Rollback Assessment — ADEQUATE

Thorough risk table (R1 capability risk, auth-scheme variance, Anthropic-specific dependency, latency/cost, transport-error semantics, provider-neutrality regression) each with mitigation. Rollback plan is staged (config-level instant → code-level revert → adapter revert) with post-rollback verification. Strong.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. **Forward-reference to non-existent `docs/deployment/` tree.** The develop step must create `docs/deployment/` and author `model-provider-contract.md` self-contained — without hard-linking sibling docs (`index.md`, `deployment-contract.md`) that tasks 103/104/105 own and that are not yet in the repo. → *Fix applied in Step 8.5: implementation note added to Phase 1 and References.*

### Consider (Optional) — 2
1. The connectivity smoke and lister could share a single `scripts/list-openai-compatible.ts` rather than generalising `list-openmodel.ts` in place, to avoid churn on the OpenModel path (task already lists both options — leave to develop-time judgement).
2. Consider adding a one-line note in the contract doc that `MODEL_TIER_*` overrides mask committed defaults (a known operational gotcha).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 10/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues. The single important finding is a forward-reference handled by a develop-time implementation note, not a blocker.

---

## Next Steps

Task is ready for implementation. The develop step should:
1. Create `docs/deployment/` and author `model-provider-contract.md` self-contained.
2. Implement Phases 1, 2, 4 (seam + lister + smoke + arch-doc enumeration + unit tests + provider-neutrality regression). Leave Phase 3 (live capability run) as the documented PENDING follow-up.
3. Preserve provider-neutrality: DeepSeek/OpenModel/OpenRouter/Google paths unchanged.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline, autonomous)
- **Review Date:** 2026-07-13
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.101.local-vllm-model-protocol-fit/task.101.local-vllm-model-protocol-fit.md
- **Architecture Docs Consulted:** tech-stack.md, coding-standards.md; code: model-config.ts, require-agent-object.ts, tool-call-repair.ts, scripts/
- **Pre-pass Agents:** B (architecture alignment), C (already-implemented scan)
