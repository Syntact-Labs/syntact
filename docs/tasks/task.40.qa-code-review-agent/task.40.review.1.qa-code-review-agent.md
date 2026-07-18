# Task Review Report: Task 40 — Diff-level code-review agent in the Mastra QA loop (pipeline parity)

**Reviewed:** 2026-06-25
**Review Depth:** Standard (with 2-agent parallel pre-pass: codebase verification + architecture alignment)
**Task Status:** planned → (promoted, see Step 9)
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task.40 adds a `qaCodeReviewAgent` (analysis-tier module singleton) to the autonomous Mastra QA loop — advisory by default, opt-in deterministic blocking — bringing the pipeline to parity with the `/qa-task` + `/qa-story` skills' diff-review lens. The document is template-complete, technically precise, and backed by a detailed co-located plan file with concrete code. A two-agent parallel pre-pass verified **all 16 referenced integration seams against the live codebase with zero hallucinations**, and confirmed architectural alignment with ADR 0001 (pure reasoning node) and ADR 0003 (LLM-judge path).

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 questions asked (clean pass — no ambiguities or conflicts found; pipeline-autonomous mode)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Pre-pass Findings (consumed by review)

### Codebase verification (anti-hallucination) — `implementation_status: not-started`

Every file/symbol the task references was confirmed to exist and match its description:

| Referenced seam | Status |
|---|---|
| `pipeline/loops/qa-loop-body-step.ts` (static→test→lint gates, `skipJudge`, `!skipJudge` block, lint-scope diff capture) | ✅ EXISTS, accurate |
| `agents/shared/traceability-mapper-agent.ts` (singleton template) | ✅ EXISTS, accurate |
| `agents/shared/analysis-outputs.ts` (schema home) | ✅ EXISTS, accurate |
| `agents/model-config.ts` → `reviewModelConfig` | ✅ EXISTS (L223) |
| `pipeline/state/work-item-dod.ts` (`deterministicConstraints`, `failOnLint`, `resolveLintPolicy`, `buildGateFromLintVerdict`, `WorkItemDoDSchema`) | ✅ EXISTS, accurate |
| `pipeline/steps/lite-mode-check.ts` → `shouldRunTraceabilityMapper` | ✅ EXISTS (template) |
| `pipeline/state/work-item-extension.ts` → `mapperContext` | ✅ EXISTS (template) |
| `pipeline/loops/qa-loop-check.ts` → `isQaGateExit` | ✅ EXISTS, routes on non-empty `top_issues` |
| `agents/shared/qa-gate-output.ts` (`top_issues` shape, `decideGate`) | ✅ EXISTS, shape matches |
| `pipeline/tracker/tracker-stage-wiring.ts` (`wireQaCycleComment`/`wireQaFixComment`) | ✅ EXISTS (template) |
| `pipeline/agents/require-agent-object.ts` (`generateStructured`+`jsonStructuredOutput`) | ✅ EXISTS, signature matches |
| `pipeline/gates/lint-scope.ts` (`changedLintFiles`, `DEFAULT_CHANGED_FILE_CAP`) | ✅ EXISTS |
| full-spine harness — current mock count | ✅ 5 mocks today; task correctly requires a 6th |
| `agent-skills/.../qa-code-review-prompt.md` (separate repo, not vendored) | ✅ Correctly absent locally |
| `docs/tasks/task.38.task-agent-contract-smoke/` | ✅ EXISTS |

**Inaccuracies: none.**

### Architecture alignment — `aligned`

