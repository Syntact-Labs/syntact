# Task Review Report: Task 69 — develop-story e2e scenario baselines

**Reviewed:** 2026-07-02
**Review Depth:** Standard (with codebase verification)
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 8 recommendations implemented — 2026-07-02

---

## Executive Summary

Task 69 is a well-structured, template-compliant infrastructure task that extends the task.68 story
e2e runner with one committed baseline per story-specific terminal/gate path. Every referenced file and
symbol exists, and the task.68 fixture already pre-scaffolds several task.69 hooks. However, three plan
claims diverged from the actual code: the suspend/resume mechanism was under-specified (the runner is
single-shot), the "reuse the isolated harnesses' stub setups" instruction points at throwaway single-step
stubs rather than the real spine, and the bug-report scenario had no diffable baseline signal in the
current `RunReport` shape. All three were resolved via user decisions and applied to the document.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10 (post-fix)
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1: Output format
- **User Decision:** Comprehensive report
- **Impact:** This report saved to the task directory.

### Q2: Bug-report scenario — diffable signal
- **User Decision:** Add a stable `RunReport` field (`bugReportsEmitted`) + schema bump; update §4.
- **Impact:** §3, §4, §5, §6 Phase 2, §7, §9 updated to add the additive field and regenerate baselines.

### Q3: Suspend/resume runner-seam extension
- **User Decision:** In scope — clarify the plan.
- **Impact:** §4 in-scope expanded; §6 split into Phase 1a (seam) / 1b (registry); §7 Files Summary and
  §10 Risk corrected; the "reuse harness stubs" wording rewritten.

### Q4: GitHub issue linkage
- **User Decision:** Sync to GitHub.
- **Impact:** Issue [#331](https://github.com/Gamaroff/syntact/issues/331) created, added to the board,
  `github_issue: 331` + body link written to frontmatter.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan).
Filename follows `task.69.<name>.md` (DOTS + hyphens). Frontmatter valid: `type: task`, `description`,
`tags` (YAML list), `status`, `priority`, `estimated_effort_hours`. No unfilled placeholders.

- **Important (fixed):** `github_issue: null` — task was unlinked. Issue #331 created and linked per Q4.

---

## 2. Technical Accuracy

**Status:** ACCURATE (after corrections)
**Hallucinations Detected:** 0

Every referenced path/symbol was verified to exist: `scripts/e2e/run-e2e-file.ts`,
`src/mastra/evals/e2e-report.ts`, `.github/workflows/e2e.yml`, `src/mastra/evals/e2e/` (with a committed
`story-happy.baseline.json` from task.68), `review-clarifications-gate.harness.ts`,
`qa-clarifications-gate.harness.ts`, `qa-loop-body-step.ts`, `bug-report.ts`, and `resumeDevelopStoryRun`.
The fixture already exports task.69 hooks (`QA_CONCERNS_NONACTIONABLE`, `qaFixWritingUniqueFile`, story
branch constants).

- **Important (fixed) — §3/§10 "reuse the exact stub setups from the isolated harnesses":** The two
  clarification harnesses drive **throwaway single-step gate stubs** (their own throwaway workflow step
  that replicates the gate branch over a stubbed `clarifications`), NOT `createDevelopPipeline`. Their
  setups are not liftable wholesale. Corrected to: reuse the resume **payload/schema shapes** + suspend
  ids, and drive the real spine by making the fixture's stubbed `review`/`qa` outputs carry
  `clarifications`.
- **Optional (fixed) — bug-report filename:** §3 shorthand `story.{e}.{s}.bug.{N}.md` omitted the `.{slug}`
  segment; the real writer produces `${stem}.bug.${num}.${slug}.md`. Corrected.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (fixed)

