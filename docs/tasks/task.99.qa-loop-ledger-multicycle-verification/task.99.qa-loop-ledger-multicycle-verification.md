---
id: task.99
title: "QA-loop cross-cycle ledger — multi-cycle verification: make testTriageAgent injectable, add a deterministic ≥2-cycle harness proving the decision ledger reaches the cycle-2 judge, plus one engineered live oscillation to sight it end-to-end"
type: task
description: "task.98 (early-accept hysteresis + cross-cycle decision ledger) landed and dogfood run4 (2026-07-10, framework b5fac8b) LIVE-PROVED the early-accept branch — both paths accepted at cycle 1 with the `early-accept residualLow=N` marker, story path −81% tokens vs run3. But run4 accepted on cycle 1 on BOTH paths, so it never exercised task.98's OTHER branch: the cross-cycle decision ledger, which only engages when a gate oscillates to ≥2 cycles. That branch's LOGIC is already deterministically tested (qa-decision-ledger.spec.ts, qa-loop-check.spec.ts, and the `task.98 / ledger` harness scenario that accumulates entries and renders the cycle-≥2 preamble). What is NOT covered is the emergent, end-to-end behaviour: that on a real ≥2-cycle run the rendered ledger preamble is actually threaded into the live judge's cycle-2 context with the prior-cycle SETTLED verdicts. A cheap deterministic version of this is blocked by one thing: a non-HALT continue cycle reaches the module-level `testTriageAgent`, which — unlike `qaStoryAgent` and `qaFixAgent`, both already constructor-injected into `createQaLoopBodyStep` — is not injectable, so the harness can only assert continue-path predicates, never drive a full multi-cycle execute. This task makes testTriageAgent injectable (mirroring the existing judge/fix injection), adds a deterministic 2-cycle harness scenario that threads state across cycles and asserts the cycle-2 judge prompt carries the rendered ledger with cycle-1's settled verdicts (Tier 1, zero tokens, CI-durable), then runs one engineered oscillation fixture live to observe the ledger in a real ≥2-cycle run and confirm settled items are not re-litigated (Tier 2)."
tags: [pipeline, qa-loop, convergence, decision-ledger, test-injectability, dogfood-followup, verification]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-10
updated: 2026-07-10
completed_date: 2026-07-10
pr_number: 395
estimated_effort_hours: 6
risk_level: low
epic: null
assignee: unassigned
github_issue: 394
---

# Task 99 — QA-loop cross-cycle ledger: multi-cycle verification

**Status:** Accepted

