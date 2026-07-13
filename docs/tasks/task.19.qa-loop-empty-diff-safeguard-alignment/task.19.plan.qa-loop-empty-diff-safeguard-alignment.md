---
id: task.19.plan
title: "Implementation Plan: Align QA-loop empty-diff safeguard with the /develop-task skill"
type: plan
task-ref: task.19.qa-loop-empty-diff-safeguard-alignment.md
---

# Implementation Plan: Align QA-loop empty-diff safeguard with the /develop-task skill

> Requirements and success criteria: [task.19.qa-loop-empty-diff-safeguard-alignment.md](task.19.qa-loop-empty-diff-safeguard-alignment.md)

## Overview

Move the QA loop's empty-diff "unfixable" HALT from **before** `qaFixAgent` (where it can fire against a clean tree on cycle 1) to **after** it (HALT only when the fix produced no edits), matching `develop-pipeline-step-5-6-qa-loop.md:246-253`. The change is contained to one shared step; develop-story behaviour must stay byte-equivalent.

## Phase-by-Phase Implementation Guide

### Phase 1: Verify the premise

**No code changes — investigation only.** Establish, with evidence, that the working tree is clean when the QA loop begins (so the current pre-check is wrong, not just redundant).

**Evidence already gathered (record in the implementation report, then confirm dynamically):**
- `src/mastra/pipeline/loops/develop-loop-body-step.ts` — `grep -nE 'commitAndPush|git (add|commit|push)|stageChanges'` returns nothing: the develop loop edits the tree but never commits.
- `src/mastra/pipeline/steps/create-pr-step.ts:99-101` — `stageChanges({ workingDir, scope })` → `commitAndPush(...)`: create-pr is the committer. After it runs, tracked changes are committed ⇒ `git diff HEAD -- .` is empty entering QA.
- `qa-loop-body-step.ts:164-172` — `hasWorkingDiff` is exactly `git diff HEAD -- .` (tracked changes only; untracked out-of-scope files do not count).

**Dynamic confirmation (pick one):**
- Add a temporary assertion/log in a harness run that prints `hasWorkingDiff(workingDir)` at QA-loop entry; expect `false`.
- Or inspect a dogfood run's telemetry: did any failing-gate cycle-1 ever reach qa-fix, or did it HALT at `qa-empty-diff`? (If gates always PASSed on cycle 1, the bug was simply never exercised — which the new tests will fix.)

**Decision gate:** if confirmed clean → pure relocation (Phase 2). If a real path leaves a stale diff entering QA → narrow the guard instead of removing it, and document that path.

### Phase 2: Relocate the empty-diff guard

**File:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Remove the pre-qa-fix check (current Step 6, lines 618-625):**

```ts
// ── Step 6 — empty-diff check BEFORE qa-fix (unfixable) ──
if (!hasWorkingDiff(workingDir)) {
  return (await onHaltAt(
    'qa-empty-diff',
    `## QA Escalation — Cycle ${cycleNum}: empty diff — unfixable`,
    gate.gate,
  )) as never;
}
```

**Add a post-qa-fix check after Step 8 (`qaFixAgent`), inside the `if (!skipToCommit)` block, after the qa-fix blocker check at lines 666-672 and after the qa-fix suspend point at 679-695 — i.e. just before the `if (!skipToCommit)` block closes at line 696:**

```ts
// ── Step 8b — no-op-fix check AFTER qa-fix (skill parity: develop-pipeline-step-5-6-qa-loop.md:246-253)
// qa-fix is the step that PRODUCES the diff; declare "unfixable" only when it changed nothing.
if (!hasWorkingDiff(workingDir)) {
  return (await onHaltAt(
    'qa-empty-diff',
    `## QA Escalation — Cycle ${cycleNum}: qa-fix produced no changes — unfixable`,
    gate.gate,
  )) as never;
}
```

**Why inside `if (!skipToCommit)`:** the qa-fix **resume** path (`skipToCommit = true`, set at line 420) jumps straight to the Step 9 commit because its fix already ran on the first pass; its working-tree diff is the committable change. Placing the post-fix check inside `!skipToCommit` means a resume is not re-evaluated here — correct, because the resume's diff was produced before the suspend. (If Phase 1 finds a resume can legitimately arrive with no diff, add a dedicated resume assertion instead of broadening this check.)

**Leave untouched:** `onHaltAt` (escalation + on-halt gate delegation), the Step 9 commit/push (`stageChanges` allowlist + `commitAndPush`), the PR-diverged check, and gate-file/cycle-log writes.

### Phase 3: Test coverage

**File:** `src/mastra/pipeline/loops/qa-loop-empty-diff.spec.ts` (new) and/or a harness.

Per project memory `test-runner-strip-types-constraints`: `@mastra/core` + the step object won't load under `node --experimental-strip-types`, so pure unit assertions should target an extracted helper, and full-step behaviour goes through a `node --import tsx --test` harness (`harness-runner-needs-tsx`).

**Cases:**
1. **Happy path:** stub `qaFixAgent` edits a file → after Step 8 `hasWorkingDiff` is true → loop proceeds to commit; no "unfixable" HALT.
2. **No-op fix:** stub `qaFixAgent` makes no edits → post-fix check HALTs with `qa-empty-diff` / "qa-fix produced no changes — unfixable"; `qaHalted` true.
3. **Resume path:** `skipToCommit` cycle with a real first-pass diff present → commits, no false HALT.
4. **Story regression:** drive the develop-story qa/qa-fix agents through the same step → behaviour byte-equivalent (no new HALT vs HEAD on the story path).

## Key Patterns and References

- **Shared-step factory:** `createQaLoopBodyStep(qaStoryAgent, qaFixAgent)` (`qa-loop-body-step.ts:225`) builds the step for both pipelines via `createDevelopPipeline` — the byte-equivalence (CR1/CR2) constraint lives here.
- **HALT idiom:** `onHaltAt(site, escalation, qaGate)` (`qa-loop-body-step.ts:308-349`) — reuse verbatim; do not hand-roll a new HALT.
- **Diff helper:** `hasWorkingDiff(workingDir)` (`qa-loop-body-step.ts:164-172`) — reuse; do not duplicate. If Phase 1 wants a stricter no-op signal, prefer comparing against `qaFixAgent`'s `filesModified`/write-log (mirrors `reconcileFilesModified` in `develop-loop-body-step.ts:376-383`) over re-implementing diff logic.
- **Skill spec (source of truth):** `.agents/skills/develop-task/references/develop-pipeline-step-5-6-qa-loop.md:246-253`.

## Testing Approach

- `npm test` for co-located specs; `node --import tsx --test <harness>` for full-step harness (memory: `harness-runner-needs-tsx`).
- Gate the change on the existing develop-story QA harness staying green (byte-equivalence).
- `tsc --noEmit` + `biome lint` (changed files) clean before PR.
