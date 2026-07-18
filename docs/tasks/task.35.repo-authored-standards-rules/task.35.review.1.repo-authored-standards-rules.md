---
id: task.35.review.1
title: "Review Report: Non-lintable standards rules (deferred design stub)"
type: review
task-ref: task.35.repo-authored-standards-rules.md
reviewed: 2026-07-14
review_depth: standard
---

# Task Review Report: Task 35 — Non-lintable Standards Rules

**Reviewed:** 2026-07-14
**Review Depth:** Standard
**Task Status:** `deferred` (2026-06-24)
**Overall Assessment:** GOOD — for what it is (a deliberately deferred design stub)

> **Implementation Status**: ✅ All 1 actionable recommendation implemented — 2026-07-14 (Technical Background line anchors re-verified and corrected).

---

## Executive Summary

Task 35 is a **deliberately deferred** design sketch for a non-lintable rule-definition
seam, gated on a concrete trigger. It is correctly scoped, cleanly reasoned, and well
cross-linked to task.34 and ADR 0004. The absent implementation sections (Testing Strategy,
Rollback Plan, Progress Tracking, Files Summary) are **intentionally omitted** and marked
"flesh out when triggered" — flagging them as blocking would misread the task's status.

The only actionable finding was **drift in the "verified" Technical Background line anchors**
(expected for this repo per its docs-decay pattern; all symbols still correct, only line
numbers moved since 2026-06-24). Those anchors have been re-verified and corrected.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (tracker linkage — recommended *not* actioned; see below)
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** Deferred — N/A for implementation; **8/10 as a deferred stub**
**Recommendation:** REMAIN DEFERRED (task is healthy; do not build speculatively)

---

## User Decisions & Clarifications

**Q1 — Output format:** Comprehensive report (this file).

**Q2 — Drifted Technical Background line anchors:** Fix the two anchors now.
- **Impact:** `resolveRunSkills` anchor and the read-constraint range corrected in both the
  task and plan files; date stamps refreshed to 2026-07-14 with a "re-verify at build time"
  note. No tracker issue created (deferred/speculative work).

---

## 1. Template Structure Compliance

**Status:** PASS (in context)

The task omits several template sections (Testing Strategy, Rollback Plan, Progress Tracking,
Files Summary, detailed phase checklists). For a normal implementation-ready task these would
be Critical. **Here they are correct**: the task is `status: deferred`, states "Implementation
Plan (sketch — flesh out when triggered)", and gates all build work behind explicit trigger
conditions. The present sections (Overview, Motivation, Technical Background, Scope,
Breaking Changes, sketch Implementation Plan, Success Criteria, Risk Assessment, References)
are the right set for a deferred design record.

### Observational (not actionable)
- No `type:` / `description:` / `estimated_effort_hours:` in frontmatter. This **matches the
  repo's actual convention** — sibling accepted task.34 omits all three, and `id: task.35` is
  the identifier. The generic OKF "`type: task` missing = Critical" rule is a **false positive**
  against this codebase and was not applied.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND → FIXED
**Hallucinations Detected:** 0 (all cited symbols exist and are correctly named)

The Technical Background was labelled "verified" but two of five `file:line` anchors had
drifted since 2026-06-24. Verified against the working tree on 2026-07-14:

| Claim (before) | Actual (2026-07-14) | Verdict |
|---|---|---|
| `resolveRunSkills` — `skill-tools.ts:39` | `skill-tools.ts:53` | ⚠️ line drift → fixed |
| `listSkills` — `skill-ops.ts:57` | `skill-ops.ts:57` | ✅ correct |
| `readSkillFile` — `skill-ops.ts:93` | `skill-ops.ts:93` | ✅ correct |
| repo-wins dedupe — `skill-ops.ts:62` | `skill-ops.ts:62` (`if (!byName.has(skill.name))`) | ✅ correct |
| read constraint — `skill-adapter.ts:51-64` | prefixes `:18-20`, guard `:83-91` (`:51-64` is now `adaptWorkspaceSkills`) | ⚠️ range drift → fixed |

**Fix applied:** anchors corrected in `task.35.*.md` (Technical Background + References) and
`task.35.plan.*.md` (step 2 inline + References), with date stamps updated to 2026-07-14 and a
"re-verify at build time" caveat. Severity of the original drift was **LOW** — the task will
not be built until re-triggered and the discovery surface is stable at the symbol level.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (for a sketch)

The three-step sketch (schema+evaluator → loader via existing discovery → author real rule +
tests) is intentionally high-level and correctly refuses a general engine. Guardrails in the
plan ("if expressible in ESLint/Biome/tsc/dependency-cruiser → stop") are exactly the right
constraint. No detail is missing that should exist prior to the trigger firing.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Success Criteria, and the plan all agree on the narrow non-lintable-only
scope and the single-source-of-truth principle (ADR 0004). The "if the rule can be expressed
as a lint rule, add it to the repo's lint config" message is repeated consistently across
task and plan. No internal contradictions found.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

The task correctly identifies its dominant risk — **building speculatively** — and mitigates
it via the `deferred` status plus explicit trigger conditions. No rollback plan is needed for
a task that ships no code. Appropriate for the task's nature.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. **Tracker linkage:** no `github_issue:` in frontmatter (sibling task.34 has one). Per the
   review rubric this is Important, **but recommended NOT actioned** — creating a tracker issue
   for speculative deferred work is noise. Create it if/when the task is re-triggered.

### Consider (Optional) — 2
1. ✅ **Line-anchor drift** in Technical Background — **DONE** (fixed 2026-07-14).
2. **`estimated_effort_hours:`** absent — leave unset until triggered (cannot estimate a stub
   meaningfully).

---

## Implementation Readiness Assessment

**As a deferred design stub: 8/10.** Healthy, well-reasoned, correctly gated.
**As an implementation-ready task: N/A** — by design it is not, and should not be, ready to
build until a concrete non-lintable rule triggers it.

**Recommendation:** ✅ **REMAIN DEFERRED.** No further action required. Re-review (and
re-verify the Technical Background anchors again) at the point a trigger condition fires.

---

## Next Steps

- Keep `status: deferred`. Do not build speculatively.
- On trigger: re-verify the discovery-API anchors (they drift), flesh out Testing Strategy /
  Progress Tracking / Files Summary, create the tracker issue, and set `estimated_effort_hours`.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-14
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.35.repo-authored-standards-rules/task.35.repo-authored-standards-rules.md`
- **Sources consulted:** `src/mastra/pipeline/tools/{skill-tools,skill-ops,skill-adapter}.ts`; sibling `task.34`; frontmatter convention scan across `docs/tasks/`
