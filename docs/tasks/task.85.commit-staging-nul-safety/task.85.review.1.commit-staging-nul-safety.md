# Task Review Report: Task 85 — NUL-safe scoped staging in commit.ts

**Reviewed:** 2026-07-13
**Review Depth:** Standard (autonomous — develop-task pipeline Step 2)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 85 is a tightly-scoped, well-specified single-file bugfix descoped from task.84 QA cycle 1 (finding CR-2). Every technical claim was verified against the live `src/mastra/pipeline/tools/commit.ts` and `commit.spec.ts`: the five scope-relevant reads are correctly enumerated, the out-of-scope reads are correctly excluded, the CR-2 inline comment exists exactly where the doc says, and the spec mock keys behave as the doc predicts under `-z`. No hallucinations, no gaps, no inconsistencies.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 0 (autonomous pipeline run — no ambiguities requiring input)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Codebase Verification (anti-hallucination pass)

All claims cross-checked against `develop` @ `be6e086` (post task.84 merge):

| Doc claim | Verified location in `commit.ts` | Status |
|---|---|---|
| Read 1 — tracked-mods `git diff --name-only` → `splitGitLines` | line 282 → 283 | ✅ exact |
| Read 2 — new-files `git ls-files -o --exclude-standard` → `splitGitLines` → `git add` | line 327 → 330 | ✅ exact |
| Read 3 — drop-log staged `git diff --cached --name-only` → `splitGitLines` | line 340 → 341 | ✅ exact |
| Read 4 — guard staged (over-scope) `git diff --cached --name-only` → `splitGitLines` → `isWithinScope` | line 423 → 424 | ✅ exact |
| Read 5 — guard unstaged (under-scope) `git diff --name-only` → `splitGitLines` → `isWithinScope`+`isVendored` | line 431 → 432 | ✅ exact |
| Out-of-scope: `stageFormatHeal` length-only read | line 399 → 400 (`.length > 0`) | ✅ correctly excluded |
| Out-of-scope: empty-staging guard read | line 512 (`.trim()` truthiness only) | ✅ correctly excluded (not enumerated in doc, but confirmed harmless) |
| CR-2 inline comment present | lines 320–323 | ✅ present — doc's "update/remove" step is valid |
| `splitGitLines` helper exists (target for sibling `splitGitLinesNul`) | line 83 | ✅ exact |
| Spec mock keys `'diff --name-only'` / `'diff --cached'` / `'ls-files -o'` unchanged under `-z` | commit.spec.ts lines 526/528/573/669/… | ✅ keys match on arg0+arg1; `-z` appends after → keys stable |
| Not already implemented | no `splitGitLinesNul`, no `-z` on the 5 reads | ✅ genuinely outstanding |

Line-number drift note: the doc uses `~`-prefixed approximate line numbers (e.g. `~275`, `~304`) that are ~5–20 lines off the true positions (282, 327, …). Each read is nonetheless unambiguously identified by its exact git argv + surrounding prose, so no re-anchoring is needed.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking). Filename follows `task.85.commit-staging-nul-safety.md` DOT convention. OKF frontmatter conformant: `type: task` present, `description` present, `tags` a YAML list, `github_issue: 365` linked and verified live. No placeholders/TBDs.

---

## 2. Technical Accuracy

**Status:** ACCURATE — Hallucinations Detected: 0

`-z` (NUL-delimited) plumbing output and `core.quotePath` C-quoting behaviour are correctly characterised. The claim that mock keys survive `-z` (because `-z` is appended after arg1) is correct — the fakeRunner keys match on the joined `subcommand arg1` prefix. No invented libraries, APIs, or paths.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Three phases with explicit per-read checkboxes, exact argv shapes (`['diff','--name-only','-z']`, `['ls-files','-o','-z','--exclude-standard', …]`), and a co-located detailed plan file (`task.85.plan.commit-staging-nul-safety.md`). A developer can follow it without guesswork.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Files Summary matches the phases. Testing Strategy correctly notes the fakeRunner cannot reproduce C-quoting (it returns whatever bytes it is given) → the authoritative repro must be a real-repo test (`initRepoWithOrigin`) staging a `café.ts`. Success Criteria are measurable and map to the three stated problems. Breaking Changes correctly = None (behaviour-preserving on ASCII).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

MEDIUM risk (positional-argv test churn) correctly identified with the right mitigation (change mock delimiter + argv in lockstep; run the single spec first). Two LOW risks (`-z` portability, touching task.42-guard code) each have mitigations. Rollback is isolated (single-file revert, all call sites untouched) with a forward-fix alternative (`-c core.quotePath=false`).

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 0
_None._

### Consider (Optional) — 1
1. 💡 The `~`-prefixed line numbers in §3 will drift as `commit.ts` evolves. Not worth fixing (the argv + prose anchor is precise), but implementers should locate reads by git command, not line number.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10 (approximate line numbers, mitigated by exact argv anchors)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical/important issues, all claims verified against live code.

**Justification:** This is a model bugfix task — narrow scope, verified against the actual source, existing test suite already exercises every touched read, and a clear real-repo repro strategy for the C-quoting edge the fakeRunner cannot reach.

---

## Next Steps

Task is ready for implementation. Developer should:
1. Add `splitGitLinesNul` next to `splitGitLines` (commit.ts:83).
2. Append `-z` to the five reads (282, 327, 340, 423, 431) and parse via `splitGitLinesNul`.
3. Update the CR-2 inline comment (320–323) to reflect the fix landing.
4. Add the real-repo non-ASCII case + convert affected fakeRunner mocks to `\0` delimiters with `-z` argv.
5. `tsc --noEmit`, `npm test`, biome on changed files.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline, autonomous)
- **Review Date:** 2026-07-13
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.85.commit-staging-nul-safety/task.85.commit-staging-nul-safety.md
- **Sources Consulted:** src/mastra/pipeline/tools/commit.ts, src/mastra/pipeline/tools/commit.spec.ts, docs/architecture/concepts/coding-standards.md, task.85.plan.commit-staging-nul-safety.md
