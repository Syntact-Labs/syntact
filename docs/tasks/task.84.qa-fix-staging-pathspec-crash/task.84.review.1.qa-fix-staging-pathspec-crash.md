# Task Review Report: Task 84 — Harden qa-fix commit staging against stale-path git-add crashes

**Reviewed:** 2026-07-07
**Review Depth:** Standard (with source verification)
**Task Status:** Planned
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ 1 Important + 3 of 4 Optional recommendations implemented — 2026-07-07.
> Optional #4 (registry Issue column `—`) intentionally left as-is: rows 80/82/83 use the same `—`
> convention, so backfilling only row 84 would break cohort consistency.

---

## Executive Summary

Task 84 is an exceptionally well-scoped, technically accurate bugfix task. Every structural claim
(line numbers, function names, call sites, caller context) was verified against the live source and
matches. There are **no critical or important blockers**. The single finding worth acting on is a
subtle coupling between the *recommended* fix strategy (`git ls-files -o` enumeration) and one
regression-test acceptance criterion that asks for "identical `runGit` call args" — under the
recommended strategy the new-files staging command necessarily changes, so that criterion needs a
one-line clarification to avoid an over-asserting spec.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (a test-criterion clarification, not a design flaw)
**Optional Improvements:** 4 💡

**User Clarifications:** 1 (output format)
**Implementation Readiness:** 9.5/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Source Verification (anti-hallucination pass)

Every technical anchor in the task doc and plan was checked against the working tree:

| Claim | Location asserted | Verified |
|---|---|---|
| Crash site `git add -- …effectiveScope :(exclude)<report>` | `commit.ts:287` | ✅ exact |
| `stageChanges()` definition | `commit.ts:251` | ✅ exact |
| Scoped branch guard `if (normScope.length > 0)` | `commit.ts:264` | ✅ exact |
| Tracked-mods safe add (`git diff --name-only` → filtered `git add`) | `commit.ts:274–285` | ✅ exact |
| `assertStagedWithinScope` **call** on full `effectiveScope` | `commit.ts:291` | ✅ exact |
| `assertStagedWithinScope` **definition** | plan says `:331`; actual `:343` | ⚠️ trivial drift |
| Immune sibling `stageFormatHeal` (top-level `.` positive pathspec) | `commit.ts:309` | ✅ exact |
| Caller builds `scope = [workItemDir, ...lastFilesModified]` | `qa-loop-body-step.ts:1539–1552` | ✅ exact |
| Spec file with injectable `runGit` exists | `commit.spec.ts` | ✅ present |
| Registry row for task.84 | `task-registry.md` | ✅ present ("📋 Planned") |
| `splitGitLines` / `normaliseScope` / `isWithinScope` / `lockfileCompanions` exist | `commit.ts` | ✅ all present |

No invented libraries, APIs, paths, or patterns. The root-cause analysis (deletions already handled by
the step-1 tracked-mods add; step-2 only ever needs new/untracked files, all of which exist on disk;
therefore a phantom entry has no legitimate work and skipping is correct) is sound and matches the code.

---

## User Decisions & Clarifications

### Question Point 0: Output Format
**Q: Action plan inline vs comprehensive report file?**
- **User Decision:** Comprehensive report file.
- **Impact:** This document produced and co-located in the task directory.

No further clarifying questions were required — the task contains no blocking ambiguities that need a
user decision. All findings below are recommendations, not open questions.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan,
Progress Tracking). No unfilled placeholders. Filename follows `task.84.<kebab-name>.md`. OKF frontmatter
conformant: `type: task` ✅, `description` present ✅, `github_issue: 361` ✅, `tags` a YAML list ✅,
`estimated_effort_hours: 4` set ✅. A Mermaid decision flowchart is present and correctly typed
(`flowchart` for branching logic).

No issues.

---

## 2. Technical Accuracy

**Status:** ACCURATE — 0 hallucinations

