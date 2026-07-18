---
id: task.98
title: "QA-loop convergence: early-accept on PASS-with-only-low-issues + cross-cycle decision ledger to stop judge relitigation ping-pong"
type: task
description: "Dogfood run 2026-07-10 run3 (framework 9434dba, syntact-dogfood PR #67): the story QA loop ran 5 cycles with an oscillating gate (PASS→CONCERNS→PASS→FAIL→PASS) on a story that developed in 1 iteration, burning ~1.54M tokens / ~32 min after cycle 1 had already returned PASS (quality_score 100, two LOW advisory findings — one literally 'Acceptable as-is for now'). Two loop-design defects: (1) isQaGateExit only exits PASS with ZERO top_issues, so advisory low-severity polish forces qa-fix cycles; (2) each cycle's judge re-adjudicates from scratch with no memory of prior verdicts — cycle 2 flagged crypto.randomUUID as a medium portability risk after cycle 1 praised it as security-positive, the fix removed it, cycle 3 flagged the removal as a Dev-Notes deviation and directed switching back with a polyfill, and the fix-authored polyfill introduced a genuine latent bug that cycle 4 FAILed on. Fix: (a) early-accept hysteresis — PASS whose residual top_issues are all severity=low exits the loop as accepted with residuals recorded as advisory; (b) a persisted per-cycle decision ledger rendered into the judge preamble on cycle ≥2 with an anti-relitigation instruction. temperature:0 (task.87) is already pinned and insufficient — the input changes each cycle; the ledger changes the input contract."
tags: [pipeline, qa-loop, convergence, efficiency, judge-determinism, dogfood-regression, token-cost]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-10
updated: 2026-07-10
completed_date: 2026-07-10
estimated_effort_hours: 8
risk_level: medium
epic: null
assignee: unassigned
github_issue: 392
pr_number: 393
---

# Task 98 — QA-loop convergence: early-accept hysteresis + cross-cycle decision ledger

**Status:** Accepted
**Review:** ✅ All review recommendations from `task.98.review.1.qa-loop-early-accept-decision-ledger.md` implemented 2026-07-10; re-review `task.98.review.2.*` confirmed READY TO IMPLEMENT (10/10) 2026-07-10

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: `task.98.gate.1.qa-loop-early-accept-decision-ledger.yml` — ✅ PASS (100/100)

All Definition of Done criteria verified:

✅ **Success Criteria:** 14/14 (11 full-spec, 2 doc-integration, 1 CI-gated confirmed green) — traceability `.summaries/qa-traceability-matrix.md`
✅ **Tests:** full suite 1665 pass / 0 fail; harness 20 pass; typecheck 0 non-pre-existing; lint/format clean
✅ **PR:** #393 → develop (QA-approved)
✅ **Documentation:** QA-loop exit taxonomy in `docs/architecture/concepts/agent-loops.md`; CHANGELOG N/A (internal pipeline change)
✅ **Security:** PASS — no secrets/auth/crypto/external surface
✅ **Performance / Reliability / Maintainability:** PASS — bounded ledger, additive/resume-safe state, pure zero-import helpers
⚠️ **Compliance:** NOT_APPLICABLE — internal QA-loop behavior change

**Detailed Verification Log:** See `task.98.dod.1.qa-loop-early-accept-decision-ledger.md`.

