---
id: task.61.plan
title: "Implementation Plan: Autonomous acceptance fixes (QA-loop escape + finalise gate discovery + agent doc-completion)"
type: plan
task-ref: task.61.qa-loop-finalise-acceptance-fixes.md
---

# Implementation Plan: task.61

> Requirements and success criteria: [task.61.qa-loop-finalise-acceptance-fixes.md](task.61.qa-loop-finalise-acceptance-fixes.md)

## Overview

Four targeted, mostly-independent fixes surfaced by the 2026-06-30 PM dogfood run
([review.5](../task.39.dogfood-controlled-run/task.39.review.5.dogfood-rerun-2026-06-30-pm.md)). Ship
Phase 1 (F3) and Phase 4 (F6) first (low risk); Phase 2 (F1) and Phase 3 (F2) need a harness/contract
assertion. Line numbers below are as of HEAD `d1a1487` — re-confirm before editing.

## Phase-by-Phase Implementation Guide

### Phase 1 — F3: kind-aware gate/qa cycle discovery

**Root cause.** `src/mastra/tools/develop-story/qa-cycle.ts:26-30`:

```ts
function cycleRegex(epic: string, story: string, type: CycleType): RegExp {
  const e = escapeRe(epic);
  const s = escapeRe(story);
  return new RegExp(`^story\\.${e}\\.${s}\\.${type}\\.(\\d+)\\..+\\.${TYPE_EXT[type]}$`);
}
```

The prefix is hardcoded to `story.{epic}.{story}.`. A **task** run writes
`task.{id}.gate.{num}.qa-task.yml` (the loop-local `writeGateFile`,
`qa-loop-body-step.ts:212-230`, routes through the kind-aware `gateFileName` added in task.44). The
`^story\.` anchor never matches → `qaCycleCount.gateLatest = null` → finalise's `nfr` tool reports
"No `.gate.{num}.{name}.yml` file exists". Reproduces on **both** PASS and CONCERNS task runs.

**Exact changes.**
- Make `cycleRegex` (and `qaCycleCount`'s signature) **work-item-kind aware**, mirroring `gateFileName`.
  Accept an optional `kind: WorkItemKind` (or a precomputed `stem`) and build the prefix accordingly:
  - `story` → `^story\.{epic}\.{story}\.{type}\.(\d+)\..+\.{ext}$` (unchanged)
  - `task`  → `^task\.{story}\.{type}\.(\d+)\..+\.{ext}$` (here `story` carries the task id; confirm how
    the loop passes `epicId`/`storyId` for a task — `epicId` may be empty/`'0'`).
- The discovery caller used by finalise's `nfr` dimension is **`qaCycleTool`** (`qa-cycle-tool.ts` →
  `qaCycleCount` → `cycleRegex`), invoked because the finalise agent is *instructed* to at
  `instruction-baselines.ts:285` / `instruction-templates.ts:418`. Thread the kind through **all three**:
  `qa-cycle.ts` (regex), `qa-cycle-tool.ts` (add `kind` to `inputSchema`, pass through), and the agent
  instruction (tell it to pass the kind, and the task id in place of epic/story). Grep: `qaCycleCount(`
  and `cycleRegex(` usages.
- ⚠️ **Do NOT change `loadFinaliseGate` in `finalise-deterministic.ts`.** Its `GATE_FILE_RE`
  (`/\.gate\.(\d+)\..+\.ya?ml$/`, line 40) is **already** work-item-agnostic and matches `task.*` gate
  files — it is the deterministic **acceptance** path (`finalise-step.ts:238`), not the advisory `nfr`
  path. Confirmed correct at HEAD; touching it is out of scope and risks the acceptance path.
- Keep `qa-cycle.ts` relative-import-free (strip-types constraint — see file header comment).

**Tests** (`qa-cycle.spec.ts`):
- Add a fixture dir listing `['task.1.gate.1.qa-task.yml', 'task.1.qa.1.eslint.md']`; assert
  `qaCycleCount({kind:'task', story:'1', ...})` returns `gateLatest=1`, `qaLatest=1`.
- Keep the existing `story.*` cases green (non-regression).

> ⚠️ Verify the exact task gate filename `gateFileName` emits for a task (run a one-off, or read
> `agents/shared/qa-gate-output.ts` `gateFileName`) before writing the regex — match the real stem, not
> an assumed one.

### Phase 2 — F1: route a no-op qa-fix on CONCERNS to `concerns-unfixable`

**Current path.** `qa-loop-body-step.ts`: a CONCERNS with ≥1 actionable issue skips the task.58 escape
(`:1291`, `isNonActionableConcerns` false), runs qa-fix (Step 8), and on an empty diff hits the Step-8b
`onHaltAt('qa-empty-diff', …, gate.gate)` (~`:1414`) with the **default** `terminalReason='halt'`.
finalise then flattens `'halt'` → `'non-acceptance'` (`run-outcome.ts` preserves only
`'concerns-unfixable'`).

