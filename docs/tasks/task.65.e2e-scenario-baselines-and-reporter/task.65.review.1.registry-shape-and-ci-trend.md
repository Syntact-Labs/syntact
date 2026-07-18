# Task Review Report: Task 65 — e2e scenario baselines + trend reporter

**Reviewed:** 2026-07-01
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All recommendations implemented — 2026-07-01

---

## Executive Summary

Task 65 is accurate, well-scoped, and correctly grounded in task.64's shipped infrastructure. Every
fullspine scenario it names maps to a real `develop-task-fullspine.harness.ts` test, the stable/volatile
`RunReport` split already handles baseline determinism, and the reporter idiom (`report.ts` + `--json`)
is real. The task is implementable. Two substantive items were resolved with the owner: (1) the
`Scenario` registry shape in `run-e2e-file.ts` cannot yet express per-scenario seed/stub setup and the
plan should say so, and (2) Phase 3 never specified how the committed trend file grows in CI.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (with the two Important plan clarifications applied)

---

## User Decisions & Clarifications

**Q1 — Output format:** Comprehensive report (this file).

**Q2 — Trend history in CI:** **CI appends + commits back.** The nightly job runs `e2e-report --append`
and pushes the updated `docs/testing/e2e-trend.jsonl` back to the repo. Phase 3 must add a commit/push
step and grant `contents: write` to the workflow.
- **Impact:** Phase 3 gains a git-identity + commit/push step, a `permissions:` block, and a guard so a
  no-change run does not create empty commits. Also implies the nightly must run on a writable ref.

**Q3 — Token dimension:** **Keep the column, show `n/a`.** The reporter renders a token trend column that
displays `n/a` until task.66's live variant populates `tokenUsage`.
- **Impact:** Reporter is future-ready; no behavioural change when every current report has `tokenUsage: null`.

**Q4 — Tracker linkage:** **Create GitHub issue.** Created and linked as
[#324](https://github.com/Gamaroff/syntact/issues/324); `github_issue: 324` written to frontmatter, body
cross-reference link added, issue added to project board (Priority board-field left to sync — option
naming mismatch, non-blocking).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan).
- Filename follows `task.65.{descriptive-name}.md` DOT/hyphen convention. ✅
- OKF frontmatter: `type: task` ✅, `description` ✅, `tags` a YAML list ✅.
- No unfilled placeholders.
- **Fixed:** `github_issue` was `null` → now `324` (Q4).

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Verified against the codebase:
- Every named scenario maps to a real harness test: `happy` (`.harness.ts:96`), `gate-authoritative`
  (192/228/262), `test-runner-gate` (300), `lint-e1` (340), `lint-e2` (367), `static-gate-fail` (404),
  `concerns-unfixable` (434/466), `code-review-blocking` = task.50a (544), `code-review-escape` =
  task.50b (582). ✅
- `run-e2e-file.ts`, `run-report.ts`, `run-report-diff.ts`, `happy.baseline.json`, and the `e2e.yml`
  workflow all exist as described (task.64). ✅
- Reporter model `src/mastra/evals/report.ts` exists with a `--json` mode. ✅
- `.e2e/` is gitignored; baselines live committed under `src/mastra/evals/e2e/`. ✅

Minor accuracy notes (Optional):
- 💡 §3 references "the mutable `codeReviewObject`" — the fixture actually exposes `setCodeReview(...)`
  and `setCodeReviewSequence(...)` (no symbol named `codeReviewObject`). Reword to match the real helpers.
- 💡 §3 calls `report.ts` a "console-table" reporter — it uses hand-rolled `console.log` tables, not
  `console.table`. Cosmetic.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (1 Important)

### ⚠️ Important — Phase 1 registry shape cannot express the scenarios as written

`run-e2e-file.ts` today defines:

```ts
interface Scenario { name: string; build: () => WorkItemDescriptor; }
const SCENARIOS = [{ name: 'happy', build: () => buildStubDescriptor() }];
```

and the main loop hardcodes `seedOrigin({ label: scenario.name })` and unconditionally resets
code-review state to `CODE_REVIEW_EMPTY` / sequence `null` before every scenario.

But the fullspine setups each require more than a descriptor:
- **`seedOrigin` options** (`SeedOpts`): `testScript` (test-runner-gate), `lintScript` + `seedFiles` +
  `successCriteriaExtra` dod-json (lint-e1/e2, static-gate-fail), `riskLevel: 'medium'` +
  `codeReviewBlockingFrontmatter` (code-review scenarios).
