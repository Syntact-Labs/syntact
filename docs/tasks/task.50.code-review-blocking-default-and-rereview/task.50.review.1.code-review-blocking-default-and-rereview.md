---
id: task.50.review.1
title: "Review Report: Pipeline-default code-review blocking + re-review on fix cycles"
type: review
task-ref: task.50.code-review-blocking-default-and-rereview.md
reviewed: 2026-06-27
review-depth: standard
---

# Task Review Report: Task 50 — Pipeline-default code-review blocking + re-review on fix cycles

> **Implementation Status**: ✅ The 1 Important recommendation implemented — 2026-06-27 (Phase 4b corrected in plan + task doc; Files Summary reuse line updated).

**Reviewed:** 2026-06-27
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 50 is an exceptionally well-researched task document. Every technical anchor it
cites — function signatures, line numbers, call sites, the absent story spec — was
verified against the live codebase and found accurate. The single substantive issue is
in the Phase 4 (Medium-risk) plan pseudocode: it points the developer at the wrong
diff-scoping helper (`buildDiffPathspecs`) and a cap-handling pattern that diverges from
the cycle-1 code it claims to mirror.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after the Phase 4 pseudocode correction below)

---

## User Decisions & Clarifications

### Question Point 2: Technical & Implementation

**Q1: Phase 4 re-review scoping helper.** The plan's Phase 4b references
`buildDiffPathspecs(workingDir, [], capped)` and slices to `DEFAULT_CHANGED_FILE_CAP`,
but the real cycle-1 code scopes via `git diff base...HEAD -- ...files` (direct file
list) and *skips* when over-cap.
- **User Decision:** Mirror cycle-1 exactly.
- **Impact:** Phase 4b is corrected to use the direct-file-list diff and skip-when-over-cap
  guard; the `buildDiffPathspecs` reference is removed. See Important issue #1.

---

## 1. Template Structure Compliance

**Status:** PASS

All core sections present: Overview, Motivation, Technical Background (current + target +
resolution matrix), Scope, Breaking Changes, Implementation Plan (5 phases with
checkboxes), Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback
Plan. Filename follows `task.50.{descriptive-name}.md`. Metadata complete: `status`,
`priority: High`, `estimated_effort_hours: 4`, `github_issue: 272`, `related`.

### Issues

#### Optional
- No dedicated **Progress Tracking** or **References** section (template-listed). The
  Implementation Plan checkboxes and Success Criteria serve as de-facto progress tracking,
  and inline links cover references — acceptable for a task of this size.

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

Verified against the codebase (every anchor confirmed):

| Claim | Location asserted | Verified |
| --- | --- | --- |
| `resolveCodeReviewPolicy(workItemDod, fallback)` | work-item-dod.ts L185 | ✅ L185, current sig `fallback: { codeReviewBlocking: boolean }` |
| `parseCodeReviewBlockingFrontmatter` boolean-only | L206 | ✅ L206 |
| dod-json `codeReviewBlocking` field | L45 | ✅ L45 (`z.boolean().optional()`) |
| `CodeReviewPolicy` interface | L172–175 | ✅ L173 |
| Call site | qa-loop-body-step.ts L953–955 | ✅ exact match |
| Run condition `cycleNum === 1 \|\| !codeReviewContext` | L801 | ✅ L801 |
| `codeReviewRanThisCycle = true` | L829 | ✅ L829 |
| Blocking block `&& codeReviewRanThisCycle && codeReviewOut` | L959 | ✅ L959 |
| Prompt-pointer comment sites (3) | work-item-dod L199, qa-code-review-agent L23, analysis-outputs L171 | ✅ all 3 |
| Input schemas `approvalGates` | story L45, task L43, generic L43 | ✅ |
| Seed in parse-repo-url-step | L49–50 | ✅ |
| `develop-story/input-schema.spec.ts` absent ("new") | — | ✅ does not exist |
| GitHub issue 272 open, title matches | #272 | ✅ |

The **resolution matrix** (task §3) is logically correct against the proposed resolver:
escape-hatch (`docFlag === false`) always wins; `runLevelDefault || docFlag === true`
otherwise blocks; dod-json beats frontmatter via `dodFlag !== undefined ? dodFlag :
frontmatter`. All six rows check out.