**GitHub Issue**: [#394](https://github.com/Gamaroff/syntact/issues/394)

**Review**: ✅ Review recommendations from `task.99.review.1.qa-loop-ledger-multicycle-verification.md` applied 2026-07-10 (I1 tracker link + O1 SC5 wording; O2 intentionally deferred). Re-validated by `task.99.review.2.qa-loop-ledger-multicycle-verification.md` (pipeline Step 2, 2026-07-10) — READY TO IMPLEMENT, 0 critical/0 important.

> Follow-up to **task.98** (QA-loop early-accept hysteresis + cross-cycle decision ledger). task.98's
> early-accept branch is LIVE-PROVEN by dogfood **run4** (2026-07-10, `b5fac8b`): both paths accepted at
> cycle 1 with the `early-accept residualLow=N` marker, story path −81% tokens / −76% wall vs run3. This
> task closes the one remaining confidence gap run4 left open — the **cross-cycle decision-ledger branch**,
> which only engages when a gate oscillates to ≥2 cycles and therefore was not reached by a best-case
> single-cycle run.

## Background / motivation

Dogfood run4 report: `docs/testing/dogfood-run-2026-07-10-run4.md`.

task.98 has two branches:
1. **Early-accept hysteresis** — a PASS gate whose residual `top_issues` are all `severity=low` exits the
   loop as accepted. **LIVE-PROVEN** (run4, both paths, `residualLow=1` task / `=2` story).
2. **Cross-cycle decision ledger** — on cycle ≥2 the persisted per-cycle verdicts are rendered into the
   judge preamble with an anti-relitigation instruction, so the judge stops re-adjudicating settled
   findings from scratch (the run3 ping-pong: `randomUUID` praised → flagged medium → removed → flagged as
   a deviation → polyfill introduced a real bug → FAIL). **NOT exercised end-to-end by run4** (both paths
   were single-cycle).

### What is already covered (do not re-do)

The ledger **logic** is deterministically tested today:
- `src/mastra/pipeline/loops/qa-decision-ledger.spec.ts` (177 lines) — `buildQaLedgerEntry` /
  `appendQaLedgerEntry` / `renderDecisionLedger`.
- `src/mastra/pipeline/loops/qa-loop-check.spec.ts` (135 lines) — `isQaGateEarlyAccept` /
  `isGeneratedArtifactFormatConcern`.
- `qa-loop-body-step.harness.ts` scenario `task.98 / ledger — entries accumulate across continue cycles
  and render into the cycle-≥2 preamble` — asserts accumulation + the rendered `SETTLED decisions` /
  `Cycle N — VERDICT` preamble.

### The precise gap

The **emergent, end-to-end** behaviour is untested: on a real ≥2-cycle run, is the rendered ledger
actually threaded into the **live judge's** cycle-2 context carrying cycle-1's settled verdicts? A
deterministic proof of the *wiring* (short of the model itself) is currently impossible because:

> A non-HALT continue cycle reaches the **module-level `testTriageAgent`** (invoked before the Step-5
> early-accept exit). Unlike `qaStoryAgent` (judge) and `qaFixAgent` (fix) — both already
> constructor-injected via `createQaLoopBodyStep(judge, fix)` — `testTriageAgent` is not injectable, so
> the harness can only assert continue-path *predicates* (see the B/C/G scenario rationale in
> `qa-loop-body-step.harness.ts`), never drive a full multi-cycle `execute`.

`scripts/e2e/judge-replay.ts` cannot close this either — it is a single-shot judge determinism study
(one fixed input, N reps, temperature-spread measurement), not a loop/verdict-sequence driver.

## Scope

### Tier 1 — Deterministic multi-cycle harness (primary; 0 tokens, CI-durable)

1. **Make `testTriageAgent` injectable.** Thread it through `createQaLoopBodyStep(...)` alongside the
   already-injected `qaStoryAgent` and `qaFixAgent` (default to the module-level agent when not supplied,
   so production wiring and behaviour are byte-unchanged). Mirror the exact pattern the judge/fix agents
   already use — no new abstraction.
2. **Add a 2-cycle harness scenario** (`task.99 / ledger multi-cycle`) that:
   - Drives the REAL `createQaLoopBodyStep(...).execute` in **lite mode** (as task.96 Scenario H proves
     reaches an injected judge) across **two** cycles, threading the state — including the accumulated
     ledger — from cycle 1's output into cycle 2's input, simulating the loop's re-invocation.
   - Uses a **scripted judge** returning a verdict sequence that forces a continue then a settle
     (e.g. cycle 1 CONCERNS(medium) → qa-fix → cycle 2 PASS/early-accept), and stub `qaFixAgent` /
     `testTriageAgent` that return benign results.
   - **Asserts** the cycle-2 judge received a prompt that **contains the rendered ledger preamble** with
     cycle-1's settled verdict(s) (capture the prompt the injected judge is called with), that the ledger
     accumulated exactly one entry per continue cycle, and that the terminal decision matches the scripted
     gate. This is the exact cross-cycle wiring run4 skipped, proven without a live model.

### Tier 2 — One engineered live oscillation (confirmation)

3. **Add an oscillation-engineered dogfood fixture** (or a documented `qa_early_accept`/finding tweak to
   the existing `dogfood-story1`) that reliably pushes a **real judge** to ≥2 cycles — e.g. a borderline
   medium-severity finding on cycle 1 that qa-fix resolves, so cycle 2 re-evaluates.
4. **Run it live once (repeat once if the first run happens to single-cycle)** and record, in a short
   report under `docs/testing/`, that: `qaCycleCount ≥ 2`, the ledger preamble appeared in the cycle-2
   judge context, and the cycle-1 **settled** findings were **not re-litigated** on cycle 2 (contrast with
   the run3 ping-pong). Zero new framework code — this is an observation run.

### Out of scope (explicitly deferred)

- **Tier 3 — A/B efficacy study** (`qa_early_accept: true` vs `false`, N runs each, causal token/cycle
  distribution comparison). The escape-hatch frontmatter already exists, so this needs no code and can be
  run later as a determinism-study-style follow-up. Noted, not scheduled here.

## Success Criteria

- **SC1** — `testTriageAgent` is constructor-injectable via `createQaLoopBodyStep(...)`, defaulting to the
  current module-level agent; production behaviour byte-unchanged (existing harness + specs still green).
- **SC2** — a deterministic `task.99` harness scenario drives a real ≥2-cycle lite-mode `execute` and
  asserts the **cycle-2 judge prompt contains the rendered ledger** with cycle-1's settled verdicts; runs
  under `npm run harness` with **zero** model calls.
- **SC3** — the ledger accumulates exactly one entry per continue cycle and renders the cycle-≥2 preamble;
  asserted in the same scenario (integration-level, not just the existing unit-level render).
- **SC4** — one live oscillation run recorded (`qaCycleCount ≥ 2`, ledger present in cycle-2 context,
  settled findings not re-litigated), in a dated `docs/testing/` report.
- **SC5** — `npm run typecheck`, `npm run lint`, `npm test`, `npm run harness` all green; task-registry
  status flipped to `accepted` on completion (row 110 already exists).

## Risks & mitigations

- **R1 — a "continue" cycle touches a second module-level agent** beyond `testTriageAgent` (e.g. a
  code-review agent) and stays un-isolatable. *Mitigation:* scope the scripted oscillation to
  **non-test, non-CR** findings (a REL/PERF/MNT medium) and lite mode (traceability-mapper + code-review
  both off, per task.96 Scenario H), so the only model seams reached are the injected judge + injected
  fix. If a residual module-level seam remains, make it injectable under the same default-preserving
  pattern (in scope for SC1).
- **R2 — the live oscillation single-cycles** (task.98 works too well). *Mitigation:* Tier 2 is a
  confirmation, not a gate; engineer the fixture with a genuinely borderline finding, allow one repeat,
  and if it still single-cycles, record that as itself a (weaker) positive signal and lean on Tier 1 for
  the wiring proof.

## Progress Tracking

- [x] SC1 — testTriageAgent injectable (default-preserving) — `createQaLoopBodyStep(judge, fix, testTriageAgent = defaultTestTriageAgent)`; prod call site byte-unchanged
- [x] SC2 — deterministic ≥2-cycle harness: cycle-2 judge sees the ledger — `task.99 / ledger multi-cycle` harness scenario, zero model calls
- [x] SC3 — ledger accumulation asserted at integration level — exactly one entry per continue cycle, asserted in the same scenario
- [x] SC4 — one live oscillation run recorded — `dogfood-story1` live, qaCycleCount=2, ledger present in cycle-2 judge context, cycle-1 settled findings NOT re-litigated (clean PASS cycle 2); report: `docs/testing/task.99-live-oscillation-2026-07-10.md`
- [x] SC5 — gates green + registry updated — typecheck ✅ · lint ✅ · `npm test` 1665/0 ✅ · `npm run harness` 69/0 ✅; registry row 110 flipped to `accepted` at finalise

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-10
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.99.qa.1.qa-loop-ledger-multicycle-verification.md](./task.99.qa.1.qa-loop-ledger-multicycle-verification.md)
- **Gate File**: [task.99.gate.1.qa-loop-ledger-multicycle-verification.yml](./task.99.gate.1.qa-loop-ledger-multicycle-verification.yml)