See the verification table above. The only inaccuracies are cosmetic line-number drift in the *plan's*
reference list (see Optional #1) and a redundant-import suggestion (Optional #2). Neither affects
implementability.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Phases are concrete, file-scoped, checkboxed, and risk-rated. Two fix strategies are given (primary:
`git ls-files -o --exclude-standard` enumeration; fallback: `existsSync` filter) with an explicit trigger
for switching. The "why dropping a phantom is not lossy" rationale is documented. This is well above the
bar for developer handoff.

### ⚠️ Important — Regression criterion vs. the recommended fix strategy

The recommended (primary) fix **replaces** the line-287 command:

```
before:  git add -- <…effectiveScope> :(exclude)<report>
after:   git ls-files -o --exclude-standard -- <…effectiveScope> :(exclude)<report>
         git add -- <enumerated newFiles>
```

But two acceptance lines ask for argument-level identity on a consistent scope:

- Testing Strategy (§8): *"Assert exact `runGit` call args so the `:(exclude)<report>` precedence and
  the tracked-mods add are unchanged."*
- Plan Phase 2, case 2 (regression): *"assert the staged set / `runGit` call args match the pre-change
  expectation."*

Under the **primary** strategy the *new-files* `runGit` argv is **not** byte-identical to pre-change — it
is a different command (`ls-files` then an `add` of the enumerated set). Only the *tracked-mods* add
(step 1) stays byte-identical. A spec written literally against "identical `runGit` args" would fail or,
worse, be written to assert the old `git add -- …effectiveScope` call that no longer exists.

**Recommendation — pick one and state it in the task before implementation:**
- **(a)** Keep the recommended `ls-files` strategy and reword the regression criterion to: assert
  **staged-set equivalence** (via `git diff --cached --name-only`) + the **tracked-mods add argv
  unchanged**, and assert the **new** enumerate-then-add sequence for new files. *(Recommended.)*
- **(b)** If literal `runGit`-argv identity on a consistent scope is a hard requirement, adopt the
  **fallback** `existsSync`-filter strategy as primary — it preserves the single
  `git add -- <presentScope> :(exclude)<report>` shape (only the list is filtered), so "identical args
  when nothing is missing" holds verbatim.

This is the one place the plan lets an implementer write a self-contradicting spec. Everything else is
unambiguous.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (one criterion to reconcile — see §3 Important)

Internal consistency is strong: Files Summary matches the phases; Success Criteria map to the stated
benefits; the task.42 leak guard is explicitly preserved; scope in/out is crisp (correctly excludes
`stageFormatHeal` and the default denylist branch as immune). Testing is unit-only and justified — the
bug is a pure function of command construction with an injected `runGit`, so no live model/clone is
needed (consistent with the repo's strip-types test-runner constraints; `commit.ts` has no
`@mastra/core/workflows` import, so it runs under `npm test`).

Task is appropriately sized (single-file core change + spec) — no split needed.

---

## 5. Risk & Rollback Assessment

**Status:** EXCELLENT

The MEDIUM risk (dropping a phantom could mask a genuinely-missing deliverable) is correctly identified
and mitigated (loud advisory log on every drop + the retained `assertStagedWithinScope` under-scope drop
warning surfaces a real missing deliverable without crashing). Two LOW risks (behaviour drift vs the raw
`git add`; `ls-files -o`/fs-stat portability) each have a concrete mitigation, and the portability risk
is pre-mitigated by the documented `existsSync` fallback. Rollback is a genuine single-file revert with
an isolated blast radius. This section is a model example.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. **Reconcile the regression criterion with the chosen fix strategy** (§3). Reword the "identical
   `runGit` args" acceptance line to assert staged-set equivalence + tracked-mods-argv identity + the new
   enumerate-then-add sequence — OR promote the `existsSync` fallback to primary if literal argv identity
   is required. Prevents a self-contradicting spec.

### Consider (Optional) — 4
1. **Plan line-number drift:** `assertStagedWithinScope` definition is at `commit.ts:343`, not `:331` as
   the plan's reference list states. Cosmetic.
2. **Import guidance:** `commit.ts` already has `import path from 'node:path'`, so use
   `path.join(workingDir, entry)` and add **only** `import { existsSync } from 'node:fs'`. The plan's
   "add `import { join } from 'node:path'`" would introduce a redundant second path import.
3. **Caller path precision:** prose refers to `qa-loop-body-step.ts` — the file lives under
   `src/mastra/pipeline/loops/` (line numbers are correct). Optional to make the path explicit.
4. **Registry Issue column:** row 84 shows `—` though frontmatter carries `github_issue: 361`. This
   matches the local convention (rows 80/82/83 also use `—`), so it is consistent as-is; optionally
   backfill `[#361]` for parity with older rows.

---

## Implementation Readiness Assessment

**Score:** 9.5/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10 (the §3 test-criterion coupling)
- Consistency: 9/10 (same criterion)
- Risk Management: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT.** No critical or important *design* issues; the one Important
finding is a test-criterion wording fix that takes a minute and prevents downstream confusion.

**Justification:** The task is accurate against live source, correctly scoped, well-tested-by-design, and
carries a genuine rollback. The only substantive note ties the fix-strategy choice to the test assertions,
which the plan currently treats as independent.

---

## Next Steps

1. Decide §3 (a) vs (b) and adjust the one acceptance line accordingly (I can apply the recommended
   wording on request).
2. Implement Phase 1 in `commit.ts` (recommended: `ls-files -o` enumeration + `existsSync`-based drop log;
   import only `existsSync`, reuse `path.join`).
3. Write the three `commit.spec.ts` cases (phantom → no throw; consistent-scope regression asserting
   staged-set equivalence per §3(a); reported-tracked-deletion edge).
4. `tsc --noEmit`, `npm test`, biome lint/format on the two changed files; fill Progress Tracking;
   confirm the registry row status transitions with the frontmatter.

---

## Review Metadata

- **Reviewer:** Claude (review-task, standalone)
- **Review Date:** 2026-07-07
- **Review Depth:** Standard + source verification
- **Task File:** `docs/tasks/task.84.qa-fix-staging-pathspec-crash/task.84.qa-fix-staging-pathspec-crash.md`
- **Sources Consulted:** `src/mastra/pipeline/tools/commit.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/tools/commit.spec.ts`, `docs/tasks/task-registry.md`, task.84 plan
