---
id: task.55.plan
title: "Implementation Plan: Finalise doc-body read access + durable QA gate artifact"
type: plan
task-ref: task.55.finalise-doc-read-and-gate-persistence.md
---

# Implementation Plan: Finalise doc-body read + durable gate artifact

> Requirements and success criteria: [task.55.finalise-doc-read-and-gate-persistence.md](task.55.finalise-doc-read-and-gate-persistence.md)

## Overview

Two independent, additive fixes for the finalise stage's structural blindness: (1) give the finalise
agents `readFileTool` so they read the work-item **body** (not just status), and fix the instruction
that misdescribes `storyStatusTool`; (2) persist the QA `.gate.*.yml` on every terminal/verdict path
finalise consumes. Phase 1 reproduces the exact gate-write-miss before touching the suspend/resume-heavy
QA loop.

## Phase-by-Phase Implementation Guide

### Phase 1 — Reproduce & pin the gate-write-miss trigger

**Goal:** know *which* path skipped the write before editing `qa-loop-body-step.ts` (it is large and
resume-sensitive). Do not change code in this phase.

**Investigate:**
- `qa-loop-body-step.ts` — the two `writeGateFile(storyDirAbs, …)` calls at **line 1112** (inside the
  `isQaGateExit(gate)` PASS/WAIVED branch) and **line 1314** ("Step 11", non-exit cycle, after the
  `if (!skipToCommit)` block). Trace every early `return`/suspend between the gate decision and line 1314
  on a CONCERNS verdict.
- **Strongest suspect — the `onHaltAt` halts, not the suspends.** `onHaltAt` (defined ~line 439) returns
  `haltedOutput = { qaHalted: true, lastQaGate }` on its `proceed` and `halt` branches (461–479)
  **without** calling `writeGateFile`. The observed run was `status=success` / lite / **no suspend** yet
  reached finalise — i.e. the loop *returned*, it did not suspend — so an `onHaltAt` site is the most
  likely culprit: `qa-truncated` (1101), `qa-fix-blocker` (1172), `qa-fix no-op "unfixable"` (1229),
  `qa-pr-diverged` (1305), and the early-cycle halts (561/635). Confirm which one the dogfood run hit.
  The approval-suspend `as never` returns (qa-gate / qa-fix clarifications) are a secondary hole
  (suspend-then-abort leaves no gate) but cannot explain a non-suspending `status=success` run.
- Confirm `storyDirAbs` (the write dir) equals `finalise-deterministic.ts loadFinaliseGate(workItemDirAbs)`'s
  scan dir on a **task** run. `finalise-step.ts:218-220` derives `workItemDirAbs` from `dirname(workItemFileAbs)`;
  find where `qa-loop-body-step` derives `storyDirAbs` and confirm they match (both = the work-item dir).
  If they differ on a task run, that is a second (genericization) defect to fix in Phase 3.
- The observed dogfood run did **not** suspend (`status=success`, lite mode) — so identify the
  CONCERNS-path return that bypassed line 1314 in that mode specifically.

**Output:** a 3-5 line note appended here naming the exact line(s) that returned early, used to scope Phase 3.

#### Phase 1 — Findings (pinned 2026-06-29, against HEAD 3715b7d)

1. **Workspace wiring is already present (Phase 2 needs NO requestContext change).** `readFileTool`
   resolves the per-run filesystem via `requestContext.get('workspace')` (`file-edit-tools.ts:37`).
   `bind-sandbox-step.ts:58` sets `workspace` on the shared `requestContext` early in the spine, and that
   same object flows to every later step. `finalise-step.ts:179` forwards it to
   `finaliseAgent.generate(..., { requestContext })`, and an existing finalise tool
   (`artifactVerificationTool`) already reads run context off it (`repoRoot(requestContext)`). So
   registering `readFileTool` on the finalise agents is sufficient — the "No sandbox handle required" doc
   comment describes the agents' *current tools*, not the context. ✅
