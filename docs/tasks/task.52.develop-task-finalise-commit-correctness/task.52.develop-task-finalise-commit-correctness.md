---
id: task.52
title: "develop-task finalise & commit correctness — promote to accepted on PASS; fix story-shaped task commit scope"
type: task
category: refactoring
priority: High
status: accepted
created: 2026-06-28
updated: 2026-06-28
completed_date: 2026-06-28
estimated_effort_hours: 5
risk_level: medium
epic: null
github_issue: 284
assignee: unassigned
related:
  - docs/tasks/task.39.dogfood-controlled-run/task.39.implementation.2.dogfood-rerun-2026-06-28.md
---

# Task 52: develop-task finalise & commit correctness

**Source**: Findings E and C of the 2026-06-28 live develop-task dogfood run —
[task.39.implementation.2](../task.39.dogfood-controlled-run/task.39.implementation.2.dogfood-rerun-2026-06-28.md).

> **Implemented + verified in syntact PR #278 (2026-06-28).** Chosen approach for E:
> **gate-authoritative acceptance** — the deterministic QA gate (PASS/WAIVED) decides acceptance; the
> finalise agent's five DoD dimensions **and** `blocker.halted` are advisory (logged + still detailed
> in the DoD artifact, but never block). This completes task.43 (which made the *write* side
> deterministic but left the *verdict* side on the flaky agent). C fixed via `workItemCommitScope`.
> A clean live re-run produced PR #11: `status=success`, doc `status: accepted`, DoD artifact written,
> `chore(task-1)` scope — finalise verdict `accepted=true; gate=PASS` even though the agent again
> reported `ac/nfr:NEEDS_MANUAL_REVIEW` + `blocker.halted=true`. Status stays `planned` here until #278
> merges and the task is finalised.

## 1. Overview

A successful (`status=success`) develop-task run with a passing final QA gate left the work item in
the wrong terminal state and produced mis-scoped commits. Two defects on the task path:

- **E — not promoted to `accepted`.** Run terminated `success`, final QA gate.4 was PASS (score 100),
  commit stage ran, yet the implementation report's stage table recorded **`finalise: n/a`** and the
  task doc was committed as `status: 'In Progress'` — never `accepted`. The success-path log line
  `[pipeline:stage-7] finalise — accepted; status promoted` (`finalise-step.ts:290`) never appeared.
- **C — story-shaped commit scope on a task.** Commits read `fix(story--1): qa-fix cycle N` and the
  develop commit used a `story-`-prefixed, double-hyphen-mangled scope, even though this is a
  standalone **task** descriptor.

## 2. Motivation

The whole point of finalise is the task.43 terminal contract: a successful run promotes the work item
to `accepted` and writes the DoD artifact. If a green run silently leaves the item `In Progress`, the
pipeline does not actually complete its job — downstream registry/tracker automation and any
"is it done?" check are wrong, and an unattended sweep would mark items done that aren't. The
`story--1` scope is cosmetic but signals the task path is still borrowing story-shaped identifiers in
the commit/finalise stages (the task.16/17 neutralisation missed this seam).

## 3. Technical Background

### Current Architecture (before PR #278)

The develop-task pipeline spine chains finalise and commit unconditionally:

```typescript
// create-develop-pipeline.ts:178-179
.then(finaliseStep).then(commitStep)
```

`commitStep` never reads the previous step's `ok` — it always stages/commits and sets `terminalReason: 'completed'` + returns `ok:true`. The only way for `finaliseStep` to make a run terminal was via `bail()`.

**Finding E — pre-fix `finalise-step.ts`:**
```typescript
// When blocker.halted === true (pre-fix):
if (out.blocker.halted) {
  return { ok: false, blockingIssues };  // plain return — NOT bail()
  // ⬆ runs BEFORE appendStageTransition → finalise row stays ⏳ → n/a
  // ⬆ runs BEFORE evaluateAcceptance → a PASS gate is never consulted
  // ⬆ unconditional .then(commitStep) still fires → terminalReason: 'completed' → status: success
}
```

