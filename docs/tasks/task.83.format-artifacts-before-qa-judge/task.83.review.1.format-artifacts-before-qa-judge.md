# Task Review Report: Task 83 — Format generated doc artifacts before the QA judge

**Reviewed:** 2026-07-07
**Review Depth:** Standard
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 83 is a tightly-scoped bugfix that reorders an existing formatter pass (`formatGeneratedArtifacts`, task.51 seam) to run **before** the QA-loop LLM judge, plus a classification refinement so a format-only CONCERNS on a pipeline-generated artifact is not terminal. Every technical claim — file paths, exported symbols, call-site line numbers, the finalise-step precedent — was verified against the live codebase and is accurate. The task carries an accompanying implementation plan and a deterministic-harness testing strategy.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (no linked tracker issue — opt-in, non-blocking in pipeline)
**Optional Improvements:** 1 💡 (judge line-number reference drift)

**User Clarifications:** 0 (autonomous pipeline run — no blocking ambiguities)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

Autonomous develop-task pipeline run — no clarifying questions were required. The task document is self-consistent and fully grounded; no ambiguity rose to the level of a blocking question.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Overview, Motivation (Current problems + Benefits), Technical Background (artifact lifecycle table + root cause + target + decision-flow mermaid), Scope (In/Out), Breaking Changes (None — justified), Implementation Plan (4 phases with risk levels + checkboxes), Files Summary, Testing Strategy, Success Criteria, Risk Assessment (3 risks w/ probability·impact·mitigation), Rollback Plan (immediate/partial/forward-fix + triggers), Progress Tracking, Notes.

**OKF frontmatter:** `type: task` ✓, `description` ✓, `tags` is a YAML list ✓, `created`/`updated` present ✓. Filename follows `task.83.{descriptive-name}.md` DOT convention ✓.

No unfilled placeholders / TBD markers.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Verified against the codebase (2026-07-07):

| Claim | Verification |
|---|---|
| `formatGeneratedArtifacts`, `isGeneratedArtifact`, `detectFormatter` in `workspace/format-artifacts.ts` | ✅ exported at lines 158, 40, 107 |
| qa-loop `formatGeneratedArtifacts` call at ~1487 (after judge) | ✅ exact (line 1487) |
| Task-26 pre-judge deterministic gate block at ~643 | ✅ exact ("pre-judge programmatic gates" @643) |
| `concerns-unfixable` classification | ✅ @1450-1453 (`gate.gate === 'CONCERNS' ? 'concerns-unfixable' : 'halt'`) |
| finalise-step task.81 precedent at ~241 | ✅ exact — same append-then-format race documented @232-241 |
| create-pr-step:172 / commit-step:199 call sites | ✅ exact |
| Harness is `.harness.ts` not `.spec.ts` (strip-types can't load `@mastra/core/workflows`) | ✅ confirmed in harness header @2-10 |

#### Optional
- **Judge line-number drift**: the doc references the LLM judge at "~1113"; the actual mapper+LLM-judge block is the "Step 3" region beginning ~944. The reference is hedged with "~" and the structural description (pre-judge gates run BEFORE mapper+judge) is correct, so this is cosmetic. No edit required — line numbers are advisory and will be re-anchored at implementation time.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Four phases, each with an explicit risk level, concrete file targets, and checkboxed changes:
- Phase 1 (Low) — reproduce deterministically in `qa-loop-body-step.harness.ts`, lock the regression.
- Phase 2 (Medium) — hoist a `formatGeneratedArtifacts` call before the pre-judge gate block; keep the ~1487 pre-commit call (correctly identified as functionally distinct, not a duplicate to remove).
- Phase 3 (Medium) — make a residual generated-artifact format CONCERNS non-terminal, scoped to `isGeneratedArtifact`; update the harness assertion to expect acceptance.
- Phase 4 (Low) — docs + live dogfood verification under DeepSeek and Google.

The plan file supplies exact before/after code idioms mirroring the finalise/commit/create-pr guard shape. A developer can execute without guesswork.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary matches the files named in the phases.
- Testing Strategy aligns with Phase 1/3 (deterministic harness via `npm run harness`; live e2e as manual real-token proof; regression guard for the no-op/clean-tree path).
- Success Criteria are measurable and map to the stated benefits (pre-judge ordering; no `concerns-unfixable` at cycle 1; live acceptance ≥5/6 from 0/5; zero added token cost; tsc/lint/test green; registry reconciliation).
- Decision-flow mermaid encodes the current-vs-target branching correctly.
- Scope explicitly walls off out-of-scope surfaces (Format Gate consumer-source exclusion, `.prettierignore` Mode A, model routing, task.80/81 re-litigation).

Task size is appropriate for one document (single-file core change + co-located harness); no split warranted.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Three risks identified with probability·impact and concrete mitigations: (1) reordering perturbs the QA critical path → place the pass immediately before the pre-judge block, assert via harness; (2) classification over-broadens auto-fixable → scope leniency strictly to `isGeneratedArtifact`, keep consumer-source terminal; (3) formatter unavailable early on the eslint-prettier fixture → best-effort no-op semantics. Rollback is isolated (single-file revert; seam + other call sites untouched) with immediate/partial/forward-fix tiers and clear triggers.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. **No linked tracker issue** — frontmatter has no `github_issue`. Tracker sync is opt-in and never performed unprompted in a pipeline run; left unlinked by design. Run `/sync-github-task` later if issue tracking is desired. Non-blocking.

### Consider (Optional) — 1
1. Re-anchor the "~1113" judge line reference during implementation (cosmetic).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues, all technical claims verified against source.

**Justification:** The task reuses a proven seam, mirrors a directly-analogous landed fix (task.81 finalise), and ships a deterministic reproduce→fix harness assertion. The only open item (tracker linkage) is intentional pipeline behaviour and non-blocking.

---

## Next Steps

Task is ready for implementation. The develop-task pipeline will proceed to Step 3 (`/develop`), driving Phases 1–4 with the co-located harness as the deterministic gate.

---

## Review Metadata

- **Reviewer:** develop-task pipeline (review-task, autonomous)
- **Review Date:** 2026-07-07
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.83.format-artifacts-before-qa-judge/task.83.format-artifacts-before-qa-judge.md
- **Architecture Docs Consulted:** codebase verification (qa-loop-body-step.ts, format-artifacts.ts, finalise/commit/create-pr steps, harness header)
- **Review Duration:** ~standard