2. **Gate-write-miss = the four post-gate `onHaltAt` early returns.** `onHaltAt` (439-480) returns
   `haltedOutput` **without** `writeGateFile` on its proceed/halt branches. The continue path (Step 11,
   1314) and the gate-exit (Step 5, 1112) DO write; the misses are `qa-truncated` (1101), `qa-fix-blocker`
   (1172), `qa-empty-diff` (1229), `qa-pr-diverged` (1305). The early halts `qa-cap` (561, verdict `'NONE'`)
   and static/test-gate FAIL (635) fire **before** the `gate` object exists — correctly left to finalise's
   verdict-only `state.lastQaGate` fallback (acceptance is denied there regardless; nfr detail loss is
   out-of-scope per the task).
3. **`storyDirAbs` == finalise's scan dir on a task run.** `qa-loop-body-step` derives `storyDirAbs =
   path.dirname(storyFileAbs)` (519/548/578) from `resolvedWorkItemFile`; `finalise-step.ts:221` derives
   `workItemDirAbs = path.dirname(workItemFileAbs)` from the same `resolvedWorkItemFile`. They match — **no
   genericization defect**; Phase 3 is purely a coverage fix.
4. **Phase 3 fix = one idempotent `persistGateOnce(cycleNum)`.** `gate` is assigned on every path that
   reaches the writes (judge 964 / synthesis / waiver-resume 517 / qa-fix-resume 546). Two idempotent calls
   cover all consumed paths: (a) top of the `if (!skipToCommit)` block (before `qa-truncated` 1101) covers
   first-pass + waiver-resume; (b) top of the Steps 9-12 convergence region (before `qa-pr-diverged` 1305)
   covers the qa-fix-resume path. The existing 1112/1314 writes collapse to `persistGateOnce` no-ops.

### Phase 2 — Finalise agents read the doc body

**Files to modify:**
- `src/mastra/agents/develop-story/finalise-agent.ts` — add the import + tool.
- `src/mastra/agents/develop-task/finalise-task-agent.ts` — same.
- `src/mastra/pipeline/agents/instruction-templates.ts` — fix `buildFinaliseInstructions` Step 2.

**Exact changes:**

`finalise-agent.ts` / `finalise-task-agent.ts` — add the import (mirroring the develop agent) and
register it in the `tools` object (story agent lines 54-58; task agent lines 27-31):

```ts
// import (path is correct from both agent dirs; readFileTool lives in pipeline/tools)
import { readFileTool } from '../../pipeline/tools/file-edit-tools';

// tools: { … existing …, readFileTool }
tools: {
  alwaysLoadContextTool,
  storyStatusTool,
  storyEditTool,
  artifactVerificationTool,
  qaCycleTool,
  readFileTool,            // ← NEW: read the per-run clone (id 'read-repo-file', file-edit-tools.ts:68)
},
```

`instruction-templates.ts` Step 2 (currently lines 413-414):

```ts
// BEFORE
Step 2 — Read the ${f.workItemNoun} document.
Use storyStatusTool to obtain the full ${f.workItemNoun} document content, ${f.workItemNoun} title, and current frontmatter (status, pr_number, etc.).