**Finding C — pre-fix commit scope derivation:**
```typescript
// qa-fix scope was always story-shaped:
const scope = `story.${epicId}.${storyId}`;  // storyId="-1", epicId="" on task path
// → "story.-1" → sanitised to "story--1" by buildCommitMessage
```

### Target Architecture (after PR #278)

**Fix E — `finalise-step.ts`:**
`blocker.halted` and agent dimensions are advisory only. `acceptByGate(gate)` is the sole authoritative verdict (task.43 contract extended):

```typescript
// Gate-authoritative acceptance — acceptByGate decides; agent signals are logged only
const { accepted, gaps } = acceptByGate(gate);
const advisory = evaluateAcceptance(out.dimensions, gate);  // advisory only

if (!accepted) {
  // genuine DoD gap → non-acceptance terminal reason (task.43 contract intact)
  return bail({ ok: false, blockingIssues: [`finalise: not accepted — ${gaps}`] });
}
// advisory agent dissent (halt or non-PASS dimensions) → logged, never blocks
if (out.blocker.halted || !advisory.accepted) {
  console.warn('[pipeline:stage-7] agent advisory dissent ignored ...');
}
// proceed to accept + status promotion
```

**Fix C — `commit.ts`:**
```typescript
export function workItemCommitScope(args: { kind: 'task' | 'story'; epicId: string; storyId: string }): string {
  return args.kind === 'task' ? `task.${args.storyId}` : `story.${args.epicId}.${args.storyId}`;
}
// task path: workItemCommitScope({ kind:'task', epicId:'', storyId:'1' }) → "task.1" → "task-1"
// story path: workItemCommitScope({ kind:'story', epicId:'1', storyId:'1' }) → "story.1.1" → "story-1-1"
```

### Root Cause Investigation (CONFIRMED 2026-06-28)

Traced against `finalise-step.ts`, `commit-step.ts`, and `factory/create-develop-pipeline.ts`.

### E — root cause: the finalise `blocker.halted` path returns `ok:false` without `bail()`

The spine chains the last two stages **unconditionally**:
`.then(finaliseStep).then(commitStep)` (`create-develop-pipeline.ts:178-179`). `commitStep` never
reads the previous step's `ok` — it always stages/commits and sets `terminalReason: 'completed'` +
returns `ok:true` (`commit-step.ts:188,193`). So the **only** way finalise can make the run terminal
is to `bail()`.

task.43 made the **non-acceptance** path `bail()` correctly (`finalise-step.ts:237`). But the older
**agent-halt** path was missed: when the finalise agent returns `out.blocker.halted === true`,
finalise does a plain `return { ok:false, blockingIssues }` (`finalise-step.ts:184-190`) — **no
bail()**. Consequences, all matching the dogfood run:

1. The early return is **before** `appendStageTransition({ stage:'finalise' })` (line 201), so the
   finalise Pipeline-Progress row stays `⏳ Pending` → finalised to `n/a` by
   `implementation-report.ts:396`.
2. Status is never promoted → task doc stays `In Progress`.
3. `commitStep` still runs (unconditional `.then`) → `terminalReason:'completed'` → run reports
   **`success`** despite an un-accepted, halted finalise.

Compounding design issue: the agent's `blocker.halted` short-circuits **before** the deterministic
`evaluateAcceptance(out.dimensions, gate)` (lines 184 vs 219). With the run's PASS gate the
deterministic path would very likely have **accepted** — so an advisory agent signal silently
overrode the authoritative deterministic gate, contradicting the task.43 contract
(finalise-step.ts:203-209: "the STEP — not the agent — owns the acceptance verdict").

