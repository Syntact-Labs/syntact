---
type: task-review
reviews: task.89
review_number: 1
reviewed: 2026-07-08
review_depth: standard
github_issue: 371
---

# Task Review Report: Task 89 — Repo-wide format:check cleanup

**Reviewed:** 2026-07-08
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD (after fixes)

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-07-08

---

## Executive Summary

The task is well-structured, correctly scoped as a zero-risk mechanical formatting cleanup, and its core premise is real: `npm run format:check` (`biome format .`) currently fails. The review found **one material factual error** — the task described the scope as "47 formatting diffs across 20 files" and enumerated 20 files in §6, but the authoritative failing set is **47 tracked files** (Biome emits one format diagnostic per file, so "Found 47 errors" = 47 files). The 20-file list was a strict subset caused by Biome's console diagnostic truncation (`Diagnostics not shown: 27`). Execution would have self-corrected (the command is repo-wide `--write` and Success Criterion #1 catches a partial run), but the documented scope, Files Summary, and title were wrong by 2.3×. All findings were fixed.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both fixed)
**Optional Improvements:** 1 💡 (fixed)

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10 (after fixes)
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

**Q1 (Output format):** Comprehensive report → this file.

**Q2 (Count correction):** "Correct to 47 + full list" → corrected the count everywhere and replaced §6's 20-file list with the authoritative 47-file snapshot (verified an exact 47/47 match against live `biome format . --max-diagnostics=200`).

**Q3 (Tracker):** "Create GitHub issue" → created [#371](https://github.com/Gamaroff/syntact/issues/371), added to project board (Priority P3), wrote `github_issue: 371` to frontmatter + body cross-reference, and linked the registry row.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References, Notes). Filename follows `task.{id}.{name}.md`. OKF frontmatter conformant: `type: task` ✅, `description` ✅, `tags` list ✅.

### Issues (fixed)

- **Important — missing tracker linkage:** frontmatter had no `github_issue`; registry row showed `—`. → Created issue #371 and linked it (frontmatter, body, registry).

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND → fixed
**Hallucinations Detected:** 0 (the error was an undercount, not an invention)

### Issues (fixed)

- **Important — scope count is wrong ("47 diffs across 20 files"):**
  - **Location:** title, frontmatter `description`, Origin, §1, §3, §6, §7.
  - **Evidence:** `./node_modules/.bin/biome format . --max-diagnostics=200` reports **47 files**, one "Formatter would have printed" diagnostic each; `format:check` says "Found 47 errors" (= 47 files, not 47 diffs across a smaller set). §6 listed 20 of those 47.
  - **Root cause:** Biome truncates displayed diagnostics (`Diagnostics not shown: 27`); the author saw 20 file headers and read "47 errors" as "47 diffs across those 20."
  - **Fix:** corrected the count to "47 tracked files" throughout; replaced §6 with the full 47-file list (verified exact 47/47 match); added a diagnostic-truncation note to §3 instructing use of `--max-diagnostics=200`.
  - **Note on impact:** execution was never at risk — the command is repo-wide `biome format --write .`, and Success Criterion #1 (`format:check` exits 0) would fail a partial run. The harm was to documentation accuracy, PM/traceability, and any reviewer verifying "did they get all the files?".

All other technical claims verified accurate: `format:check` = `biome format .` (matches project memory `biome-config-gotchas` and `package.json`), config is `biome.jsonc`, all 47 files are tracked (0 untracked), the changes are formatting-only.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Two phases, both Low risk, with concrete checkboxed steps and an explicit hunk-by-hunk semantic-safety review. Verification phase covers format:check / typecheck / lint / test + registry. Effort estimate 1h is reasonable for a mechanical reformat + diff review of 47 files. No changes needed beyond the §6 list correction above.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fix)

Before the fix, §6 (20 files) contradicted the real 47; Files Summary and title propagated the wrong number. Now internally and externally consistent. Testing Strategy (full suite + typecheck as behavioural proof) is appropriate for a formatting-only change. Registry row for task.89 already existed (status Planned) — Success Criterion "registry row updated" is really "flip status on completion," which is correct and needs no change.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risks (masked semantic edit; in-flight merge conflicts) are identified with proportionate Low/Minor ratings and sound mitigations (hunk review + green suite; land quickly). Rollback (`git revert` the single commit) is trivial and correct. Note: with 47 files the diff is larger than the doc implied, so the hunk-by-hunk review step is more important than "20 files" suggested — the corrected §6 now makes the true surface visible.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2 (both applied)
1. ✅ Correct the scope count from "47 diffs across 20 files" to "47 tracked files" everywhere; replace §6 with the authoritative 47-file list. _Per Q2._
2. ✅ Create and link a GitHub issue (#371). _Per Q3._

### Consider (Optional) — 1 (applied)
1. ✅ Add a diagnostic-truncation note (`--max-diagnostics=200`) to §3 so a future implementer doesn't repeat the 20-vs-47 undercount.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (was undercounted; now correct)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the one material inaccuracy is fixed and verified against the live gate.

---

## Next Steps

1. `/develop-task docs/tasks/task.89.repo-format-check-cleanup/task.89.repo-format-check-cleanup.md`
2. In Phase 1, run `./node_modules/.bin/biome format --write .` (repo-wide) and review the diff hunk-by-hunk — confirm every hunk is whitespace/wrapping/quote/trailing-comma only.
3. Verify Phase 2 gates green (`format:check` / `typecheck` / `test`) and flip the registry row + status on completion.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-08
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.89.repo-format-check-cleanup/task.89.repo-format-check-cleanup.md`
- **Authoritative gate command:** `./node_modules/.bin/biome format . --max-diagnostics=200` → 47 files
- **Verification:** doc §6 list diffed against live failing set → exact 47/47 match
