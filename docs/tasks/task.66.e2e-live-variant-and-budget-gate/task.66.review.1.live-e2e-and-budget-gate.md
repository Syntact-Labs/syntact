# Task Review Report: Task 66 — live e2e variant + budget/tolerant gate

> **Implementation Status**: ✅ All 4 critical+important recommendations implemented — 2026-07-02

**Reviewed:** 2026-07-02
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD (strong plan; a few technical-accuracy corrections applied)

---

## Executive Summary

Task 66 is a well-scoped, well-sourced continuation of the closed-loop eval framework (task.64 → task.65 → task.66). Codebase verification confirmed the task is **not started** (all three deliverables absent) and that its technical claims are unusually accurate — **every `scripts/pipeline.ts` line reference matches the current code exactly** (`buildInput` L108, `createRun` L164, `includeState` L171, `classifyRunOutcome` L224, `formatRunTokenUsage` L229), the `RunReport` schema already accepts `variant: 'live'`, and `NON_ACCEPT_TERMINAL_REASONS`, `harness.yml`'s gate pattern, and the free `e2e:live` script name all check out.

Three technical-accuracy gaps were found and corrected: (1) the `buildRunReport` call shorthand understated the required `meta`; (2) the teardown was described as "reuse the deny-teardown pattern" when no such reusable pattern exists (it must be built new); (3) the budget-ceiling config source was unspecified. The task was also unlinked from a tracker issue.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️ (all fixed)
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 — Teardown mechanism (Technical/Implementation)
- **Decision:** `git push origin --delete <branch>` (authed via `CRED_GAMAROFF_GIT_TOKEN`) + `git checkout -- docs/` in the dogfood clone. Plan updated to say **build new**, not "reuse".
- **Impact:** Corrects a material under-scoping — verification showed `workspace/cleanup.ts` sweeps only the *local* clone dir; nothing deletes a *pushed remote* branch, and the fixture reset is a manual precondition comment today.

### Q2 — Budget ceiling config source (Technical)
- **Decision:** Pass ceilings as a param to `diffRunReport` — `diffRunReport(baseline, actual, { mode, budget: { maxDurationMs, maxTokens } })`. Runner/workflow supplies the numbers.
- **Impact:** Resolves the unspecified "≤ configured ceiling" in Phase 1; keeps the ceiling out of the committed baseline fixtures.

