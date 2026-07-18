# Task Review Report: Task 72 — Live-run analytics report

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-07-03

**Reviewed:** 2026-07-03
**Review Depth:** Standard
**Task Status:** Planned (reviewed, ready for development)
**Overall Assessment:** GOOD

---

## Executive Summary

Task 72 is a tightly-scoped, well-sourced read-side analytics command. Every structural section is
present, the schema/version claims are accurate against the live codebase, and the hard `@mastra/core`-free
constraint is genuinely achievable (verified against all six reused modules). The review found no critical
issues — the only defects were a wrong filename in the Motivation, an ambiguous/name-colliding return type
for the anomaly pass, and a missing tracker link. All were resolved and applied.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 (Output format)
- **User Decision:** Comprehensive report.
- **Impact:** This file generated; fixes applied to the task document.

### Q2 (Anomaly return type)
- **User Decision:** Define a new local `Anomaly` type; rename `findIssues` → `findAnomalies`; drop the
  "reuse finding.ts models" claim.
- **Impact:** §3, §4, §6, §8 and the frontmatter `description` updated. Removes the collision with the
  codebase's existing `Issue`/`GateIssue`/`QaIssue` and the semantic mismatch with `Finding`
  (severity+file+line).

### Q3 (Tracker sync)
- **User Decision:** Sync to GitHub.
- **Impact:** Issue [#336](https://github.com/Gamaroff/syntact/issues/336) created, added to project board
  #2, priority mirrored (P1), `github_issue: 336` written to frontmatter, body cross-reference link added.

---

## 1. Template Structure Compliance — PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan).
Filename follows `task.{n}.{descriptive-name}.md`. OKF frontmatter conformant: `type: task` present,
`description` present, `tags` a valid list. No placeholders/TBDs.

**Important (resolved):** `github_issue: null` — no linked tracker issue → now `336`.

---

## 2. Technical Accuracy — ISSUES FOUND (resolved)

Verified against the codebase:

- ✅ `RUN_REPORT_SCHEMA_VERSION = 3` — the "(v3)" field list matches `run-report.ts`.
- ✅ Archive path `.e2e/archive/live/<scenario>/<ISO-ts>.<runId>.report.json` matches task.71's actual
  layout (`dogfood-cycle.ts` `ARCHIVE_ROOT`).
- ✅ `dogfood-cycle.ts:134` placeholder ("task.72 replaces this print with `live-report`") confirmed.
- ✅ `MAX_QA_CYCLES` (`qa-loop-check.ts`) and `MAX_ITER` (`develop-loop-check.ts`) both `= 5` and both
  `@mastra/core`-free — importable as source of truth.
- ✅ Reused modules `run-report.ts`, `e2e-report.ts`, `finding.ts`, `live-trend.ts` all confirmed
  `@mastra/core`-free — the strip-types constraint is achievable.
- ✅ `npm run e2e:findings` script exists.

**Important (resolved) — Hallucinated filename:** §2 cited `eval-report.ts` as an existing reporter. No
such file exists; the reporter is `src/mastra/evals/report.ts`, run via the `npm run eval-report` *script*
(it imports `@mastra/core`). Corrected in §2.

---

## 3. Implementation Plan Completeness — COMPLETE

Two low-risk phases with explicit file lists, concrete per-item changes, and dependencies. Files Summary
(6 rows) matches the phase bodies. `estimated_effort_hours: 6` is consistent with the rubric for this
scope (1 new module + specs + 2 script edits). No vague changes.

**Important (resolved) — Ambiguous return type:** §4 declared `findIssues(rows): Issue[]` while §3 said to
"reuse findings models from finding.ts". `finding.ts` exports `Finding` (not `Issue`), and `Issue` is
already overloaded (`bug-report.ts`, `GateIssue`, `QaIssue`). Resolved per Q2: new local `Anomaly` type,
`findAnomalies`.

---

## 4. Consistency & Completeness — CONSISTENT

Overview ↔ Implementation Plan ↔ Files Summary align. Success Criteria are measurable and map to the
scope. Testing Strategy is fixture-driven (correct — see below). No Mermaid diagrams present; not required
(the prose conveys the data shape and the anomaly rules clearly).

**Optional (resolved) — Local data absence:** `.e2e/archive/live/` is absent and `docs/testing/live-trend.jsonl`
is empty on a fresh checkout (task.71 archives live on the runner that produced them). SC#1 and the manual
test assumed local data. §8 now marks specs as the primary/authoritative surface, makes the manual test
data-dependent, and adds a required zero-rows spec (clean empty-set exit).

---

## 5. Risk & Rollback Assessment — ADEQUATE

Three risks identified with proportionate mitigations (small-N stats → print N + absolute-before-relative
rules; schema drift → version-tolerant loader; double-counting → runId dedupe + spec). Rollback is a
single-PR revert of pure read-side tooling — appropriate.

**Optional (resolved) — Cap source of truth:** §3 now instructs importing `MAX_QA_CYCLES`/`MAX_ITER`
rather than hardcoding `5`, so the cap rule tracks the pipeline's real constants.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 (all applied)
1. Correct `eval-report.ts` → `report.ts` (+ note it's the `eval-report` script and imports `@mastra/core`). §2.
2. Replace `findIssues(): Issue[]` with a new local `Anomaly` type + `findAnomalies`; drop the finding.ts-reuse claim. §3, §4, §6, §8, frontmatter.
3. Link the task to a GitHub issue (#336) — created, boarded, priority-mirrored, frontmatter + body link written.

### Consider (Optional) — 2 (all applied)
1. Mark specs as primary verification; make manual test data-dependent; add zero-rows spec. §8.
2. Import the real cap constants instead of hardcoding `5`. §3, §4.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (one wrong filename, now fixed)
- Implementation Clarity: 9/10 (return type now unambiguous)
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; all important/optional fixes applied.

**Justification:** The task's technical premises are verified accurate, the strip-types constraint is
genuinely satisfiable, and the two substantive ambiguities (anomaly type, wrong filename) are resolved.

---

## Next Steps

1. Follow the two-phase plan; keep new modules `@mastra/core`-free.
2. Write the fixture-driven specs first (including the zero-rows/empty-archive case).
3. Import `MAX_QA_CYCLES`/`MAX_ITER` for the cap rule.
4. Run `npm run typecheck && npm run lint && npm test` before PR.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-03
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.72.live-run-analytics-report/task.72.live-run-analytics-report.md`
- **Sources Consulted:** `run-report.ts`, `e2e-report.ts`, `report.ts`, `finding.ts`, `live-trend.ts`,
  `qa-loop-check.ts`, `develop-loop-check.ts`, `dogfood-cycle.ts`, `package.json`, epic.16, task.71
