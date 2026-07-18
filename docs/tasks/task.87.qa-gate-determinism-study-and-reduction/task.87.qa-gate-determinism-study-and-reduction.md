---
id: task.87
title: "QA gate-decision determinism: study + reduction"
type: task
description: "Quantify the qaStoryAgent gate's run-to-run non-determinism with a controlled repeat-run study (using task.86's gateReason.cosmetic signal), then reduce it at the judge (temperature pin and/or a bounded cosmetic re-vote), measured before/after with a hard non-suppression gate."
tags: [qa-loop, evals, determinism, dogfood]
category: infrastructure
status: accepted
priority: High
created: 2026-07-07
updated: 2026-07-08
completed_date: 2026-07-08
pr_number: 368
assignee: TBD
estimated_effort_hours: 12
github_issue: 366
dependencies: [task.86]
---

# Technical Task: QA gate-decision determinism — study + reduction

**Status:** Accepted

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Report**: `task.87.qa.1.qa-gate-determinism-study-and-reduction.md` · **Gate**: `task.87.gate.1.*.yml` — ✅ PASS (100/100)

All Definition of Done criteria verified:
- ✅ **Success Criteria:** 5/5 met (study committed N=5 × 2 models × 3 fixtures; PASS↔CONCERNS flip → 0; tests/typecheck/lint/format green; non-suppression holds; docs updated).
- ✅ **Tests:** 1567 unit tests pass (incl. 13 new judge-replay-core); typecheck + lint + format(changed) clean.
- ✅ **PR:** [#368](https://github.com/Gamaroff/syntact/pull/368) → develop.
- ✅ **Security:** PASS — no secrets/leaks; scoped per-call model setting.
- ✅ **Compliance:** PASS — regulatory N/A; coding standards conform.
- ✅ **Docs:** study write-up + fixtures README + NOTE 4 + registry.

**Detailed Verification Log:** see `task.87.dod.1.qa-gate-determinism-study-and-reduction.md`.
**Accepted on:** 2026-07-08.

**Review**: ✅ Ready for Development (develop-task pipeline Step 2, `task.87.review.3.qa-gate-determinism-study-and-reduction.md`, 2026-07-08 — 9.5/10, 0 Critical / 0 Important; anchors re-verified against current HEAD). ✅ All review recommendations from `task.87.review.1.qa-gate-determinism-study-and-reduction.md` implemented 2026-07-07 (study methodology → isolated judge-replay primary + full-pipeline check; zero-cosmetic-flips success target; temperature-wiring caveat; cosmetic-classifier forward-ref clarified; GitHub issue #366 linked). ✅ Re-review `task.87.review.2.qa-gate-determinism-study-and-reduction.md` (2026-07-08): dependency task.86 landed & accepted → task.87 unblocked; all 6 technical claims re-verified against post-task.86 code; 4 optional accuracy edits applied (dropped non-existent `isCosmeticConcerns` wrapper ref; refreshed task.86-landed framing; tightened NOTE 3 & `gateConsistencyScorer` attributions).

**GitHub Issue**: [#366](https://github.com/Gamaroff/syntact/issues/366)

**Depends on:** task.86 (gate-reason capture) — this task consumes the `gateReason.cosmetic` signal that
task.86 persists.

> **Origin (2026-07-07 review):** Extracted from task.86 Phases 3–4 during review of
> `task.86.qa-gate-reason-capture-and-determinism`. Split so the additive, low-risk capture (task.86)
> ships first and de-risks this behaviour change with data.

---

## 1. Overview

**One-sentence description:** Quantify how often identical QA-loop inputs flip between `PASS` and
`CONCERNS` at the `qaStoryAgent` judge, then reduce that variance at the judge — data-driven from
task.86's captured `gateReason` — without suppressing any substantive `CONCERNS`.

**Scope:** A controlled repeat-run study plus a determinism-reduction change at `qaStoryAgent`
(temperature and/or a bounded cosmetic gate re-vote). No change to the reason-capture surface (task.86),
finalise-acceptance logic, review, develop-loop, or the staging path (task.84/85).

**Key deliverables:**
1. An **instrumented repeat-run study** (fixed SHA × model × fixture, N≥5 each) that quantifies
   gate-decision variance and classifies each `CONCERNS` as *cosmetic* vs *substantive* using
   task.86's `gateReason.cosmetic`.
2. A **determinism-reduction change** at `qaStoryAgent` (judge temperature and/or a bounded gate
   re-vote), data-driven from deliverable 1, with variance measured before/after.

**Expected outcome:** The rate at which identical inputs flip between `PASS` and `CONCERNS` is measurably
lower after the change, with **no** substantive `CONCERNS` suppressed.

---

## 2. Motivation

### Current problems

1. **The QA gate is non-deterministic and it is the reliability ceiling.** Investigation of the
   post-task.84 trend (framework SHA `a1d583c`, google, `dogfood-task1`) shows **2 accept / 1 reject
   across three otherwise-identical runs** — a stochastic judge flip, not a code regression. Every prior
   task in the task.80→83 lineage patched a *deterministic* failure mode; the residual is **variance**,
   which no point-fix addresses.
2. **`qaStoryAgent` sets no `temperature`**, so it inherits the model default (non-zero). NOTE 3 in
   `qa-story-agent.ts` already flags that flash models produce the nuanced *`clarity.deterministic`*
   judgement (the AC3 signal that feeds gate routing) unreliably — corroborating, adjacent evidence for
   judge-level non-determinism, though it is not a direct measurement of `PASS↔CONCERNS` verdict variance.

### Benefits

- **The reliability ceiling moves.** Reducing judge variance raises the effective acceptance rate on
  borderline-but-correct artifacts without weakening the gate on real defects.
- **Noise-vs-real becomes quantified**, not just anecdotal — the study produces a per-cell accept /
  `CONCERNS` / cosmetic-vs-substantive breakdown.

---

## 3. Technical Background

### Current architecture

```
qaStoryAgent (review tier: gemini-2.5-flash → pro, NO explicit temperature)
   └─ generateStructured → QaGate { gate, top_issues[], nfr_validation }
        └─ state.terminalGateReason { ..., cosmetic }   ← persisted by task.86
```

Determinism source: `qaStoryAgent` sets no `temperature`, so it inherits the model default (non-zero).
The `clarity.deterministic` note in `qa-story-agent.ts` (NOTE 3) already flags flash unreliability on the
nuanced gate judgement. task.9's `gateConsistencyScorer` (`scorers/gate-consistency-scorer.ts`, ratio
0.2) already *observes* per-output gate self-consistency (a heuristic severity↔verdict check on a single
judge output — no LLM, no re-vote); it is prior art for *scoring* gate coherence, but it does **not**
measure the run-to-run `PASS↔CONCERNS` variance this task reduces — that is what the Phase 1 repeat-run
study adds.

### Target architecture

```
qaStoryAgent (temperature pinned low; optional bounded re-vote on borderline cosmetic CONCERNS)
```

The study reads task.86's `gateReason.cosmetic` from committed reports / `live-report --json` to split
cosmetic (Phase-4-addressable) variance from substantive (a real develop/qa-fix gap, out of scope).

---

## 4. Scope

### In scope
- ✅ An instrumented repeat-run study (committed methodology + results write-up) quantifying gate variance.
- ✅ A determinism-reduction change at `qaStoryAgent` (temperature and/or bounded re-vote), measured before/after.
- ✅ A committed substantive-`CONCERNS` regression set used as the non-suppression gate.

### Out of scope
- ❌ The gate-reason capture surface (`distilGateReason`, `terminalGateReason`, RunReport/live-trend/findings wiring) — that is task.86.
- ❌ Changing finalise-acceptance logic or the DoD-bookkeeping surface (task.80/81/83).
- ❌ The staging/commit path (task.84/85).
- ❌ Reworking `isNonActionableConcerns` routing semantics (a re-vote only *reads* the same gate object).
- ❌ New model tiers or a structured-output model seam (task.75 removed that deliberately).

---

## 5. Breaking Changes

None to schema or on-disk contracts. The only behaviour change is `qaStoryAgent`'s gate decision path
(temperature pin; optional bounded cosmetic re-vote). Guarded so a `medium`/`high` or dev-owned issue is
never re-voted and a substantive gate can never be downgraded.

---

## 6. Implementation Plan

> Prereq: task.86 landed (gate-reason capture live), so runs emit `gateReason.cosmetic`.

Sequenced so the fix (Phase 2) is data-driven from the study (Phase 1).

### Phase 1 — Quantify the gate non-determinism (live study)
**Risk:** Low (measurement only)
**Files:** `docs/testing/` (methodology + results), `scripts/e2e/*` (a thin judge-replay + repeat-run wrapper only if one doesn't already compose)

Measure judge variance in two layers so the `qaStoryAgent` judge's own non-determinism is isolated from
upstream develop/qa-fix stochasticity (a full `dogfood:cycle` re-run varies the develop and qa-fix outputs
too, which would confound the judge-variance measurement).

- [x] **Primary — isolated judge replay.** Built the thin replay harness `scripts/e2e/judge-replay.ts`
  (+ pure core `judge-replay-core.ts`, spec `judge-replay-core.spec.ts`) — none composed today. Replays a
  fixed QA-loop input (committed fixtures under `scripts/e2e/fixtures/judge-replay/`) against a tools-free
  judge replica sharing `qaStoryAgent`'s exact model tier + `qaAgentOutputSchema` + gate rule, N=5, holding
  the input byte-constant. Ran 2 models (deepseek-v4-pro, gemini-2.5-flash) × 3 fixtures. See study §2a.
- [x] **Confirmation check — full-pipeline sample.** Bounded scope (agreed at develop): the isolated-replay
  layer is the primary signal; the existing full-pipeline `docs/testing/live-trend.jsonl` (19 rows, with
  task.86 `gateReason.cosmetic`) is the end-to-end baseline that motivated the study (post-task.84
  2-accept/1-reject anecdote). A fresh `dogfood:cycle` matrix run is the documented follow-up (study §6) —
  each full run is ~490k tokens, out of the bounded run's budget.
- [x] Analysis write-up (`docs/testing/gate-determinism-study.md`): per-cell verdict spread, flipRate,
  cosmetic-vs-substantive split (via task.86's `isNonActionableConcerns`/`gateReason.cosmetic`), and the
  propagation proof. Trend rows committed to `docs/testing/gate-determinism-trend.jsonl` (11 rows). The
  substantive fixture (`task-substantive`) is the committed non-suppression regression set.

### Phase 2 — Reduce the determinism at the judge (data-driven)
**Risk:** Medium (changes `qaStoryAgent` gate behaviour)
**Files:** `src/mastra/agents/develop-story/qa-story-agent.ts`, possibly `src/mastra/pipeline/loops/qa-loop-body-step.ts`
- [x] **Step 2a — temperature pin (minimal change).** Pinned `modelSettings: { temperature: 0 }` at the
  SINGLE judge call site in `qa-loop-body-step.ts` Step 3 (preserved by `withToolCallRepair` passthrough).
  Wiring resolved: `@mastra/core` is **1.45.0** (NOTE comments said 1.38 — corrected); `modelSettings` is a
  per-call `.generate()` option / `ModelWithRetries` field, **NOT** an `Agent` constructor field (a
  constructor `modelSettings` fails tsc). Agent/call-scoped → reviewAgent/finaliseAgent/qaTaskAgent
  untouched. **Propagation confirmed** by the study's borderline temp-1.5-vs-0 contrast (flipRate 0.20 →
  0.00; a dropped temperature would leave the arms identical). Drives the `PASS↔CONCERNS` flip to zero → **stop here (2a sufficient).**
- [x] **Step 2b — bounded cosmetic re-vote — N/A (NOT implemented; 2a sufficient).** Per the task's "if 2a
  alone drives cosmetic flips to zero, stop here": the pin drove the observed `PASS↔CONCERNS` flip to zero
  and non-suppression held, so the re-vote is unnecessary. Study §5 records the design as the lever for the
  residual `CONCERNS↔FAIL` *severity* wobble (non-suppressing) should severity-label determinism ever be
  required — addable without touching the pin.
- [x] **Non-suppression gate.** The `task-substantive` regression fixture is `allNonAccepting = true` in
  **every** cell before AND after the pin (deepseek CONCERNS×4/FAIL×1; gemini FAIL×5) — the pin suppressed no
  real defect. Hard gate satisfied (study §4c).

### Phase 3 — Validation & docs
**Risk:** Low
- [x] `format:check`, lint, typecheck, unit tests green (1567 unit tests pass, incl. 13 new judge-replay-core).
- [x] Update model/QA docs to record the pinned temperature + rationale (`qa-story-agent.ts` NOTE 4;
  `qa-loop-body-step.ts` call-site comment; `docs/testing/gate-determinism-study.md`).
- [x] Update `docs/tasks/task-registry.md` task.87 row (→ 🔄 In Progress at Step 2; finalise sets accepted).

---

## 7. Files Summary

**Core implementation**
1. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — `modelSettings: { temperature: 0 }` pinned at the judge call site (Phase 2a). (2b re-vote NOT added — 2a sufficient.)
2. ✅ `src/mastra/agents/develop-story/qa-story-agent.ts` — NOTE 4 documenting the pin + rationale; corrected stale `@mastra/core` 1.38→1.45 version reference.

**Study harness + fixtures (new)**
3. ✅ `scripts/e2e/judge-replay.ts` — isolated judge-replay runner (`npm run judge:replay`).
4. ✅ `scripts/e2e/judge-replay-core.ts` + `judge-replay-core.spec.ts` — pure flip-rate/cosmetic-split core (reuses `isNonActionableConcerns`) + 13 unit tests.
5. ✅ `scripts/e2e/fixtures/judge-replay/{task-cosmetic,task-substantive,task-borderline}/qa-input.md` + `README.md` — held-constant fixtures (task-substantive = non-suppression regression set).
6. ✅ `package.json` — `judge:replay` script.

**Docs / data**
7. ✅ `docs/testing/gate-determinism-study.md` — methodology + before/after results + propagation proof + conclusion.
8. ✅ `docs/testing/gate-determinism-trend.jsonl` — 11 committed trend rows.
9. ✅ `docs/tasks/task-registry.md` — task.87 row (✅ Completed at acceptance).

---

## 8. Testing Strategy

**Live (the study is the integration test)**
- The isolated judge-replay (held-constant input) is the primary before/after test: measure `PASS↔CONCERNS`
  variance before Phase 2, and after; require cosmetic-`CONCERNS` flips to reach **zero** with the
  substantive set unchanged. The full-pipeline `dogfood:cycle` sample confirms the isolated result reflects
  end-to-end behaviour.

**Regression risk areas**
- Phase 2 over-suppression — a real defect voted away. Guarded by (a) cosmetic-only re-vote scope and
  (b) the Phase-1 substantive-`CONCERNS` regression set that must still gate.

---

## 9. Success Criteria

**Performance / signal**
- [x] Phase 1 study committed with N=5 per cell across **2 models** (deepseek-v4-pro, gemini-2.5-flash) × **3 fixtures** (cosmetic, substantive, borderline) — isolated judge-replay as the primary signal; full-pipeline confirmation via the existing `live-trend.jsonl` baseline (fresh matrix run = documented follow-up, bounded scope) — with a written cosmetic/substantive/severity variance breakdown (`docs/testing/gate-determinism-study.md` §4).
- [x] Phase 2 drives the same-input `PASS↔CONCERNS` flip-rate to **zero** across reps on the isolated judge-replay layer: the one observed acceptance flip (gemini borderline @ temp 1.5, flipRate 0.20) → **0.00** at temperature 0, with the substantive regression set unchanged. Propagation proven by the temp-1.5-vs-0 contrast.

**Code quality**
- [x] `format:check`, lint, typecheck, and unit tests pass.

**Non-suppression (hard gate)**
- [x] Every substantive case (`task-substantive`) still produces a non-accept after the pin — `allNonAccepting = true` in every cell, before and after (study §4c). No real defect voted away.

**Docs**
- [x] QA/model docs updated with the pinned temperature + rationale (NOTE 4 in `qa-story-agent.ts`; study doc; call-site comment). Re-vote (2b) rationale recorded as N/A (2a sufficient).

---

## 10. Risk Assessment

**HIGH**
1. **Determinism fix suppresses a real defect.**
   - Probability: Medium · Impact: Critical (a genuinely broken artifact gets accepted).
   - Mitigation: cosmetic-only re-vote scope reusing `isNonActionableConcerns`; a Phase-1 substantive regression set that must still gate; temperature-pin tried first (no vote) as the minimal change.
   - Rollback: revert the `qaStoryAgent` change (task.86's capture is unaffected and stays).

**MEDIUM**
2. **Live study cost/flake.**
   - Probability: Medium · Impact: Low (tokens + wall-clock; may need reruns for N).
   - Mitigation: reuse the existing `dogfood:cycle` runner; bound N≥5; commit archives incrementally.

---

## 11. Rollback Plan

**Immediate (< 1 hour)**
- Triggers: Phase 2 change accepts a known-bad artifact in the substantive regression set.
- Steps: revert the `qaStoryAgent` temperature/re-vote commit.
- Validation: re-run the substantive regression subset → all still non-accept; `npm run harness` green.

**Partial**
- Keep Phase 1 (the study — pure observability) and revert only Phase 2.

**Forward fix**
- For a too-aggressive re-vote: tighten the cosmetic guard or raise the vote quorum rather than reverting.

---

## Progress Tracking

- [x] Phase 1 — Quantify gate non-determinism (live study) — harness + fixtures + 11-row trend + write-up
- [x] Phase 2 — Reduce determinism at the judge — temperature-0 pin at the judge call site (2a); 2b N/A (2a sufficient)
- [x] Phase 3 — Validation & docs — typecheck/lint/format/tests green; study + NOTE + registry updated

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-08
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.87.qa.1.qa-gate-determinism-study-and-reduction.md](./task.87.qa.1.qa-gate-determinism-study-and-reduction.md)
- **Gate File**: [task.87.gate.1.qa-gate-determinism-study-and-reduction.yml](./task.87.gate.1.qa-gate-determinism-study-and-reduction.yml)

### Test Coverage Summary
- **Tests Executed**: 1567 (0 failures; incl. 13 new judge-replay-core)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Code review found no correctness bugs (2 low advisory cleanups, applied `64ff823`). The
temperature-0 pin propagates (gemini borderline flipRate 0.20→0.00) and drives the PASS↔CONCERNS flip to
zero; non-suppression holds (substantive `allNonAccepting=true` before & after).

## QA Artifact Locations

- QA report: `task.87.qa.[number].qa-gate-determinism-study-and-reduction.md`
- Bug reports (if any): `task.87.bug.[N].[bug-name].md`
- Quality gate: `task.87.gate.[number].qa-gate-determinism-study-and-reduction.yml` (co-located)

## Next Steps

This document is planning only. Its hard dependency, **task.86** (gate-reason capture), has **landed and is
accepted** (#364 closed; `gateReason.cosmetic` is live in state / RunReport / `live-report --json` /
live-trend / findings), so task.87 is now unblocked. To implement, invoke
`/develop-task docs/tasks/task.87.qa-gate-determinism-study-and-reduction/task.87.qa-gate-determinism-study-and-reduction.md`.