### Test Coverage Summary
- **Tests Executed**: specs 1665/0, harness 69/0 (incl. `task.99 / ledger multi-cycle`)
- **Phases Verified**: 4/4 (SC1–SC4; SC5 registry flip at finalise)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Adversarial diff code review found zero correctness bugs; production behaviour byte-unchanged. SC4 live-proven (dogfood-story1, qaCycleCount=2, ledger in cycle-2 judge context).

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `task.99.gate.1.qa-loop-ledger-multicycle-verification.yml`

All Definition of Done criteria verified:

✅ **Success Criteria:** SC1–SC5 all met (see DoD summary for per-SC code + test/observation evidence)
✅ **Tests:** `npm test` 1665/0 · `npm run harness` 69/0 (incl. `task.99 / ledger multi-cycle`) · typecheck ✅ · lint ✅
✅ **PR:** #395 → develop, QA gate PASS
✅ **Code Review:** 0 correctness bugs; production behaviour byte-unchanged
✅ **Security:** PASS (env-only reads, no secrets, no new external calls in production)
✅ **Documentation:** SC4 live-run report + QA report + review reports present
⚠️ **Compliance:** N/A (internal QA-loop tooling)

**Live proof (SC4):** dogfood-story1, DeepSeek judge — qaCycleCount=2, decision ledger threaded into the cycle-2 judge context, cycle-1 settled findings not re-litigated.

**Detailed Verification Log:** See `task.99.dod.1.qa-loop-ledger-multicycle-verification.md`.

**Task marked as ACCEPTED on:** 2026-07-10

---

## Status

Accepted