**Exact change.** At the Step-8b empty-diff halt call site, pass the 4th arg conditionally:

```ts
return (await onHaltAt(
  'qa-empty-diff',
  `## QA Escalation — Cycle ${cycleNum}: qa-fix produced no changes — unfixable`,
  gate.gate,
  gate.gate === 'CONCERNS' ? 'concerns-unfixable' : 'halt', // task.61 F1
)) as never;
```

Rationale: "qa-fix produced no diff on a CONCERNS" is the precise *unfixable* condition task.58 meant to
name; the empty-diff site is where it actually manifests (the actionable-vs-non-actionable split happens
earlier, at the escape). Acceptance is unchanged — `concerns-unfixable` is still a non-accept reason; it
just becomes legible. Leave the FAIL / non-CONCERNS empty-diff cases on `'halt'`.

**Confirm end-to-end.** `run-outcome.ts` already preserves `concerns-unfixable` (it's in the non-accept
set and the finalise preserve-branch keys on it). No change needed there; add a harness assertion.

**Tests** (`develop-task-fullspine.harness.ts`): drive a CONCERNS gate whose qa-fix yields an empty diff;
assert the terminal `state.terminalReason === 'concerns-unfixable'`. Mirror the existing task.58 harness
case (it already imports `concerns-unfixable`).

### Phase 3 — F2: develop agent completes the work-item doc

**Symptom.** finalise `ac` FAIL — "2 unchecked checkbox(es) found" + "Progress Tracking section absent".
The agent implements the code but doesn't update the task doc's completion state, which (a) fails `ac`
and (b) is the likely trigger for the actionable CONCERNS in F1.

**Exact change.** In the develop-agent instruction (`instruction-baselines.ts` /
`instruction-templates.ts` — find the develop-agent / dev-record section), add an explicit, bounded
directive:
- After implementing each Subtask, change its `- [ ]` to `- [x]` in the work-item doc — **only** for
  subtasks genuinely completed.
- Ensure a `## Progress Tracking` (or Dev Agent Record) section exists recording what was done per phase.
- Do not fabricate completion; uncompleted subtasks stay `- [ ]` and are reported.

Keep the wording minimal and consistent with the existing instruction style. Re-run the develop-agent
structured-output / contract spec to confirm no fence-fallback or schema regression
(see project memory: `deepseek-structured-output-fence`).

### Phase 4 — F6: proof-script reconciliation

**File.** `scripts/dogfood-task1-run.sh`. Today it prints the raw API `status`; `poll` mode only prints a
poll *command* (no loop), and `stream` mode blocks on `curl -N …/stream` until terminal.

**Mode contract (review.1).** The exit-code contract lives in **`poll` mode** (the deterministic /
unattended mode). `stream` mode reconciles best-effort after the stream closes — a Ctrl-C detach kills
the script first, so it carries no exit-code guarantee.

- **`poll` mode:** replace the printed command with a real loop over
  `…/runs/$RUN_ID/execution-result` until the run is terminal, then fetch the snapshot, read
  `snapshot.value.terminalReason` (or `context`-level state), and:
  - If `terminalReason` ∈ {`non-acceptance`, `concerns-unfixable`, `halt`, `abort`, `deny`} → print a
    clear "NOT ACCEPTED — reason=<r>" line and `exit 1`.
  - Else (accepted / clean success) → "ACCEPTED" + `exit 0`.
- **`stream` mode:** after `curl -N …/stream` returns, fetch `execution-result` once and print the same
  verdict best-effort (no hard exit-code guarantee on detach).

Reuse the existing `python3 -c` JSON extraction idiom already in the script. Keep the non-accept reason
set in sync with `run-outcome.ts` `NON_ACCEPT_TERMINAL_REASONS` (reference it in a comment).

## Key Patterns and References

- `gateFileName` (kind-aware, task.44) — `src/mastra/agents/shared/qa-gate-output.ts` — single source of
  truth for the task gate filename; Phase 1's regex must match what it emits.
- task.58 escape + `onHaltAt(terminalReason)` plumbing — `qa-loop-body-step.ts:459-505, 1271-1304`.
- `run-outcome.ts` non-accept reason set + finalise preserve-branch (`finalise-step.ts:259-270`).
- Strip-types constraint for `qa-cycle.ts` (no relative imports of `@mastra/core`) — file header +
  project memory `test-runner-strip-types-constraints`.

## Testing Approach

- `npm run harness` for `qa-cycle.spec.ts` and `develop-task-fullspine.harness.ts`.
- `npm run typecheck && npm run lint`.
- Post-merge live re-validation: `scripts/dogfood-task1-run.sh` against `syntact-dogfood task.1`; capture
  as `task.39.review.6` and confirm either `accepted` (ac/nfr confirmed) or legible `concerns-unfixable`.
