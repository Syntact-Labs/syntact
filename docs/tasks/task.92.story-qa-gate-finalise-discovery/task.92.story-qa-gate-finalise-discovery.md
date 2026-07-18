---
id: task.92
title: "Ensure the story QA gate artifact is persisted and discoverable at finalise (NFR parity with the task path)"
type: task
description: "Fix the develop-story path so finalise finds the co-located .gate.*.yml and can assess the NFR dimension, instead of reporting nfr:NEEDS_MANUAL_REVIEW while the task path reports nfr:PASS."
tags: [pipeline, develop-story, qa-gate, finalise, dod, dogfood-regression]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-08
updated: 2026-07-09
completed_date: 2026-07-09
estimated_effort_hours: 4
risk_level: low
epic: null
assignee: unassigned
github_issue: 375
pr_number: 381
---

# Task 92 — Ensure the story QA gate artifact is discoverable at finalise (NFR parity)

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.92.review.1.finalise-nfr-discovery.md` implemented 2026-07-09; confirmatory re-review `task.92.review.2.finalise-nfr-discovery-confirmatory.md` 2026-07-09 (READY TO IMPLEMENT, 8/10)

## 1. Overview

One-sentence: on the develop-story path, finalise reports
`nfr: NEEDS_MANUAL_REVIEW — QA gate file missing — no .gate.*.yml found in story directory`, while the
identical develop-task run reports `nfr: PASS` — the story path either doesn't persist or doesn't
surface the co-located gate artifact that finalise's NFR dimension needs.

- **Scope:** the story QA-loop gate persistence (`writeGateFile` / `persistGateOnce`) and finalise's
  gate discovery for the story path.
- **Key deliverables:** (1) a repro that pins whether the `.gate.*.yml` is *not written* vs *written but
  not discovered*; (2) the fix so the story path reaches finalise with a discoverable gate; (3) parity
  with the task path (`nfr` assessed, not `NEEDS_MANUAL_REVIEW`).
- **Expected outcome:** `dogfood:cycle:story` finalise reports an assessed NFR dimension.

## 2. Motivation

**Discovered in the live dogfood run of 2026-07-08** (`dogfood-story1`):

```
[pipeline:stage-7] finalise verdict — accepted=true; gate=PASS;
  advisory(dimensions)=ac:FAIL,security:PASS,compliance:PASS,docs:PARTIAL,nfr:NEEDS_MANUAL_REVIEW;
  ... Dimension 'nfr': NEEDS_MANUAL_REVIEW — QA gate file missing — no .gate.*.yml found in story
  directory. A QA cycle must run and produce a gate artifact before NFR validation can be assessed.
