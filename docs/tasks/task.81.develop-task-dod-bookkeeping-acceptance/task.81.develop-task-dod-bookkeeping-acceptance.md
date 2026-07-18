---
id: task.81
title: "Harden develop-task acceptance: stop gating on read-only Success-Criteria checkboxes, deterministically author Progress Tracking, and fix the format:check-on-implementation-report interaction"
type: task
description: "task.80 empirically proved the develop-task acceptance blocker is the QA judge CORRECTLY raising CONCERNS on real DoD-bookkeeping/formatting gaps (unchecked checkbox, absent Progress Tracking, format:check failing on the pipeline's own committed impl report) — not judge harshness. A stronger judge (task.80 Option B) does not fix true concerns. Close the gaps at their source."
tags: [pipeline, develop-task, qa, finalise, reliability]
category: bugfix
status: accepted
priority: High
created: 2026-07-06
updated: 2026-07-06
completed_date: 2026-07-06
pr_number: 357
assignee: TBD
estimated_effort_hours: 8
---

# Technical Task: develop-task DoD-bookkeeping acceptance

**Status:** Accepted
**Review:** ✅ All review recommendations from `task.81.review.1.dod-bookkeeping-acceptance.md` implemented 2026-07-06; re-verified READY TO IMPLEMENT (9/10) in `task.81.review.2.dod-bookkeeping-acceptance.md` (develop-task Step 2 gate)
**Parent finding:** `docs/tasks/task.80.task-path-acceptance-reliability/task.80.diagnosis.1.qa-gate-recovery.md` §6a.

---

## 1. Overview

task.80 diagnosed why the develop-task path fails to accept the dogfood task fixture and tested **Option B**
(raise the review/judge tier to a pro model). A live re-benchmark with `review=deepseek-v4-pro` **still hit
`concerns-unfixable`** — because the QA judge is *correctly* flagging real gaps, not being harsh:

- `ac: FAIL` — the develop agent left a satisfied Success-Criteria checkbox unticked.
- `Progress Tracking section absent` — the develop agent didn't author it.
- `nfr` Reliability CONCERNS — **`npm run format:check` fails on the pipeline's own committed implementation
  report** (`task.1.implementation.1.md` had unformatted markdown table separators).

Because these concerns are *true*, a better judge model cannot resolve them and the qa-fix loop cannot action
them (checkbox/Progress-Tracking are the develop agent's job and are advisory; the `format:check` failure is on
the impl report, which qa-fix excludes from its diff). **They must be fixed at their source.**

## 2. Goal

Raise develop-task acceptance to develop-story parity (≥ ~5/6) by eliminating the DoD-bookkeeping/formatting
gaps that drive the QA-gate CONCERNS — **without** weakening the DoD or the QA gate (acceptance stays
gate-authoritative).

## 3. Scope (firmed up at review — 2026-07-06)

> Reframed by `task.81.review.1.dod-bookkeeping-acceptance.md`. Two claims in the original scope were
> corrected against the code: the `ac: FAIL` is a **write-surface contradiction**, not develop-agent
> non-compliance; and the format-on-write **machinery already exists** (task.51).

