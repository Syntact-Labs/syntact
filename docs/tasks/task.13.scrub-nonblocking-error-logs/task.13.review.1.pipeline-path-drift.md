# Task Review Report: Task 13 — Scrub credentials from non-blocking tracker error logs

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-18

**Reviewed:** 2026-06-18
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** GOOD (after fixes)

---

## Executive Summary

The task is small, well-scoped, low-risk, and technically sound in substance — the security
problem it describes is real and correctly diagnosed. Its one significant defect was **file-path
drift**: every source path pointed at `src/mastra/tools/develop-story/`, but those files were
relocated to `src/mastra/pipeline/` on 2026-06-15 (PRs #166/#167, `refactor(pipeline): relocate…`),
one day after the task was filed. All paths and a few stale line references have been corrected, the
shared-helper location resolved, and the optional token-prefix hardening promoted into scope per user
decision.

**Critical Issues:** 1 🚨 (path drift — fixed)
**Important Issues:** 3 ⚠️ (stale line refs, spec files mislabeled as "Created", helper location — all fixed)
**Optional Improvements:** 1 💡 (token-prefix hardening — promoted to in-scope per user)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10 (after fixes)
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1: Output format + apply fixes
- **User Decision:** Comprehensive report **and** apply the path-drift fixes (on a feature branch).
- **Impact:** This report saved; task + plan docs corrected in place on
  `feature/task.13.scrub-nonblocking-error-logs`.

### Q2: Scrub hardening scope
- **User Decision:** **Add hardening** — broaden `scrub()` beyond credentialed-URL masking to also
  mask Bearer tokens, `Authorization` headers, and known token prefixes (`gh[pous]_…`, `xox[baprs]-…`).
- **Impact:** The previously-"optional" bullet is now in-scope across §4 Scope, §6 Plan, §8 Testing,
  and the plan file's Phase 1 helper sketch.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback,
Progress Tracking, Change Log). Filename follows `task.13.{descriptive-name}.md`. Frontmatter complete
(`github_issue: 172` present and OPEN; verified via `gh issue view 172`). No unfilled placeholders.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (now fixed)
**Hallucinations Detected:** 0 (no invented APIs/libraries — the defect was staleness, not fabrication)

### Critical (fixed)
- **Stale file paths from the `pipeline/` relocation.** Task referenced
  `src/mastra/tools/develop-story/tracker/with-retry.ts` and
  `src/mastra/tools/develop-story/commit.ts`. Actual locations:
  - `src/mastra/pipeline/tracker/with-retry.ts`
  - `src/mastra/pipeline/tools/commit.ts`
  - new shared helper → `src/mastra/pipeline/scrub.ts`
  - **Evidence:** `git log` shows commit `c60a8ff` (2026-06-15) relocating tracker into `pipeline/`.
  - **Fix applied:** all paths updated in task §1/§6/§7 and the plan file.

### Important (fixed)
- **Stale `commit.ts` line references.** Task/plan cited `commit.ts:75` for `scrub` and the plan cited
  `:132`/`:183` for NFR8 usage. Actual: `scrub` defined at **:93**, called at **:165** and **:224**.
  Corrected throughout.

### Verified accurate (no change needed)
- `with-retry.ts:52` logs `${errMsg(e)}` raw/unscrubbed — confirmed against live source (line number
  still matches).
- The "NEVER logs the token" promise (with-retry.ts:36) is genuinely unguarded, as the task argues.
- `commit.ts` `scrub` regex `/https?:\/\/[^@\s]+@/g → 'https://***@'` is byte-identical to the quoted
  snippet.
- Strip-types constraint on `with-retry.ts` (type-only `TrackerLogger` import, header lines 5–7) is
  real; the shared `scrub` helper is plain string→string, so importing it preserves type-stripping.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

Two additive low-risk phases, each with concrete files and checkboxes. The relative import `../scrub`
in the plan happens to remain correct post-relocation — from both `pipeline/tools/` and
`pipeline/tracker/` it resolves to `pipeline/scrub.ts`. Phase 1 correctly sequences the inert helper
extraction before Phase 2's behavioral change, which keeps the rollback story clean.

### Important (fixed)
- **Spec files mislabeled as "Created".** §7 listed `with-retry.spec.ts` under *Created*, but
  `pipeline/tracker/with-retry.spec.ts` and `pipeline/tools/commit.spec.ts` already exist. Relabeled:
  `with-retry.spec.ts` is **Modified (extend)**; only `scrub.ts` + `scrub.spec.ts` are genuinely new.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fixes)

Overview, Scope, Plan, Files Summary, Testing Strategy, and Success Criteria now agree on paths and on
the in-scope hardening. Testing Strategy covers the new helper (URL + bearer + token-prefix masking,
plain-text untouched) and the `nonBlocking` injected-logger assertion. Rollback plan is realistic
(revert the two-line change; helper extraction is inert alone). Success criteria are measurable.

No Mermaid diagrams present; none warranted — the change is a single logging seam with no new data
shape or non-trivial branching. (Step 6.5: absence not flagged.)

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Sole identified risk (over-masking legitimate diagnostics) is correctly rated Low/Minor with a sound
mitigation (target credential shapes only, cover with tests). Broadening the regex per Q2 marginally
raises over-masking risk; the test suite asserting plain text is untouched is the right guard. Rollback
is immediate (<1h) and forward-fix oriented.

---

## Summary of Recommendations

### Must Fix (Critical) — 1, ✅ done
1. Correct all `tools/develop-story/` paths to `pipeline/`.

### Should Fix (Important) — 3, ✅ done
1. Fix stale `commit.ts` line refs (:75 → :93/:165/:224).
2. Relabel existing spec files as "extend", not "Created".
3. Pin the shared helper to `pipeline/scrub.ts` and note the `../scrub` resolution.

### Consider (Optional) — 1, ✅ promoted to in-scope per user
1. Token-prefix / bearer / Authorization hardening of `scrub()`.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (was the path drift; now corrected)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues remain; the change is small,
low-risk, and now points at the real files.

---

## Next Steps

1. `/develop-task docs/tasks/task.13.scrub-nonblocking-error-logs/task.13.scrub-nonblocking-error-logs.md`
2. During implementation, finalise the exact hardening regexes (the plan sketch is a target, not a spec).
3. Confirm `with-retry.ts` still type-strips after adding the `../scrub` import (run its spec under
   `node --experimental-strip-types`).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-18
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.13.scrub-nonblocking-error-logs/task.13.scrub-nonblocking-error-logs.md
- **Sources Consulted:** live `src/mastra/pipeline/tracker/with-retry.ts`, `src/mastra/pipeline/tools/commit.ts`, `git log` (PRs #166/#167), `gh issue view 172`, plan file
