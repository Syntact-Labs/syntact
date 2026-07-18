# Task Review Report: Task 81 — develop-task DoD-bookkeeping acceptance

**Reviewed:** 2026-07-06
**Review Depth:** Standard (with codebase verification)
**Task Status:** Planned
**Overall Assessment:** GOOD — accurate diagnosis, but scope needs firming and two claims must be reframed against the code

---

## Executive Summary

Task 81 is a well-diagnosed follow-on to task.80: every source reference and technical claim was verified against the actual code and holds up. Two things, however, change the shape of the work and were resolved with the user during review:

1. The `ac: FAIL` (unticked Success-Criteria checkbox) is **not** a develop-agent *compliance* gap — it is a **structural contradiction** between `computeAcDimension` (which counts *every* unchecked `- [ ]`, including the Success Criteria section) and the develop agent's FR6 write surface (which authorizes ticking only the *Progress Tracking* section, never the criteria section). No agent is authorized to tick Success-Criteria checkboxes, yet finalise requires them ticked.
2. The `format:check`-on-implementation-report fix **machinery already exists** — `workspace/format-artifacts.ts` `formatGeneratedArtifacts` (task.51) formats `*.implementation.*.md` with the consumer's formatter. The residual failure is a **sequencing** gap (finalise-time appends to the report are not re-formatted before the format:check), not an absent capability. This strikes scope option (b) — a fixture-local exclusion — as clearly wrong (the machine to format it already ships).

**Critical Issues:** 2 🚨 (both are *reframes* of existing scope, now decided)
**Important Issues:** 4 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 7/10 (→ 9/10 after applying the decided revisions below)
**Recommendation:** NEEDS REVISION → then READY (all revisions were decided during this review and are applied in §Fixes)

---

## User Decisions & Clarifications

### Q1 — Success-Criteria checkboxes (structural contradiction)
- **Decision:** **Stop gating on SC boxes.** `computeAcDimension` should count unchecked checkboxes *outside* the Success Criteria section only. SC becomes the read-only AC-equivalent (story parity: Acceptance Criteria are read-only and never checkbox-gated; the Tasks/Subtasks — for a task, *Progress Tracking* — checkboxes gate).
- **Impact:** Fixes the `ac: FAIL` root cause without touching the write surface and without weakening the DoD. Supersedes Success Criterion #2's "tick satisfied Success-Criteria checkboxes" framing.

### Q2 — `format:check` on the implementation report
- **Decision:** **Format the report on write** (deterministic), reusing the existing `formatGeneratedArtifacts` seam. Do **not** exclude it from the fixture.
- **Impact:** Benefits every consumer repo — the pipeline must never commit malformed markdown. Strikes scope option (b).

### Q3 — Progress Tracking authoring mechanism
- **Decision:** **Deterministic post-develop step** (scaffold `## Progress Tracking` from `devAgentRecord` + `filesModified` if the develop agent skipped it), mirroring the lint/format gates. Aligns with the project's "enforce via gate, not instruction" philosophy.
- **Impact:** Removes the "investigate whether it needs…" hedge in scope §3 In(1) — the mechanism is chosen.

### Q4 — Output format
- **Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND

The task uses a lightweight structure (Overview / Goal / Scope / Success Criteria / Reference). For a task that will itself run through `develop-task`, several template sections are absent:

#### Important
- **No `## Progress Tracking` section.** `computeAcDimension` (`finalise-ac.ts:80–82`) FAILs `ac` for a task lacking a `## Progress Tracking` heading. When task.81 is itself developed via develop-task, finalise will flag its absence — the very bug being fixed. The deterministic post-develop step (Q3) will author it at run time, but a stub section belongs in the template now.
- **No Implementation Plan (phased), Files Summary, Testing Strategy, Risk Assessment, or Rollback Plan.** Scope §3 is explicitly "indicative — firm up at review"; this review firms it up (below). The develop agent otherwise has to infer phases and touched files.
- **No tracker linkage.** `TRACKER=github`; frontmatter has no `github_issue`. Flag as Important — run `/sync-github-task` to create + link the issue (not created unprompted).

#### Optional
- OKF frontmatter is conformant (`type: task`, `description`, `tags`, `status`, `priority` all present).

---

## 2. Technical Accuracy

**Status:** ACCURATE — hallucinations detected: 0

Every source reference was opened and verified:

| Claim | Verified |
|---|---|
| `taskAgentFragments` / `Progress Tracking` / `Implementation Record` affordance exists | ✅ `instruction-templates.ts:53–62` (`SectionLabels`), `:79–82` (`criteriaLabel`) |
| finalise AC dimension is advisory + heading-tolerant (task.61) | ✅ `finalise-ac.ts:16`, `:52–57`, `:78–83` |
| qa-loop format gate runs the repo's own `format:check` | ✅ `format-gate.ts:40–43` |
| qa-fix excludes the work-item dir (incl. impl report) from its diff | ✅ `qa-loop-diff.ts:21–26` |
| Parent diagnosis file exists | ✅ `task.80.diagnosis.1.qa-gate-recovery.md` |

**One material omission (not an inaccuracy):** the task does not mention that `workspace/format-artifacts.ts` (task.51) **already** formats `*.implementation.*.md` with the consumer's formatter, and is already called from `format-gate.ts`, `commit-step.ts`, `create-pr-step.ts`, and `qa-loop-body-step.ts`. This reframes scope §3 In(2) from "build format-on-write" to "re-sequence the existing seam so the finalise-time report append is covered" (see §4).

---

## 3. Implementation Plan Completeness (firmed up during review)

