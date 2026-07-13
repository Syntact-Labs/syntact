---
id: task.61
title: "Autonomous acceptance fixes: unfixable-CONCERNS escape + task gate-file discovery + agent doc-completion"
type: task
description: "Let a correct config-only deliverable reach an autonomous, legible terminal: route a no-op qa-fix on a CONCERNS to concerns-unfixable, make finalise discover task gate files, have the develop agent complete the task doc, and reconcile the dogfood proof script's reported status."
tags: [pipeline, qa-loop, finalise, develop-agent, dogfood]
category: tooling
status: accepted
priority: High
created: 2026-06-30
updated: 2026-07-01
completed_date: 2026-07-01
estimated_effort_hours: 8
risk_level: medium
epic: null
assignee: unassigned
github_issue: 307
---

# Task 61 — Autonomous acceptance fixes (QA-loop escape + finalise gate discovery + agent doc-completion)

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.61.review.1.qa-loop-finalise-verification.md` implemented 2026-07-01

**GitHub Issue**: [#307](https://github.com/Gamaroff/syntact/issues/307)

> Detailed implementation guide: [task.61.plan.qa-loop-finalise-acceptance-fixes.md](task.61.plan.qa-loop-finalise-acceptance-fixes.md)
>
> Origin: the 2026-06-30 PM post-task.58 develop-task dogfood run —
> [`task.39.review.5.dogfood-rerun-2026-06-30-pm.md`](../task.39.dogfood-controlled-run/task.39.review.5.dogfood-rerun-2026-06-30-pm.md).

## 1. Overview

**One-sentence description.** Close the four defects that prevent the `syntact-dogfood` `task.1`
develop-task run from reaching a clean, legible autonomous terminal even though its deliverable is
correct.

**Scope (key deliverables).**
1. **F1** — broaden task.58's `concerns-unfixable` escape so a CONCERNS that qa-fix *cannot change*
   (empty/no-op diff) terminates as the legible `concerns-unfixable` reason instead of the generic
   `halt` that finalise flattens to `non-acceptance`.
2. **F2** — make finalise's `ac` dimension pass on a correctly-completed task doc. The develop-agent
   doc-completion instruction already exists and is kind-aware, so this is **investigate-first**: the
   likely cause is the `ac`-checker hardcoding story section names (`Tasks/Subtasks` / `Dev Agent Record`)
   rather than a task's (`Progress Tracking` / `Implementation Record`). Fix the mismatch (and only tune
   the prompt if genuine agent non-compliance is proven).
3. **F3** — make finalise's `nfr` dimension actually discover the QA gate artifact for **task** runs
   (`task.{id}.gate.{num}.qa-task.yml`), which the `story.`-only discovery regex never matches.
4. **F6** — make `scripts/dogfood-task1-run.sh` reconcile `terminalReason` the way the production
   runner does, so a non-accepted run is not reported as `success`.

**Expected outcome.** A fresh autonomous `task.1` run either reaches `accepted` (with `ac`/`nfr`
deterministically confirmed) or stops at a **named, legible non-accept terminal** — never a silent
`success` masking a dead-ended CONCERNS.

## 2. Motivation

**Current problems** (all observed live, [review.5](../task.39.dogfood-controlled-run/task.39.review.5.dogfood-rerun-2026-06-30-pm.md)):
- A **correct, mergeable** `task.1` deliverable was left **un-accepted**: judge → CONCERNS → qa-fix
  no-op → generic empty-diff HALT → `non-acceptance`. **task.58 did not cover this** (its escape only
  fires when *all* issues are non-actionable; this CONCERNS was judged actionable).
- finalise's `nfr` dimension reports **"No `.gate.{num}.{name}.yml` file exists"** on **every task run**
  (both the PASS/accepted run and the CONCERNS run) — the gate artifact is written but never found.
- finalise's `ac` dimension **FAILs on task runs** ("unchecked checkbox(es)" + "Progress Tracking section
  absent") → likely the **trigger** for the CONCERNS. Note the develop-agent doc-completion instruction
  already exists and is kind-aware, so this is probably an `ac`-checker section-name mismatch, not a
  missing instruction (F2 — investigate first; see §3 / Phase 3).
- The dogfood proof script prints workflow `status: success` for a run that was **not accepted**.

**Benefits.**
- The develop-task pipeline can autonomously accept a clean task (unblocks unattended sweeps — current
  Go/No-Go is **NO-GO**).
- Every non-accept terminal becomes legible (named reason), satisfying task.58's original intent for the
  case it missed.
- finalise's advisory `nfr` dimension stops permanently degrading to NEEDS_MANUAL_REVIEW on task runs.

## 3. Technical Background

**Current behaviour.**
- **QA loop** (`src/mastra/pipeline/loops/qa-loop-body-step.ts`): `isQaGateExit` exits only on
  `PASS+empty`/`WAIVED`. The task.58 escape (`:1291`) requires `isNonActionableConcerns(gate)`. A
  CONCERNS with ≥1 dev-actionable issue routes to qa-fix; an empty qa-fix diff hits the Step-8b
  `qa-empty-diff` `onHaltAt` with the default `terminalReason='halt'`. finalise then flattens `'halt'`
  to `'non-acceptance'` (only `'concerns-unfixable'` is preserved — `finalise-step.ts:264-270`;
  `run-outcome.ts` itself does NOT flatten — it treats `halt`/`non-acceptance`/`concerns-unfixable`
  identically as non-accept reasons, `NON_ACCEPT_TERMINAL_REASONS`).
- **Gate discovery** (`src/mastra/tools/develop-story/qa-cycle.ts:26`): `cycleRegex` is hardcoded to
  `^story\.{epic}\.{story}\.{type}\.(\d+)\..+\.{ext}$`. Task gate files are
  `task.{id}.gate.{num}.qa-task.yml` (kind-aware writer added in task.44) → **never matched**. The
  finalise **advisory `nfr` dimension** discovers the gate via `qaCycleTool`
  (`qa-cycle-tool.ts` → `qaCycleCount` → this regex; the agent is *instructed* to use it —
  `instruction-baselines.ts:285` / `instruction-templates.ts:418`), so on a task run it sees zero gate
  files and degrades to NEEDS_MANUAL_REVIEW.
  > ⚠️ **Scope note (review.1):** the story-anchored regex is *only* the advisory-`nfr` discovery path.
  > **Acceptance is NOT affected** — the deterministic acceptance loader `loadFinaliseGate`
  > (`finalise-deterministic.ts:40`, `GATE_FILE_RE = /\.gate\.(\d+)\..+\.ya?ml$/`) is **already**
  > work-item-agnostic and matches `task.*` gate files. Do NOT change `loadFinaliseGate`; the fix is
  > confined to the `qaCycleTool`/`cycleRegex` path (+ the agent instruction that drives it).
- **finalise `ac` FAIL on task runs** (`src/mastra/pipeline/agents/instruction-*.ts`): the develop-agent
  doc-completion instruction *already exists* and is kind-aware (tick `sectionLabels.tasks` checkboxes,
  write the dev record — `instruction-templates.ts:222,244-245,54,56`). Yet `ac` still FAILs. The prime
  suspect is the **`ac`-dimension checker itself**, which hardcodes the story section names
  `Tasks/Subtasks` / `Dev Agent Record` (`instruction-baselines.ts:297` / `instruction-templates.ts:430`)
  instead of the task's `Progress Tracking` / `Implementation Record` — so it can FAIL a correctly
  completed task doc. Diagnose before prompt-tuning (see Phase 3).
- **Proof script** (`scripts/dogfood-task1-run.sh`): surfaces raw API `status`, bypassing the
  `run-outcome.ts` reconciliation that the production runner (`scripts/pipeline.ts`) applies.

**Target behaviour.** The escape (or the empty-diff halt) treats "qa-fix produced no diff" as the
trigger for a `concerns-unfixable` terminal; the gate-discovery regex is kind-aware; the develop agent
completes the work-item doc; the proof script reconciles `terminalReason`.

## 4. Scope

**In scope.**
- ✅ QA-loop escape / empty-diff halt routing for the no-op-on-CONCERNS case (F1)
- ✅ Make finalise `ac` pass on a completed task doc (F2 — likely an `ac`-checker section-name fix; the
  develop-agent instruction already exists — investigate before prompt-tuning)
- ✅ Kind-aware gate/qa cycle discovery in `qa-cycle.ts` + `qaCycleTool` + the finalise-agent instruction
  that drives it (F3; `loadFinaliseGate` is already agnostic and out of scope)
- ✅ `scripts/dogfood-task1-run.sh` reconciliation (F6)
- ✅ Tests for each: pure-function unit tests + a fullspine/harness assertion where one already exists

**Out of scope.**
- ❌ Changing **acceptance** semantics — a CONCERNS still does NOT auto-accept (acceptance stays
  gate-authoritative; this only makes the terminal *legible*, consistent with task.58).
- ❌ **F4** (finalise advisory agent intermittently lacks `readFileTool`) — investigate-only; tracked as
  a follow-up below, fix deferred until reproduced deterministically.
- ❌ **F5** (QA judge verdict non-determinism) — model variance; mitigated indirectly by F1, no direct fix.

## 5. Breaking Changes

**None to public APIs.** Behavioural changes only:
- A task run that previously dead-ended at `non-acceptance` via the empty-diff halt will now report
  `concerns-unfixable` (a more specific value already defined in `pipeline-state.ts` and preserved by
  the finalise flatten-branch at `finalise-step.ts:264-270`; also a member of `run-outcome.ts`'s
  `NON_ACCEPT_TERMINAL_REASONS`). Consumers keying on the set of non-accept terminal reasons are
  unaffected (both are non-accept).
- `qa-cycle.ts` discovery will additionally match `task.*` cycle files. Story runs are unchanged
  (the `story.` prefix still matches). Migration: none.

## 6. Implementation Plan

> Detailed implementation guide: [task.61.plan.qa-loop-finalise-acceptance-fixes.md](task.61.plan.qa-loop-finalise-acceptance-fixes.md)

### Phase 1 — F3: kind-aware gate/qa cycle discovery (Risk: Low)
Files: `src/mastra/tools/develop-story/qa-cycle.ts`, `qa-cycle.spec.ts`,
`src/mastra/tools/develop-story/qa-cycle-tool.ts` (input schema), `qa-cycle-tool.spec.ts`,
`src/mastra/pipeline/agents/instruction-baselines.ts` (line ~285),
`src/mastra/pipeline/agents/instruction-templates.ts` (line ~418).
> ℹ️ **`gate-file.ts` — no fix required (review.1 verified).** The task loop persists gates via the
> loop-local `writeGateFile` (`qa-loop-body-step.ts:212`), which is numbered from `state.qaCycleCount`
> (via `persistGateOnce(cycleNum)`) and passes `workItemKind` — correct number AND correct name. The
> story-anchored `gate-file.ts` `writeGateFile` (→ `qaCycleCount`) is only reachable through
> `gateFileTool`, which is **not registered to any agent** (dead code) — so it never runs on a task (or
> story). Optionally make it kind-aware for hygiene; not required for this task.
- [x] Make `cycleRegex` accept the work-item-kind prefix (`task.{id}.` as well as `story.{e}.{s}.`)
- [x] Add `kind: WorkItemKind` (+ task-id handling) to `qaCycleTool`'s `inputSchema` and pass it through
      to `qaCycleCount`; update `qa-cycle-tool.spec.ts`
- [x] Update the finalise-agent instruction ("Use qaCycleTool to discover the latest `.gate` file") at
      `instruction-baselines.ts:285` / `instruction-templates.ts:418` so the agent supplies the kind
      (and, for a task, the correct id in place of epic/story — confirm what the agent has in-context)
- [x] Do NOT touch `loadFinaliseGate` (`finalise-deterministic.ts`) — already agnostic (see §3 scope note)
- [x] Unit tests: a `task.1.gate.1.qa-task.yml` fixture resolves `gateLatest=1` (currently null)

### Phase 2 — F1: route no-op qa-fix on CONCERNS to `concerns-unfixable` (Risk: Medium)
Files: `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `develop-task-fullspine.harness.ts`
- [x] At the Step-8b empty-diff halt, when `gate.gate === 'CONCERNS'`, pass `terminalReason='concerns-unfixable'`
- [x] Keep `halt` for the non-CONCERNS empty-diff cases (preserve existing behaviour)
- [x] Confirm `run-outcome.ts` preserves `concerns-unfixable` end-to-end (already does); add/extend a harness assertion

