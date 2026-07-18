# Task Review Report: Task 80 — develop-task acceptance reliability

**Reviewed:** 2026-07-06
**Review Depth:** Standard (with 2 parallel code/evidence verification agents)
**Task Status:** Planned
**Overall Assessment:** NEEDS IMPROVEMENT — evidence is solid, but the root-cause diagnosis in the title/§2 is contradicted by the code.

> **Implementation Status**: ✅ All 1 critical + 3 important recommendations implemented — 2026-07-06. Task doc reframed to QA-gate root cause, Success Criteria added, §4 Q2 resolved, gate quote corrected, §5 reordered.

---

## Executive Summary

The benchmark evidence is exact and fully corroborated, and the task points at a real, reproducible reliability gap (task path 3/8 vs story path 6/6). However, the task's **central diagnosis is wrong**: it attributes non-acceptance to the finalise DoD gate blocking on unchecked AC checkboxes and an absent Progress Tracking section. Those checks have been **advisory-only since task.52** — they never block acceptance. The **sole** acceptance blocker is the QA gate, and 100% of the observed task-path failures were QA-gate-driven. The task also asks an investigation question (§4 Q2, "port the task.61 affordance") that is already answered: the task and story paths are the same factory-built pipeline, so the affordance is structurally shared.

**Critical Issues:** 1 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness (before fixes):** 6/10
**Recommendation:** NEEDS REVISION → becomes READY once the reframe + Success Criteria fixes land.

---

## User Decisions & Clarifications

**Q1 — Root-cause reframe.** _Decision:_ **Reframe to QA-gate root cause.** Rewrite title/§2/§4 so the primary failure mode is "QA gate reaches CONCERNS/FAIL and qa-fix can't recover (worse under gemini)"; demote DoD bookkeeping to a secondary, explicitly-advisory (non-blocking since task.52) artifact-quality concern.

**Q2 — Success Criteria.** _Decision:_ **Add measurable criteria** — a numeric acceptance target (≥ ~5/6 across both models) plus concrete investigation deliverables.

**Q3 — §4/§5 scope.** _Decision:_ **Update Q2 + add QA-judge probe** — replace the "port affordance" question with the resolved finding (parity is structural), and add an explicit question on whether gemini's QA-gate FAIL is an output-shape / QA-judge-keying issue vs genuinely thinner implementation.

---

## Verification Method

Two read-only agents verified every external claim:

- **Evidence agent** — `docs/testing/live-trend.jsonl`, task.78 implementation report, `.e2e/archive/` presence, prior-task existence.
- **Code agent** — finalise gate logic in `src/mastra/pipelines/**/finalise-*.ts`, the shared `createDevelopPipeline` factory, and the task-vs-story descriptor wiring.

---

## 1. Technical Accuracy

**Status:** ISSUES FOUND — 1 critical misdiagnosis; benchmark evidence otherwise exact.

### 🚨 Critical (Misdiagnosis)

- **The finalise DoD gate does NOT block acceptance on unchecked AC checkboxes / absent Progress Tracking.** Since **task.52** (gate-authoritative acceptance), the AC dimension is advisory only.
  - `finalise-ac.ts:15-17` documents it as "Advisory only: acceptance stays gate-authoritative."
  - `finalise-step.ts:245` — the accept/reject verdict comes **solely** from `acceptByGate(gate)`; the AC dimension feeds `evaluateAcceptance(...)` as `advisory` only (`finalise-step.ts:246`) and is logged as `advisoryGaps` (`finalise-step.ts:257`).
  - `bail()` on non-acceptance uses only the **gate** gaps (`finalise-step.ts:264-288`).
  - **Self-corroborating:** the task's own evidence line (§2) labels the checkbox/Progress-Tracking items `advisoryGaps=` and the blocking reason `gateGaps=QA gate: FAIL` — i.e. at the frozen benchmark SHA they were *already* advisory.
  - **Failure-mode breakdown (from `.e2e/archive` via live-trend.jsonl):** all 5 task-path failures were QA-gate-driven — deepseek `:5,:7` = `concerns-unfixable`/CONCERNS; gemini `:9` = `concerns-unfixable`/CONCERNS, `:11,:13` = `non-acceptance`/FAIL. **Zero** were caused by DoD bookkeeping.
  - **Impact:** as written, the task directs an implementer to harden checkbox/section completion — which cannot change acceptance — while the real lever (QA-gate CONCERNS/FAIL recovery) is framed as secondary.
  - **Fix (per Q1):** reframe title + §2 so QA-gate CONCERNS/FAIL recovery is the primary failure mode; mark DoD bookkeeping as advisory/non-blocking (artifact quality only).

### ✅ Confirmed accurate

- Benchmark numbers match **exactly**: deepseek task 3/5, gemini task 0/3, story 3/3 & 3/3 (6/6), task 3/8 total (`live-trend.jsonl`, 14 frozen rows @ `frameworkSha:7978c86`).
- task.78 implementation report corroborates "task path is the weak link" and both failure modes (`task.78.implementation.1…md:45,52-54`).
- Prior tasks 43 / 55 / 58 / 61 all exist with titles matching the task's characterization.
- `.e2e/archive/live/dogfood-task1/` is present-but-gitignored (`.gitignore:36`) — the "runner-local" label is accurate.