The task had no phased plan. Based on the decided answers, the recommended plan is:

- **Phase 1 — `ac` gate: stop counting Success-Criteria checkboxes** (`finalise-ac.ts`, `computeAcDimension`). Count unchecked `- [ ]` *outside* the Success Criteria section only (strip the criteria section before the `unchecked` match, same way fenced code blocks are already stripped at `:42`). Add/extend `finalise-ac.spec.ts` cases: unchecked SC box ⇒ PASS; unchecked Progress Tracking box ⇒ FAIL. **Risk: Low.**
- **Phase 2 — Deterministic Progress Tracking authoring** (post-develop step, mirroring lint/format gates). If `## Progress Tracking` is absent after the develop agent runs, scaffold it from `devAgentRecord` + `filesModified`. **Risk: Low–Medium** (new step in the spine; needs a strip-safe helper + spec, per the test-runner-strip-types constraint).
- **Phase 3 — Format the impl report on write.** Re-sequence so `formatGeneratedArtifacts` runs on the report *after* the finalise-time append (`finalise-step.ts:219–227` `ensureReportForStory` / `appendStageTransition({ stage: 'finalise' })`) and *before* the format:check that evaluates it — or make the append helpers emit already-formatted markdown. Reuse the existing seam; do not add a formatter. **Risk: Low.**
- **Phase 4 — Benchmark + regression.** Fresh committed-SHA multi-LLM `dogfood-task1` run (deepseek-v4-pro + gemini-2.5-pro) ≥ ~5/6; confirm `dogfood-story1` still 6/6. **Risk: Low.**

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (now reconciled)

#### Critical (reframes — resolved)
- **C1 — SC #2 contradicts the correct fix and the read-only-criteria invariant.** "make the develop agent reliably tick satisfied Success-Criteria checkboxes" cannot be satisfied without extending the write surface into the criteria section (which is read-only everywhere else). Per Q1, the fix is in `computeAcDimension`, not the develop agent. Rewrite SC #2 (applied in §Fixes).
- **C2 — Scope §3 In(2) option (b) is dead on arrival.** "scope the fixture's `format:check` to exclude `*.implementation.*.md`" is a fixture-local band-aid, and the machinery to format the report (task.51 `formatGeneratedArtifacts`) already ships. Strike option (b); keep only format-on-write (applied in §Fixes).

#### Important
- **I1 — "Investigate whether it needs a deterministic enforcement step" (scope §3 In(1))** is now decided (Q3): it does. Remove the hedge.
- **I2 — SC #1 model list** (`deepseek-v4-pro` + `gemini-2.5-pro`) should be confirmed against the live `MODEL_TIER_*` config at benchmark time (`.env` can mask committed defaults — a known gotcha).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE for a low-risk, code-local task.

- All three code changes are additive/behaviour-narrowing on the *pipeline's own* DoD bookkeeping — no consumer-facing surface, no schema/API/migration.
- **Rollback:** revert the `computeAcDimension` predicate, the post-develop step registration, and the report-format re-sequencing independently — each is a self-contained diff behind its own spec.
- **Guardrail:** Success Criterion #4 (no DoD/QA-gate weakening) is preserved *because* the fix moves the gate boundary to match what agents are authorized to produce, rather than blindly ticking boxes. The regression SC (#5, develop-story 6/6) is the correct backstop.

---

## Summary of Recommendations

### Must Fix (Critical) — 2
1. Reframe SC #2: the develop agent authors **Progress Tracking**; Success-Criteria checkboxes are no longer acceptance-gated (fix lives in `computeAcDimension`). *(Q1)*
2. Strike scope option (b); keep format-on-write via the existing `formatGeneratedArtifacts` seam. *(Q2)*

### Should Fix (Important) — 4
1. Remove the "investigate whether…" hedge — deterministic post-develop enforcement is chosen. *(Q3)*
2. Add a `## Progress Tracking` stub section to the task doc (finalise-ac requires it).
3. Note that task.51 `format-artifacts.ts` already exists — scope is *re-sequencing*, not a new formatter.
4. Add the tracker link (`/sync-github-task`) — no `github_issue` in frontmatter.

### Consider (Optional) — 3
1. Confirm SC #1 model IDs against live `MODEL_TIER_*` at benchmark time.
2. Add a short Files Summary / Testing Strategy to the plan.
3. A small decision flowchart ("which checkboxes gate acceptance") would aid future readers — optional.

---

## Implementation Readiness Assessment

**Score:** 7/10 (→ 9/10 after applying the decided revisions)

- Template Compliance: 6/10
- Technical Accuracy: 9/10
- Implementation Clarity: 7/10 (firmed up here)
- Consistency: 6/10 (SC #2 / option-b contradictions — now resolved)
- Risk Management: 7/10

**Confidence:** High — the diagnosis is empirically grounded (task.80 re-benchmark) and every reference verified.

**Recommendation:** ⚠️ **NEEDS REVISION** → the revisions are decided and applied in this pass, promoting the task to **READY TO IMPLEMENT**.

---

## Review Metadata

- **Reviewer:** Claude (review-task)
- **Review Date:** 2026-07-06
- **Task File:** `docs/tasks/task.81.develop-task-dod-bookkeeping-acceptance/task.81.develop-task-dod-bookkeeping-acceptance.md`
- **Code consulted:** `finalise-ac.ts`, `instruction-templates.ts`, `format-gate.ts`, `qa-loop-diff.ts`, `workspace/format-artifacts.ts`, `steps/finalise-step.ts`
- **Branch:** `feature/task.81.develop-task-dod-bookkeeping-acceptance` (from `develop`)
