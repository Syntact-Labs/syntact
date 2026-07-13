# Task Review Report: Task 86 — QA gate-reason capture

**Reviewed:** 2026-07-07
**Review Depth:** Standard (anchor-verification pass, pipeline non-interactive)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ All 4 review recommendations implemented — 2026-07-07

---

## Executive Summary

Task.86 is a mature, tightly-scoped, additive-observability task that was already reviewed once
(`review.1`, which split the determinism work into task.87) and whose recommendations were applied. This
second pass — run inside the `develop-task` pipeline — validated the plan's precise line-anchor claims
against the live codebase via a read-only Explore agent. Nearly every anchor is CONFIRMED (many exact),
and no part of the feature is yet implemented, consistent with the plan's premise. Three minor
clarity inaccuracies were found and corrected; none blocked implementation.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all clarity — fixed)
**Optional Improvements:** 1 💡

**User Clarifications:** 0 (pipeline non-interactive; auto-answered)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Anchor Verification (Explore agent, read-only)

| # | Claim | Verdict |
|---|-------|---------|
| 1 | `qa-gate-output.ts` exports `QaGate {gate, top_issues[], nfr_validation}`; `top_issues` elem has `.severity`(low/med/high)+`.finding`; gate enum PASS/CONCERNS/FAIL/WAIVED | CONFIRMED (type@62, schema@29–61, verdicts@14). No `distilGateReason`/`GateReason` yet. |
| 2 | `isNonActionableConcerns` exported in `qa-loop-check.ts`; cosmetic classifier | CONFIRMED@102 (uses `isDevOwned`/`mapsToCodeEdit`). **Nuance:** `FORMAT_SIGNAL`/`FILENAME_TOKEN` live in the *sibling* `isGeneratedArtifactFormatConcern`@158 (task.83), not in `isNonActionableConcerns`. No `isCosmeticConcerns` wrapper. |
| 3 | `pipeline-state.ts` `lastQaGate`@~186, additive-field convention | CONFIRMED (exact@186, `.describe()`@189–192). No `terminalGateReason` yet. |
| 4 | `run-report.ts` `RUN_REPORT_SCHEMA_VERSION=5`@49, stamped@317; volatile schema w/ `modelTiers`@206; builder block@343–356 | CONFIRMED (all exact). `boolOrNull`/`numOrNull`/`strOrNull` exist; **no `objOrNull`** (plan already calls to add it). No `gateReason` yet. |
| 5 | `run-report-diff.ts` volatile never diffed; `FIELD_SEVERITY` compile-typed stable diff | CONFIRMED (never-diffed prose@10–11 + 47–48; `FIELD_SEVERITY`@82; `strictRegressions`@154 iterates keys@159). Minor line-anchor drift (10–11 vs claimed 47–48) — substance holds. |
| 6 | `live-trend.ts` `projectModelTiers`@~88–97 (null pre-v5); `liveTrendRowSchema` `lastQaGate`@41; row builder | CONFIRMED (`projectModelTiers`@93–111, `lastQaGate`@41, `buildLiveTrendRow`@116–142). No `projectGateReason`/`gateReason` yet. |
| 7 | `finding.ts` non-accepted stub, add `gateReason` | CONFIRMED (schema@35–51). **Nuance:** the stub is rendered by `scripts/e2e/findings-to-task-stub.ts`, which consumes `findingSchema` — so this touches *two* files. |
| 8 | `live-report.ts` `--json` aggregation | CONFIRMED (`--json`@895–897, emit@986–1016). No `concernsBreakdown` yet. |
| 9 | Committed baselines + regen path | CONFIRMED: 17 baselines at `src/mastra/evals/e2e/*.baseline.json`, all `meta.schema: 5`; regen via `npm run e2e:file -- --update-baselines` (`--check` diffs). |

---

## User Decisions & Clarifications

Pipeline non-interactive — no `AskUserQuestion` issued. All findings resolved autonomously by applying
the clarity corrections below (Step 8.5 auto: "apply all critical + important fixes").

---

## Findings & Fixes Applied

### Important (⚠️) — all fixed

