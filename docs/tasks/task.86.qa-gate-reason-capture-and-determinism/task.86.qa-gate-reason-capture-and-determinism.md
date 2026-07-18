---
id: task.86
title: "QA gate-reason capture"
type: task
description: "Persist the terminal QA gate's reason (top_issues roll-up) into state/RunReport/live-trend/findings so a non-acceptance is auditable from committed artifacts alone, without a re-run."
tags: [qa-loop, observability, evals, run-report, dogfood]
category: infrastructure
status: accepted
priority: High
created: 2026-07-07
updated: 2026-07-07
completed_date: 2026-07-07
assignee: TBD
estimated_effort_hours: 8
github_issue: 364
pr_number: 367
---

# Technical Task: QA gate-reason capture

**Status:** Accepted

> **Implementation (2026-07-07)**: All 3 phases complete. `distilGateReason`/`GateReason` +
> `terminalGateReason` state capture (Phase 1); `volatile.gateReason` schema v6 + live-trend
> `projectGateReason` + findings-stub `gateReason` + live-report `concernsBreakdown` (Phase 2);
> 17 baselines regenerated to schema 6, doc comments + registry updated (Phase 3). Validations:
> typecheck ✓, `npm test` 1554/0 ✓, `npm run harness` 61/0 ✓, lint ✓, changed files format-clean.
> See `task.86.implementation.1.qa-gate-reason-capture-initial-run.md`.

**Review**: ✅ All recommendations implemented — `task.86.review.1.gate-reason-capture-and-determinism.md` (2026-07-07; gateReason → `volatile`; determinism split to task.87) and `task.86.review.2.gate-reason-capture-anchor-verification.md` (2026-07-07; anchor-verification pass — predicate/stub-file/baseline-command clarifications, promoted to In Progress).