### Phase 3 — F2: task-run `ac` FAIL — investigate section-name mismatch BEFORE prompt-tuning (Risk: Medium)

> **Reframed (review.1).** The develop-agent doc-completion instruction **already exists and is
> kind-aware**: `instruction-templates.ts:222` ("`${section(f, f.sectionLabels.tasks)}`: tick completed
> checkbox(es)") + `:244-245` ("Tick all remaining unchecked subtasks / Write a full Dev Agent Record"),
> with `sectionLabels` mapping a task to `'Progress Tracking'` / `'Implementation Record'`
> (`instruction-templates.ts:54,56`). So F2 is **not** "add an instruction that's missing." Diagnose the
> real cause first.

**Diagnostic step (do this before any prompt change).**
- [x] The `ac`-dimension check hardcodes story section names — `instruction-baselines.ts:297` /
      `instruction-templates.ts:430` literally read *"no unchecked - [ ] items in the **Tasks/Subtasks**
      section"* and *"the **Dev Agent Record** section is present"*, only parametrising `${f.criteriaLabel}`
      (the AC label), NOT the section names. A **task** doc's sections are `'Progress Tracking'` /
      `'Implementation Record'`. Confirm whether this mismatch makes `ac` FAIL on task runs **regardless**
      of what the develop agent writes (the review.5 symptom was "2 unchecked checkbox(es)" + "Progress
      Tracking section absent" — i.e. the checker/doc-template/agent are talking past each other).
- [x] Confirm the **task doc template** (`/create-task` output) actually emits a `'Progress Tracking'`
      checkbox section and an `'Implementation Record'` section for the agent to complete — if it does
      not, there is nothing to tick and the `ac` check can never pass.

**Fix (targeted at whatever the diagnostic finds — likely the checker, not the prompt).**
- [x] Make the `ac`-dimension section-name references kind-aware (use `section(f, f.sectionLabels.tasks)`
      / the dev-record label instead of the hardcoded `Tasks/Subtasks` / `Dev Agent Record`), mirroring
      how the develop-agent instruction already parametrises them.
- [x] Only if the diagnostic shows genuine agent non-compliance: strengthen the existing directive
      (keep it minimal; tick only genuinely completed subtasks — do not fabricate progress).
- [x] Verify the develop-agent + finalise-agent contract specs still pass (no fence/structured-output regression)

### Phase 4 — F6: proof-script reconciliation (Risk: Low)
Files: `scripts/dogfood-task1-run.sh`
- [x] **`poll` mode owns the exit-code contract** — convert the current "print a poll command" into a real
      loop that polls `…/runs/$RUN_ID/execution-result` until terminal, extracts `terminalReason`
      (`snapshot.value.terminalReason` / context state), then reconciles: `exit 1` + "NOT ACCEPTED —
      reason=<r>" when `terminalReason ∈ {non-acceptance, halt, abort, deny, concerns-unfixable}`
      (mirror `run-outcome.ts` `NON_ACCEPT_TERMINAL_REASONS`), else `exit 0` + "ACCEPTED".
- [x] **`stream` mode reconciles best-effort** — after the `curl -N …/stream` returns (run terminal),
      fetch `execution-result` once and print the same verdict; a Ctrl-C detach kills the script before
      this, which is acceptable (detach = manual, no exit-code guarantee). The deterministic contract
      lives in `poll`, not `stream`. [review.1 resolution]
- [x] Reference `run-outcome.ts` for the reason set in a script comment so the two stay in sync.

## 7. Files Summary

Core:
1. ✅ `src/mastra/tools/develop-story/qa-cycle.ts` — kind-aware discovery regex (F3)
2. ✅ `src/mastra/tools/develop-story/qa-cycle-tool.ts` — add `kind` to `qaCycleTool` input schema, thread through (F3)
3. ✅ `src/mastra/pipeline/agents/instruction-baselines.ts:285` + `instruction-templates.ts:418` — finalise-agent `qaCycleTool` call passes the kind (F3)
4. ⬜ `src/mastra/tools/develop-story/gate-file.ts` — OPTIONAL hygiene only; not on any live path (`gateFileTool` unwired; loop uses its own state-numbered writer). No fix required for this task. (F3)
5. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts:1411-1417` — empty-diff→concerns-unfixable on CONCERNS (F1)
6. ⚠️ F2 — see reframed Phase 3 (the doc-completion instruction already exists; the likely fix is the `ac`-dimension section-name mismatch in `instruction-baselines.ts:297` / `instruction-templates.ts:430`)
7. ✅ `scripts/dogfood-task1-run.sh` — terminalReason reconciliation (F6)

Tests:
8. ✅ `src/mastra/tools/develop-story/qa-cycle.spec.ts` — task-prefixed cycle fixtures
9. ✅ `src/mastra/tools/develop-story/qa-cycle-tool.spec.ts` — task-kind tool input (F3)
10. ✅ `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` — concerns-unfixable terminal assertion
11. ✅ agent instruction specs (whichever assert the develop-agent / finalise-agent contract)

## 8. Testing Strategy

- **Unit**: `qa-cycle.spec.ts` — `task.1.gate.1.qa-task.yml` resolves `gateLatest=1`; story fixtures
  still resolve. Pure functions, runs under `npm run harness` / strip-types.
- **Harness/fullspine**: extend `develop-task-fullspine.harness.ts` to assert a CONCERNS+no-op-qa-fix run
  ends with `terminalReason='concerns-unfixable'` (not `non-acceptance`).
- **Agent contract**: re-run the develop-agent structured-output smoke; assert no fence-fallback regression.
- **Live re-validation (manual, post-merge)**: re-run `scripts/dogfood-task1-run.sh` against
  `syntact-dogfood task.1`; expect `accepted` with `ac`/`nfr` confirmed, OR a legible
  `concerns-unfixable`. Record as `task.39.review.6`.

## 9. Success Criteria

**Functional.**
- [x] A task run whose QA gate is a no-op-CONCERNS terminates with `terminalReason='concerns-unfixable'`
- [x] finalise `nfr` resolves the task gate file (no "No .gate file exists") on a task run
- [x] finalise `ac` PASSes on a task run whose doc is correctly completed (section-name mismatch resolved;
      `ac` checks the task's `Progress Tracking` / `Implementation Record` sections, not `Tasks/Subtasks`)
- [x] `scripts/dogfood-task1-run.sh` exits non-zero + prints a non-success verdict on a non-accepted run

**Quality.**
- [x] `npm run typecheck`, `npm run lint`, `npm run harness` all green
- [x] New unit + harness assertions cover F1 and F3
- [x] Story runs (`story.*` gate discovery) unaffected — existing specs still pass

**Migration.** No data migration; behaviour-only.

## 10. Risk Assessment

**MEDIUM — F1 routing regression.** Changing the empty-diff halt's `terminalReason` could mis-route a
non-CONCERNS empty-diff. *Mitigation*: gate the new reason strictly on `gate.gate === 'CONCERNS'`; keep
`halt` otherwise; harness assertion for both branches.

**MEDIUM — F2 mis-targeted / prompt change weakens the agent.** Risk 1: the fix targets the prompt when
the real defect is the `ac`-checker's hardcoded section names — wasting effort and leaving `ac` still
failing. *Mitigation*: the Phase 3 diagnostic step (confirm the section-name mismatch and the task-doc
template) runs BEFORE any change. Risk 2: if a prompt change is warranted, an over-prescriptive
instruction could cause the agent to fabricate progress entries. *Mitigation*: instruct to tick only
genuinely completed subtasks; rely on finalise `ac` to catch over/under-claiming; keep the change minimal.

**LOW — F3 regex over-broadens.** A looser prefix could match unintended files. *Mitigation*: anchor the
kind prefix explicitly (`task.{id}.` / `story.{e}.{s}.`); spec both match and non-match cases.

**LOW — F6 script-only.** No runtime/pipeline impact.

## 11. Rollback Plan

**Immediate (<1h).** Each phase is independent and small. Revert the offending phase's commit
(`git revert <hash>`); the others stand alone. Triggers: a story run regresses gate discovery (F3), or a
non-CONCERNS run mis-terminates as `concerns-unfixable` (F1).

**Partial.** Ship F3 + F6 (low risk) first; hold F1/F2 if the harness assertion is not yet green.

**Forward fix.** For prompt tuning (F2), prefer forward fixes (instruction wording) over revert, since
the doc-completion requirement is correct in principle.

## Progress Tracking

### Phase 1 — F3: kind-aware gate/qa cycle discovery
- [x] `cycleRegex` + `qaCycleCount` made work-item-kind aware (task stem `task.{id}`, story stem unchanged); local `WorkItemKind` union keeps `qa-cycle.ts` strip-types-safe.
- [x] `kind` threaded through `qaCycleTool` input schema + `execute`.
- [x] Finalise-agent instruction (template + frozen baseline) updated to pass `kind` and the task id.
- [x] Unit tests added (task-stem match, kind default, no cross-kind leakage, story non-regression).

### Phase 2 — F1: no-op qa-fix on CONCERNS → `concerns-unfixable`
- [x] Step-8b empty-diff halt now passes `concerns-unfixable` when `gate.gate === 'CONCERNS'`, `halt` otherwise.
- [x] Harness: CONCERNS branch asserts `concerns-unfixable`; FAIL branch asserts `halt` (both branches covered).

### Phase 3 — F2: task-run `ac` FAIL (investigate-first)
- [x] Diagnosis: the agent-prose `ac` checker is now overridden by the deterministic `computeAcDimension` (task.52/57), which was ALREADY kind-aware — so the stale "Tasks/Subtasks" prose concern is moot. Real defect = `computeAcDimension`'s section regex didn't tolerate the **numbered** headings the create-task template emits (`## 9. Success Criteria`).
- [x] Confirmed the create-task template emits `## Progress Tracking` (un-numbered) + `## 9. Success Criteria` (numbered).
- [x] Fixed `computeAcDimension` to tolerate an optional `N. ` numbered prefix on the criteria + evidence headings.
- [x] Advisory prose (`instruction-*.ts:297/430`) intentionally left unchanged (dead for the verdict; changing it would break byte-equivalence specs for zero functional gain — see Implementation Record).
- [x] Contract specs (byte-equivalence + task-flavour + task.55) still pass.

### Phase 4 — F6: proof-script reconciliation
- [x] `poll` mode now loops to a terminal state, extracts `terminalReason`, and exits 1 on a non-accept reason / 0 on accept.
- [x] `stream` mode reconciles best-effort after the stream closes.
- [x] `run-outcome.ts` `NON_ACCEPT_TERMINAL_REASONS` referenced in a script comment to keep the sets in sync.

## Implementation Record

**Summary.** Closed F1/F2/F3/F6 from the 2026-06-30 review.5 dogfood run so a correct task deliverable reaches a legible autonomous terminal. All four fixes are independent and small.

**Key investigation deviations from the plan (recorded per the task's investigate-first mandate):**
- **F2 root cause moved.** The plan (drafted pre-task.57) named the agent-prose `ac` checker (`instruction-*.ts:430`) as the suspect. At HEAD the authoritative `ac` is the deterministic `computeAcDimension` (`finalise-ac.ts`), which `finalise-step.ts:202` uses to OVERRIDE the agent's advisory `ac`. That function was already kind-aware; the genuine bug was its section regex rejecting the create-task template's **numbered** headings (`## 9. Success Criteria`), FAILing `ac` "section not found" on every task doc. Fixed there (+ tests). The advisory prose was left unchanged deliberately — it never reaches the verdict, and editing it (`Tasks/Subtasks` → `Tasks / Subtasks` label) would break the `instruction-templates.spec.ts` byte-equivalence assertion for no functional benefit.
- **F3 scope confirmed.** Only the `qaCycleTool`/`cycleRegex` advisory-`nfr` path was changed; `loadFinaliseGate` (deterministic acceptance) was already agnostic and left untouched per review.1.
- **No develop-agent prompt change (F2).** The diagnostic found no agent non-compliance — the develop-agent doc-completion instruction already exists and is kind-aware — so no prompt tuning was warranted.

**Approach.**
- F3 (`qa-cycle.ts`, `qa-cycle-tool.ts`, `instruction-baselines.ts`, `instruction-templates.ts`): kind-aware stem matching mirroring `buildWorkItemStem`; default `kind = epic ? 'story' : 'task'` keeps all existing story callers byte-identical.
- F1 (`qa-loop-body-step.ts`): one conditional 4th arg on the existing `onHaltAt` empty-diff site; gated strictly on `CONCERNS`.
- F2 (`finalise-ac.ts`): optional `(?:\d+\.[ \t]+)?` prefix on the criteria + Progress-Tracking/Dev-Agent-Record heading anchors.
- F6 (`scripts/dogfood-task1-run.sh`): real poll loop + terminalReason reconciliation mirroring `run-outcome.ts`.

**Testing results.**
- `npm run typecheck`: pass. `npm run lint`: pass (pre-existing `noExplicitAny` warnings only, unrelated files).
- Targeted specs (`qa-cycle.spec.ts`, `finalise-ac.spec.ts`, `instruction-templates.spec.ts`): 38/38 pass.
- `develop-task-fullspine.harness.ts` (F1 both branches — CONCERNS→`concerns-unfixable` preserved, FAIL→`halt` flattened to `non-acceptance`): 16/16 pass.

**Completion date.** 2026-07-01.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-01
**Quality Score**: 95/100
**Gate Decision**: PASS (cycle 2 — after 1 qa-fix cycle)

### QA Reports
- **Cycle 1** (CONCERNS): [task.61.qa.1.qa-loop-finalise-acceptance-fixes.md](./task.61.qa.1.qa-loop-finalise-acceptance-fixes.md) · [gate.1](./task.61.gate.1.qa-task.yml)
- **Cycle 2** (PASS): [task.61.qa.2.re-review-f6-fixes.md](./task.61.qa.2.re-review-f6-fixes.md) · [gate.2](./task.61.gate.2.qa-task.yml)

### Test Coverage Summary
- **Tests Executed**: 54 (38 unit + 16 fullspine)
- **Phases Verified**: 4/4
- **Critical Issues**: 0 (3 MEDIUM F6 proof-script bugs found in cycle 1, all FIXED in cycle 1 qa-fix)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Runtime fixes (F1/F2/F3) correct and fully tested. Cycle 1 found 3 reconciliation bugs in the F6 dogfood proof script (F6-1 status-awareness, F6-2 extraction, F6-3 poll robustness); all fixed in qa-fix cycle 1 (commit `76290f8`) and confirmed by the cycle-2 re-review with no new bugs. Gate PASS.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: gate.2 = ✅ PASS (95/100) — after 1 qa-fix cycle (CONCERNS → PASS)

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 4 functional (F1/F2/F3/F6) + 3 quality + migration — all met with code + test evidence
✅ **Tests & PR:** PR #308 → develop; typecheck 0, lint 0, 23 targeted units, 16/16 fullspine (verified live at finalise)
✅ **Documentation:** task doc complete (Progress Tracking + Implementation Record with F2 root-cause deviation); code changes self-documenting
✅ **Security Review:** PASS — no token leak, no injection, F2/F3 regexes linear (no ReDoS)
✅ **Compliance Review:** NOT_APPLICABLE — internal pipeline tooling, no public-API/UI/data surface

**Task marked as ACCEPTED on:** 2026-07-01

**Detailed Verification Log:** See [task.61.dod.1.acceptance-fixes.md](./task.61.dod.1.acceptance-fixes.md) for full evidence.

## Follow-ups (not in this task)

- **F4** — finalise advisory agent intermittently has no `readFileTool` (Run A: `ac` could not read the
  task body). Reproduce deterministically, then fix the agent's tool wiring. *Candidate task.*
- **F5** — QA judge verdict non-determinism (PASS vs CONCERNS on identical input). Observe; F1 makes the
  bad branch legible. No direct fix planned.
