> **Implementation Status**: ✅ All critical + important recommendations implemented — 2026-06-17

# Task Review Report: Task 8 — Per-role, env-overridable model configuration

**Reviewed:** 2026-06-17
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** NEEDS IMPROVEMENT (pre-fix) → READY (post-fix)

---

## Executive Summary

The task's design is excellent — a pure, env-aware tier resolver that retains the committed
fallback chain on override, kept strip-types-testable, with a sound out-of-scope boundary
(`structuredOutputModel` left alone). The fatal flaw is the **consumer inventory**: the task
enumerates 14 importers of `agentModelConfig` when the codebase has **20**. Because the task
*removes* the `agentModelConfig` symbol, the 6 un-inventoried consumers would fail `tsc --noEmit`
— directly contradicting the task's own success criteria. One listed file path is also wrong.

**Critical Issues:** 1 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 6/10 (pre-fix) → 9/10 (post-fix)
**Recommendation:** NEEDS REVISION → **READY TO IMPLEMENT** (after applied fixes)

---

## User Decisions & Clarifications

### Q1: Tier mapping for the 6 develop-task pipeline agents
- **User Decision:** Mirror develop-story.
- **Impact:** `develop-task-agent` & `qa-fix-task-agent` → **code**; `review-task-agent`,
  `qa-task-agent`, `finalise-task-agent` → **review**; `commit-task-agent` → **analysis**.
  Applied to the task's consumer table and Files Summary.

### Q2: Output format
- **User Decision:** Comprehensive report + apply fixes (on a feature branch).
- **Impact:** This report saved; task doc + plan edited to correct the inventory.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking
Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment,
Rollback Plan). Filename follows `task.8.per-role-model-config.md`. Frontmatter complete:
`github_issue: 159`, body cross-reference link present and correct. No placeholders/TBDs.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 1 (incorrect file path)

### Critical

- **Incomplete consumer inventory — 20 importers, not 14.** `grep -rl "agentModelConfig" src/`
  (excluding the definition module) returns **20** files. The task lists 14. Missing entirely:
  the **6 `develop-task` pipeline agents**:
  - `src/mastra/pipelines/develop-task/agents/develop-task-agent.ts` (writes source → **code**)
  - `src/mastra/pipelines/develop-task/agents/qa-fix-task-agent.ts` (writes source → **code**)
  - `src/mastra/pipelines/develop-task/agents/review-task-agent.ts` (→ **review**)
  - `src/mastra/pipelines/develop-task/agents/qa-task-agent.ts` (→ **review**)
  - `src/mastra/pipelines/develop-task/agents/finalise-task-agent.ts` (→ **review**)
  - `src/mastra/pipelines/develop-task/agents/commit-task-agent.ts` (→ **analysis**)

  **Why it blocks:** the task removes the `agentModelConfig` export (Breaking Changes §5,
  Success Criteria §9). With these 6 files still importing it, `tsc --noEmit` fails and the
  criterion "`agentModelConfig` is gone and no file imports it" cannot hold. This is the central
  finding of the review.

### Important

- **Wrong path for `loop-audit-agent` (hallucinated location).** Task lists
  `src/mastra/agents/develop-story/loop-audit-agent.ts` — that file does not exist. The real file
  is `src/mastra/pipeline/loops/loop-audit-agent.ts` (note `pipeline`, singular; it imports via
  `../../agents/model-config`). Consequence: the "13 develop-story agents" framing is wrong —
  there are **12** importers in `develop-story/`, plus `loop-audit` living under `pipeline/loops/`.

- **Model-id `google/gemini-2.5-pro` unverified at authoring.** Correctly flagged by the task's
  own API-verification gate. `google/gemini-3.5-flash` and `google/gemini-2.5-flash` are already
  in the live `model-config.ts`, so only the pro id is new. Keep the Phase-1 verification gate.

### Verified-correct claims

- `model-config.ts:22-25` single `agentModelConfig` chain — accurate.
- `structuredOutputModel = 'google/gemini-3.5-flash'`, single `MastraModelConfig` — accurate;
  confirmed the develop-task pipeline does **not** use it (only the develop-story QA agents do),
  so the out-of-scope call is correct.
