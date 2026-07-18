---
id: task.15.plan
title: "Implementation Plan: Wire tracker status transitions & stage comments"
type: plan
task-ref: task.15.develop-pipeline-tracker-status-transitions.md
---

# Implementation Plan: Wire tracker status transitions & stage comments

> Requirements and success criteria: [task.15.develop-pipeline-tracker-status-transitions.md](task.15.develop-pipeline-tracker-status-transitions.md)

## Overview

Call the already-implemented `transitionStatusHook` and the unused `prOpened`/`finalised` comment
markers from the create-pr, QA-loop, and finalise stages so the develop pipeline drives the tracker
issue In Progress → In Review → Done with the comment trail the `/develop-task` skill prescribes. All
additions reuse `tracker-hooks.ts` and stay non-blocking (FR16).

## Phase-by-Phase Implementation Guide

### Phase 1: Stage 4 — In-Review transition + PR-opened comment

**Files to modify:** `src/mastra/pipeline/steps/create-pr-step.ts`

**Exact changes:** after the `openPRHook` block (`:90-95`), before/after the report transition append:
```ts
import {
  openPRHook,
  transitionStatusHook,   // add
  postPRCommentHook,      // add
  TRACKER_MARKERS,        // add
  resolveTrackerAdapter,
} from '../tracker/tracker-hooks';

// ...after prRef = await openPRHook(...)
const issueRef = state.storyId ?? state.workItemBranch ?? headBranch;
await transitionStatusHook(adapter, undefined, {
  issueRef,
  candidates: ['In Review', 'Code Review', 'Ready for Review'],
});
if (prRef.url) {
  await postPRCommentHook(adapter, undefined, {
    pr: prRef,
    marker: TRACKER_MARKERS.prOpened,
    body: `🔀 PR opened — ${prRef.url}`,
  });
}
```

### Phase 2: Stages 5–6 — per-cycle QA comments

**Files to modify:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`,
`src/mastra/pipeline/tracker/tracker-hooks.ts` (marker helper, if chosen)

**Design decision (resolve first):** the existing markers are stable singletons designed for
idempotent upsert. Per-cycle comments must be DISTINCT, so key each by cycle number. Two options:
- (a) build the marker inline: `` `<!-- tracker:qa-cycle-${cycle} -->` `` — simplest, no helper.
- (b) add `qaCycleMarker(n)` / `qaFixMarker(n)` to `tracker-hooks.ts` for a single source of truth.
Recommend (b) for testability.

**Exact changes (sketch):** after the gate file is read and parsed in the QA cycle:
```ts
const adapter = resolveTrackerAdapter(requestContext);
const issueRef = state.storyId ?? state.workItemBranch ?? state.storyBranch ?? '';
await postIssueCommentHook(adapter, undefined, {
  issueRef,
  marker: qaCycleMarker(cycle),
  body: `🔍 QA cycle ${cycle} — gate: ${gate.gate}\n${topIssuesSummary}`,
});
// ...after a qa-fix pass + commit:
await postIssueCommentHook(adapter, undefined, {
  issueRef,
  marker: qaFixMarker(cycle),
  body: `🔧 QA fix cycle ${cycle} applied — ${commitHash}`,
});
```
Prefer `postPRCommentHook({ pr: { url: state.prUrl } })` when `state.prUrl` is set (PR exists by Stage 5);
fall back to `postIssueCommentHook` otherwise — mirror finalise-step's PR-or-issue branch
(`finalise-step.ts:94-106`).

**Important:** post comments only; do NOT change loop exit predicates or counters. Read the existing
cycle counter from state (the loop body already tracks it).

### Phase 3: Stage 7 — Done transition + DoD comment

**Files to modify:** `src/mastra/pipeline/steps/finalise-step.ts`

**Exact changes:** on the accept path, AFTER the `if (out.blocker.halted) { ... return }` block
(`:158-164`) and the stage-transition append, BEFORE the final `setState`/return:
```ts
const adapter = resolveTrackerAdapter(requestContext);  // (already resolved in the gate branch; re-resolve safely)
const issueRef = state.storyId ?? state.workItemBranch ?? '';
const dodBody = `✅ Definition of Done verified — story accepted.${state.prUrl ? `\nPR: ${state.prUrl}` : ''}`;
if (state.prUrl) {
  await postPRCommentHook(adapter, undefined, { pr: { url: state.prUrl }, marker: TRACKER_MARKERS.finalised, body: dodBody });
} else {
  await postIssueCommentHook(adapter, undefined, { issueRef, marker: TRACKER_MARKERS.finalised, body: dodBody });
}
await transitionStatusHook(adapter, undefined, { issueRef, candidates: ['Done', 'Closed', 'Resolved'] });
```
- These run only when `out.blocker.halted` is false (DoD passed). The pre-finalise **deny** path
  already `bail()`s earlier (`:125-128`), so it never reaches here — verify with a spec.
- Keep `closeIssueHook` in `commit-step.ts:144` (Stage 8) untouched — Done transition ≠ issue close.

### Phase 4: Adapter contract + tests

**Files to verify:** `src/mastra/pipeline/tracker/jira-adapter.ts`, `github-adapter.ts`

- Confirm `transitionStatus({ issueRef, candidates })` matches a transition by **name** (case-insensitive),
  applies the FIRST match, and **silently skips** (no throw, no guess) when none match — per
  `.agents/skills/develop-task/references/jira-transition-protocol.md`. Normalise if it diverges.

**Tests:** add/extend co-located specs:
- `create-pr-step.spec.ts` — fake adapter records calls; assert In-Review candidates + prOpened comment.
- `qa-loop-body-step.spec.ts` — assert one gate comment + one fix comment per cycle, distinct markers.
- `finalise-step.spec.ts` — accept path posts finalised + Done transition; deny path posts neither.
- Non-blocking: a throwing adapter still yields the normal step result.

## Key Patterns and References

- `tracker-hooks.ts` helpers + `TRACKER_MARKERS`; the `nonBlocking` FR16 guard wraps every hook.
- Issue-ref convention: `state.storyId ?? state.workItemBranch ?? storyBranch` (`commit-step.ts:145`).
- PR-or-issue comment branch already modelled in `finalise-step.ts:94-106` (pre-finalise gate).
- Jira transition protocol (name-match, silent skip, no guessing): the skill reference of the same name.
- Candidate lists per stage: Stage 4 `['In Review','Code Review','Ready for Review']`; Stage 7
  `['Done','Closed','Resolved']`; Stage 1 `['In Progress']` (verify signalStart coverage first).

## Testing Approach

- `npm test` with an injected fake `TrackerAdapter` (set via `requestContext.get('trackerAdapter')`),
  recording method calls. Assert call counts, candidate lists, markers, and non-blocking behaviour.
- `npx tsc --noEmit` clean.
- Optional: `develop-task-resume.harness.ts` against a stub tracker to eyeball the full sequence.