1. **Predicate conflation in Technical Background.** The task listed `isNonActionableConcerns` /
   `FORMAT_SIGNAL` / `FILENAME_TOKEN` as one classifier. In fact `FORMAT_SIGNAL`/`FILENAME_TOKEN` belong
   to the sibling `isGeneratedArtifactFormatConcern` (task.83), a *different* axis (artifact-format
   relapse), not `isNonActionableConcerns` (cosmetic-nit). Left as-is, an implementer might feed the wrong
   predicate into `distilGateReason`'s `cosmetic` argument.
   **Fix:** §3 Technical Background now states `cosmetic = isNonActionableConcerns(gate)` explicitly and
   warns against threading the format-concern predicate into the distiller. ✅

2. **Findings-stub file location under-specified.** Files Summary named only `finding.ts`, but the
   non-accepted `.stub.md` is rendered by `scripts/e2e/findings-to-task-stub.ts`. Surfacing `gateReason`
   requires editing both (schema in `finding.ts`; render in the stub generator).
   **Fix:** Phase 2 bullet + a new Files Summary item 8 now name `scripts/e2e/findings-to-task-stub.ts`. ✅

3. **Baseline regen command was vague ("documented one-liner").** The confirmed command is
   `npm run e2e:file -- --update-baselines` over the 17 `src/mastra/evals/e2e/*.baseline.json` files.
   **Fix:** Phase 2 + Phase 3 + Files Summary item 13 now cite the exact command and baseline count. ✅

### Optional (💡)

4. **Minor line-anchor drift** in the plan's `run-report-diff.ts` reference (never-diffed prose at 10–11,
   not exclusively 47–48). Cosmetic; the substance (volatile is never diffed → no diff change needed) is
   correct. Not worth an edit — noted here for the implementer.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10 (all required sections present, OKF frontmatter valid: `type: task`, `description`, tags, `github_issue: 364`)
- Technical Accuracy: 9/10 (anchors verified; one predicate conflation corrected)
- Implementation Clarity: 9/10 (exact file/line guidance; stub two-file split now explicit)
- Consistency: 9/10 (scope split to task.87 is clean and cross-referenced)
- Risk Management: 9/10 (schema-bump churn mitigated by `volatile` placement; rollback plan present)

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues, additive/inert change
(never read by gates/routing/finalise), schema-bump risk mitigated by the `volatile` (never-diffed) placement.

**Justification:** The task is precise, its anchors verified against HEAD, and its one architectural
risk (baseline churn) is structurally neutralised. The three clarity fixes remove the only paths a
developer could take a wrong turn.

---

## Next Steps

Task is ready for implementation. `/develop` should:
1. Phase 1 — `distilGateReason` + `GateReason` in `qa-gate-output.ts`; export/reuse `isNonActionableConcerns`; additive `terminalGateReason` in `pipeline-state.ts`; write alongside `lastQaGate` in `qa-loop-body-step.ts`; unit tests.
2. Phase 2 — schema bump 5→6 + `volatile.gateReason` + `objOrNull`; `projectGateReason` in live-trend; `gateReason` on `finding.ts` + `findings-to-task-stub.ts`; `concernsBreakdown` in `live-report.ts`; regenerate 17 baselines.
3. Phase 3 — format/lint/typecheck/`npm run harness` green; doc comments; registry (task.86 + task.87 + Next Available → 88, already staged).

---

## Review Metadata

- **Reviewer:** develop-task pipeline (Step 2 /review-task, run 1)
- **Review Date:** 2026-07-07
- **Review Depth:** Standard (anchor verification)
- **Task File:** docs/tasks/task.86.qa-gate-reason-capture-and-determinism/task.86.qa-gate-reason-capture-and-determinism.md
- **Prior review:** task.86.review.1.gate-reason-capture-and-determinism.md (scope split → task.87)
- **Codebase anchors consulted:** qa-gate-output.ts, qa-loop-check.ts, pipeline-state.ts, run-report.ts, run-report-diff.ts, live-trend.ts, finding.ts, live-report.ts, findings-to-task-stub.ts, e2e baselines