### ⚠️ Important

- **§4 Q2 is already answered.** develop-task and develop-story are both `createDevelopPipeline(descriptor)` (`develop-task-workflow.ts:14`, `develop-story-workflow.ts:16`); the doc-completion affordance lives in the shared instruction builder (`instruction-templates.ts:211-236`) parametrized by `taskAgentFragments`. There is **nothing to port** — parity is structural. task.61 did not *add* this affordance; its actual fix was a heading-regex tolerance in `computeAcDimension` (`finalise-ac.ts:54`). _Fix (per Q3):_ replace Q2 with this resolved finding.
- **Quoted gate message is truncated.** §2 quotes "gate must be PASS or WAIVED to accept"; the real string is "…PASS or WAIVED **(with active waiver)** to accept" (`finalise-output.ts:136`). Minor, but it's presented as a verbatim quote.

---

## 2. Template Structure & Frontmatter Compliance

**Status:** ACCEPTABLE for a spike; some gaps.

### Frontmatter (OKF)

- ✅ `type: task` present; `description` present; `tags` a valid YAML list; `status: planned` (correct project vocabulary); `estimated_effort_hours: 8`.
- 💡 No `updated` field (siblings like task.78 carry one). Optional.
- 💡 No `github_issue` / `jira_key`. **Not a real gap** — sibling tasks (task.78, task.79) also carry none; unlinked task frontmatter is the local convention. No tracker sync recommended.

### Structure

- 💡 As an investigation shell the task omits many template sections (Implementation Plan phases, Files Summary, Testing Strategy, Risk Assessment, Rollback Plan, Progress Tracking). Acceptable given the task self-labels scope "indicative — firm up at review" and defers questions to review — **except Success Criteria** (see below).

### ⚠️ Important — no Success Criteria

The task has no measurable acceptance/success section. For a doc heading into develop-task, that leaves acceptance undefined. _Fix (per Q2):_ add a Success Criteria section with a numeric target + investigation deliverables.

---

## 3. Consistency & Completeness

**Status:** Internally consistent except where the misdiagnosis propagates.

- The §2 evidence table, §3 Goal, and §6 References are consistent with each other and with the archive.
- The inconsistency is between the **title/§2 narrative** ("DoD gate blocks") and the **evidence line it quotes** (`advisoryGaps` vs `gateGaps`) — the reframe (Q1) resolves this.
- §5 Scope "In" lists "AC checkbox ticking + required sections" first — reorder so QA-gate-FAIL recovery leads, matching the reframe.

---

## 4. Risk & Rollback

**Status:** N/A for an investigation task. No code-change risk until scope firms up. A rollback section is not required at this stage; add one if/when the task lands a pipeline or fixture change.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. Reframe title + §2 failure-mode #1: QA-gate CONCERNS/FAIL recovery is primary; DoD bookkeeping is advisory/non-blocking since task.52 (artifact quality only).

### Should Fix (Important) — 3
1. Add a Success Criteria section (numeric target ≥ ~5/6 both models + investigation deliverables).
2. §4 Q2: replace "port the task.61 affordance" with the resolved finding (parity is structural; nothing to port) and add the QA-judge output-shape-vs-thinner-impl probe.
3. Fix the truncated gate-message quote in §2 ("…(with active waiver) to accept").

### Consider (Optional) — 4
1. Reorder §5 "In scope" so QA-gate recovery leads.
2. Add `updated: 2026-07-06` to frontmatter.
3. Note in §6 that the archive is runner-local/gitignored (so the implementer knows to reproduce, not `git log`).
4. Add a one-line pointer to `finalise-ac.ts` / `finalise-step.ts` in References so the implementer starts from the gate code.

---

## Implementation Readiness Assessment

**Score (before fixes):** 6/10

- Evidence Accuracy: 10/10
- Root-cause Accuracy: 3/10 (misattributed)
- Investigation Clarity: 6/10
- Acceptance Measurability: 4/10 (no Success Criteria)
- Scope Currency: 5/10 (one stale question)

**Recommendation:** ⚠️ **NEEDS REVISION** → **READY TO IMPLEMENT** once the Critical reframe and the Success Criteria + §4 fixes land. The underlying work is real and well-evidenced; the doc just needs to point the implementer at the correct root cause.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-06
- **Task File:** `docs/tasks/task.80.task-path-acceptance-reliability/task.80.task-path-acceptance-reliability.md`
- **Code consulted:** `src/mastra/pipelines/{develop-task,develop-story,finalise}/*.ts` (finalise-ac, finalise-step, finalise-output, finalise-deterministic, create-develop-pipeline, instruction-templates, task/story descriptors & fragments)
- **Evidence consulted:** `docs/testing/live-trend.jsonl`, `task.78.implementation.1…md`, `.e2e/archive/live/dogfood-task1/` (runner-local)