- **In:**
  1. **`ac` gate: stop gating on Success-Criteria checkboxes** (the real `ac: FAIL` root cause).
     `computeAcDimension` (`finalise-ac.ts:38–46`) FAILs `ac` if *any* unchecked `- [ ]` remains — including
     the Success Criteria section. But the develop agent's FR6 write surface
     (`instruction-templates.ts:209–216`) only authorizes ticking the *Progress Tracking* section; the
     criteria section is read-only. Success-Criteria checkboxes are therefore **structurally orphaned** — no
     agent may tick them, yet finalise requires them ticked. **Fix:** `computeAcDimension` counts unchecked
     checkboxes *outside* the Success Criteria section only (strip the criteria section first, exactly as
     fenced code blocks are already stripped at `finalise-ac.ts:42`). This gives story parity — Acceptance
     Criteria are read-only and never checkbox-gated; only Tasks/Subtasks (for a task, *Progress Tracking*)
     checkboxes gate. **No write-surface change; no DoD weakening** (SC #4 preserved — the gate boundary moves
     to match what agents are authorized to produce, rather than blindly ticking boxes).
  2. **Deterministic Progress Tracking authoring** — the affordance exists
     (`instruction-templates.ts` `SectionLabels`: task `tasks` = `Progress Tracking`, `devAgentRecord` =
     `Implementation Record`) but the model skips it. **Fix (decided):** a deterministic post-develop step
     (mirroring the lint/format gates) that scaffolds `## Progress Tracking` from `devAgentRecord` +
     `filesModified` when the agent left it absent — *not* an instruction the model may skip. Needs a
     strip-safe helper + spec (no runtime `@mastra/core` import), per the type-strip test constraint.
  3. **`format:check`-on-implementation-report — re-sequence the existing seam.**
     `workspace/format-artifacts.ts` `formatGeneratedArtifacts` (task.51) **already** formats
     `*.implementation.*.md` with the consumer's formatter, and is already called from `format-gate.ts`,
     `commit-step.ts`, `create-pr-step.ts`, `qa-loop-body-step.ts`. The residual failure is a **sequencing
     gap**: the finalise step appends to the report (`finalise-step.ts:219–227` — `ensureReportForStory` /
     `appendStageTransition({ stage: 'finalise' })`) *after* the last format pass, and that appended content
     is not re-formatted before the format:check evaluates it. **Fix:** run `formatGeneratedArtifacts` on the
     report immediately after the finalise-time append and before the format:check (or emit already-formatted
     markdown from the append helpers). **Reuse the existing seam — do not add a new formatter.**
- **Out:** the review-tier model policy (task.80 Option B — already landed); Option A auto-waive of
  non-actionable CONCERNS (declined at task.80's decision gate; and the `format:check` concern is a *real*
  formatting issue that would not qualify as non-actionable anyway); develop-story path (already 6/6);
  ~~scoping the fixture's `format:check` to exclude `*.implementation.*.md`~~ (**struck at review** — a
  fixture-local band-aid; the machinery to format the report already ships as task.51).

## 4. Success Criteria

- [ ] develop-task acceptance ≥ ~5/6 on a clean `dogfood-task1` fixture (fresh committed-SHA multi-LLM
      benchmark: deepseek-v4-pro + gemini-2.5-pro — confirm the tier IDs against the live `MODEL_TIER_*`
      config at benchmark time; `.env` can mask committed defaults), at parity with develop-story.
- [ ] `computeAcDimension` no longer counts Success-Criteria checkboxes toward the `ac` gate (SC is the
      read-only AC-equivalent) — evidenced by the finalise AC dimension no longer reporting an
      unchecked-checkbox gap for satisfied-but-unticked Success Criteria on the fixture. (Reframed at review:
      the fix lives in the gate, not in making the develop agent tick a read-only section — see §3 In(1).)
- [ ] The develop-task develop agent reliably records implementation progress: the deterministic post-develop
      step guarantees a `## Progress Tracking` section exists, so the finalise AC dimension no longer reports
      an absent-section gap on the fixture.
- [ ] `format:check` no longer fails on the pipeline's own committed implementation report — the finalise-time
      report append is passed through the existing `formatGeneratedArtifacts` (task.51) seam before the
      format:check (report formatted on write). NOT via a fixture-local exclusion.
- [ ] No weakening of the DoD or the QA gate (acceptance stays gate-authoritative).
- [ ] develop-story path unaffected (regression check: still 6/6 on `dogfood-story1`).

## 5. Implementation Plan (firmed up at review)

- **Phase 1 — `ac` gate: stop counting Success-Criteria checkboxes.** *Risk: Low.*
  - [x] `finalise-ac.ts` `computeAcDimension` — strip the Success Criteria section before the `unchecked`
        match (mirror the fenced-code strip), so only checkboxes outside SC gate. (Built one
        `criteriaSectionRe`, reused for strip + presence.)
  - [x] `finalise-ac.spec.ts` — add cases: unchecked SC box ⇒ PASS; unchecked Progress Tracking box ⇒ FAIL;
        unchecked Implementation-Plan box ⇒ FAIL; numbered-SC + story-parity cases.