**Why the agent halted at all (PASS run):** the finalise agent (DeepSeek) judged a DoD blocker
despite QA gate.4 PASS — plausibly the AC2 `format:check` / missing-lockfile gaps live earlier in the
run. Secondary; the contract bug is that an agent halt must not become a silent `success`.

**Fix direction:** make the halt path `bail()` (mirror the non-acceptance path) so a halt is terminal
(`terminalReason: 'halt'`, no commit) — and/or subordinate `blocker.halted` to the deterministic
`evaluateAcceptance` so the agent can't pre-empt a deterministic accept. The `on-halt` approval gate
(`gatesForStage`) is also worth wiring so a halt surfaces rather than silently completing.

### C — root cause: a `story.{n}` scope with `n = -1` is built for task descriptors

`story--1` is `story.-1` after `buildCommitMessage` sanitisation (`.`→`-`, `commit.ts:119-122`). A
story-shaped scope `story.{storyNumber}` with an undefined/`-1` story number is produced on the task
path (the qa-fix/develop/commit scope derivation), instead of a `task.{id}` scope. Derive the scope
from the task id on task descriptors.

## 4. Scope

### In Scope

✅ **Fix E**: `finalise-step.ts` — remove early `return { ok:false }` on `blocker.halted`; make `acceptByGate` the sole authoritative verdict; preserve task.43 `bail()` on genuine non-acceptance
✅ **Fix C**: `commit.ts` — add `workItemCommitScope` function; update qa-fix and develop commit scope derivation to use it for task descriptors
✅ **Harness**: `develop-task-fullspine.harness.ts` — add 3 gate-authoritative acceptance tests (adverse-ac, halt, worst-case)
✅ **Unit tests**: `commit.spec.ts` — add `workItemCommitScope` unit tests
✅ **DoD body**: `finalise-output.ts` — update body template to reflect gate-authoritative acceptance wording
✅ **Report writer**: `finalise-output.spec.ts` — advisory-dissent harness fixtures

### Out of Scope

❌ **`on-halt` approval gate wiring** — mentioned as worth doing but deferred; the `gatesForStage` hook was not wired in this task
❌ **Story pipeline commit scope** — story path was already correct; unchanged
❌ **Full dogfood re-run infrastructure** — verification via fresh task.1 dogfood run is manual

## 4a. Chosen Approach (brief)

1. **Reproduce deterministically** in a harness (extend
   `develop-task-fullspine.harness.ts`): drive a task run to a PASS gate and assert the work item
   reaches `accepted` + finalise logs the promotion (not `n/a`).
2. **Fix E** at the located seam so a PASS DoD on the task path promotes to `accepted` and persists
   through commit; keep the task.43 bail-on-non-acceptance contract intact (a genuine non-acceptance
   must still set the `non-acceptance` terminal reason, not silently pass).
3. **Fix C** so task descriptors emit a `task.{id}`-derived commit scope; add a unit test on the
   scope derivation.
4. **Report accuracy:** ensure the implementation-report stage table reflects finalise's real outcome.

## 9. Success Criteria

- A green develop-task run promotes the task doc to `status: accepted` (frontmatter + `## Status`) and
  finalise logs the promotion; the report stage table shows finalise as ✅, not `n/a`.
- A genuine DoD gap still bails with the `non-acceptance` terminal reason (no regression of task.43).
- Task commits are scoped `…(task-1): …`, never `story--1`.
- Harness reproduction + unit coverage; full `npm test` + `npm run harness` green.

## 12. Dependencies

None hard. Touches `src/mastra/pipeline/steps/finalise-step.ts`, `finalise-deterministic.ts`, the
commit-scope derivation, and the report writer. Re-verify with a fresh dogfood `task.1` run.

---

## 5. Breaking Changes

None — this is an internal behavioral fix. The pipeline API, work-item descriptor shape, and public
interfaces are unchanged. The acceptance decision is now exclusively deterministic rather than
agent-influenced, which is a correctness fix (not an interface change). The `workItemCommitScope`
function is additive (no existing callers removed).