// AFTER
Step 2 — Read the ${f.workItemNoun} document.
Use readFileTool (id 'read-repo-file') to read the FULL ${f.workItemNoun} document body at the path given in the prompt — this is your source for checkbox completion, AC traceability, and Dev Agent Record presence. Use storyStatusTool only to confirm the current status/frontmatter (it returns status, not body).
```

(Opportunistic) `finalise-step.ts:177` — de-"story" the prompt for task runs:

```ts
// BEFORE: `Verify Definition of Done for the story at: ${workItemFileCloneRelative}`
// AFTER : `Verify Definition of Done for the ${state.workItemKind ?? 'story'} at: ${workItemFileCloneRelative}`
```

**Note:** `readFileTool` resolves the workspace/clone via `requestContext.get('workspace')` (NFR9) — the
same seam the develop agent uses — so no path wiring is needed beyond registering the tool.

### Phase 3 — Durable QA gate-artifact persistence

**Files to modify:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Exact changes (scoped by Phase 1's finding):**
- **Preferred: write the gate at one early, idempotent choke point.** Introduce `persistGateOnce(cycleNum)`
  and call it **immediately after the `gate` object is parsed / the gate-exit check** — before any
  `onHaltAt`, suspend, or `return` can fire. Because it runs first and is idempotent per `cycleNum`, every
  downstream path (PASS exit, CONCERNS/FAIL continue, every `onHaltAt`, every approval-suspend) inherits a
  persisted gate for free, and the existing line-1112 / line-1314 writes collapse into no-ops (no
  double-write). This is strictly simpler and safer than instrumenting each return site.
- If a per-site approach is chosen instead, it MUST cover the `onHaltAt` halts (1101/1172/1229/1305 +
  561/635) — the primary miss — in addition to the approval-**suspend** `return … as never` sites.
- Keep the Resume Artifact Contract (Step 11) semantics intact.
- If Phase 1 found a `storyDirAbs` vs `workItemDirAbs` divergence on task runs, genericize the write dir
  to the work-item dir (same shape as the task.53 bug.2 fix in `review-skip-check-step.ts`).

### Phase 4 — Tests + live proof

**Unit / harness:**
- `qa-loop-body-step` (spec or harness): assert a `.gate.{n}.qa-task.yml` is written when the verdict is
  CONCERNS, at the `onHaltAt` halt boundary (e.g. the qa-fix no-op "unfixable" halt — the primary miss),
  and at the approval-suspend boundary. (Per repo memory, `@mastra/core` steps don't load under
  `--experimental-strip-types`; if so, extract the gate-write decision into a type-strip-safe helper and
  unit-test that, plus a tsx harness for the integrated path — mirror `runTestRunnerGate`/spine harness.)
- finalise agents / `buildFinaliseInstructions`: assert Step 2 references `readFileTool`.
- develop-task full-spine harness: on a task run, finalise no longer reports "not accessible" for `ac`,
  and `loadFinaliseGate` finds the artifact (`nfr` has data). Extend the existing 14/14 harness.

**Live proof:**
- `npm run dev`, then `bash scripts/dogfood-task1-run.sh`. Expect finalise to accept on a PASS path and
  stage 8 to commit `*.implementation.*` / `*.gate.*` / `*.dod.*` with `prettier --check .` green —
  closing task.53's residual and issue #288.

## Key Patterns and References

- **Tool-based reads (ADR 0001):** agents act via tools, not prompt-injected file contents — hence add
  `readFileTool` rather than reading the body in `finalise-step.ts` and pasting it in. (`readFileTool`:
  `file-edit-tools.ts:68`, used by `develop-agent.ts`.)
- **Genericization precedent:** the story-vs-task field divergence pattern and its fix —
  `src/mastra/pipeline/steps/review-skip-check-step.ts` (task.53 bug.2): read the generic work-item field,
  not the story-named one.
- **Resume Artifact Contract:** the Step-11 gate write at `qa-loop-body-step.ts:1314` exists precisely so
  a non-exit cycle still persists its gate — Phase 3 extends that guarantee to the suspend/early-return
  paths it currently misses.
- **Gate read seam:** `finalise-deterministic.ts` `loadFinaliseGate` + `GATE_FILE_RE`
  (`/\.gate\.(\d+)\..+\.ya?ml$/`); fallback to verdict-only `state.lastQaGate` in `finalise-step.ts:223-226`.

## Testing Approach

- `npm run test` — strip-types specs (`src/**/*.spec.ts`).
- `npm run harness` — tsx harnesses (`src/**/*.harness.ts`) for `@mastra/core`-dependent paths.
- `tsc --noEmit` clean.
- Live: `scripts/dogfood-task1-run.sh` against syntact-dogfood `develop` (fixture already flipped in task.53).