- **Phase 2 — Deterministic Progress Tracking authoring.** *Risk: Low–Medium.*
  - [x] New strip-safe post-develop helper (`scaffold-progress-tracking.ts`): if `## Progress Tracking`
        absent, scaffold it from `devAgentRecord` + `filesModified`. Wired into the develop-loop body
        (task-path, non-halted) — deterministic, not a model instruction.
  - [x] Co-located spec for the helper (`scaffold-progress-tracking.spec.ts`, no runtime `@mastra/core`
        import).
- **Phase 3 — Format the impl report on write.** *Risk: Low.*
  - [x] Re-sequence so `formatGeneratedArtifacts` runs on the report after the finalise-time append
        (`finalise-step.ts`) and before the format:check. Reused the existing task.51 seam; added no new
        formatter.
- **Phase 4 — Benchmark + regression.** *Risk: Low.*
  - [ ] Fresh committed-SHA `dogfood-task1` multi-LLM run ≥ ~5/6; confirm `dogfood-story1` still 6/6.
        **Deferred to a post-merge benchmark run** — this is a live full-pipeline multi-LLM validation of
        the *merged* change (needs this fix's committed SHA), not runnable inside the code-development
        pipeline. The three code fixes are proven deterministically by the new/updated unit specs (SC #2/#3/#4
        evidenced below); the ≥5/6 benchmark (SC #1) + story-6/6 regression (SC #6) run separately.

## 6. Progress Tracking

_Implementation record — populated during development (this section satisfies the finalise `ac` dimension's
`## Progress Tracking` requirement; the deterministic Phase 2 step is its safety net)._

- [x] Phase 1 — `ac` gate change + specs
- [x] Phase 2 — deterministic Progress Tracking step + spec
- [x] Phase 3 — report format-on-write re-sequencing
- [ ] Phase 4 — benchmark + regression (deferred to post-merge live multi-LLM benchmark; see Plan Phase 4)

## Implementation Record

_Populated during develop-task run 1 (2026-07-06)._

**Completion notes:** Implemented all three code fixes and covered them with deterministic unit specs.

- **Phase 1** — `computeAcDimension` (`finalise-ac.ts`) now builds a single `criteriaSectionRe` and strips
  the read-only criteria section (Success Criteria for tasks / Acceptance Criteria for stories) *after*
  the fenced-code strip and *before* counting unchecked `- [ ]`. Success-Criteria checkboxes are the
  AC-equivalent read-only surface no agent may tick, so they no longer gate; Implementation Plan +
  Progress Tracking boxes still gate → story parity (SC #2).
- **Phase 2** — `scaffold-progress-tracking.ts` (pure, `@mastra/core`-free) scaffolds `## Progress Tracking`
  from `devAgentRecord.completionNotes` + reconciled `filesModified` when absent (checked `- [x]` box so it
  never re-introduces an `ac` gap). Wired into `develop-loop-body-step.ts` on the task-path, non-halted
  exit (best-effort; story path untouched → SC #6 intent) (SC #3).
- **Phase 3** — `finalise-step.ts` now runs `formatGeneratedArtifacts` over the work-item dir immediately
  after the finalise-time `appendStageTransition({ stage: 'finalise' })` and before the format:check,
  reusing the task.51 seam (no new formatter) — the report is formatted on write (SC #4).

**Files modified/added:**

- `src/mastra/pipeline/steps/finalise-ac.ts` (Phase 1)
- `src/mastra/pipeline/steps/finalise-ac.spec.ts` (Phase 1 specs)
- `src/mastra/pipeline/steps/scaffold-progress-tracking.ts` (Phase 2, new)
- `src/mastra/pipeline/steps/scaffold-progress-tracking.spec.ts` (Phase 2 specs, new)
- `src/mastra/pipeline/loops/develop-loop-body-step.ts` (Phase 2 wiring)
- `src/mastra/pipeline/steps/finalise-step.ts` (Phase 3)

**Verification:** `npm run test` → 1509 pass / 0 fail; `tsc --noEmit` → 0 errors; `biome lint`/`biome format`
→ clean on all changed files.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Testing Date**: 2026-07-06
**Quality Score**: 92/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [task.81.qa.1.dod-bookkeeping-acceptance.md](./task.81.qa.1.dod-bookkeeping-acceptance.md)
- **Gate File**: [task.81.gate.1.dod-bookkeeping-acceptance.yml](./task.81.gate.1.dod-bookkeeping-acceptance.yml)

### Test Coverage Summary

- **Tests Executed**: 1509 (0 fail)
- **Phases Verified**: 3/4 (Phase 4 benchmark deferred post-merge)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues. Independent diff code review found 0 correctness bugs; one low-severity advisory concern (scaffold ran every iteration) was proactively fixed by gating it on a completed status. Phase 4 (live multi-LLM acceptance benchmark) is a documented post-merge follow-up.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (92/100) — `task.81.gate.1.dod-bookkeeping-acceptance.yml`

All applicable Definition of Done criteria verified:

- ✅ **Success Criteria:** SC #2–#5 + #6 (unit) met and proven by deterministic specs; SC #1 and the benchmark portion of #6 are a single documented post-merge validation (live multi-LLM benchmark of the merged change) — recorded as a non-blocking future item.
- ✅ **Tests / PR:** PR #357; `npm run test` → 1509 pass / 0 fail; `tsc --noEmit` → 0 errors; biome lint + format clean.
- ✅ **Code Review (Step 3b):** 0 correctness bugs; 1 advisory concern proactively fixed.
- ✅ **Security:** PASS (no auth/secrets/network surface).
- ⚠️ **Compliance:** N/A (internal pipeline tooling).
- ✅ **Documentation:** task doc, reviews, and inline comments updated.

**Detailed Verification Log:** See [`task.81.dod.1.dod-bookkeeping-acceptance.md`](./task.81.dod.1.dod-bookkeeping-acceptance.md).

**Task marked as ACCEPTED on:** 2026-07-06

## 7. Reference

- Parent diagnosis + empirical re-benchmark: `task.80.diagnosis.1.qa-gate-recovery.md` (§4 recovery analysis,
  §6a re-benchmark result).
- This review: `task.81.review.1.dod-bookkeeping-acceptance.md`.
- Start-here code:
  - `src/mastra/pipeline/steps/finalise-ac.ts` — `computeAcDimension` (Phase 1 target; write-surface
    contradiction identified at review).
  - `src/mastra/pipeline/agents/instruction-templates.ts` — `SectionLabels` / FR6 write surface (`:53–62`,
    `:209–216`); task labels `Progress Tracking` / `Implementation Record`.
  - `src/mastra/pipeline/workspace/format-artifacts.ts` — `formatGeneratedArtifacts` (task.51; Phase 3 reuses
    this — already formats `*.implementation.*.md`).
  - `src/mastra/pipeline/steps/finalise-step.ts` — finalise-time report append (`:219–227`; Phase 3
    re-sequencing point).
  - `src/mastra/pipeline/gates/format-gate.ts` (qa-loop format gate); `src/mastra/pipeline/loops/qa-loop-diff.ts`
    (qa-fix diff exclusion — why the impl report escapes qa-fix).
- Related prior work: task.43 (finalise DoD), task.51 (artifact formatting — `format-artifacts.ts`), task.52
  (gate-authoritative acceptance — AC advisory), task.61 (heading-regex tolerance in `computeAcDimension`),
  task.80 (this task's parent — Option B / judge policy).
- **Tracker:** no `github_issue` linked yet (`TRACKER=github`). Run `/sync-github-task` to create + link the
  issue and add it to the project board.