- **module-level mutable state before `runPipeline`**: `setCodeReviewSequence([CODE_REVIEW_HIGH_BUG, …])`,
  `resetQaFixWriteCounter()`.
- **`buildStubDescriptor` overrides**: `developGenerate`, `qaFixGenerate`, `qaOut`, `finaliseOut`.

**Recommendation (applied to the task):** Phase 1 should explicitly state that the `Scenario` interface
must be extended to carry a `seed: SeedOpts` (or `seed: () => SeedOpts`) and an optional
`setup?: () => void` hook (for `setCodeReviewSequence`/`resetQaFixWriteCounter`), and that the main loop
must call `seedOrigin(scenario.seed)` + `scenario.setup?.()` instead of the current hardcoded
`seedOrigin({ label })` + blanket reset. Otherwise "add entries to `SCENARIOS`" reads as a no-op change.

---

## 4. Consistency & Completeness

**Status:** GAPS FOUND (1 Important)

### ⚠️ Important — Phase 3 does not say how the committed trend grows in CI (resolved: Q2)

The task states `e2e-trend.jsonl` is "committed so trends survive across runs" and `--append` is opt-in,
but Phase 3 ("Run all scenarios; upload the aggregate report") never names who runs `--append` or commits
the result. Per Q2 (**CI appends + commits back**), Phase 3 must specify:
- a `permissions: { contents: write }` block on the e2e job;
- a git identity + `git add docs/testing/e2e-trend.jsonl && git commit && git push` step, guarded to
  no-op when the file is unchanged (avoid empty nightly commits);
- `e2e-report --append` run after `e2e:file`.

Other consistency checks pass: Files Summary matches the phases; Testing Strategy covers the runner,
reporter, `--append`, and regression paths; Success Criteria are measurable.

Optional:
- 💡 `--append` writes `docs/testing/e2e-trend.jsonl` but `docs/testing/` does not exist yet — the
  reporter must `mkdirSync(..., { recursive: true })` before appending. Worth a one-line note in Phase 2.
- 💡 Token trend is vacuous until task.66 (every file-variant report has `tokenUsage: null`). Per Q3 the
  column stays but renders `n/a` — add that note to Phase 2 so the reporter is written accordingly.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk correctly rated LOW (additive). Determinism handled by task.64's stable/volatile split. ✅
- Rollback ("revert the PR; baselines, reporter, trend file removed; no pipeline impact") is realistic. ✅
- One new residual risk introduced by Q2: a CI job with `contents: write` that pushes to the repo. Mitigate
  with a narrowly-scoped permission, a no-op-when-unchanged guard, and pushing only the JSONL path.

---

## Summary of Recommendations

### Should Fix (Important) — 2
1. **Phase 1:** Extend the `Scenario` interface (`seed: SeedOpts` + optional `setup?()`) and rewire the
   main loop; state this explicitly so scenarios with test/lint/frontmatter/code-review setup are
   expressible. _(Per Q-analysis)_
2. **Phase 3:** Specify the CI trend-commit mechanism — `permissions: contents: write`, git identity,
   guarded commit/push of `e2e-trend.jsonl`, and the `e2e-report --append` step. _(Per Q2)_

### Consider (Optional) — 4
1. Reword §3 `codeReviewObject` → `setCodeReview` / `setCodeReviewSequence`.
2. Add a Phase 2 note: `mkdirSync docs/testing/` before `--append`.
3. Add a Phase 2 note: token column renders `n/a` until task.66 (Q3).
4. Minor: "console-table" → hand-rolled table wording.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10
- Implementation Clarity: 7/10 (Phase 1 registry shape underspecified)
- Consistency: 7/10 (Phase 3 CI trend mechanism underspecified)
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ READY TO IMPLEMENT once the two Important plan clarifications are folded in. No
critical issues; the task is accurate and grounded.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-01
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.65.e2e-scenario-baselines-and-reporter/task.65.e2e-scenario-baselines-and-reporter.md
- **Sources Consulted:** run-e2e-file.ts, run-report.ts, report.ts, happy.baseline.json,
  develop-task-fullspine-fixture.ts, develop-task-fullspine.harness.ts, e2e.yml, .gitignore
