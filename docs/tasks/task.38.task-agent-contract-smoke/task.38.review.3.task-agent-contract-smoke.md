---
id: task.38.review.3
title: "Task Review Report 3: Live agent-contract smoke for the develop-task agents"
type: review
task-ref: task.38.task-agent-contract-smoke.md
reviewed: 2026-06-25
review_depth: standard
---

# Task Review Report: Task 38 — Live agent-contract smoke for the develop-task agents

> **Implementation Status**: ✅ All 1 recommendation implemented — 2026-06-25

**Reviewed:** 2026-06-25
**Review Depth:** Standard (codebase-verification focused)
**Task Status:** planned
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 38 has already been through two review cycles (review.1 lifted readiness 7→9; review.2 settled the task.40 cross-task scope). This third pass focused on **verifying the document's technical claims against the live codebase**. Nearly every claim is accurate to the line. One genuine technical inaccuracy — repeated across §2, §3, the Phase 1 plan step, and the implementation plan — slipped past both prior reviews: the instruction to seed the throwaway `workingDir` by reusing task.37's `seedColdOrigin` helper. That helper is the wrong shape (returns a bare-repo origin URL, not a working dir), is private/non-exported (so not actually reusable), and is heavier than needed (`repoRoot()` requires no git repo at all).

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (resolved)
**Optional Improvements:** 0 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 10/10 (post-fix)
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Question Point: Technical Accuracy

**Q1: The task repeatedly says to seed the throwaway `workingDir` by reusing task.37's `seedColdOrigin`. That helper returns a bare-repo `file://` origin URL (for cloning), not a `workingDir`; `repoRoot()` only needs a directory string and no git. How should this be corrected?**
- **User Decision**: Plain temp dir (`mkdtempSync`) set as `workingDir`, torn down after the run.
- **Impact**: Removes the wrong-shaped/non-reusable helper reference everywhere; the smoke now stands up a bare temp dir with no git seeding and no coupling to task.37's harness.

---

## Codebase Verification (claims checked against live source)

| Claim in task | Source verified | Result |
|---|---|---|
| Six role agents under `agents/develop-task/`, each re-exporting its output schema | all six `*-agent.ts` files | ✅ exact — `reviewOutputSchema`, `developOutputSchema`, `qaAgentOutputSchema`, `qaFixOutputSchema`, `finaliseOutputSchema`, `commitOutputSchema` all re-exported from `../shared/*-output` |
| `repoRoot()` throws without `workingDir` | `pipeline/tools/repo-root.ts:22-30` | ✅ exact — message *"workingDir not set on requestContext — Phase -1 provisioning has not run"* |
| `generateStructured` / `jsonStructuredOutput` / `extractJsonObject` exist on the production path | `pipeline/agents/require-agent-object.ts:156/139/89` | ✅ all three exported |
| Code-tier agents need `maxSteps: 50` (+ `attempts: 2`) | `pipeline/loops/develop-loop-body-step.ts:340-356` | ✅ exact — `maxSteps: 50`, `{ attempts: 2 }`, with the documented step-budget rationale inline |
| Model tiers `code`/`review`/`analysis` + `MODEL_TIER_*` overrides | `agents/model-config.ts:31-51` | ✅ exact |
| `qaCodeReviewAgent` not yet present (task.40 pending) | `grep` over `src/` | ✅ confirmed absent — task's "if this lands before task.40" framing is correct |
| GitHub issue #249 linkage | `gh issue view 249` | ✅ OPEN, title matches |

**Anti-hallucination result:** no invented libraries, paths, or APIs. The only inaccuracy was a *mis-identified* real helper (`seedColdOrigin`), not a fabricated one.

---

## The Important Finding (resolved)

**`seedColdOrigin` is the wrong seed helper, and isn't reusable.**

- **Wrong shape.** `seedColdOrigin()` (`pipelines/develop-task/develop-task-resume.harness.ts:66`) returns a `file://` **origin URL** — a *bare git repo* meant to be cloned in the cold-resume harness. The smoke needs a `workingDir` (a real directory path) set on `requestContext`. The right-shaped sibling would be `seedWorkingTree()` (line 87), which returns an actual working-tree path.
- **Not reusable.** Both helpers are private, non-`export`ed `function`s, duplicated across `develop-task-resume.harness.ts` and `develop-story/resume-represent.harness.ts`. "Reuse rather than duplicate" was not actually achievable without first exporting one (coupling task 38 to task.37's harness).
- **Heavier than needed.** `repoRoot()` only returns whatever string is set as `workingDir` — it never touches git. So the smoke needs *any* temp directory, not a seeded git repo. A plain `mkdtempSync(join(tmpdir(), 'agent-smoke-'))` is correct and minimal.

**Fix applied (per user decision):** all references in §2, §3, §6 Phase 1, and the plan now specify a plain `mkdtempSync` throwaway dir set as `workingDir` and torn down in a `finally`; the plan gains a concrete code snippet; an explicit note warns *against* reaching for `seedColdOrigin`/`seedWorkingTree` and explains why. `repo-root.ts` line citation tightened to `:22-30`.

---

## Implementation Readiness Assessment

**Score:** 10/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Technical Accuracy: 10/10 (post-fix; the seed-helper mismatch was the only gap)
- Implementation Clarity: 10/10
- Consistency: 10/10
- Risk Management: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 with no critical issues. The single important inaccuracy has been corrected in both the task and plan documents.

---

## Next Steps

1. Implement Phase 1–3 as written; seed `workingDir` with `mkdtempSync` (snippet in the plan).
2. Mirror each agent's real `generate` options — especially `maxSteps: 50` + `attempts: 2` for the code-tier `develop`/`qaFix` agents (verified against `develop-loop-body-step.ts`).
3. When task.40 lands `qaCodeReviewAgent`, add it as the 7th CORE check (task.40 Phase 4 owns that edit).

---

## Review Metadata

- **Reviewer:** Claude (review-task, standard depth)
- **Review Date:** 2026-06-25
- **Task File:** docs/tasks/task.38.task-agent-contract-smoke/task.38.task-agent-contract-smoke.md
- **Source Files Consulted:** `agents/develop-task/*-agent.ts`, `agents/shared/*-output.ts`, `pipeline/tools/repo-root.ts`, `pipeline/agents/require-agent-object.ts`, `pipeline/loops/develop-loop-body-step.ts`, `agents/model-config.ts`, `pipelines/develop-task/develop-task-resume.harness.ts`
- **Prior Reviews:** task.38.review.1 (7→9), task.38.review.2 (task.40 scope)