---

## 6. Implementation Plan

### Phase 1: Fix E — gate-authoritative acceptance

**Risk Level**: Medium (changes acceptance logic in the core finalise step)

**Files**:
- `src/mastra/pipeline/steps/finalise-step.ts`
- `src/mastra/agents/shared/finalise-output.ts`

**Changes**:
- [x] Remove the early `return { ok:false, blockingIssues }` branch triggered by `blocker.halted === true` (pre-fix line ~185). This was the root cause: it ran before `appendStageTransition`, before `evaluateAcceptance`, and was not a `bail()`, so the spine's unconditional `.then(commitStep)` still fired.
- [x] Move `appendStageTransition({ stage: 'finalise' })` to execute before the acceptance decision so the Pipeline-Progress row is always flipped.
- [x] Replace `evaluateAcceptance`-based gating with `acceptByGate(gate)` as the sole authoritative verdict. `evaluateAcceptance` result retained as `advisory` for logging only.
- [x] Log authoritative verdict + advisory divergence at `[pipeline:stage-7] finalise verdict —` with `accepted`, `gate`, per-dimension overalls, `blocker.halted`, and any gaps.
- [x] Update `finalise-output.ts` DoD body template to include "QA gate is ${gateStatus} (authoritative, task.52)" in the Overall Verdict line.

**Dependencies**: None

---

### Phase 2: Fix C — `task.{id}` commit scope

**Risk Level**: Low (additive function, well-isolated)