- **Important (fixed) — suspend/resume seam under-specified:** `runStoryPipeline` is single-shot
  (`run.start(...)` → returns on first suspend); it has no `resumeDevelopStoryRun` logic. The `Scenario`
  interface and `FixtureBinding.runPipeline` seam carry no resume-payload or expected-suspend-point field.
  The original Phase 1 collapsed all of this into one bullet and the Files Summary omitted it. Split into
  **Phase 1a** (resume seam + `Scenario` resume surface + `reviewOut` fixture override + clarification/
  `top_issues` constants) and **Phase 1b** (registry). Files Summary now lists the fixture and
  `run-report.ts`.
- **Optional (fixed) — `buildStoryStubDescriptor` has no `reviewOut` override:** the `review` agent is
  hard-coded to `fixedStub('review', REVIEW_OUT)`, so the review-clarifications scenario cannot inject
  clarifications without a new override. Now called out in Phase 1a and §7.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (fixed)

- **Important (fixed) — bug-report scenario vs "reporter out of scope":** §4 marked reporter/schema
  changes out of scope, yet the bug-report success criterion ("assert the artifact") is not expressible —
  `RunReport.stable` captures status/terminalReason/gate/counters but **no emitted-artifact list**. Per Q2,
  added an additive `bugReportsEmitted` field to `RunReport.stable` (schema bump), populated in
  `buildRunReport`; §4/§5 amended to scope the aggregator (`e2e-report.ts`) as untouched while allowing
  this one single-run-contract field.
- **Optional (fixed) — Phase 3 / `e2e.yml` overstated as a modify:** the nightly job runs
  `npm run e2e:file -- --check`, and the runner loops **every** registered `Scenario`, so new scenarios run
  automatically on registration. §6 Phase 3 reframed as verification-only; §7 marks `e2e.yml` "no change
  expected."

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk section correctly flags the clarification suspend/resume as the MEDIUM unknown; the mitigation was
sharpened to reflect the real mechanism (drive the real spine; reuse only payload shapes) and to sequence
Phase 1a first with one green clarification scenario before registering the rest. Rollback plan (revert the
PR) is realistic; the added `bugReportsEmitted` field is additive and baselines regenerate in-PR.

- **Optional (not changed) — effort estimate:** `estimated_effort_hours: 6`. With the now-explicit runner
  seam + `Scenario` surface + fixture constants + `RunReport` field + 7 scenarios + baseline regeneration,
  6h is on the light side (rubric leans ~8–10h). Within tolerance and non-blocking; left as-is for the
  implementer to confirm.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 (all applied)
1. Decompose the suspend/resume runner-seam work (Phase 1a) — _Q3._
2. Correct the "reuse isolated harness stub setups" inaccuracy in §3/§10 — _Q3._
3. Resolve the bug-report diffable-signal gap via an additive `RunReport.stable` field — _Q2._

### Consider (Optional) — 4 (3 applied, 1 noted)
1. Add `reviewOut` override to `buildStoryStubDescriptor` — applied (Phase 1a/§7).
2. Reframe Phase 3/`e2e.yml` as verification-only — applied.
3. Correct bug-report filename shorthand (`.{slug}`) — applied.
4. Reconsider the 6h estimate — noted, left to implementer.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; all important issues resolved in-document.

**Justification:** The task now names the real driving mechanism, decomposes the flagged suspend/resume
risk into concrete seam work, and closes the bug-report assertion gap with a scoped additive field.

---

## Next Steps

1. Implement Phase 1a (resume seam + scenario surface + fixture constants); prove one clarification
   scenario green before registering the rest.
2. Add the `bugReportsEmitted` field + regenerate all baselines.
3. Verify the nightly `--check` gate auto-runs the story scenarios and the reporter aggregates them.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-02
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.69.develop-story-e2e-scenario-baselines/task.69.develop-story-e2e-scenario-baselines.md
- **Sources Consulted:** run-e2e-file.ts, develop-story-fullspine-fixture.ts, run-report.ts, e2e-report.ts,
  e2e.yml, review-clarifications-gate.harness.ts, qa-clarifications-gate.harness.ts, bug-report.ts
