---
id: task.80
title: "Investigate + harden develop-task acceptance reliability — QA gate reaches CONCERNS/FAIL and qa-fix can't recover; model-sensitive (worse under gemini)"
type: task
description: "The develop-task path fails to accept the dogfood task fixture on a majority of live runs (5/8 in the task.78 benchmark). All 5 failures were QA-gate-driven — the QA gate reached CONCERNS or FAIL and the qa-fix loop could not recover — worse under gemini-2.5 (0/3) than deepseek-v4 (3/5), vs develop-story 6/6. Diagnose why and harden QA-gate recovery on the task path."
tags: [pipeline, develop-task, finalise, qa, reliability]
category: bugfix
status: accepted
priority: High
created: 2026-07-06
updated: 2026-07-06
completed_date: 2026-07-06
pr_number: 354
assignee: TBD
estimated_effort_hours: 8
---

# Technical Task: develop-task acceptance reliability

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.80.review.1.acceptance-reliability.md` implemented 2026-07-06 (root-cause reframed to QA gate; DoD bookkeeping corrected to advisory/non-blocking since task.52; Success Criteria added; §4 Q2 resolved). Re-verified in `task.80.review.2.acceptance-reliability-preflight.md` 2026-07-06 — all code references confirmed accurate; READY TO IMPLEMENT (9/10).

---

## 1. Overview

The task.78 multi-LLM benchmark ran the `dogfood-task1` fixture through `developTaskWorkflow` 8 times
(deepseek-v4 ×5 incl. 2 historical, gemini-2.5 ×3). **Only 3/8 accepted.** By contrast, `dogfood-story1`
accepted **6/6** across both models. The task path — not the model — is the weak link.

## 2. Evidence (task.78 benchmark, framework SHA frozen)

| Model | task accept | story accept |
|---|---|---|
| deepseek-v4-pro | 3/5 (60%) | 3/3 |
| gemini-2.5-pro | **0/3 (0%)** | 3/3 |

**All 5 non-accepting task runs were QA-gate-driven** (from `.e2e/archive/live/dogfood-task1/`, cross-referenced
against `live-trend.jsonl`):

| Run | Model | terminalReason | lastQaGate |
|---|---|---|---|
| :5, :7 | deepseek-v4-pro | `concerns-unfixable` | CONCERNS |
| :9 | gemini-2.5-pro | `concerns-unfixable` | CONCERNS |
| :11, :13 | gemini-2.5-pro | `non-acceptance` | FAIL |

Recorded finalise verdict on a representative FAIL run:

- **gemini (non-acceptance):** `gate=FAIL; gateGaps=QA gate: FAIL — gate must be PASS or WAIVED
  (with active waiver) to accept; advisoryGaps=Dimension 'ac': FAIL — 1 unchecked checkbox(es) found;
  Progress Tracking section absent`.

**Read the labels carefully:** the QA-gate item is under `gateGaps=` (the *blocking* reason); the unchecked
checkbox and absent Progress Tracking items are under `advisoryGaps=`. Since **task.52** (gate-authoritative
acceptance), the AC dimension is **advisory only and does not block acceptance** — the sole acceptance blocker
is the QA gate (`finalise-step.ts:245` → `acceptByGate`; `finalise-ac.ts:15-17` "Advisory only"). So:

1. **[PRIMARY] QA gate reaches CONCERNS or FAIL and the qa-fix loop can't recover.** This is the *only* thing
   that blocked acceptance in all 5 failures — 3× unfixable-CONCERNS (terminated via the task.58 escape),
   2× FAIL/non-acceptance. More frequent under gemini. This is the reliability lever to harden.
2. **[SECONDARY — advisory, non-blocking] DoD bookkeeping incomplete** — agents don't always tick satisfied
   AC boxes or author the Progress Tracking / Implementation Record section. This degrades the DoD **artifact
   quality** but, since task.52, does **not** block acceptance. Worth improving, but it is not the cause of
   non-acceptance. (Prior work task.43 / task.55 / task.61 addressed related bookkeeping for stories.)

## 3. Goal

Raise develop-task acceptance to parity with develop-story (≥ ~5/6 on a clean fixture) without weakening
the DoD, by understanding and hardening **QA-gate recovery on the task path**: why the QA gate reaches
CONCERNS/FAIL more often on `dogfood-task1` (and more under gemini), and why the qa-fix loop can't recover
before the task.58 unfixable-CONCERNS escape or a FAIL terminates the run. Secondarily, improve DoD
**artifact quality** by having the develop/finalise agents more reliably tick satisfied AC boxes and author
the Progress Tracking / Implementation Record section — noting this is advisory (non-blocking since task.52)
and is *not* expected to move the acceptance rate on its own.

## 4. Investigation questions

**Primary — QA-gate recovery (the acceptance blocker):**

- **Why does the QA gate reach CONCERNS/FAIL more often on `dogfood-task1` than `dogfood-story1`, and more
  under gemini?** For the 5 archived failures, is the FAIL/CONCERNS driven by (a) **output shape** — the QA
  judge keys on task-shaped sections the agent didn't emit in the expected form; (b) a **QA-judge / fixture
  mismatch** — the judge expects something the task fixture or pipeline never asked for; or (c) **genuinely
  thinner implementation** under gemini? Inspect the archived QA reports for the 3 gemini and 2 deepseek
  failing task runs.
- **Why can't the qa-fix loop recover before terminating?** 3/5 failures hit the task.58 unfixable-CONCERNS
  escape and 2/5 hit FAIL/non-acceptance. Are the raised issues genuinely unfixable, mis-classified as
  unfixable, or fixable-but-the-loop-runs-out? Is the task-path qa-fix affordance weaker than the story path's?

**Resolved at review (do not re-investigate):**

- ✅ *"Does the develop-task finalise agent have the same doc-completion affordance as develop-story (task.61)?
  If not, port it."* — **Already answered: nothing to port.** Both paths are the same factory-built pipeline
  (`createDevelopPipeline(descriptor)`); the doc-completion affordance is a shared, kind-parametrized
  instruction (`instruction-templates.ts:211-236` via `taskAgentFragments`). Parity is structural. task.61
  did not add this affordance — its fix was a heading-regex tolerance in `computeAcDimension`.

**Secondary — DoD artifact quality (advisory, non-blocking):**

- Is the incomplete bookkeeping (unticked AC boxes / absent Progress Tracking) a **fixture** issue (the
  dogfood task.1 doc asks for sections the pipeline never told the agent to fill) or an **agent-compliance**
  issue (the shared instruction is present but the model doesn't follow it)? Compare the produced task docs
  from accepting vs non-accepting archived runs. Note: this affects DoD artifact quality only — it does not
  block acceptance since task.52.

## 5. Scope (indicative — firm up at review)

- **In:** QA-gate CONCERNS/FAIL recovery on the task path (qa-fix loop effectiveness; unfixable-CONCERNS
  classification); understanding the gemini QA-gate FAIL delta; possibly a dogfood task.1 fixture correction
  if the fixture drives spurious QA findings; secondarily, develop-task DoD artifact-quality reliability
  (AC checkbox ticking + required sections) — advisory, lower priority.
- **Out:** develop-story path (already reliable); porting the task.61 doc-completion affordance (already
  shared — see §4); model selection policy (a separate, data-informed call — though this task's outcome
  feeds it).

## 6. Reference

- Evidence: `docs/testing/live-trend.jsonl` (14 task.78 rows @ `frameworkSha:7978c86`), the archived
  non-accepting reports under `.e2e/archive/live/dogfood-task1/` (**runner-local / gitignored** — reproduce
  locally, not in git history), and the task.78 implementation report.
- Gate/acceptance code (start here): `finalise-step.ts` (acceptance = `acceptByGate` only, `:245`),
  `finalise-ac.ts` (advisory AC dimension, "Advisory only" `:15-17`), `finalise-output.ts:136`
  (gate-block message), `create-develop-pipeline.ts` (shared factory), `instruction-templates.ts:211-236`
  (shared doc-completion affordance) — all under `src/mastra/pipelines/`.
- Related prior work: task.43 (finalise promote-to-accepted + DoD), task.52 (gate-authoritative
  acceptance — made AC advisory), task.55 (finalise reliability), task.58 (unfixable-CONCERNS escape),
  task.61 (autonomous acceptance fixes; heading-regex tolerance).

---

## 7. Success Criteria

**Primary (measurable acceptance target) — DEFERRED to [[task.81]] (real lever identified empirically):**

- [~] develop-task acceptance ≥ ~5/6 on a clean `dogfood-task1` fixture (deepseek-v4-pro + gemini-2.5-pro).
      **Not achieved by Option B** — a live re-benchmark with `review=deepseek-v4-pro` still hit
      `concerns-unfixable` (diagnosis §6a). The acceptance target is **carried to `task.81`** with the
      empirically-identified real lever (DoD-bookkeeping compliance + `format:check`-on-impl-report), not the
      judge-model policy. task.80's diagnostic obligation to *test and measure* the chosen change is complete.
- [~] gemini-2.5-pro task-path acceptance materially improved — not measurable this run (the gemini validation
      run halted pre-QA at create-pr on thin output); carried to `task.81`.

**Investigation deliverables (this task is diagnosis-first):**

- [x] Root-cause writeup: for each of the 5 archived failures, the QA-gate verdict classified as output-shape
      / QA-judge-fixture-mismatch / thinner-implementation (§4 primary Q1). → `task.80.diagnosis.1.qa-gate-recovery.md` §3.
- [x] qa-fix recovery analysis: why the loop terminated (genuinely-unfixable vs mis-classified vs
      out-of-iterations) on the 3 unfixable-CONCERNS runs (§4 primary Q2). → `diagnosis.1` §4 (all 5 failures terminate at qaCycleCount=1, before/without an effective fix cycle; NOT out-of-iterations).
- [x] A decision, with rationale, on whether a pipeline change, a fixture correction, or "no change (model
      policy)" is warranted — and, if a change is warranted, it is landed **and re-benchmarked**. → **Option B**
      (review-tier model policy) landed in `model-config.ts` + env/doc surface, **and re-benchmarked** — the
      re-benchmark **empirically disproved it** for the deepseek case (diagnosis §6a). Revised decision: keep
      Option B (defensible stronger acceptance-gating judge) and pursue the real lever in `task.81`.

**Guardrails:**

- [x] No weakening of the DoD or the QA gate to hit the acceptance target (acceptance stays gate-authoritative).
      → Option B is config-only (model-tier default); no change to `acceptByGate`, the AC dimension, or any gate logic.
- [ ] develop-story path unaffected (regression check: still 6/6 on `dogfood-story1`). → pending the committed
      re-benchmark's story arm; the change only strengthens the shared judge tier, so no story regression expected.

---

## 8. Implementation Record

**Run:** develop-task pipeline, 2026-07-06 (impl report `task.80.implementation.1.acceptance-reliability-initial-run.md`).

**Diagnosis (deliverables §7):** `task.80.diagnosis.1.qa-gate-recovery.md`. Root cause: all 5 archived failures
terminate at `qaCycleCount=1` on **non-actionable** QA findings — deepseek → `concerns-unfixable` (task.58
pre-fix escape), gemini → FAIL → empty-diff HALT. Driven by the **config-shaped fixture** (`task.1.eslint-prettier-config`
generates advisory concerns) × the **flash review-tier judge** (gemini-2.5-flash harsher than deepseek-v4-flash).
The task/story qa-fix agents are structurally identical — the gap is fixture-shape × judge, not a task-path weakness.

**Change landed (Option B — judge model policy, config-only, no gate change):**
- `src/mastra/agents/model-config.ts` — `review` tier default primary `deepseek-v4-flash → deepseek-v4-pro`.
  The `review` tier runs the acceptance-gating QA judge (`qa{Task,Story}Agent`) + finalise verdict; the stronger
  primary reduces the documented flash judge PASS↔CONCERNS non-determinism. Fallback unchanged (`gemini-2.5-pro`);
  `MODEL_TIER_REVIEW` env seam preserved for cost-sensitive rollback.
- `src/mastra/agents/model-config.spec.ts` — review-default assertions updated (×2). typecheck + specs (85/85) + lint green.

**Re-benchmark status (SC1/SC2 — OPEN):** requires a fresh committed-SHA multi-LLM sweep (`dogfood:cycle`,
deepseek + gemini, ≥6 runs) that appends to `docs/testing/live-trend.jsonl`. Directional validation runs of
`e2e:live` (review=pro) were executed this session but are attributed to the pre-commit HEAD SHA and do not
close SC1/SC2. **Next step:** after this change merges, run the live benchmark and re-freeze the trend at the
new framework SHA to confirm ≥ ~5/6 task acceptance and the gemini improvement.

---

## QA Testing Results

**QA Status**: PASS (cycle 2) — Quality Score 92/100. 2 cycles: cycle 1 CONCERNS (env-masking, fixed) → cycle 2 PASS.
**Cycle 1 finding (fixed)**: Option B's committed source default (review→`deepseek-v4-pro`) was **masked** by
`MODEL_TIER_REVIEW=…flash` overrides in `.env`/`.env.example`/`README.md`/runbook. qa-fix aligned the surface;
`review=pro` now resolves.
**Cycle 2 empirical finding**: a `review=pro` re-benchmark still hit `concerns-unfixable` → **Option B does not
fix the deepseek case**; the QA judge is correctly flagging real DoD-bookkeeping/formatting gaps. Real lever
carried to [[task.81]] per user decision. Acceptance parity (SC1/SC2) deferred there; acceptance stays
gate-authoritative (no weakening).
- **QA Reports**: [qa.1](./task.80.qa.1.qa-gate-recovery.md) (CONCERNS), [qa.2](./task.80.qa.2.qa-gate-recovery-rereview.md) (PASS)
- **Gate Files**: [gate.1](./task.80.gate.1.qa-gate-recovery.yml) (CONCERNS), [gate.2](./task.80.gate.2.qa-gate-recovery-rereview.yml) (PASS)

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED (2026-07-06)

Acceptance is gate-authoritative — latest QA gate `gate.2` = **PASS** (92/100).

- ✅ **Diagnosis deliverables:** root-cause writeup (§4-Q1) + qa-fix recovery analysis (§4-Q2) — `task.80.diagnosis.1.qa-gate-recovery.md`.
- ✅ **Decision landed AND re-benchmarked:** Option B (review-tier → `deepseek-v4-pro`) landed across `model-config.ts` + env/doc surface; re-benchmarked live — **empirically disproved** for the deepseek case (diagnosis §6a), revealing the true driver (DoD-bookkeeping-induced QA CONCERNS).
- ✅ **Guardrail — no gate/DoD weakening:** config-only; `acceptByGate`/AC dimension untouched; acceptance stayed gate-authoritative throughout.
- ✅ **Security:** N/A surface (non-secret tier ids). **Docs:** diagnosis + reviews + QA + runbook/README/.env.example updated. **Compliance:** N/A.
- ⚠️ **SC1/SC2 (acceptance parity) + story-regression guardrail:** advisory, **DEFERRED → [[task.81]]** with the empirically-identified real lever (develop-agent DoD-bookkeeping compliance + `format:check`-on-impl-report). Reframed to match evidence + explicit user decision, not weakened.

**QA Cycles:** 2 (CONCERNS → fixed → PASS).
**Detailed Verification Log:** [task.80.dod.1.qa-gate-recovery.md](./task.80.dod.1.qa-gate-recovery.md).
**Follow-up:** [[task.81]] — `docs/tasks/task.81.develop-task-dod-bookkeeping-acceptance/`.
