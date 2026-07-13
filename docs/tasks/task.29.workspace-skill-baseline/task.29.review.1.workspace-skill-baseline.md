---
id: task.29.review.1
title: "Review Report: Curated syntact baseline skills layered under target-repo skills"
type: review
task-ref: task.29.workspace-skill-baseline.md
reviewed: 2026-06-21
review-depth: standard
---

# Task Review Report: Task 29 — Curated Syntact Baseline Skills

> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-06-21

**Reviewed:** 2026-06-21
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD → READY TO IMPLEMENT (after applied fixes)

---

## Executive Summary

Task 29 is a well-structured, technically accurate follow-on to Task 28. Its central claims — the shape
of the Task 28 skill seam and the `@mastra/core@1.43` `Workspace`/`LocalFilesystem` API it builds on —
were verified against the live codebase and the installed type declarations and **all check out**. The
review surfaced one genuine design gap (the shared adapter hard-codes `source: 'repo'`), one understated
risk (build/bundle path resolution), and a missing tracker link. All were resolved during the review.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all fixed)
**Optional Improvements:** 1 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report (this file).

### Q2 — Build packaging risk
- **Decision:** Spike build first.
- **Impact:** Added **Phase 0 — Build/packaging spike** ahead of Phase 1; risk #1 reworded from
  "contingent" to "near-certain until proven"; Phase 2/5 + plan now consume the Phase 0-locked path strategy.

### Q3 — Tracker linkage
- **Decision:** Sync to GitHub.
- **Impact:** Created and linked issue **#235**, added to the Syntact Project board; `github_issue: 235`
  written to frontmatter; body cross-reference added to References.

### Q4 — Baseline content
- **Decision:** Pin one concrete skill.
- **Impact:** Phase 1 + Files Summary now name **`repo-conventions`** as the starter baseline skill;
  a second skill is explicitly a follow-up, not a requirement.

---

## 1. Template Structure Compliance — PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan,
Progress Tracking, References). Frontmatter follows the repo's house style (matching sibling task.28),
not the literal inline-`**Status**` template — this is correct and consistent.

- **Important (fixed):** No `github_issue` in frontmatter while the convention (task.28) carries one →
  created + linked #235.

---

## 2. Technical Accuracy — ACCURATE (verified against live code)

**Hallucinations Detected: 0.** Every load-bearing technical claim was checked:

- ✅ **Task 28 seam.** `skill-ops.ts` is genuinely `@mastra/core`-free with ordered-provider, first-wins
  dedupe (`listSkills`), first-hit `getSkill`, and ownership-based `readSkillFile` — exactly as the task
  states. `resolveRunSkills` (`skill-tools.ts:83`) returns a single-element `[adaptWorkspaceSkills(skills)]`.
- ✅ **Mastra API.** `new Workspace({ filesystem: new LocalFilesystem({ basePath }), skills: ['.'] })` +
  `init()` + `ws.skills` (`WorkspaceSkills` with `list/get/has/getReference/getScript`) all match the
  installed `@mastra/core@1.43` type declarations **and** the repo's own `workspace.ts:52` construction.
  The `skills: ['.']` container pattern correctly mirrors the repo's `skills: ['.agents/skills']`.
- ✅ **ESM / `import.meta.url`.** `package.json` has `"type": "module"` — the plan's precondition holds.
- ✅ **Path offset.** `new URL('../../skills', import.meta.url)` from `pipeline/tools/skill-baseline.ts`
  resolves to `src/mastra/skills/` under the source layout (correct for `mastra dev`).

- **Important (fixed):** **Adapter source label.** `adaptWorkspaceSkills` (`skill-tools.ts:42`) is private
  and hard-codes `source: 'repo'`. The plan's Phase 2 reused it verbatim for the baseline, which would
  mislabel baseline skills as `'repo'` — contradicting the task's own `'baseline'` design (the
  `SkillSummary.source` doc and `skillSummarySchema` both anticipate `'baseline'`). Fixed: Phase 2/3 +
  plan now export and parameterize `adaptWorkspaceSkills(skills, source)`, a `source: 'baseline'`
  functional success criterion was added, and a label assertion was added to the spec plan.

---

## 3. Implementation Plan Completeness — COMPLETE (strengthened)

Phases are concrete, file-scoped, and risk-rated, with a co-located detailed plan file. Improvements
applied: added Phase 0 (build spike), pinned the Phase 1 skill, and made Phase 2's adapter change explicit.

- **Important (fixed):** Build/bundle resolution was under-specified ("if build doesn't copy non-TS
  dirs…"). The `.mastra/output/` inspection shows flattened `.mjs` bundles with no source data tree, so
  an `import.meta.url`-relative dir will not resolve in a built run — closer to certain than contingent.
  Fixed by the Phase 0 spike that locks the strategy before the provider is written.

---

## 4. Consistency & Completeness — CONSISTENT

Overview, Scope, Files Summary, Testing Strategy, and Success Criteria align. Testing covers unit
(precedence/fallback), runtime harness (both sandbox providers, collision + fallback), and a build/
packaging check. Scope is appropriately small (one starter skill); not oversized. No Mermaid diagram is
needed — the prose conveys the two-provider precedence clearly.

- **Optional 💡:** Consider a one-line note in the dogfood doc clarifying that `source: 'baseline'` vs
  `'repo'` is how an operator can tell, in `workspace-skill list` output, which layer a skill came from.

---

## 5. Risk & Rollback Assessment — ADEQUATE (improved)

Risks are well-identified with probability/impact/rollback. The packaging risk was elevated from
contingent to near-certain pending Phase 0. Rollback is realistic: the one-line `resolveRunSkills →
[repoProvider]` revert returns to Task 28 behaviour, plus an env-flag/empty-dir partial rollback. Good.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 — ✅ all applied
1. Parameterize `adaptWorkspaceSkills(skills, source)`; label baseline `'baseline'` — _Q4/accuracy._
2. Add a Phase 0 build/packaging spike; treat bundle path resolution as near-certain risk — _Q2._
3. Create + link GitHub issue #235 — _Q3._

### Consider (Optional) — 1
1. Dogfood-doc note on the `source` label as the operator-visible provenance signal.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 9/10
- Technical Accuracy: 9/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; all important issues resolved in this
review. Begin with Phase 0 (build spike) to lock the path-resolution strategy before writing the provider.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-21
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.29.workspace-skill-baseline/task.29.workspace-skill-baseline.md
- **Sources Consulted:** `skill-ops.ts`, `skill-tools.ts`, `workspace.ts`, `@mastra/core@1.43`
  workspace type declarations, `.mastra/output/`, `adr.0002.skill-to-workflow-porting-map.md`,
  `task.28` frontmatter, `project.yml`
