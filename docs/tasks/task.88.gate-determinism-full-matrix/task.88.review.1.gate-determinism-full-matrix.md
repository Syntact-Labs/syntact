# Task Review Report: Task 88 — Gate-determinism study: full model×fixture matrix + DeepSeek propagation arm

> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-07-08

**Reviewed:** 2026-07-08
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task.88 is a tightly-scoped, measurement-only follow-up to task.87 that extends the judge-replay
determinism study to the full `{deepseek, google} × {task, story}` matrix and adds a DeepSeek
temperature-propagation arm. Technical accuracy is exceptional — every harness flag, model ID, study
section reference, and the §5 DeepSeek-propagation caveat is traceable verbatim to committed code and docs;
no hallucinations were found. The only substantive issue was a tension between SC1 (requires an elicited
flip) and Risk 2 (acknowledges a flip may not be elicitable) — now resolved with a fallback clause. The
missing GitHub issue linkage has been created and linked.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (resolved)
**Optional Improvements:** 1 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Question Point 2: Technical & Implementation

**Q1: SC1 vs Risk 2 tension — how should acceptance handle a stable-DeepSeek case?**
- **User Decision**: Add fallback clause to SC1.
- **Impact**: SC1 now defines done-ness in both branches — an elicited flip→zero is the primary proof, and
  a bounded escalation (higher temp / more ambiguous fixture) followed by documenting DeepSeek as stable is
  an accepted alternative outcome. Removes the risk that a genuinely-stable model blocks the task.

### Question Point 1: Structure & Scope

**Q2: No linked GitHub issue — create one now?**
- **User Decision**: Sync to GitHub.
- **Impact**: Issue [#369](https://github.com/Gamaroff/syntact/issues/369) created, added to the project
  board (priority P2, estimate 6h), and written back to frontmatter + body + registry row.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan (3 phases with Files/Risk/checkboxes), Files Summary, Testing Strategy, Success
  Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References, Notes.
- **OKF frontmatter conformance**: `type: task` ✓, `description` (one-sentence) ✓, `tags` YAML list ✓,
  `status`/`priority`/`created`/`updated`/`estimated_effort_hours`/`dependencies` all present.
- File naming follows `task.88.{descriptive-name}.md` convention (dots as separators, hyphens within name). ✓
- No placeholders (`[TBD]`/`[TODO]`/`???`) found.

### Recommendations

None — structure is complete.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim was verified against the repository:

| Claim | Verification |
|---|---|
| Harness `scripts/e2e/judge-replay.ts` + core + spec + `npm run judge:replay` | ✓ all present (`package.json:39`) |
| CLI flags `--fixture`, `--n`, `--label`, `--temperature` | ✓ parsed in `judge-replay.ts` (lines 90–103) |
| `--n` positive-integer guard | ✓ `Number.isInteger(n) || n < 1` (line 94) |
| `MODEL_TIER_REVIEW` selects model; default `deepseek/deepseek-v4-pro` | ✓ (line 133) |
| 402/429 → skip; `process.exit` | ✓ (lines 116–119, 203–207) |
| Model IDs `deepseek/deepseek-v4-pro`, `google/gemini-2.5-flash` | ✓ both appear in trend rows |
| Trend file has 11 rows | ✓ `wc -l` = 11 |
| Existing fixtures `task-{cosmetic,substantive,borderline}` | ✓ all three dirs present |
| Study §3 (scope), §5 (caveat), §6 (reproduce/extend) | ✓ all headings present |
| §5 DeepSeek-propagation caveat (`0.20 → 0.20`, "consistent with but not independently proven") | ✓ verbatim at study lines 135–141 |
| Post-task.84 "2-accept/1-reject" anecdote in `live-trend.jsonl` | ✓ file present; referenced in study §5 |

### Recommendations

None — this is one of the most source-faithful task documents reviewed.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Three phases (fixtures → matrix runs → write-up), each with Risk level, explicit file paths, and
  concrete checkboxes.
- Phase 2 gives the exact command template
  (`MODEL_TIER_REVIEW=<model> npm run judge:replay -- --fixture <f> --n 5 --label <arm> [--temperature 0]`),
  which matches the verified harness CLI.
- Files Summary (5 entries) matches the files touched across phases.

### Recommendations

None blocking.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fix)

#### Important (RESOLVED)
- **SC1 ↔ Risk 2 tension**: SC1 required "a non-zero flip at temp 1.5 driven to zero", but Risk 2 admits a
  flip may not be elicitable and mitigates by "document if a given model is simply stable" — leaving SC1
  literally unmeetable in the stable case. **Fixed** per user decision: a fallback clause was added to SC1
  defining a bounded escalation + "document DeepSeek as stable" as a valid alternative outcome.

#### Optional
- **Fixture README omits `task-borderline`**: `scripts/e2e/fixtures/judge-replay/README.md`'s fixture table
  lists only `task-cosmetic` and `task-substantive`, though the `task-borderline` dir exists (a task.87
  residual). Phase 1 already scopes "Update README" — fold the missing `task-borderline` row in alongside
  the new `story-*` rows. Not flagged as a defect in this task; noted so it isn't missed during Phase 1.

Testing Strategy is appropriate for a measurement task — the study *is* the test; the pure-core spec
(`judge-replay-core.spec.ts`) guards the metric math and must stay green.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- MEDIUM overall, correctly driven by live cost/flake rather than code risk (nothing ships to the pipeline).
- Risk 1 (cost/flake) and Risk 2 (no flip elicitable) both have actionable mitigations; Risk 2 now aligns
  with the amended SC1.
- Rollback is genuinely trivial (pure-additive study — delete/regenerate a fixture or trend row).

### Recommendations

None.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1 (done)
1. ✅ SC1 fallback clause for the stable-DeepSeek case — _per user decision on Q1_.
2. ✅ Create + link GitHub issue #369 — _per user decision on Q2_.

### Consider (Optional) — 1
1. Add the existing `task-borderline` row to the fixture README during Phase 1's README update.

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

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and no critical issues.

**Justification:** The task is a well-scoped, source-faithful measurement follow-up with a now-consistent
success-criteria set and a linked tracker issue. The only residual is an optional README tidy already
covered by Phase 1's scope.

---

## Next Steps

Task is ready for implementation. The developer should:
1. Derive the `story-borderline` fixture (Phase 1); optionally add `story-cosmetic`/`story-substantive`.
2. Run the full matrix + DeepSeek propagation arm sequentially per model (Phase 2), committing trend rows
   incrementally.
3. Update the study §4/§5 and confirm SC1 via either an elicited flip→zero or the documented-stable fallback.
4. Run: `/develop-task docs/tasks/task.88.gate-determinism-full-matrix/task.88.gate-determinism-full-matrix.md`

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-08
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.88.gate-determinism-full-matrix/task.88.gate-determinism-full-matrix.md`
- **Docs/Code Consulted:** `scripts/e2e/judge-replay.ts`, `judge-replay-core.ts`, fixtures README,
  `docs/testing/gate-determinism-study.md`, `gate-determinism-trend.jsonl`, `live-trend.jsonl`,
  `docs/tasks/task-registry.md`
