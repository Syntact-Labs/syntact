---
id: task.5.review.1
title: "Review Report: Skill bundle fix — remove stale Q3 high-risk-gate text"
type: review
task-ref: task.5.skill-step3-q3-staleness.md
review-number: 1
reviewed: 2026-06-15
review-depth: standard
---

# Task Review Report: Task 5 — Skill bundle fix: remove stale Q3 high-risk-gate text

> **Implementation Status**: ✅ All 2 Important recommendations implemented — 2026-06-15. (Optional
> item #1, re-verifying issue #156, deferred — transient API outage.)

**Reviewed:** 2026-06-15
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** GOOD

---

## Executive Summary

This is a tightly-scoped, well-written documentation/skill-text task whose every technical claim was
verified exact against the live files (stale text at lines 78/84, step-0 contract at 533/573,
AUTO-GENERATED banner, cross-repo source absence). The accompanying plan supplies precise before/after
replacement text. Two minor issues remain — neither blocks the actual fix: the task never references
where the skills source repo lives or how to re-vendor, and one MIGRATION/TRACKING criterion ("bump
Next Available Task Number to 6") is stale (the counter is now 14).

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (apply the two recommended doc fixes first)

---

## User Decisions & Clarifications

### Q1 (Technical / Implementation): Skills source repo location & re-vendor procedure undefined
- **User Decision:** **Link existing doc.**
- **Impact:** Phase 1/2 of the plan should reference `docs/development/agent-tooling.md` (the canonical
  `.agents/` neutral-layer / AUTO-GENERATED vendoring doc) rather than restating steps. Note: that doc
  explains the *source-first / never-hand-edit-generated* model but does **not** currently record the
  literal skills-repo clone path or the `npm run bundle` → re-vendor command sequence — so the link
  closes most of the gap; the residual specifics belong in that doc (single source of truth), not
  duplicated into this task.

### Q2 (Completeness / Tracking): Registry "bump to 6" is stale
- **User Decision:** **Mark already-satisfied.**
- **Impact:** Update the MIGRATION/TRACKING success criteria and Files Summary tracking rows to note
  the registry row + remediation-plan tracker were completed at doc-creation (2026-06-13); remove the
  now-incorrect "bump to 6" figure (registry is at 14; following it literally would corrupt the
  registry).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback
  Plan, Progress Tracking).
- Frontmatter complete: `id`, `title`, `type`, `category`, `priority`, `status`, `created`, `updated`,
  `assignee`, `estimated_effort_hours: 2`, `risk_level: low`, `github_issue: 156`, `source-plan`.
- Filename follows `task.{n}.{descriptive-name}.md` convention (dots as separators, hyphens within
  name). Co-located plan file present and correctly cross-linked.
- No unfilled placeholders / TBD markers.

### Tracker linkage
- `github_issue: 156` present in frontmatter; body cross-reference `[#156](...)` present and consistent.
- ⚠️ Live existence check of issue #156 returned an HTTP 504 (transient GitHub API outage), so
  existence is **unconfirmed** — but frontmatter, body link, and the remediation plan all agree on
  #156 (open ⭕). Treated as Optional (verify when the API is reachable).

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim was cross-checked against the live repository:

| Claim in task | Verification | Result |
|---|---|---|
| Stale `Q3` / "Pause at that gate" text at step-3 line **78** (develop-story variant) and **84** (develop-task variant) | `grep -n` on both vendored copies | ✅ Exact — 4 occurrences (lines 78 & 84 in each of the two copies) |
| Step-0 contract at `:533` ("qa-planning skip is silent") and `:573` ("No Q3") | `grep -n` on step-0 | ✅ Exact line numbers |
| AUTO-GENERATED banner present, source = `shared/resources/develop-pipeline-step-3-develop-loop.md` | `head` of both copies | ✅ Confirmed |
| `shared/resources/` is **not** in this repo (cross-repo premise) | `ls` | ✅ Confirmed absent → cross-repo claim valid |
| "No Q3 in current Upfront Setup set (only Q1.x and Q2)" | step-0 count-check table | ✅ Confirmed |
| Mastra port already matches step-0 (out of scope) | corroborated by remediation-plan F7 + silent-skip semantics in `src/mastra/pipeline/gates/` | ✅ Plausible & sourced; out of scope anyway |

The plan's exact before/after replacement text is well-formed and correctly handles the slight
asymmetry between the two variants (line 78 carries an extra "Note:" clause that line 84 lacks).

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (minor)

**Strengths:** Three clearly-phased steps (edit source → bundle & re-vendor → verify), each with risk
level, explicit files, checkboxes, and dependencies. The plan file pins literal before/after markdown,
removing guesswork from the core edit.

#### Important
- **Skills source repo location & re-vendor procedure not referenced.** Phase 1 says "edit
  `shared/resources/...` in the skills repo"; Phase 2 says "run `npm run bundle` in the skills repo"
  and "re-vendor following the repo's existing vendoring procedure" — but the skills-repo location
  (clone path / remote) and the re-vendor steps are defined nowhere in the task or plan.
  - **Recommendation (per Q1):** Reference `docs/development/agent-tooling.md` in Phase 1/2.
    Acknowledge in-task that the literal clone path + `npm run bundle` → re-vendor sequence should
    live in that doc (and be added there if missing) rather than restated per-task.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (one tracking item)

Internal consistency is strong: Overview, Scope, Implementation Plan, Files Summary, and Success
Criteria all tell the same story. Testing Strategy correctly states there is no executable path and
relies on grep/diff verification + a confirmatory `npm test`.

#### Important
- **Stale registry tracking criterion.** Files Summary item 4, the MIGRATION/TRACKING success
  criteria, and the plan's "Post-implementation tracking" all say *"add task.5 row; bump Next
  Available Task Number to **6**."* The row already exists (registry table row 5) and the counter is
  now **14** (tasks 1–13 created since). Taking "bump to 6" literally would **corrupt** the registry.
  - **Recommendation (per Q2):** Mark these items already-satisfied (completed 2026-06-13 at
    doc-creation); delete the "to 6" figure.

#### Optional
- Issue #156 existence unverified due to a transient API 504 — re-check when GitHub is reachable.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk Assessment correctly rates everything Low and identifies the two real hazards for this class of
change: (1) editing the auto-generated copy by mistake, and (2) only one of the two copies getting
re-vendored — both with sensible mitigations (explicit banner, `*/references/` glob in the Phase 3
grep, "both updated identically" criterion). Rollback Plan is proportionate: `git checkout --` the
vendored copies here + the source in the skills repo, with a forward-fix path for wording nitpicks.
For a single-paragraph, no-runtime-impact change this is more than sufficient.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2
1. **Reference the vendoring doc** — add a link to `docs/development/agent-tooling.md` in plan Phase
   1/2 for the skills-repo location and re-vendor procedure (per Q1).
2. **Correct the stale registry criterion** — update Files Summary item 4 + MIGRATION/TRACKING success
   criteria + plan post-implementation note to mark the registry/remediation-plan edits
   already-satisfied (2026-06-13) and remove "bump to 6" (per Q2).

### Consider (Optional) — 1
1. Re-verify GitHub issue #156 exists once the API is reachable (frontmatter/body/plan all agree on
   #156; only the live check timed out).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 8/10 (exact edit text given; missing source-repo/vendor reference)
- Consistency: 9/10 (one stale tracking criterion)
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the two Important fixes are small
doc corrections that make the task self-contained and prevent a registry-corruption foot-gun.

**Justification:** The substantive fix (the skill-text rewrite) is verified accurate and fully
specified with literal before/after text; the open items are documentation hygiene, not design or
correctness gaps.

---

## Next Steps

1. Apply the two Important doc fixes (link the vendoring doc; correct the registry criterion).
2. Execute the fix in the skills source repo (`shared/resources/develop-pipeline-step-3-develop-loop.md`),
   `npm run bundle`, re-vendor both copies.
3. Run the Phase 3 grep/diff verification + `git status src/mastra` (expect clean) + one `npm test`.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-15
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.5.skill-step3-q3-staleness/task.5.skill-step3-q3-staleness.md`
- **Branch:** `feature/epic.14.pipeline-framework-extraction` (review artifacts land here; no dedicated
  task branch created for this Low-risk doc review)
- **Sources consulted:** step-3 (both vendored copies), step-0 `:533`/`:573`, `task-registry.md`,
  `pipeline-review-remediation-plan.md` (F7), `docs/development/agent-tooling.md`, `src/mastra/pipeline/gates/`