### Issues
None.

> **Parity — VERIFIED against vendored v0.17.1 (post-review update).** The current
> agent-skills release is **v0.17.1**, and its skills are vendored in this repo. I compared
> task.50's matrix against the canonical resolution in
> `.agents/skills/qa-task/references/code-review-prompt.md` (L120–150) and
> `qa-task/SKILL.md` Step 3b step 4:
>
> | `code_review_blocking` arg | doc frontmatter | v0.17.1 result | task.50 row | match |
> | --- | --- | --- | --- | --- |
> | absent (standalone) | absent | advisory | `false` + absent → advisory | ✅ |
> | absent | `true` | blocking | `false` + `true` → blocking | ✅ |
> | absent | `false` | advisory | `false` + `false` → advisory | ✅ |
> | `true` (pipeline) | absent | blocking | `true` + absent → blocking | ✅ |
> | `true` | `true` | blocking | `true` + `true` → blocking | ✅ |
> | `true` | `false` | advisory (escape hatch) | `true` + `false` → advisory | ✅ |
>
> task.50's `runLevelDefault: false` maps exactly onto the skill's "arg absent" rows, and
> the resolver (`docFlag===false ? false : (runLevelDefault||docFlag===true) ? true :
> false`) is line-for-line the shipped bash. **The matrix is byte-equivalent.** The only
> model difference is *where* the default-on lives: the skill's pipeline caller passes
> `code_review_blocking=true` explicitly, whereas task.50 bakes `default(true)` into the
> run-level input/state field — functionally identical for any develop-* run, since the
> syntact pipeline is the sole caller.
>
> **Phase 4 re-review scoping is a deliberate adaptation, NOT a literal port.** v0.17.1
> (`code-review-prompt.md` L168–170) scopes the cycle-≥2 re-review via `git log
> --since="{gate_date}" --name-only`; task.50 scopes via `QaFixOutput.filesModified ∩
> base...HEAD` (state-threaded, resume-safe). Both re-review "only what changed," but via
> different signals. This is defensible for a Mastra port (task §10 Risk #1 reasons it
> explicitly) and the success criterion correctly limits "byte-for-byte" to the *resolution
> matrix*, not the scoping mechanism. No change required — flagged for honesty of the parity
> claim.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (one pseudocode correction)

Phases 1–3 and 5 are precise, file-scoped, and directly actionable. The plan file carries
verified anchors and concrete code snippets. Phase 4 is the only gap.

### Issues

#### Important

1. **Phase 4b scopes the re-review diff with the wrong helper and cap pattern.**
   - **Location:** `task.50.plan.*.md` Phase 4b (and the task doc Phase 4 / §3 reference to
     "reusing ... `buildDiffPathspecs`").
   - **Problem:**
     - `buildDiffPathspecs(workingDir, excludePaths)` (qa-loop-diff.ts:31) takes **2 args**
       and returns `['.', ...excludes]` — an *exclude* pathspec list. It has **no
       include-file parameter**, so the pseudocode's third `capped` argument is silently
       ignored and the diff would not be scoped to the fix's files.
     - The plan claims "cycle 1's call at L810" uses `buildDiffPathspecs`. It does not.
       Cycle 1 (qa-loop-body-step.ts:808–815) scopes by passing the changed file list
       **directly after `--`**: `git diff ${state.baseBranch}...HEAD -- ...changed`.
       `buildDiffPathspecs` is only used at L280 for a different (QA-story) diff.
     - Cap handling diverges: cycle 1 **skips** the review when
       `changed.length > DEFAULT_CHANGED_FILE_CAP` (guard at L809); the plan **slices** to
       the cap. Mirroring cycle 1 means skip-when-over-cap.
   - **Recommendation (per user decision — mirror cycle-1 exactly):** rewrite Phase 4b to:
     ```ts
     // cycle ≥2: scope to prior qa-fix files ∩ base...HEAD changed set
     let scoped = changed;
     if (cycleNum >= 2 && priorFiles.length > 0) {
       const priorSet = new Set(priorFiles);
       scoped = changed.filter((f) => priorSet.has(f));
     }
     if (scoped.length > 0 && scoped.length <= DEFAULT_CHANGED_FILE_CAP) {
       const patch = await runRepoCommand(sandbox, 'git', [
         'diff', `${state.baseBranch}...HEAD`, '--', ...scoped,
       ]);
       // ...run qaCodeReviewAgent on patch.stdout exactly as cycle 1, then:
       codeReviewContext = serializeCodeReview(codeReviewOut);
       codeReviewRanThisCycle = true; // REL-1
       await setState({ ...state, qaCycleCount: cycleNum, codeReviewContext });
     }
     // scoped empty OR over-cap ⇒ skip re-review this cycle (do NOT set
     // codeReviewRanThisCycle; cache stays advisory). Mirrors cycle-1 safe-degrade.
     ```
     Remove the `buildDiffPathspecs` reference from Phase 4 in both the plan and the task
     doc §3 / Phase 4 bullet.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary (9 core + 5 test files) matches the files named across Phases 1–5.
