---
id: task.92.plan
title: "Implementation Plan: story QA gate artifact discoverable at finalise"
type: plan
task-ref: task.92.story-qa-gate-finalise-discovery.md
---

# Implementation Plan: story QA gate finalise discovery

> Requirements and success criteria: [task.92.story-qa-gate-finalise-discovery.md](task.92.story-qa-gate-finalise-discovery.md)

## Overview

Repro-first: pin whether the story `.gate.*.yml` is *not written* (A) or *written but not discovered*
(B), then apply the matching fix so finalise binds the story gate's `nfr_validation`.

## Phase-by-Phase Implementation Guide

### Phase 1: Reproduce & isolate (do this before touching code)

**Persistence trace — `src/mastra/pipeline/loops/qa-loop-body-step.ts`:**
- `writeGateFile` (line 220) → `writeFileSync(path.join(storyDirAbs, fileName), ...)` with
  `fileName = gateFileName({ kind, epic: epicId, story: storyId, num, name: 'qa-story' })` (line 230).
- `persistGateOnce` (line 545) guards a once-per-cycle write; task.55 claims every post-gate terminal
  path calls it. Verify for the exact story exit observed: `qaCycleCount=2`, `lastQaGate=PASS`,
  `qaHalted=true` (the gate-exit / Step 5 path). Add a temporary `log()` or inspect the clone.
- Check `epicId` / `storyId` are non-empty for the story path at the `writeGateFile` call site — an
  empty segment would produce a malformed filename that a `.gate.*.yml` glob might still match but the
  finalise agent's expected `story.{e}.{s}.gate` name would not.

**Discovery trace — finalise (two distinct paths; confirmed by review 2026-07-09):**
- **Deterministic** `loadFinaliseGate` (`finalise-deterministic.ts:77`, called `finalise-step.ts:262`):
  its regex is `GATE_FILE_RE = /\.gate\.(\d+)\..+\.ya?ml$/` — **stem-agnostic**, takes no epic/story
  segment, matches `story.*` and `task.*` gates identically. It feeds `acceptByGate` (the `gate=PASS`).
  Confirm it is rooted at the **working-tree** story dir (the clone). A glob/segment change here is
  almost certainly NOT the fix — it already matches story gates.
- **Agent-driven NFR dimension** (the `nfr: NEEDS_MANUAL_REVIEW` line — in NO deterministic code): the
  LLM `finaliseAgent` re-discovers the gate itself. Instructions: `instruction-baselines.ts:276`
  (qaCycleTool discovery) and Dimension 5 at `:309-314` ("Gate absent or nfr_validation missing →
  NEEDS_MANUAL_REVIEW"). Tools bound at `finalise-agent.ts:56-62` (`qaCycleTool`, `readFileTool`);
  discovery logic in `qa-cycle-tool.ts` (params `kind`, `epic`, `story`, `storyDir`). **This is the
  probable B′ culprit** — a wrong `epic`/`story`/`storyDir`/`kind` param (LLM-chosen) finds nothing.
- **Recommended fix (B′):** feed the deterministically-loaded gate's `nfr_validation` into the agent
  prompt at `finalise-step.ts:181`, mirroring the `qaStoryAgent` contract (`instruction-baselines.ts:205`
  — "You do NOT fetch it yourself; it is in the prompt"), rather than have the agent self-discover.

**Decision:** conclude **A** (persistence) or **B′** (agent discovery) with a concrete artifact/trace
before Phase 2. Weight toward B′: `lastQaGate=PASS` proves the gate was parsed (post-gate exit), which
task.55's `persistGateOnce` already covers — so A is largely pre-closed.

### Phase 2: Fix (branch on Phase 1)

**If A (not persisted on the story terminal path):**
- Ensure `persistGateOnce(cycleNum)` is invoked on the story gate-exit/halt path that this run took —
  mirror exactly where the task path invokes it. The write is idempotent, so adding the call on a path
  that already persists is a safe no-op.

**If B′ (persisted but not discovered by the finalise *agent*) — most likely:**
- Preferred: pass the deterministically-loaded gate's `nfr_validation` into the finalise agent's NFR
  dimension (inject at `finalise-step.ts:181`) so it doesn't rely on its own `qaCycleTool` file
  discovery. The deterministic `loadFinaliseGate` glob is stem-agnostic and already binds the gate — do
  NOT widen it expecting the NFR line to change.

### Phase 3: Parity spec + live proof

- Story QA-loop harness: drive to a PASS/halt terminal; assert a `story.*.gate.*.qa-story.yml` exists in
  the story dir.
- finalise spec: given a story dir containing that gate, assert the NFR dimension binds `nfr_validation`
  and does NOT emit the missing-artifact `NEEDS_MANUAL_REVIEW`.
- Live: `npm run dogfood:reset -- --kind story && npm run dogfood:cycle:story`; confirm the finalise
  advisory `nfr` is assessed (parity with the task path's `nfr:PASS`).

## Key Patterns and References

- `writeGateFile` / `gateFileName` / `persistGateOnce` — `qa-loop-body-step.ts:220-238, 544-549`.
- task.55 comment block (`qa-loop-body-step.ts:536-543`) documents the persistence contract — verify it
  holds for the story exit, don't assume.
- Task path parity evidence: same-cycle `dogfood-task1` finalise reported `nfr:PASS` (the plumbing works
  for `kind:'task'`).
- Gate schema (`nfr_validation` block): `instruction-baselines.ts:184`.

## Testing Approach

- Reproduce deterministically in a harness before changing code; a live-only repro is slow and costly.
- Lock parity with a spec that runs both the story and task gate-write paths and asserts each leaves a
  discoverable, correctly-named gate.