### Q3 — Tracker linkage (Structure)
- **Decision:** Sync to GitHub. Created issue [#326](https://github.com/Gamaroff/syntact/issues/326), added to project board 2, wrote `github_issue: 326` to frontmatter + body cross-reference link.
- **Impact:** Task now trackable in PM tooling.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

- ✅ OKF frontmatter conformant: `type: task`, `description`, `tags` (list), `status`, `priority`, `estimated_effort_hours` all present and well-formed.
- ✅ Filename follows `task.{n}.{descriptive-name}.md` DOT/hyphen convention.
- ✅ Core sections all present (Overview → Rollback Plan).

### Issues
- **Important (fixed):** `github_issue: null` — no tracker linkage. → Created #326, wrote frontmatter + body link.
- **Optional:** No `Progress Tracking` or `References` section, no Change Log. Consistent with the terse task.64/65 house style; left as-is.
- **Optional (fixed):** `depends_on` was not expressed in frontmatter though the body notes a task.64 dependency; the runner also reuses task.65's reporter/baselines. → Added `depends_on: [task.64, task.65]` and corrected the header note (task.65 was omitted).

---

## 2. Technical Accuracy

**Status:** ACCURATE (3 corrections applied)
**Hallucinations Detected:** 0 (no invented symbols, libraries, or paths)

### Verified TRUE
- All `pipeline.ts` line references (L108/164/171/224/229) — exact match.
- Readline clarification loop exists (`node:readline/promises`, L17/174/191/217) — correctly identified as the thing to omit.
- `RunReport` fields `accepted`/`terminalReason`/`prUrl`/`durationMs`/`tokenUsage`/`lastQaGate` all present (`run-report.ts`).
- `variant: 'live'` already a valid enum member (`runReportVariantSchema`, `run-report.ts:28`) — no schema change needed.
- `NON_ACCEPT_TERMINAL_REASONS` = `non-acceptance, halt, abort, deny, concerns-unfixable` (`run-outcome.ts:26`).
- `harness.yml:31` `vars.RUN_HARNESSES == 'true'` gate — pattern confirmed.
- `e2e:live` script name does not collide (existing: `e2e:file`, `e2e-report`).
- Dependencies task.64 (accepted 2026-07-01) and task.65 (accepted 2026-07-02) both complete.

### Issues
- **Important (fixed):** `buildRunReport(res, { variant: 'live' })` shorthand was misleading — real signature is `buildRunReport(run: FinishedRun, meta: BuildRunReportMeta)` (`run-report.ts:157`), and `meta` needs more than `variant` (notably `durationMs` and the live `tokenUsage` from `res.state.tokenUsage`). → Corrected in Technical Background.
- **Important (fixed):** "reuse the deny-teardown cleanup pattern" — **no reusable remote-branch-deletion pattern exists.** `workspace/cleanup.ts` only sweeps the local clone dir. → Reworded as net-new teardown with the concrete `git push --delete` + `git checkout -- docs/` mechanism (per Q1).
- **Important (fixed):** Budget ceiling source unspecified. → Specified as a `budget` param to `diffRunReport` (per Q2).
- **Informational (no defect):** `CRED_GAMAROFF_GIT_TOKEN` / `GOOGLE_API_KEY` are correctly described as net-new secret→env mappings (no workflow maps them today) — added a clarifying note.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (post-fix)

- Three phases, each with files, risk level, and checkboxed changes — actionable.
- Post-fix, Phase 1 now names the exact options-arg shape and budget source; Phase 2 names the exact teardown commands; Phase 3 is unchanged (already concrete).
- **Optional:** Phase 2 could name the scenario/report path constant, but `./.e2e/live.<scenario>.report.json` in Scope is sufficient.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Scope ↔ Files Summary ↔ Phases align (3 deliverables, 4 files incl. `package.json`).
- Breaking-changes claim ("`mode` defaults to `'strict'`") is now guaranteed by the back-compatible 2-arg call preserved in Phase 1.
- Testing Strategy covers the structural-diff spec (benign flip → ok; non-accept/budget overrun → Finding) and a budgeted manual run. Adequate for a Low-priority, opt-in workflow.
- No Mermaid diagram present; none needed — branching logic (strict vs structural) is simple and prose is clear.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk correctly rated MEDIUM (real tokens + external repo mutation); mitigations are concrete (one scenario, opt-in var+secret gate, budget ceiling, structural-only diff, explicit teardown, nightly-not-per-PR).
- Rollback is clean: revert PR; opt-in var makes an un-reverted merge inert.
- **Optional (applied):** Effort bumped 6h → 7h to reflect the net-new teardown (remote branch delete + fixture-reset automation) that the "reuse" wording had hidden.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 4 (all applied)
1. Correct `buildRunReport` signature/meta expectations — _Q-context._ ✅
2. Reword teardown as net-new with concrete commands — _per Q1._ ✅
3. Specify budget-ceiling source as a `diffRunReport` param — _per Q2._ ✅
4. Link tracker issue (#326) — _per Q3._ ✅

### Consider (Optional) — 3
1. Add `Progress Tracking` / `References` sections (skipped — matches task.64/65 style).
2. Name the scenario/report path constant in Phase 2 (skipped — Scope already states it).
3. Effort re-estimate 6h → 7h (applied).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 9/10
- Technical Accuracy: 9/10 (was 7 pre-fix — line refs excellent, but three shorthand/reuse claims needed correcting)
- Implementation Clarity: 9/10
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; all important issues corrected in place. A developer can follow the three phases with the added signature/teardown/budget specifics.

---

## Next Steps

1. Implement Phase 1 (diff options arg + budget), then Phase 2 (live runner + net-new teardown), then Phase 3 (workflow).
2. Run `npm test`/`typecheck`/`lint`; confirm strict-mode task.64/65 diffs unaffected.
3. For the manual live proof: set `RUN_E2E_LIVE=true` + `GOOGLE_API_KEY` + `CRED_GAMAROFF_GIT_TOKEN`, run one dogfood `task.1`, verify accepted-invariant + budget pass, report emitted, feature branch deleted, fixtures reset.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-02
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.66.e2e-live-variant-and-budget-gate/task.66.e2e-live-variant-and-budget-gate.md`
- **Sources Consulted:** `scripts/pipeline.ts`, `src/mastra/evals/run-report.ts`, `run-report-diff.ts`, `src/mastra/pipeline/agents/run-outcome.ts`, `workspace/cleanup.ts`, `.github/workflows/harness.yml` + `e2e.yml`, `scripts/dogfood-task1-run.sh`, `package.json`, task.64/65 docs.
- **Branch:** `feature/task.66.e2e-live-variant-and-budget-gate`