- Testing Strategy maps to Success Criteria (unit matrix, schema specs, three harness
  scenarios a/b/c).
- Breaking Changes (§5.1 default flip, §5.2 signature change) each carry a documented
  escape hatch / migration path.
- Scope cleanly fences out the `/review-code` standalone workflow and lite-mode review.
- REL-1 invariant ("`codeReviewRanThisCycle` gates blocking; cache-only cycles never
  gate") is consistently restated in §9, Phase 4c, and the plan's Key Patterns — and the
  corrected Phase 4b preserves it.

### Issues

#### Optional
- The task carries no Mermaid diagram. A small `flowchart` of the resolution matrix
  (run-level × per-doc → blocking/advisory) or the cycle-1-vs-cycle-≥2 review decision
  would aid the reader, but the prose table already conveys both clearly. Not required.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk register is honest: HIGH none; MEDIUM ×2 (re-review scoping correctness;
  default-blocking surprises) each with probability/impact, mitigation, and rollback;
  LOW ×2 (signature change, comment rename).
- The MEDIUM "re-review scoping correctness" risk is exactly the area the Important issue
  above sharpens — mitigation (derive `filesModified` from `QaFixOutput`, persist in state,
  intersect with `base...HEAD`, safe-degrade on empty) is sound and the corrected Phase 4b
  implements it faithfully.
- Rollback plan is tiered (immediate run-input flag → partial revert of Phase 4 only →
  forward fix) with explicit triggers including the REL-1 invariant and the 5-cycle cap.

### Issues
None.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. Correct Phase 4b scoping to mirror cycle-1 exactly: `git diff base...HEAD -- ...scoped`
   (direct file list), skip-when-over-cap, and drop the `buildDiffPathspecs` reference from
   Phase 4 in both the plan and the task doc §3 / Phase 4 bullet. _(Per user decision Q1.)_

### Consider (Optional) — 2
1. Add a brief **References** / **Progress Tracking** heading, or accept the inline
   checkboxes as sufficient (size-appropriate to skip).
2. Optionally add a small resolution-matrix `flowchart`; prose table is already clear.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Technical Accuracy: 10/10
- Implementation Clarity: 8/10 (Phase 4 pseudocode pointed at wrong helper)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — once the Phase 4b correction is applied.
No critical issues; the single Important issue is a localized pseudocode fix in the
plan, not a design flaw.

---

## Next Steps

1. Apply the Phase 4b correction to the plan and the task doc §3 / Phase 4 bullet (offered
   below in Step 8.5).
2. Implement via `/develop-task` with this task file.
3. Follow phases 1→5; run `npm run typecheck`, `npm test`, `npm run harness` per Success
   Criteria; confirm REL-1 invariant in the harness scenario (c).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-27
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.50.code-review-blocking-default-and-rereview/task.50.code-review-blocking-default-and-rereview.md
- **Source verified:** work-item-dod.ts, qa-loop-body-step.ts, qa-loop-diff.ts, lint-scope.ts, pipeline-state.ts, parse-repo-url-step.ts, develop-{story,task}/input-schema.ts, generic input-schema.ts