**Files**:
- `src/mastra/pipeline/tools/commit.ts`
- `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Changes**:
- [x] Add exported `workItemCommitScope({ kind, epicId, storyId })` function to `commit.ts` (line 171): returns `task.${storyId}` for `kind='task'`, `story.${epicId}.${storyId}` for `kind='story'`.
- [x] Update qa-loop-body-step scope derivation to call `workItemCommitScope` with the descriptor `kind`.

**Dependencies**: None (can run in parallel with Phase 1)

---

### Phase 3: Test coverage

**Risk Level**: Low

**Files**:
- `src/mastra/pipeline/tools/commit.spec.ts`
- `src/mastra/agents/shared/finalise-output.spec.ts`
- `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts`

**Changes**:
- [x] Add `workItemCommitScope` unit tests in `commit.spec.ts`: task→`task.1`; story→`story.1.1`; both round-trip through `buildCommitMessage` correctly.
- [x] Add advisory-dissent harness fixtures in `finalise-output.spec.ts` for the three test scenarios.
- [x] Add 3 gate-authoritative harness tests in `develop-task-fullspine.harness.ts`:
  - `gate-authoritative — adverse agent ac:FAIL does NOT block a QA-gate-PASS run (reaches accepted)`
  - `gate-authoritative — an agent halt does NOT block a QA-gate-PASS run (reaches accepted)`
  - `gate-authoritative — worst-case advisory dissent (ac:FAIL + halt) with PASS gate → accepted`

**Dependencies**: Phases 1 and 2 complete

---

## 7. Files Summary

### Files to Modify (Core Implementation)

1. ✅ `src/mastra/pipeline/steps/finalise-step.ts` — Fix E: gate-authoritative acceptance; `blocker.halted` advisory
2. ✅ `src/mastra/agents/shared/finalise-output.ts` — DoD body template updated for gate-authoritative wording
3. ✅ `src/mastra/pipeline/tools/commit.ts` — Fix C: add `workItemCommitScope` function
4. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — Fix C: use `workItemCommitScope` for qa-fix commit scope

### Files to Modify (Tests)

5. ✅ `src/mastra/pipeline/tools/commit.spec.ts` — `workItemCommitScope` unit tests (task + story)
6. ✅ `src/mastra/agents/shared/finalise-output.spec.ts` — advisory-dissent fixtures
7. ✅ `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` — 3 gate-authoritative harness tests

---

## 8. Testing Strategy

### Unit Tests

**Scope**: `workItemCommitScope` scope derivation; advisory-dissent fixtures for DoD body

**Actions**:
- [x] `workItemCommitScope({ kind:'task', epicId:'', storyId:'1' })` → `task.1`
- [x] `buildCommitMessage({ type:'chore', scope: workItemCommitScope({ kind:'task', ... }) })` → `chore(task-1): ...`
- [x] `workItemCommitScope({ kind:'story', epicId:'1', storyId:'1' })` → `story.1.1`
- [x] Advisory-dissent fixture shapes (three harness fixture objects in `finalise-output.spec.ts`)

**Command**: `npm test` (runs `node --import tsx --test` via `commit.spec.ts` + `finalise-output.spec.ts`)

---

### Harness Tests

**Scope**: End-to-end gate-authoritative acceptance on the develop-task fullspine harness

**Actions**:
- [x] `gate-authoritative — adverse agent ac:FAIL does NOT block a QA-gate-PASS run (reaches accepted)` — asserts `status: accepted` in task doc + commit ran
- [x] `gate-authoritative — an agent halt does NOT block a QA-gate-PASS run (reaches accepted)` — asserts `status: accepted` even with `blocker.halted=true`
- [x] `gate-authoritative — worst-case advisory dissent (ac:FAIL + halt) with PASS gate → accepted`

**Command**: `npm run harness`

**Regression guard**: task.43 terminal contract — a genuine `non-acceptance` bail still fires on a gate gap (existing test preserved).

---

## 10. Risk Assessment

### Medium Risk Areas

**1. Acceptance logic inversion in `finalise-step.ts`**
- **Risk**: The acceptance decision path is the most correctness-critical seam in the pipeline. Removing the `blocker.halted` short-circuit could allow a genuinely-halted run to silently succeed.
- **Probability**: Low (the agent halt is now advisory; the gate is still required to be PASS/WAIVED)
- **Impact**: Major (accepted task with unreviewed DoD)
- **Mitigation**: Three harness tests cover all advisory-dissent combinations. Genuine non-acceptance (`acceptByGate` returns `accepted=false`) still bails with `non-acceptance` terminal reason — the task.43 contract is unchanged. `blocker.halted` is logged as a warning rather than discarded.
- **Rollback**: Revert `finalise-step.ts` changes from PR #278

### Low Risk Areas

**1. `workItemCommitScope` on the task path**
- **Risk**: New function has no prior callers; existing story path unchanged
- **Probability**: Very low
- **Impact**: Minor (cosmetic commit scope mislabelling at worst)
- **Mitigation**: Unit tests assert both task and story outputs; `buildCommitMessage` round-trip tested
- **Rollback**: Revert `commit.ts` + `qa-loop-body-step.ts` changes from PR #278

---

## 11. Rollback Plan

### Immediate Rollback (< 1 hour)

**Triggers**:
- A gate-PASS run that should be accepted is no longer accepted (regression of Fix E in reverse)
- Any run terminates with unexpected terminal reason
- `commit.spec.ts` or harness tests regress post-merge

**Steps**:
1. Identify the commit SHA for PR #278 (`git log --oneline --merges | grep 278`)
2. Revert: `git revert <merge-sha>` — this reverts both Fix E and Fix C atomically
3. Push revert to `develop`
4. Re-run `npm test && npm run harness` to confirm revert is clean

**Verification**: After revert, a PASS gate run should still reach `accepted` via the prior evaluateAcceptance path (pre-task.43 behavior may return if task.43 relied on the same acceptance path — validate against task.43 harness tests).

### Forward Fix (< 2 hours)

**When to Use**: A subtle advisory-dissent edge case surfaces that isn't covered by the three harness scenarios.

**Approach**: Add the missing advisory-dissent fixture, extend the acceptance log output, or add a `gatesForStage('on-halt')` wiring (deferred from this task) as a safeguard.

---

## Progress Tracking

### Phase 1: Fix E — gate-authoritative acceptance
- [x] Remove `blocker.halted` early return
- [x] Move `appendStageTransition` before acceptance decision
- [x] Replace `evaluateAcceptance` gate with `acceptByGate`
- [x] Add authoritative verdict log line

### Phase 2: Fix C — `task.{id}` commit scope
- [x] Add `workItemCommitScope` to `commit.ts`
- [x] Update `qa-loop-body-step.ts` to use `workItemCommitScope`

### Phase 3: Test coverage
- [x] Unit tests: `workItemCommitScope` in `commit.spec.ts`
- [x] Advisory-dissent fixtures in `finalise-output.spec.ts`
- [x] 3 gate-authoritative harness tests in `develop-task-fullspine.harness.ts`
- [x] Full `npm test` green
- [x] Full `npm run harness` green

### Finalization
- [x] PR #278 raised and merged (2026-06-28T11:09:55Z)
- [x] GitHub issue #284 created and linked

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `task.52.qa.1.finalise-commit-correctness.md`
**Gate File**: `task.52.gate.1.finalise-commit-correctness.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria (SC1–SC4):** All 4 criteria met
- SC1: `acceptByGate()` at `finalise-step.ts:229` is sole authoritative verdict; 3 harness tests confirm promotion
- SC2: task.43 non-acceptance bail contract intact at `finalise-step.ts:248-259`
- SC3: `workItemCommitScope` at `commit.ts:171-177` emits `task.{id}` scope; unit tests confirm
- SC4: 1228/1228 npm tests green; harness green; 3 gate-authoritative scenarios pass