- Pure-reasoning-node design (no tools, gated deterministically) respects **ADR 0001 Invariant 2**.
- Code-review-as-LLM-judge-extension in the `!skipJudge` path aligns with **ADR 0003**'s REPLACE disposition for non-deterministic judgment; deterministic static/test/lint gates remain byte-unchanged.
- Advisory-by-default + opt-in blocking preserves default-behaviour byte-equivalence (no breaking changes).
- The one medium-severity observation (zero-token harness guarantee is conditional on Phase 4 delivering the 6th mock) is **already documented by the task itself** as a mandatory co-change (§5, Phase 4) — not a defect.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Overview, Motivation (Current Problems / Benefits), Technical Background (Current vs Target Architecture), Scope (In/Out), Breaking Changes, Implementation Plan (5 phases with risk levels), Files Summary (New/Modified/Reuse), Testing Strategy, Success Criteria (structured table), Risk Assessment, Rollback Plan. Filename follows `task.40.qa-code-review-agent.md` (DOTS + hyphens). Frontmatter complete: `status`, `priority: High`, `estimated_effort_hours: 16`, `risk_level: medium`, `github_issue: 252`. No unfilled placeholders.

---

## 2. Technical Accuracy

**Status:** ACCURATE · **Hallucinations Detected:** 0

See pre-pass table above. Every technology, path, symbol, and API pattern is traceable to the live codebase. The plan file's code snippets use real imports (`@mastra/core/agent`, `reviewModelConfig`) and real seams.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Five phases with explicit risk levels, concrete file lists, and a co-located plan file (`task.40.plan.qa-code-review-agent.md`) giving exact code for the schema, agent, resolver, predicate, loop wiring, and harness mock. Dependencies are sequenced correctly (state-schema field added "first, or the `state.*` reads won't typecheck" — §Phase 3). Phase 4 makes the 6th harness mock an explicit checklist item.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Files Summary matches the phases. Testing Strategy covers unit (`.spec.ts` for schema/resolver/predicate/mapping), integration (full-spine harness, mocked), and live contract (task.38). Success Criteria are measurable and map to the stated benefits. Scope is appropriately bounded (one agent + gated wiring); not oversized.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risks are well-identified and graded (HIGH: missed harness mock → live call, mitigated by Phase-4 checklist + call-count spy; MEDIUM: false-positive churn, mitigated by opt-in + bug/high-confidence-only blocking; cost, mitigated by gating/scoping/caching). Rollback plan is concrete and credible (additive change; remove call site + agent; advisory-by-default means a misbehaving reviewer never blocks). Triggers for rollback vs forward-fix are stated.

---

## Optional Improvements (non-blocking) — 2 💡

1. **Cross-repo pointer wording.** The plan's header comment correctly names the agent-skills repo rather than a bare relative path. Keep that exact wording in the real `qa-code-review-agent.ts` so it never reads as a local file (already specified — just a reminder for implementation).
2. **`serializeCodeReview` helper.** Phase 3 references `serializeCodeReview(out)` for the one-line-per-finding summary but it is not named in the Files Summary as a new symbol. Minor — it's an obvious small local helper alongside `mapCodeReviewToTopIssues`; implementation should add it co-located (no doc change required).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10 (plan file is exceptionally concrete; minor un-named helper)
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical/important issues, all integration seams verified present.

**Justification:** The task mirrors a proven, already-shipped pattern (the skills' lens) onto verified existing pipeline seams; novelty is low and the plan file gives near-drop-in code. The only follow-ups are two trivial implementation reminders.

---

## Next Steps

Task is ready for implementation. Developer/pipeline should:
1. Follow the 5-phase plan in `task.40.plan.qa-code-review-agent.md`.
2. Treat the 6th full-spine harness mock (Phase 4) as mandatory — the call-count spy will fail loudly if missed.
3. Run `npm run typecheck`, `biome`, `npm test`, `npm run harness` before completion.

---

## Review Metadata

- **Reviewer:** review-task (develop-task pipeline, Step 2/8)
- **Review Date:** 2026-06-25
- **Review Depth:** Standard + 2-agent parallel pre-pass
- **Task File:** docs/tasks/task.40.qa-code-review-agent/task.40.qa-code-review-agent.md
- **Architecture Docs Consulted:** docs/architecture/concepts/coding-standards.md, ADR 0001, ADR 0003
- **Pre-pass agents:** codebase verification (16 seams, 0 hallucinations) + architecture alignment (aligned)