**GitHub Issue**: [#364](https://github.com/Gamaroff/syntact/issues/364)

> **Scope note (2026-07-07 review):** This task was split. task.86 owns the **gate-reason capture**
> (additive, low-risk observability, Phases 1–2). The **live determinism study + judge determinism
> reduction** (originally Phases 3–4) moved to **task.87**, gated on this task's `gateReason` signal.

---

## 1. Overview

**One-sentence description:** Capture *why* the QA gate returned its terminal verdict (the gate's
`top_issues`), thread that reason through the run-outcome telemetry so a non-acceptance is diagnosable
from committed artifacts alone — no re-run required.

**Scope:** The QA-loop gate-decision *capture* surface (`qaStoryAgent` gate object → `state` →
RunReport → `live-trend` / findings / `live-report`). No change to develop-loop, review,
finalise-acceptance logic, the staging path (task.84/85), or the `qaStoryAgent` judge behaviour itself
(that determinism work is **task.87**).

**Key deliverables:**
1. A distilled **gate-reason** persisted to `state` and surfaced in RunReport (`volatile`),
   `live-trend`, and the findings stub — so a `CONCERNS`/non-acceptance carries its cause without a re-run.
2. `live-report --json` reading + aggregating the reason (a cosmetic-vs-substantive `CONCERNS`
   breakdown per (scenario, model)).

**Expected outcome:** A non-acceptance like the 2026-07-07 16:23 `dogfood-task1` google run
(`terminalReason: non-acceptance`, `lastQaGate: CONCERNS`) is diagnosable directly from its committed
report, without re-running the whole pipeline (5–7 min, ~490k tokens).

**Follow-up (task.87):** With this capture in place, task.87 quantifies the gate's run-to-run
non-determinism (a controlled repeat-run study using the new `gateReason.cosmetic` split) and reduces it
at the `qaStoryAgent` judge (temperature pin and/or a bounded cosmetic re-vote).

---

## 2. Motivation

### Current problems

1. **The gate records its verdict but never its reason.** `state.lastQaGate` is only the enum
   (`PASS|CONCERNS|FAIL|WAIVED|NONE`). The full gate object `{ gate, top_issues[], nfr_validation }` is
   produced by `qaStoryAgent` in `qa-loop-body-step`, consumed by `isNonActionableConcerns` and finalise,
   written to the per-cycle `.gate.*.yml` in the run working dir — and then **discarded**. Neither
   RunReport, `live-trend`, nor the findings stub carries the `top_issues`. A committed non-acceptance is
   therefore un-diagnosable without re-running the whole pipeline (5–7 min, ~490k tokens).
2. **`concerns-unfixable` vs `non-acceptance` are conflated in analysis.** The trend shows both terminal
   paths, but without the reason text we can't tell whether a given `CONCERNS` was a genuine defect, a
   cosmetic nit the judge happened to raise this run, or an artifact-formatting relapse — the exact
   distinction task.83 was built to eliminate. Capturing the reason (and a cosmetic flag) makes every
   `CONCERNS` classifiable retrospectively across the whole trend.

### Benefits

- **Zero-re-run diagnosis.** `live-report`/findings answer "why did this run not accept?" from committed data.
- **Noise-vs-real is auditable.** Every `CONCERNS` is classifiable as cosmetic or substantive, retrospectively, across the whole trend.
- **Enables the determinism work (task.87).** The `gateReason.cosmetic` split is the signal task.87's
  repeat-run study needs to separate cosmetic variance (reducible at the judge) from substantive gaps.
- **De-risks lineage closure.** Confidently distinguishes "develop-task is reliable" from "the judge is noisy," which the task.80→84 bookkeeping could not.

---

## 3. Technical Background

### Current architecture

```
qaStoryAgent (review tier: gemini-2.5-flash → pro)
   └─ generateStructured → QaGate { gate, top_issues[], nfr_validation }
        ├─ written to per-cycle .gate.N.yml  (run working dir, gitignored)
        ├─ isNonActionableConcerns(gate)      → route to qa-fix OR concerns-unfixable HALT
        ├─ state.lastQaGate = gate.gate       ← ONLY the enum survives into state
        └─ top_issues[] ...................... DISCARDED (never leaves the working dir)

finalise → reads state.lastQaGate → accept iff PASS/WAIVED (+ DoD)

RunReport.stable  = { terminalReason, lastQaGate, qaCycleCount, ... }   ← no reason
live-trend row    = { lastQaGate, terminalReason, ... }                 ← no reason
findings stub     = { field: accepted/terminalReason, ... }             ← no reason
```

### Target architecture

```
qaStoryAgent
   └─ QaGate { gate, top_issues[], nfr_validation }
        └─ distilGateReason(gate, cosmetic) → { verdict, issueCount, topFindings[≤3], severities, cosmetic }
             └─ state.terminalGateReason  ← NEW, additive, bounded

RunReport.volatile.gateReason    ← NEW (mirrors volatile.modelTiers; never diffed → no baseline churn)
live-trend row .gateReason       ← NEW (projectGateReason, null pre-bump; clones projectModelTiers)
findings stub  .gateReason       ← included when non-accepted

live-report --json → surfaces gateReason + a cosmetic/substantive CONCERNS breakdown
```

**Why `volatile`, not `stable` (2026-07-07 review decision):** `gateReason` is informational and
run-to-run-varying (the judge's wording differs each run) — exactly like `volatile.modelTiers` (task.74).
`volatile` fields are **never diffed** by construction (`run-report.ts:47–48`), so an additive
`volatile.gateReason` needs **no** change to `run-report-diff.ts` and cannot churn committed baselines. By
contrast, a `stable` field is compile-forced into `FIELD_SEVERITY` and diffed on full equality by
`strictRegressions` — there is no "ignore set" for stable fields to exempt it (`run-report-diff.ts:78–82`
explicitly guarantees "the diff can never silently skip a stable field"). `volatile` placement therefore
delivers the required baseline-exemption for free and mirrors the existing `modelTiers` precedent 1:1.

The cosmetic classification already exists in `qa-loop-check.ts`. Reuse it; do not invent a second
taxonomy. **Which predicate feeds `cosmetic` (2026-07-07 review):** the `cosmetic` flag is
`isNonActionableConcerns(gate)` (exported, `qa-loop-check.ts:102` — all-`low` + non-dev-owned +
non-code-edit `top_issues`). The `FORMAT_SIGNAL` / `FILENAME_TOKEN` regexes are **not** part of
`isNonActionableConcerns`; they belong to the sibling predicate `isGeneratedArtifactFormatConcern`
(`qa-loop-check.ts:158`, task.83). Pass `isNonActionableConcerns(gate)` in as `cosmetic`; do not thread
the format-concern predicate into the distiller (that classifies artifact-format relapses, a different
axis). No `isCosmeticConcerns` wrapper exists yet — either export a thin wrapper or pass
`isNonActionableConcerns` directly.

---

## 4. Scope

### In scope
- ✅ A distilled, bounded gate-reason derived from the terminal `QaGate.top_issues` and persisted to `state`.
- ✅ Surfacing that reason in RunReport (`volatile.gateReason`, schema-version bump), `live-trend`, and the findings stub.
- ✅ `live-report` reading + aggregating the reason (cosmetic vs substantive CONCERNS breakdown).
- ✅ Regenerating committed baseline reports for the schema-version bump; back-compat for pre-bump reports.

### Out of scope
- ❌ **The live determinism study and any `qaStoryAgent` judge change (temperature pin / bounded re-vote) — that is task.87.**
- ❌ Changing finalise-acceptance logic or the DoD-bookkeeping surface (task.80/81/83).
- ❌ The staging/commit path (task.84/85).
- ❌ Reworking `isNonActionableConcerns` routing semantics (only *reads* the same gate object).
- ❌ Changing the `.gate.*.yml` on-disk contract or gate-file resume artifacts.
- ❌ New model tiers or a structured-output model seam (task.75 removed that deliberately).

---

## 5. Breaking Changes

1. **RunReport schema version bump.**
   - *What changed:* `volatile` gains an additive `gateReason` object; `RUN_REPORT_SCHEMA_VERSION` → 6.
   - *Before:* `volatile = { ..., modelTiers }`.
   - *After:* `volatile = { ..., modelTiers, gateReason: { verdict, issueCount, topFindings, severities, cosmetic } | null }`.
   - *Affected:* committed baseline reports (regenerated on the `meta.schema` bump, per the task.74 v5
     precedent). Because `gateReason` lands in `volatile`, it is **never diffed** — `run-report-diff.ts`
     needs **no change** and a re-worded finding can never churn a baseline.
   - *Migration:* bump the constant, regenerate committed baselines (documented one-liner), and rely on
     the `.nullable().optional()` field so a pre-bump report deserialises with `gateReason: null` (never throws).

2. **`live-trend` row gains `gateReason` (nullable).**
   - *Migration:* nullable + `projectGateReason(report)` returns `null` for pre-bump reports, mirroring
     `projectModelTiers`. No existing row rewritten.

No agent-facing prompt contract, gate-file format, or `run-report-diff.ts` changes. No consumer API
changes outside the eval/report modules.

---

## 6. Implementation Plan

> Detailed implementation guide: [task.86.plan.qa-gate-reason-capture-and-determinism.md](task.86.plan.qa-gate-reason-capture-and-determinism.md)

### Phase 1 — Persist the gate reason into state
**Risk:** Low
**Files:** `src/mastra/agents/shared/qa-gate-output.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/loops/qa-loop-check.ts`, `src/mastra/pipeline/state/pipeline-state.ts`
- [x] Add a pure `distilGateReason(gate: QaGate, cosmetic: boolean)` helper → `{ verdict, issueCount, topFindings (≤3, truncated), severities, cosmetic }`. Pass `cosmetic` in from the call site so the classifier stays single-sourced.
- [x] Export `isNonActionableConcerns` (or a thin `isCosmeticConcerns(gate)` wrapper) from `qa-loop-check.ts` — reuse the existing `FORMAT_SIGNAL` / `isDevOwned` / `mapsToCodeEdit` classification; do **not** duplicate it.
- [x] Add `terminalGateReason` (nullable, bounded) to `pipeline-state.ts` with an additive-only zod field + `.describe()` note (mirror the `lastQaGate` field doc). Observability only — never read by gates/routing/finalise.
- [x] In `qa-loop-body-step.ts`, write `terminalGateReason` alongside `lastQaGate` at the same points the enum is set (gate-exit HALT, on-halt, and the non-exit cycle write). Keep them in the same state write object so they can never diverge.
- [x] Unit tests for `distilGateReason` (cosmetic vs substantive, empty top_issues, truncation, ≤3 cap, severity roll-up).

### Phase 2 — Surface the reason in RunReport / live-trend / findings
**Risk:** Low
**Files:** `src/mastra/evals/run-report.ts`, `src/mastra/evals/live-trend.ts`, `src/mastra/evals/finding.ts`, `src/mastra/evals/live-report.ts`
- [x] Bump `RUN_REPORT_SCHEMA_VERSION` 5 → 6; add `volatile.gateReason` (nullable) reading `objOrNull(state, 'terminalGateReason')` (add an `objOrNull` helper alongside `strOrNull`/`numOrNull`/`boolOrNull`).
- [x] Add `gateReason` to the `live-trend` row + a `projectGateReason(report)` (null for pre-bump), cloning `projectModelTiers`.
- [x] Include `gateReason` on the non-accepted findings stub. This touches **two** files: add the field to `findingSchema` in `finding.ts`, then render it in the stub generator `scripts/e2e/findings-to-task-stub.ts` (which consumes `finding.ts`) so `.e2e/findings/*.stub.md` shows the cause inline.
- [x] Extend `live-report --json` to aggregate a cosmetic-vs-substantive `CONCERNS` breakdown per (scenario, model).
- [x] Regenerate committed baseline reports for the v6 bump via `npm run e2e:file -- --update-baselines` (17 committed baselines at `src/mastra/evals/e2e/*.baseline.json`, currently `meta.schema: 5`); confirm a pre-v6 fixture deserialises with `gateReason: null` (no throw). No `run-report-diff.ts` change needed (volatile is never diffed).

### Phase 3 — Validation & docs
**Risk:** Low
- [x] `format:check`, lint, typecheck, unit tests (`npm run harness`) green.
- [x] Note the `gateReason` field in the RunReport/live-trend doc comments.
- [x] Update `docs/tasks/task-registry.md`: task.86 row; register task.87 (follow-up); Next Available → 88.

---

## 7. Files Summary

**Core implementation**
1. ✅ `src/mastra/agents/shared/qa-gate-output.ts` — `distilGateReason` + `GateReason` type.
2. ✅ `src/mastra/pipeline/loops/qa-loop-check.ts` — export the cosmetic classifier (no routing change).
3. ✅ `src/mastra/pipeline/state/pipeline-state.ts` — additive `terminalGateReason` field.
4. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — write reason alongside `lastQaGate`.
5. ✅ `src/mastra/evals/run-report.ts` — schema bump + `volatile.gateReason` + `objOrNull` helper.
6. ✅ `src/mastra/evals/live-trend.ts` — row field + `projectGateReason`.
7. ✅ `src/mastra/evals/finding.ts` — add `gateReason` to `findingSchema` for non-accepted stubs.
8. ✅ `scripts/e2e/findings-to-task-stub.ts` — render `gateReason` in the emitted `.stub.md` (consumes `finding.ts`).
9. ✅ `src/mastra/evals/live-report.ts` — cosmetic/substantive CONCERNS aggregation.

**Tests**
10. ✅ `src/mastra/agents/shared/qa-gate-output.spec.ts` — `distilGateReason` cases.
11. ✅ `src/mastra/evals/live-trend.spec.ts` — `projectGateReason` (null pre-v6, populated v6).
12. ✅ `src/mastra/evals/run-report.spec.ts` (or equivalent) — v6 shape + back-compat null.

**Docs / data**
13. ✅ committed baseline reports regenerated for the v6 bump (`npm run e2e:file -- --update-baselines`).
14. ✅ `docs/tasks/task-registry.md` — task.86 row + task.87 registered + Next Available → 88.

> Note: `qa-story-agent.ts` and the `docs/testing/` determinism study are **task.87**, not this task.

---

## 8. Testing Strategy

**Unit**
- `distilGateReason`: cosmetic vs substantive, empty `top_issues` (→ `cosmetic:true`, per `isNonActionableConcerns` semantics), ≤3 truncation, severity roll-up.
- `projectGateReason`: `null` for pre-v6 reports, populated for v6.
- v6 RunReport: `gateReason` present in `volatile`; a pre-v6 fixture deserialises to `gateReason: null` without throwing.
- Command: `npm run harness` (type-strip-safe helpers — `@mastra/core` steps have no spec; keep `distilGateReason` / `projectGateReason` pure exported helpers per the test-runner constraints memory).

**Integration / baseline**
- Regenerate committed baselines under `meta.schema: 6`. No diff-harness change required: `gateReason`
  lives in `volatile`, which is never diffed, so a judge re-wording cannot flip a baseline.

**Live (acceptance)**
- After Phase 2, a non-accepted live run's committed report/findings must carry a non-null `gateReason`.
  (The full repeat-run variance study is task.87.)

**Regression risk areas**
- Baseline churn from the schema bump (mitigated by `volatile` placement — never diffed).

---

## 9. Success Criteria

**Functional**
- [x] A non-accepted run's committed RunReport (`volatile.gateReason`), `live-trend` row, and findings stub each carry a non-null `gateReason` naming the terminal gate's cause.
- [x] `live-report --json` reports a cosmetic-vs-substantive `CONCERNS` breakdown per (scenario, model).
- [x] Pre-v6 reports still load (`gateReason: null`), no throw.

**Code quality**
- [x] `format:check`, lint, typecheck, and unit tests pass.
- [x] `distilGateReason` and `projectGateReason` unit-covered.

**Migration**
- [x] Committed baselines regenerated for v6; back-compat (pre-v6 → `gateReason: null`) tested.
- [x] RunReport/live-trend doc comments updated.

---

## 10. Risk Assessment

**MEDIUM**
1. **Schema-bump baseline churn / CI drift.**
   - Probability: Low (reduced by `volatile` placement) · Impact: Medium (red CI, noisy diffs).
   - Mitigation: follow the task.74 v5 bump precedent; `volatile.gateReason` is never diffed; regenerate baselines in the same PR.

**LOW**
2. **`distilGateReason` unbounded growth in state/report.**
   - Probability: Low · Impact: Low.
   - Mitigation: cap `topFindings` at 3 and truncate each finding string (mirror the bounded `stageEvents`/`qaCycleCount` conventions).

---

## 11. Rollback Plan

**Immediate (< 1 hour)**
- Triggers: CI baselines can't be stabilised after the schema bump.
- Steps: revert the `run-report.ts` version bump + baseline regen commit; the state/agent capture is
  additive and inert (never read by gates/routing/finalise), so it can stay or be reverted independently.
- Validation: `npm run harness` green; baseline diff clean.

**Forward fix**
- `gateReason` wording/truncation tweaks and `live-report` aggregation formatting are informational —
  fix forward rather than revert.

---

## Progress Tracking

- [x] Phase 1 — Persist gate reason into state
- [x] Phase 2 — Surface reason in RunReport / live-trend / findings
- [x] Phase 3 — Validation & docs

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: PASS (100/100) — `task.86.gate.1.qa-gate-reason-capture.yml`

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 3/3 phases; all functional / code-quality / migration criteria met
- ✅ **Tests & PR:** PR #367 → develop; `npm test` 1554/0, `npm run harness` 61/0, `e2e --check` green; adversarial diff review 0 correctness bugs
- ✅ **Documentation:** module doc comments updated (task.86 notes); CHANGELOG N/A (internal observability, no public behaviour change)
- ✅ **Security Review:** PASS — observability-only; no secrets, inputs, or auth surface; `terminalGateReason` inert to gates/routing/finalise
- ⚠️ **Compliance Review:** N/A — internal eval/telemetry change

**Detailed Verification Log:** See [task.86.dod.1.qa-gate-reason-capture.md](./task.86.dod.1.qa-gate-reason-capture.md).

**Task marked as ACCEPTED on:** 2026-07-07

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-07-07
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.86.qa.1.qa-gate-reason-capture.md](./task.86.qa.1.qa-gate-reason-capture.md)
- **Gate File**: [task.86.gate.1.qa-gate-reason-capture.yml](./task.86.gate.1.qa-gate-reason-capture.yml)

### Test Coverage Summary
- **Tests Executed**: 1554 unit (0 fail) + 61 harness (0 fail) + 17-scenario e2e --check (green)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Adversarial diff review found zero correctness bugs; one advisory cleanup (CR-1 — reuse `gateReasonReportSchema`). End-to-end capture proven on the `story-concerns-unfixable` fixture baseline.

## QA Artifact Locations

- QA report: `task.86.qa.[number].qa-gate-reason-capture-and-determinism.md`
- Bug reports (if any): `task.86.bug.[N].[bug-name].md`
- Quality gate: `task.86.gate.[number].qa-gate-reason-capture-and-determinism.yml` (co-located)

## Next Steps

This document is planning only. To implement, invoke `/develop-task
docs/tasks/task.86.qa-gate-reason-capture-and-determinism/task.86.qa-gate-reason-capture-and-determinism.md`
as a separate step. The determinism study + judge fix follow-up is **task.87**.