✅ **Unit Tests + Harness:** `commit.spec.ts:85-109` (unit); `develop-task-fullspine.harness.ts:755,791,825` (harness)
✅ **PR #278:** Merged to develop 2026-06-28; **PR #285:** Documentation artifacts (OPEN)
✅ **Documentation:** Full template coverage (Technical Background, Scope, Implementation Plan, Risk Assessment, Rollback Plan) — all 12 sections complete
✅ **Security Review:** ✅ PASS — no hardcoded secrets, no unsafe patterns, no dependency risks
✅ **Compliance:** ✅ NOT_APPLICABLE — internal pipeline refactor; no user data, UI, or payments

**Task marked as ACCEPTED on:** 2026-06-28

**Detailed Verification Log:** See `task.52.dod.1.finalise-commit-correctness.md` for complete verification evidence.

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (Claude Code, qa-task skill)
**Testing Date**: 2026-06-28
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.52.qa.1.finalise-commit-correctness.md](./task.52.qa.1.finalise-commit-correctness.md)
- **Gate File**: [task.52.gate.1.finalise-commit-correctness.yml](./task.52.gate.1.finalise-commit-correctness.yml)

### Test Coverage Summary
- **Tests Executed**: 1228
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. All 3 implementation phases source-verified. Fix E and Fix C confirmed at `finalise-step.ts:229` and `commit.ts:171`. Full test suite and harness green.

---

## References

- **PR #278**: `fix(finalise): make a finalise halt terminal; fix story-shaped task commit scope (task.52, E+C)` — merged 2026-06-28
- **GitHub issue #284**: [Task 52] develop-task finalise & commit correctness (https://github.com/Gamaroff/syntact/issues/284)
- **Source files**: `src/mastra/pipeline/steps/finalise-step.ts`, `src/mastra/pipeline/tools/commit.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`
- **Related task**: task.43 — deterministic acceptance contract (terminal reason `non-acceptance` + `bail()`)
- **Related dogfood run**: `docs/tasks/task.39.dogfood-controlled-run/task.39.implementation.2.dogfood-rerun-2026-06-28.md` (Findings E and C)
- **ADR 0001**: Pipeline lifecycle / side-effect ownership (agent signals are advisory; step owns acceptance verdict)