**Task marked as ACCEPTED on:** 2026-07-10
**GitHub Issue:** [#392](https://github.com/Gamaroff/syntact/issues/392)
**Source:** dogfood run report `docs/testing/dogfood-run-2026-07-10-run3.md`, Finding 1.
**Trigger run:** `dogfood-story1` runId `9038d1e7-0adc-411a-97ee-51e2f75acdda`, framework `9434dba`, syntact-dogfood **PR #67** (closed; commits + per-cycle gate files preserved).

## Overview

The story QA loop accepted `story.1.1` after **5 QA cycles** despite the develop step completing in
**1 iteration** and **cycle 1 already returning `gate: PASS` with `quality_score: 100`**. The verdict
oscillated PASS→CONCERNS→PASS→FAIL→PASS; the anti-loop guard fired at cycle 4/5 ("escalation
imminent"), and the run came one flaky verdict away from a false non-acceptance at the cap. Cycles
2–5 cost ~1.54M tokens / ~32 min and their net product value was marginally stronger tests — while
*introducing* a real latent bug (a broken crypto polyfill) that a fifth cycle then had to remove.

**Scope:** the shared QA loop (`qa-loop-body-step.ts` + `qa-loop-check.ts`) used by BOTH the
develop-story and develop-task pipelines.

**Key deliverables:**

1. **Early-accept hysteresis** — a new pure predicate: `gate === 'PASS'` AND every `top_issues[]`
   entry is `severity: low` ⇒ successful loop exit (accepted), residual issues recorded as advisory.
2. **Cross-cycle decision ledger** — per-cycle gate verdicts + findings + fix dispositions persisted
   in pipeline state and rendered into the `qaStoryAgent`/`qaTaskAgent` preamble on cycle ≥ 2, with an
   explicit anti-relitigation instruction (settled aspects untouched by the latest diff stay settled;
   a finding that reverses a prior cycle's directive must be surfaced as a *conflict*, not actioned).
3. **Escape hatch** — a per-doc `qa_early_accept: false` frontmatter override (mirroring the task.40
   `code_review_blocking` pattern) restoring strict zero-issue exit semantics.

**Expected outcome:** a run shaped like the trigger run exits at cycle 1 (~60% of story-path tokens
saved); relitigation ping-pong (cycle 2→3→4 pattern) is structurally prevented; genuinely blocking
findings (medium/high, deterministic-gate FAILs, blocking CR findings) route to qa-fix exactly as today.

## Motivation

### Current problems

1. **Advisory polish forces full fix cycles.** `isQaGateExit` (`qa-loop-check.ts:42`) exits a PASS
   only with **zero** `top_issues`. Trigger-run cycle 1 PASSed at score 100 with two LOW findings —
   one saying *"Acceptable as-is for now"* — yet the loop ran qa-fix, re-review, and a full re-judge.
2. **The judge relitigates settled decisions.** Each cycle re-adjudicates from scratch. Gate.1 praised
   `crypto.randomUUID()` (*"natively available in jsdom ^25… a security-positive pattern"*); gate.2
   flagged the same code as a MEDIUM portability risk; the fix removed it; gate.3 flagged the removal
   as a Dev-Notes deviation and directed switching back with a polyfill; the fix-authored polyfill
   contained a genuine latent `Object.defineProperty` TypeError bug that gate.4 correctly FAILed on.
   Three of four fix cycles existed only to satisfy contradictory judge directives.
3. **Sampling determinism is already exhausted.** task.87 pinned `temperature: 0` on the judge
   (`qa-loop-body-step.ts:1189`); the contradictions above happened *with* greedy decoding, because
   each cycle's **input** differs (new diff, new report content). Only changing the input contract
   (the ledger) addresses this.
4. **Cost and reliability tail.** `live-trend.jsonl` story-path qaCycles range {1,2,4,5,6}; high-cycle
   runs cost 2.5–6.2M tokens / 40+ min. The 2026-07-09 run (`acc=false`, `qaCycles=6`) is plausibly
   this failure mode reaching the cap — a false non-acceptance.

### Benefits

1. **~60% story-path token saving** on runs shaped like the trigger (exit at cycle 1 vs cycle 5);
   p50 qaCycles expected to drop toward 1 for clean develops.
2. **Eliminates loop-induced regressions** — the cycle-4 bug existed only because churn rewrote the ID
   generator twice; fewer unnecessary fix cycles = fewer chances to break a passing tree.
3. **Reduces false non-acceptance risk at the cap** (MAX_QA_CYCLES=5) for healthy work items.
4. **Both pipelines benefit** — the loop body is shared by develop-story and develop-task.
5. **No QA weakening** — blocking CR findings force `gate = 'FAIL'` *before* the exit check
   (`qa-loop-body-step.ts:1219–1232`), and deterministic Static/Test/Lint/Format gate failures never
   produce a PASS verdict; neither can be swallowed by early-accept.

## Technical Background

### Current architecture (the loop's exit/continue decision surface)

- `src/mastra/pipeline/loops/qa-loop-check.ts` — pure, import-free predicates (strip-types-safe):
  `shouldExitQaLoop`, `isQaGateExit` (PASS+empty / WAIVED+attributed), `isNonActionableConcerns`
  (task.58), `isGeneratedArtifactFormatConcern` (task.83).
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` (~1711 lines) — the shared loop body:
  - **Step 3** (~L1099–1200): builds `qaStoryPromptPreamble` (code-review context etc.), invokes the
    judge with `temperature: 0` (task.87) via `generateStructuredResilient` (task.96).
  - **CR blocking** (~L1219–1232, task.40/50): high-confidence correctness bugs append `CR-{cycle}-{n}`
    to `top_issues`, set reliability NFR FAIL, and drive `gate.gate = 'FAIL'`.
  - **Step 5** (~L1354): `isQaGateExit(gate)` → persist gate, set `qaHalted: true`, exit accepted.
  - **Step 5b** (task.83), **Step 6** (task.58): scoped CONCERNS escapes.
  - **Step 12** continue path: persists `priorQaFixFilesModified` for the next cycle's scoped re-review
    — the existing precedent for cross-cycle state (`pipeline-state.ts:298`).
- `src/mastra/pipeline/state/pipeline-state.ts` — zod state schema (e.g. `qaCycleCount` at L184).

### Trigger-run evidence (per-cycle gate files, syntact-dogfood PR #67)

| cycle | gate | score | driver | tokens (cum.) |
|-------|------|-------|--------|----------------|
| 1 | PASS | 100 | 2 LOW advisory test-polish findings → forced into qa-fix | 985,327 |
| 2 | CONCERNS | 70 | NEW MEDIUM: crypto.randomUUID portability — contradicts gate.1's own praise | 1,536,051 |
| 3 | PASS | 100 | LOW: fix-2's custom ID generator "deviates from Dev Notes" — reverses gate.2's directive | 2,057,518 |
| 4 | FAIL | 80 | GENUINE bug in fix-3's polyfill (`Object.defineProperty` TypeError) — CR-4-1 caught it correctly | 2,347,323 |
| 5 | PASS | 100 | zero issues → exit | 2,496,993 |

### Target architecture

Three additions, no removals:

1. **`isQaGateEarlyAccept(gate)`** (new pure predicate, `qa-loop-check.ts`): `gate === 'PASS'` &&
   `top_issues.length > 0` && every issue `severity === 'low'`. Checked in the loop body immediately
   after the unchanged `isQaGateExit` (Step 5), exiting identically (`qaHalted: true`, accepted) but
   recording residual issues as advisory in the persisted gate log/report and a **distinct**
   `terminalGateReason` (e.g. `early-accept-low-residuals`, so `run-outcome.ts`/finalise names the
   cause rather than emitting a plain PASS reason). Gated by the escape hatch below (default on).
   *Scope note:* the predicate is deliberately broad — PASS ∧ non-empty ∧ every issue `severity:low`,
   with NO non-dev-owned / non-code-edit carve-out (unlike task.58's `isNonActionableConcerns`). This
   is an explicit decision (review.1 Q1): maximise the token saving; a dev-actionable low is still
   swallowed. Tightening to non-dev-owned is a documented forward-fix, not this task.
2. **Escape-hatch state field** (`pipeline-state.ts`): a run-level optional `qaEarlyAccept` boolean
   mirroring `codeReviewBlocking` (L292), sourced with the same precedence (dod-json → frontmatter →
   run-level default `true`). This is the full `code_review_blocking` mirror (review.1 Q2), NOT a
   frontmatter-only hatch — the plan's Step-5a snippet reads `state.qaEarlyAccept ?? true`.
3. **`qaDecisionLedger`** (new optional state field, `pipeline-state.ts`): bounded per-cycle entries
   `{cycle, gate, issues: [{id, severity, finding≤N chars, suggested_action≤N chars}], fixDisposition}`.
   Appended on every continue path; rendered into the judge preamble on cycle ≥ 2 with the
   anti-relitigation instruction. Survives suspend/resume because it lives in pipeline state.

## Scope

### In scope

- ✅ `qa-loop-check.ts` — new `isQaGateEarlyAccept` predicate + unit tests
- ✅ `qa-loop-body-step.ts` — early-accept exit wiring (Step 5a), ledger persist + preamble rendering
- ✅ `pipeline-state.ts` — `qaEarlyAccept` (run-level escape hatch) + `qaDecisionLedger` optional fields
- ✅ Per-doc `qa_early_accept: false` escape hatch (frontmatter + dod-json + run-level state field,
  full `code_review_blocking` mirror)
- ✅ Both pipelines (develop-story + develop-task) — the loop body is shared
- ✅ Harness fixtures replaying the trigger run's gate.1–gate.4 through the new predicates

### Out of scope

- ❌ Judge prompt/schema redesign or severity taxonomy changes (`qa-gate-output.ts` unchanged)
- ❌ Changes to CR blocking (task.40/50), deterministic gates, task.83/58 escapes, or FAIL handling —
  the cycle-4 FAIL was correct behavior and is explicitly preserved
- ❌ Further sampling-determinism work (task.87 already pinned temperature:0; measured by judge-replay)
- ❌ MAX_QA_CYCLES changes; anti-loop-indicator changes
- ❌ qa-fix agent behavior changes (the ledger informs the *judge*; qa-fix keeps acting on the gate)
- ❌ agent-skills repo skill-doc parity updates (follow-up if the behavior lands; see Risks)

## Breaking Changes

**None — external APIs and schemas are stable.** Two behavioral changes within the pipeline:

1. **PASS + all-low top_issues now exits the loop as accepted** (previously routed to qa-fix).
   - *Before:* cycle-1 PASS with 2 LOW findings → qa-fix cycle 2.
   - *After:* cycle-1 PASS with 2 LOW findings → accepted; findings recorded as advisory.
   - *Affected:* run outcomes only (qaCycleCount distributions in trend data will shift down — this is
     the point). No consumer code change required.
   - *Migration/opt-out:* set `qa_early_accept: false` in the work-item frontmatter to restore strict
     zero-issue exit semantics per document.
2. **New optional state field `qaDecisionLedger`.** Additive and optional in the zod schema — older
   persisted run snapshots without the field parse unchanged (resume-compatible). No migration needed.

## Implementation Plan

> Detailed implementation guide: [task.98.plan.qa-loop-early-accept-decision-ledger.md](task.98.plan.qa-loop-early-accept-decision-ledger.md)

### Phase 1 — Pure predicate + unit tests (Risk: Low)

Files: `src/mastra/pipeline/loops/qa-loop-check.ts`, `src/mastra/pipeline/loops/qa-loop-check.spec.ts`

- [x] Add `isQaGateEarlyAccept(gate)` pure predicate (PASS ∧ non-empty ∧ all-low), zero imports,
      strip-types-safe, mirroring the existing predicate documentation style
- [x] Unit tests: all-low PASS → true; PASS+empty → false (that is `isQaGateExit`'s exit, not this);
      PASS with one medium → false; CONCERNS/FAIL/WAIVED → false; replay of trigger-run gate.1
      (2 LOW dev-owned issues) → true; replay of gate.4 (mediums) → false

### Phase 2 — Early-accept exit wiring + escape hatch (Risk: Medium)

Files: `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/state/pipeline-state.ts`

- [x] Add a run-level optional `qaEarlyAccept` boolean to `pipeline-state.ts`, mirroring
      `codeReviewBlocking` (L292) — full `code_review_blocking` parity (review.1 Q2), NOT
      frontmatter-only
- [x] New Step 5a immediately after the `isQaGateExit` exit (~L1370): when the escape hatch permits and
      `isQaGateEarlyAccept(gate)`, exit with `qaHalted: true` — same shape as Step 5 — plus an
      `early-accept` marker in the stage-event detail and a **distinct** `terminalGateReason`
      (`early-accept-low-residuals` — do NOT reuse the plain `distilGateReason` PASS reason, which
      would erase the distinction), and residual issues appended to the qa cycle log as advisory
- [x] Resolve the override with `resolveQaEarlyAcceptPolicy` / `readQaEarlyAcceptFrontmatter`
      (`qa_early_accept: false`) alongside — and shaped like — `resolveCodeReviewPolicy` /
      `readCodeReviewBlockingFrontmatter` (~L1212); precedence dod-json → frontmatter →
      `state.qaEarlyAccept ?? true`
- [x] Extend `appendQaCycleLog`'s `action` union (L206) with `'early-accept'` AND update its
      `historyRow` ternary (L212, currently `action === 'exit' ? 'exit' : 'fix applied'`) so an
      early-accept renders distinctly, not as "fix applied"
- [x] Confirm ordering: Step 5a runs AFTER CR blocking (~L1219 drives gate to FAIL first) and does not
      fire on resume paths where Step 5 itself wouldn't (mirror Step 5's resume semantics exactly — no
      `resumeData === undefined` guard; that guard belongs to the task.83 re-eval, not exits)

### Phase 3 — Decision ledger: state + preamble + instruction (Risk: Medium)

Files: `src/mastra/pipeline/state/pipeline-state.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`

- [x] Add optional `qaDecisionLedger` array field to the state schema (bounded: cap entries per cycle
      and chars per finding/action to keep prompt growth O(cycles), truncation-safe)
- [x] Append a ledger entry on every continue path (Step 5b, Step 6 fall-through, Step 12) recording
      the cycle's verdict, issues, and fix disposition (files modified / bug filed)
- [x] Render the ledger into `qaStoryPromptPreamble` (~L1099–1146) on cycle ≥ 2 with the
      anti-relitigation instruction: previously-adjudicated aspects untouched by the latest diff are
      settled; a directive that reverses a prior cycle's directive must be reported as a `conflict`
      finding (advisory), not a new dev-actionable issue
- [x] Verify the preamble path is shared (or mirrored) for `qaTaskAgent` so the task pipeline gets parity

### Phase 4 — Fixtures, docs, validation (Risk: Low)

Files: harness fixtures, `docs/testing/`, task doc

- [x] Harness/fixture coverage: a synthetic run replaying trigger-run gate.1 exits at cycle 1 via
      early-accept; a gate with a medium issue still routes to qa-fix; `qa_early_accept: false`
      restores old behavior; ledger survives a qa-gate suspend/resume
- [x] `npm run typecheck && npm run lint && npm test` green (excluding the two known pre-existing
      develop CI reds — see `docs/tasks/task-registry.md` note / memory)
- [x] Update pipeline behavior docs where the QA loop exit rules are described
- [x] Post-merge (advisory, not a gate) — **deferred to post-merge as designed**: one live
      `npm run dogfood:cycle -- --kind story --keep-branches` capture run; record qaCycles/tokens vs the
      {1,2,4,5,6} trend band in a dogfood run report (cannot run pre-merge; not a merge gate)

## Files Summary

**Core implementation (modified):**

1. ✅ `src/mastra/pipeline/loops/qa-loop-check.ts` — added `isQaGateEarlyAccept` predicate (zero-import)
2. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — Step 5a early-accept exit, escape-hatch resolution,
   `appendQaCycleLog` `'early-accept'` disposition, ledger append on both continue paths + cycle-≥2 preamble render
3. ✅ `src/mastra/pipeline/state/pipeline-state.ts` — `qaEarlyAccept` (run-level default `true`) + optional `qaDecisionLedger` fields
4. ✅ `src/mastra/pipeline/state/work-item-dod.ts` — `qaEarlyAccept` in `dod-json` `deterministicConstraints`;
   `resolveQaEarlyAcceptPolicy` + `readQaEarlyAcceptFrontmatter` helpers (full `code_review_blocking` mirror)
5. ✅ `src/mastra/pipeline/state/input-schema.ts`, `src/mastra/pipelines/develop-task/input-schema.ts`,
   `src/mastra/pipelines/develop-story/input-schema.ts` — `qaEarlyAccept` run-level input (all three duplicated schemas)
6. ✅ `src/mastra/pipeline/workspace/steps/parse-repo-url-step.ts` — seed `qaEarlyAccept` from input (`?? true`)

**Core implementation (new):**

7. ✅ `src/mastra/pipeline/loops/qa-decision-ledger.ts` — pure, zero-import ledger helpers
   (`buildQaLedgerEntry` / `appendQaLedgerEntry` / `renderDecisionLedger` + bounds), extracted for strip-types testability

**Tests:**

8. ✅ `src/mastra/pipeline/loops/qa-loop-check.spec.ts` — `isQaGateEarlyAccept` truth table + 4 archived-gate replays
9. ✅ `src/mastra/pipeline/loops/qa-decision-ledger.spec.ts` — build/append/render/bounds (new)
10. ✅ `src/mastra/pipeline/state/work-item-dod.spec.ts` — `resolveQaEarlyAcceptPolicy` matrix + `readQaEarlyAcceptFrontmatter` tri-state
11. ✅ `src/mastra/pipeline/state/pipeline-state.spec.ts` — `qaEarlyAccept` default + `qaDecisionLedger` resume-compat/round-trip/bound
12. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` — composed Step-5a decision, escape hatch, CR-interplay, ledger accumulate/render

**Documentation:**

13. ✅ `docs/tasks/task-registry.md` — task.98 row (already present; "Next Available Task Number" = 99); status → 🔄 In Progress
14. ✅ `docs/architecture/concepts/agent-loops.md` — QA-loop terminal-exit taxonomy (Step 5a + escape hatch + ledger)

**Deleted:** none.

## Testing Strategy

**Unit tests** (`qa-loop-check.spec.ts`, strip-types runner):
- Predicate truth table: PASS/CONCERNS/FAIL/WAIVED × all-low/mixed/empty/non-low `top_issues`
- Replays of the four archived trigger-run gates (gate.1 → true; gate.2/gate.3¹/gate.4 → false)
  ¹gate.3 is PASS+all-low and WOULD early-accept — assert true; the point is it never gets reached
- Boundary: severity strings outside {low,medium,high}; missing severity → false (conservative)

**Integration/harness tests:**
- Loop-body harness: cycle-1 PASS+all-low exits with `qaHalted: true`, gate persisted, advisory logged
- CR-blocking interplay: high-confidence CR finding drives FAIL before Step 5a — early-accept cannot fire
- Escape hatch: `qa_early_accept: false` → old behavior (routes to qa-fix)
- Ledger: entries appended per continue-cycle; rendered in preamble on cycle ≥ 2; survives
  qa-gate suspend/resume (state round-trip)

**Performance validation:**
- Baseline (this task's evidence): trigger run 5 cycles / 2.52M tokens; story-path trend qaCycles {1,2,4,5,6}
- Post-merge advisory capture run (`--kind story --keep-branches`): expect qaCycles ≤ 2 for a clean
  develop, and the run report records the delta (advisory — a single live run is not a statistical gate)

**Consumer tests:**
- `run-report` / `live-trend` consumers: `qaCycleCount` semantics unchanged (still the count of cycles
  run); no schema change to reports

## Success Criteria

**Functional:**
- [x] A `gate: PASS` whose `top_issues` are all `severity: low` exits the QA loop as accepted, with
      residual issues recorded as advisory (gate file persisted, qa cycle log annotated `early-accept`)
- [x] A `gate: PASS` containing any medium/high issue still routes to qa-fix (no change)
- [x] Blocking CR findings and deterministic-gate failures are unaffected (gate driven to FAIL before
      the early-accept check — cycle-4-style genuine regressions are still caught)
- [x] `qa_early_accept: false` frontmatter restores strict zero-issue exit semantics
- [x] On cycle ≥ 2 the judge prompt contains the rendered decision ledger + anti-relitigation instruction
- [x] Ledger survives qa-gate/qa-fix suspend → resume (persisted in pipeline state)

**Performance:**
- [x] Fixture replay: the trigger run's cycle-1 gate exits at cycle 1 under the new predicate
      (≡ ~1.54M tokens / ~32 min saved on that run shape)
- [x] Ledger preamble growth is bounded (hard char cap per entry; O(cycles) total, ≤ ~2KB at the cap)

**Code quality:**
- [x] `qa-loop-check.ts` stays zero-import / strip-types-safe; predicate is side-effect-free
- [x] Typecheck, lint, and full test suite pass (modulo the two documented pre-existing develop reds)
- [x] Test coverage maintained on the loops module

**Migration:**
- [x] Task registry row for task.98 added; "Next Available Task Number" verified = 99 (already applied
      in the working tree — do NOT re-apply a stale "97 → 99"; the task.93 sync-registry CI red is a
      known pre-existing drift, out of scope)
- [x] Older persisted state without `qaDecisionLedger` parses unchanged (field optional; resume-compatible)
- [x] QA-loop exit-rule documentation updated

## Risk Assessment

### Medium risk

1. **QA weakening — a low-severity finding masks a real defect**
   - Risk: the judge mislabels a genuine bug `low` and early-accept ships it without a fix cycle.
   - Probability: Low–Medium · Impact: Medium
   - Mitigation: blocking CR findings (independent correctness pass) force FAIL before the check;
     deterministic Static/Test/Lint/Format gates never yield PASS on failure; residuals are recorded
     as advisory (visible in gate file + report, not silently dropped); per-doc escape hatch.
   - Rollback: set `qa_early_accept: false` (per-doc) or revert Phase 2 (predicate is inert if unwired).
2. **Ledger biases the judge into rubber-stamping** (anchoring on prior PASS verdicts)
   - Risk: cycle-≥2 judges under-report NEW defects introduced by the latest fix.
   - Probability: Medium · Impact: Medium
   - Mitigation: instruction is scoped — only aspects *untouched by the latest diff* are settled; the
     latest diff itself is always fully in scope (the scoped re-review of `priorQaFixFilesModified`
     already focuses attention there). Fixture asserts cycle-4-style CR findings still gate.
   - Rollback: stop rendering the ledger (one-line preamble change); state field stays inert.
3. **Resume-path regressions in a 1700-line loop body**
   - Risk: Step 5a fires (or fails to fire) incorrectly on qa-gate/qa-fix/on-halt resume paths.
   - Probability: Medium · Impact: Medium
   - Mitigation: Step 5a mirrors Step 5's exact resume semantics (exit checks run on resume too);
     harness covers the suspend/resume round-trip; task.96's boundary behavior untouched.

### Low risk

4. **Prompt-size growth from the ledger** — bounded by hard char caps; ≤ ~2KB worst case. Monitor
   tokens-per-cycle in the post-merge capture run.
5. **Trend-analytics discontinuity** — qaCycles distribution shifts down by design; the anomaly
   detector keys on non-acceptance/cap-hit/stall, not low cycle counts. Note the change in the run report.
6. **agent-skills doc drift** — the skills' QA-loop description (agent-skills repo) will lag the new
   exit rule; follow the cross-repo release process (see memory: skills-cross-repo-release-vendor)
   as a follow-up, not part of this task.

## Rollback Plan

**Immediate rollback (< 1 hour):**
- Triggers: early-accept exits a run whose residual "low" finding was a real defect that reaches a
  consumer; or acceptance rate drops / structural regressions appear in the next dogfood cycle.
- Steps: (1) set `qa_early_accept: false` in affected work-item docs (no deploy needed), or
  (2) `git revert` the task.98 merge commit — both mechanisms are additive with no data migration.
- Validation: `npm run dogfood:cycle -- --dry-run` green; next live cycle shows pre-task.98 loop behavior.

**Partial rollback (1–2 hours):**
- When: early-accept is sound but the ledger degrades judge quality (rubber-stamping observed).
- Steps: remove the ledger preamble rendering (Phase 3 render step only); keep the state field
  (inert) and keep early-accept (Phase 1–2).

**Forward fix:**
- When: predicate scope needs tightening (e.g. also require non-dev-owned, or cycle ≥ 2 only).
- Approach: adjust `isQaGateEarlyAccept` / call-site condition — pure-predicate change with unit tests;
  no state or schema impact.

**Rollback triggers:**
- Critical: a defect ships because its fix cycle was skipped; acceptance-rate regression across ≥ 2
  consecutive dogfood cycles.
- Non-critical (fix forward): ledger prompt too large; advisory residuals rendered confusingly in reports.

## Progress Tracking

- [x] Phase 1 — Pure predicate + unit tests
- [x] Phase 2 — Early-accept exit wiring + escape hatch
- [x] Phase 3 — Decision ledger: state + preamble + instruction
- [x] Phase 4 — Fixtures, docs, validation

### Dev Agent Record (task.98 — implementation 2026-07-10)

**Implementation summary.** Added early-accept hysteresis (`isQaGateEarlyAccept`, Step 5a) and a
persisted cross-cycle decision ledger to the shared QA loop; both reach develop-story and develop-task
(shared `createQaLoopBodyStep`). All four review.1 findings were already applied in the task doc; the
one reconciliation needed at implementation time was O2 — see below.

**Key decisions / deviations from the plan:**
- **O2 reconciliation (`terminalGateReason`).** The plan's Step-5a snippet set
  `terminalGateReason: 'early-accept-low-residuals'` (a string). The live field is the task.86 STRUCTURED
  `GateReason` object (`{verdict, issueCount, topFindings, severities, cosmetic}`), observability-only, so
  a string would not typecheck. Reconciled by mirroring Step 5 exactly
  (`terminalGateReason: distilGateReason(gate, isNonActionableConcerns(gate))`) — for a PASS gate the
  roll-up already carries `issueCount>0` + `severities:{low:N}`, which distinguishes an early-accept from a
  plain PASS exit (`issueCount:0`). The distinct early-accept marker additionally lives in the stage-event
  `detail` (`early-accept residualLow=N`) and the `early-accept` cycle-log disposition. Early-accept is an
  ACCEPT, so `terminalReason` is left at its default (never a non-accept reason).
- **Escape hatch = full `code_review_blocking` mirror.** `qaEarlyAccept` added to all three input schemas
  (neutral + per-kind develop-task/develop-story, which duplicate fields), seeded in `parse-repo-url-step`,
  plus `qaEarlyAccept` in the `dod-json` `deterministicConstraints` and a `qa_early_accept:` frontmatter
  reader — resolver `resolveQaEarlyAcceptPolicy` with dod-json → frontmatter → run-level precedence.
- **Ledger helpers extracted to a pure module** (`qa-decision-ledger.ts`, zero-import) so they are
  unit-testable under the strip-types runner (mirrors the `qa-loop-check.ts` pattern).
- **Harness scope (B/C convention).** A green PASS cycle reaches non-injectable module-level agents before
  Step 5a, so — exactly as harness scenarios B/C already do — the new logic is covered by asserting the
  DETERMINISTIC composed decision (`resolveQaEarlyAcceptPolicy` + `readQaEarlyAcceptFrontmatter` +
  `isQaGateEarlyAccept`) and the ledger persist/render helpers, not a full `execute` of a green cycle.

**Testing results:** `qa-loop-check.spec.ts` 41 pass; `qa-decision-ledger.spec.ts` 11 pass;
`work-item-dod.spec.ts` 94 pass (with qa-loop-check); `pipeline-state.spec.ts` 11 pass;
`qa-loop-body-step.harness.ts` 20 pass. Typecheck 0 non-pre-existing errors; lint/format clean on changed
files. (Pre-existing develop reds — `phase-spine-input.harness.ts` TS2739 and the task.93 sync-registry
1-cell drift — are unrelated and out of scope.)

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-10
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.98.qa.1.qa-loop-early-accept-decision-ledger.md](./task.98.qa.1.qa-loop-early-accept-decision-ledger.md)
- **Gate File**: [task.98.gate.1.qa-loop-early-accept-decision-ledger.yml](./task.98.gate.1.qa-loop-early-accept-decision-ledger.yml)

### Test Coverage Summary
- **Tests Executed**: 1665 (0 fail)
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. Adversarial diff review found no correctness bugs; blocking CR + deterministic-gate FAILs are preserved before the early-accept check; state is additive/optional (resume-safe).

## QA Artifacts (created during QA)

- QA report: `task.98.qa.[n].qa-loop-early-accept-decision-ledger.md`
- Bug reports: `task.98.bug.[n].[bug-name].md`
- Quality gate: `task.98.gate.[n].qa-loop-early-accept-decision-ledger.yml`