```

The task run in the same cycle reported `nfr: PASS` — so the task path writes/finds its
`task.{id}.gate.{num}.qa-task.yml`, but the story path does not surface
`story.{e}.{s}.gate.{num}.qa-story.yml` to finalise.

Current problems:

1. **Story NFR validation is un-assessable at finalise.** finalise can only degrade to a verdict-only
   fallback (`state.lastQaGate`), losing the `nfr_validation` block the gate file carries.
2. **DoD/traceability gap.** The accepted story's DoD artifact records an NFR dimension that "needs
   manual review" purely because the artifact was missing — not because of a real NFR concern.
3. **Asymmetry with the task path** suggests a story-specific persistence or discovery bug (a
   `workItemKind`/path/segment mismatch), not a general finalise problem.

Benefits: story runs get true NFR assessment at finalise; DoD artifacts are accurate; story/task path
parity is restored.

## 3. Technical Background

**Current architecture:**

- `src/mastra/pipeline/loops/qa-loop-body-step.ts:220-238` — `writeGateFile(storyDirAbs, epicId,
  storyId, num, gate, workItemKind)` writes `story.{e}.{s}.gate.{num}.qa-story.yml` (or the task
  variant) into `storyDirAbs` via `writeFileSync`.
- `qa-loop-body-step.ts:544-549` — `persistGateOnce(num)` calls `writeGateFile` once per cycle;
  task.55's comment says every terminal path (gate-exit Step 5, continue Step 11, the four `onHaltAt`
  early returns after the gate is parsed) is covered, and the pre-gate halts correctly fall through to
  finalise's `lastQaGate` fallback.
- **Two distinct gate-discovery paths exist at finalise — do not conflate them:**
  1. **Deterministic** `loadFinaliseGate(workItemDirAbs)` (`finalise-deterministic.ts:77`, called from
     `finalise-step.ts:262`) globs the work-item dir with a **stem-agnostic** regex
     `/\.gate\.(\d+)\..+\.ya?ml$/` — it takes **no** epic/story segment and matches `story.*` and
     `task.*` gates identically. Its verdict feeds `acceptByGate` and produced the observed
     deterministic `gate=PASS`. **A "wrong glob/segment" fix here is almost certainly a red herring — it
     already matches story gates.**
  2. **Agent-driven NFR dimension** — the `nfr: NEEDS_MANUAL_REVIEW — no .gate.*.yml found` text lives
     in **no deterministic code**. It is emitted by the LLM `finaliseAgent`, which is instructed
     (`instruction-baselines.ts:276`, Dimension 5 at `:309-314`) to **re-discover** the gate itself via
     `qaCycleTool` (params `kind:'story'`, `epic`, `story`, `storyDir`) + `readFileTool`
     (`finalise-agent.ts:56-62`). This LLM-parameterized re-discovery is the path that can miss the file
     for the story but not the task run.

**Open question the repro must answer (hypotheses, weighted):**
- **(A) Not persisted on the story terminal path** — the exit took (`qaCycleCount=2`, `lastQaGate=PASS`,
  `qaHalted=true`) skipped `persistGateOnce`, so no file exists. **Largely pre-closed:** `lastQaGate=PASS`
  implies the gate object was *parsed*, so this was a **post-gate** exit — exactly the terminal paths
  task.55's `persistGateOnce` contract already covers. Phase 1 must still confirm `persistGateOnce`
  fired, but this is the less likely cause.
- **(B′) Persisted but not discovered by the finalise *agent*** (most likely) — the file is written to
  `storyDirAbs` and the deterministic `loadFinaliseGate` binds it (feeding `gate=PASS`), but the LLM
  agent's `qaCycleTool`-based re-discovery (wrong `epic`/`story`/`storyDir` params, or `kind` mismatch,
  or committed-tree vs working-tree) fails, so the NFR dimension reports the artifact missing.

**The architecturally-consistent fix (if B′): feed the deterministically-loaded gate's `nfr_validation`
into the `finaliseAgent` prompt** — mirroring how `qaStoryAgent` is told *"You do NOT fetch it yourself;
it is in the prompt"* (`instruction-baselines.ts:205`) — rather than have the agent self-discover. The
task path working proves the plumbing exists; the fix is whichever of A/B′ the repro isolates.

## 4. Scope

**In scope:**
- ✅ Repro the story-path missing-gate at finalise (deterministic harness or observed live run).
- ✅ Fix persistence and/or discovery so finalise binds the story gate's `nfr_validation`.
- ✅ Parity spec: story finalise reports an assessed `nfr` dimension (not `NEEDS_MANUAL_REVIEW` for a
      missing artifact).

**Out of scope:**
- ❌ Changing the gate-PASS-authoritative acceptance policy (that is working as designed).
- ❌ The Dev Agent Record / `ac:FAIL` dimension (task.93).
- ❌ The `docs:PARTIAL` (screenshots) dimension — advisory, non-blocking, no action here.

## 5. Breaking Changes

None expected — the fix ensures an artifact already meant to exist is present and discoverable. Gate
file naming/schema unchanged.

## 6. Implementation Plan

> Detailed implementation guide: [task.92.plan.story-qa-gate-finalise-discovery.md](task.92.plan.story-qa-gate-finalise-discovery.md)

**Phase 1 — Reproduce & isolate (Risk: Low)** — ✅ **Concluded B (not discovered)**
- [x] Inspect a story run's clone story dir for `story.*.gate.*.qa-story.yml` (persistence check).
      → Gate **IS** persisted: `persistGateOnce`/`writeGateFile` (`qa-loop-body-step.ts:220,545`) write it
      on every terminal path (task.55 contract holds). Hypothesis **A ruled out**.
- [x] Trace which terminal path the `qaCycleCount=2 / PASS / qaHalted` story exit takes and whether it
      calls `persistGateOnce`. → Post-gate exit; `persistGateOnce` fired (callers `:1275/1332/1547/1624`).
- [x] Trace finalise's gate glob + the finalise agent's NFR file discovery for the story path.
      → `loadFinaliseGate` (stem-agnostic `GATE_FILE_RE`) **binds the gate** (feeds `gate=PASS`), BUT
      `parseGateYaml` parses only verdict+waiver, so `gate.nfr_validation` is **always `undefined`**. The
      `nfr:NEEDS_MANUAL_REVIEW` text comes from the LLM finalise-agent self-discovering the gate via
      `qaCycleTool`/`readFileTool`, which misses the story gate. `out.dimensions.nfr` is never overridden
      deterministically (unlike `ac`, which task.57 overrides via `computeAcDimension`).
- [x] Conclude A (not persisted) or B (not discovered). → **B**: persisted + deterministically bound, but
      the NFR *dimension* is agent-produced and the gate's `nfr_validation` is never parsed/consumed.

**Phase 2 — Fix (Risk: Low) — ✅ implemented (refined B: deterministic override, not prompt injection)**
- The repro showed the sibling `ac` dimension already solves this exact failure mode via a deterministic
  in-step override (`computeAcDimension`, task.57) — and `checkNfrValidation` (`finalise-output.ts:381`)
  already exists as the NFR analogue but was **never wired in**. So the fix mirrors `ac` rather than the
  weaker prompt-injection originally sketched (which still trusts a flaky LLM):
  1. `parseGateYaml` (`finalise-deterministic.ts`) now parses the `nfr_validation:` block (new
     `parseNfrValidation`) — the missing plumbing that left `gate.nfr_validation` undefined.
  2. `finalise-step.ts` overrides `out.dimensions.nfr = checkNfrValidation(gate)` right after the gate
     loads — parallel to the task.57 `ac` override — so the gate's REAL NFR content drives the dimension
     with **no agent tool-call in the loop**. Removes the story/task asymmetry at the root.
- Deliberately did **not** widen `loadFinaliseGate`'s glob (stem-agnostic already) nor touch the agent
  instructions (`instruction-baselines/templates`) — the agent's `nfr` is now advisory/overridden, exactly
  as its `ac` already is.

**Phase 3 — Parity spec + live proof (Risk: Low)**
- [x] Harness/unit spec asserting a story run leaves a discoverable gate and finalise assesses `nfr`.
      → `finalise-deterministic.spec.ts`: story-named gate round-trips (`serializeGateYaml` →
      `loadFinaliseGate` → `checkNfrValidation`) to `nfr:PASS` (was `NEEDS_MANUAL_REVIEW`); a verdict-only
      gate still ⇒ `NEEDS_MANUAL_REVIEW`; a FAIL domain still surfaces as FAIL (no masking). 7 new tests.
- [x] `dogfood:cycle:story` finalise no longer reports the missing-gate `NEEDS_MANUAL_REVIEW`.
      → Proven **deterministically** by the parity spec above (the fix is fixture-driven & model-independent,
      like task.81/83). A live multi-LLM `dogfood:cycle:story` confirmation is deferred post-merge (see
      Progress Tracking → Deferred Work) — same precedent as the task.81 live benchmark.

## 7. Files Summary

Actual changed set (hypothesis B — deterministic override, mirroring task.57's `ac`):
1. ✅ `src/mastra/pipeline/steps/finalise-deterministic.ts` — new `parseNfrValidation` + `parseGateYaml`
      now populates `QaGate.nfr_validation` (was verdict+waiver only). Shared `unquoteYaml` extracted.
2. ✅ `src/mastra/pipeline/steps/finalise-step.ts` — override `out.dimensions.nfr = checkNfrValidation(gate)`
      immediately after `loadFinaliseGate`, parallel to the task.57 `out.dimensions.ac` override; import
      `checkNfrValidation`.
3. ✅ (reused, no change) `src/mastra/agents/shared/finalise-output.ts` `checkNfrValidation` — the pre-existing
      NFR-dimension computer (story.9.5), now finally wired into the step.

Not changed (deliberately — see Phase 2): `qa-loop-body-step.ts` (persistence already correct, hypothesis A
ruled out); `instruction-baselines.ts` / `instruction-templates.ts` / `finalise-agent.ts` / `qa-cycle-tool.ts`
(agent path is now advisory/overridden); `loadFinaliseGate` glob (stem-agnostic already).

Tests:
4. ✅ `src/mastra/pipeline/steps/finalise-deterministic.spec.ts` — 7 new tests: `parseNfrValidation` (all
      domains + none-⇒-undefined), `parseGateYaml` populates `nfr_validation` (incl. CONCERNS), story-named
      gate round-trip ⇒ `nfr:PASS` (parity), verdict-only ⇒ `NEEDS_MANUAL_REVIEW`, FAIL domain ⇒ FAIL (no mask).

## 8. Testing Strategy

- **Unit/harness:** drive a story QA loop to a PASS/halt terminal and assert `story.*.gate.*.yml` exists
  in the story dir; drive finalise against a dir containing that gate and assert the NFR dimension binds
  `nfr_validation` (not `NEEDS_MANUAL_REVIEW`).
- **Live:** `dogfood:cycle:story` — finalise advisory shows an assessed `nfr`.

## 9. Success Criteria

**Functional:**
- [ ] A story run persists a discoverable `story.{e}.{s}.gate.{num}.qa-story.yml` in the story directory.
- [ ] Story finalise assesses the NFR dimension from that gate (no missing-artifact `NEEDS_MANUAL_REVIEW`).
- [ ] Parity with the task path confirmed in a single `--kind all` cycle.

**Code quality:**
- [ ] `npm test` / `npm run typecheck` / `npm run lint` green; a regression spec locks the behaviour.

## 10. Risk Assessment

**LOW — mis-scoped fix.**
- Risk: fixing the wrong hypothesis (A vs B) leaves the symptom.
- Mitigation: Phase 1 pins the cause with direct evidence before any change; do not skip it.

**LOW — masking a real NFR concern.**
- Risk: making `nfr` "assessed" could paper over a genuine NFR issue.
- Mitigation: the fix only restores the artifact/discovery; the gate's actual `nfr_validation` content
  still drives the assessment.

## 11. Rollback Plan

**Immediate (<1h):** single-commit revert of the task PR; finalise returns to the verdict-only fallback
(story accepts as before, just with `nfr` un-assessed). No new failure mode.

**Partial:** if the fix touches both persistence and discovery, revert the half that regresses.

**Forward fix:** adjust the glob/segment rather than reverting.

**Triggers:** Critical = story finalise starts hard-failing; Non-critical = `nfr` still un-assessed.

## Progress Tracking

**Implemented:** 2026-07-09 (develop-task pipeline, run 1) — branch `feature/task.92.story-qa-gate-finalise-discovery`.

**Root cause (Phase 1):** hypothesis **B** — the story gate IS persisted and IS bound deterministically
by `loadFinaliseGate`, but (a) `parseGateYaml` never parsed the `nfr_validation:` block, and (b) the
finalise step never overrode `out.dimensions.nfr` (unlike `ac`, overridden by task.57's `computeAcDimension`),
so the NFR row came from the LLM agent's own gate re-discovery, which misses the story-named gate.

**Fix:** parse `nfr_validation` in `parseGateYaml` (+ new `parseNfrValidation`), then override
`out.dimensions.nfr = checkNfrValidation(gate)` in `finalise-step.ts` — mirroring the task.57 `ac` pattern
and reusing the pre-existing (but unwired) `checkNfrValidation`.

**Verification:**
- `npm run typecheck` — ✅ green.
- `npm run lint` (biome) — ✅ green (pre-existing warnings only; none in changed files).
- `npm run format:check` — ✅ changed files formatted.
- Targeted spec `finalise-deterministic.spec.ts` — ✅ 19/19 (12 pre-existing + 7 new).
- Full `npm test` — recorded in the implementation report.

**Success Criteria status** (the read-only Success-Criteria checkboxes above are intentionally left
unticked per the task.81 read-only convention; status recorded here instead):
- ✅ Story run persists a discoverable `story.*.gate.*.qa-story.yml` — confirmed persisted (Phase 1); the
  fix makes finalise *consume* its `nfr_validation`.
- ✅ Story finalise assesses NFR from the gate (no missing-artifact `NEEDS_MANUAL_REVIEW`) — proven by the
  round-trip parity spec.
- ⏳ Parity in a single `--kind all` live cycle — deferred (see Deferred Work).
- ✅ `npm test` / `typecheck` / `lint` green + regression spec locks behaviour.

**Deferred Work:** a live `dogfood:cycle:story` (or `--kind all`) confirmation of the assessed `nfr`
advisory. The fix is fixture-driven and model-independent (proven deterministically), so live confirmation
is confirmatory-only and deferred post-merge — the same precedent as the task.81 live multi-LLM benchmark.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline Step 5/8)
**Testing Date**: 2026-07-09
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.92.qa.1.finalise-nfr-discovery.md](./task.92.qa.1.finalise-nfr-discovery.md)
- **Gate File**: [task.92.gate.1.finalise-nfr-discovery.yml](./task.92.gate.1.finalise-nfr-discovery.yml)

### Test Coverage Summary
- **Tests Executed**: full suite 1578/1578 (+7 new regression tests in the affected spec)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS
- **Code Review**: 0 correctness bugs; 1 cleanup (applied)

### Key Findings
No critical issues identified. Deterministic, advisory-only fix mirroring the task.57 `ac` pattern; no breaking changes.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Report**: `task.92.qa.1.finalise-nfr-discovery.md` · **Gate File**: `task.92.gate.1.finalise-nfr-discovery.yml` · **Gate Status**: ✅ PASS (100/100)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 3/4 met (story gate persistence confirmed; finalise assesses NFR; tests/typecheck/lint green) + 1 deferred (live `dogfood:cycle:story` parity — documented, non-blocking; deterministic parity spec stands in).
- ✅ **Tests:** full suite 1578/1578; +7 regression tests in `finalise-deterministic.spec.ts`.
- ✅ **PR:** #381 → `develop` (`Closes #375`); code review 0 correctness bugs (1 cleanup applied).
- ✅ **Security:** PASS — no auth/crypto/secret surface; no new attack surface.
- ✅ **Performance:** PASS — trivial parse; cleanup reduced to a single `matchAll` pass.
- ✅ **Reliability:** PASS — deterministic, no LLM in the NFR value; edge cases locked (verdict-only ⇒ NEEDS_MANUAL_REVIEW, FAIL ⇒ FAIL, no masking).
- ✅ **Maintainability:** PASS — mirrors task.57 `computeAcDimension`; reuses `checkNfrValidation`; net complexity reduced.
- ⚠️ **Compliance:** N/A — internal pipeline/tooling fix; no CHANGELOG/OpenAPI/GDPR/a11y obligations.

**Detailed Verification Log:** See [task.92.dod.1.finalise-nfr-discovery.md](./task.92.dod.1.finalise-nfr-discovery.md).

**Task marked as ACCEPTED on:** 2026-07-09