- `ModelWithRetries[]` shape, `maxRetries: 4` per entry — accurate.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (driven by the inventory error)

- The plan's Phase-3 re-point table and the task's Files Summary both stop at 14 files. They must
  grow to 20: +6 develop-task agents, with the `loop-audit` row's path corrected.
- The "Verification grep after this phase" (`grep -rn "agentModelConfig" src/mastra` → zero hits)
  is the *right* gate and would have caught the gap. Keep it; it now also covers `pipelines/` and
  `pipeline/loops/`.
- Tier-resolution design, env-override semantics (primary-only, fallback retained), and the
  strip-types-safe spec plan are all complete and correct.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

- **"13 develop-story agents" repeated as a load-bearing count** (Overview, Motivation §3,
  deliverable #3, target-architecture table). The corrected breakdown of the 20 consumers:
  - 12 in `src/mastra/agents/develop-story/`
  - 1 `loop-audit-agent` in `src/mastra/pipeline/loops/`
  - 1 `weatherAgent` in `src/mastra/agents/`
  - 6 in `src/mastra/pipelines/develop-task/agents/`

  The deliverable to "correct the stale comment to 13 agents / 3 tiers" would itself bake in a
  wrong number — the new module-header comment must describe the real topology (20 consumers
  across `develop-story`, `develop-task`, `pipeline/loops`, and the reference agent).

- **Docs scope understated.** Phase 4 hedges ".env.example / AGENTS.md if present" — both exist
  (`.env.example`, `AGENTS.md` at repo root). Docs work is **3 files** (README + `.env.example`
  + `AGENTS.md`), not optionally-one.

- Testing strategy, success criteria, and rollback are internally consistent and measurable.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Pro-tier availability/cost risk is well-mitigated (flash fallback retained per tier; env revert
  with no redeploy). Model-id-typo risk covered by the verification gate. Rollback tiers
  (immediate env override → partial re-point revert → forward fix) are realistic and testable.
- One addition: the rollback/override now affects **both** source-writing pipelines
  (`develop-agent` + `develop-task-agent`, `qa-fix-agent` + `qa-fix-task-agent`). A single
  `MODEL_TIER_CODE` controls all four — note this so operators know the blast radius of the
  override is symmetric across both pipelines.

---

## Summary of Recommendations

### Must Fix (Critical) — 1

1. Add the 6 `develop-task` pipeline agents to the consumer inventory (Technical Background table,
   Files Summary, plan Phase-3 table) with the mirrored tier mapping (Q1). Without this the build
   breaks on `agentModelConfig` removal.

### Should Fix (Important) — 3

1. Correct the `loop-audit-agent` path to `src/mastra/pipeline/loops/loop-audit-agent.ts`.
2. Replace every "13 develop-story agents" with the accurate 20-consumer topology; rewrite the
   module-header-comment deliverable to describe it.
3. Make Phase-4 docs scope concrete: README + `.env.example` + `AGENTS.md` (both exist).

### Consider (Optional) — 2

1. Bump `estimated_effort_hours` 4 → 5 (20 consumers + tier decisions for a second pipeline; still
   mostly mechanical).
2. Note the symmetric `MODEL_TIER_CODE` blast radius across both source-writing pipelines in the
   rollback section.

---

## Implementation Readiness Assessment

**Score:** 9/10 (post-fix)

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (post-fix; was 5/10 — the inventory gap)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High (post-fix)

**Recommendation:** ✅ **READY TO IMPLEMENT** after the applied fixes. The design was always
sound; the blocker was purely an inventory/scope error now corrected.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-17
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.8.per-role-model-config/task.8.per-role-model-config.md
- **Sources Consulted:** `src/mastra/agents/model-config.ts`, `grep -rn agentModelConfig src/`,
  `src/mastra/pipelines/develop-task/agents/`, `src/mastra/pipeline/loops/`, repo-root
  `.env.example` + `AGENTS.md`.
</content>
</invoke>
