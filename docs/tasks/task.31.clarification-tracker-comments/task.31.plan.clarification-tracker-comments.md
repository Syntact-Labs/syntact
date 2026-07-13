---
id: task.31.plan
title: "Implementation Plan: Surface review/QA clarifications as PR/issue comments"
type: plan
task-ref: task.31.clarification-tracker-comments.md
---

# Implementation Plan: Clarification Tracker-Comment Surface

> Requirements and success criteria: [task.31.clarification-tracker-comments.md](task.31.clarification-tracker-comments.md)

## Overview

Attach an `onSuspend` callback to the three clarification suspend sites so the questions post to the PR/issue. The callback is one shared factory built on task.30's renderer + marker, mirroring the finalise-step posting closure. Three call-sites each gain one argument; all logic lives in the factory.

## Pre-implementation Verification

- Read `finalise-step.ts:90-111` and copy its PR-vs-issue branch and marker-upsert call shape verbatim — same `postPRCommentHook` / `postIssueCommentHook` signatures.
- Confirm the hook signatures and how `state.prUrl` / the work-item id are read at each suspend site (review-story-step vs qa-loop-body-step may expose them differently).
- Confirm task.30 shipped `renderClarificationsComment` + `CLARIFICATION_REQUEST_MARKER`.
- Confirm `suspendForApproval` fires `onSuspend(pending)` only on the first/suspend pass (so resume passes don't re-post).

## Phase-by-Phase Implementation Guide

### Phase 1: Shared onSuspend factory

**Files to create:**
- `src/mastra/pipeline/gates/clarification-transport.ts`

**Shape (mirror finalise-step's closure):**
```ts
import { renderClarificationsComment, CLARIFICATION_REQUEST_MARKER } from './clarification-surface.ts';
import type { PendingApproval } from './approval-gate-step.ts'; // or wherever the type lives

export function makeClarificationOnSuspend(
  // issueRef = the REAL linked tracker issue (state.trackerIssueRef), NOT workItemId/storyId —
  // those fabricate a bogus issue number (same guard as finalise-step.ts & qa-loop-body-step.ts:354-355).
  loc: { prUrl?: string | null; issueRef?: string | null },
  deps: {
    adapter: TrackerAdapter;   // resolveTrackerAdapter(requestContext) — the first positional hook arg
    postPRComment: typeof postPRCommentHook;
    postIssueComment: typeof postIssueCommentHook;
    resumeLabel?: string;
  },
) {
  return async (pending: PendingApproval) => {
    const body = renderClarificationsComment(pending.payload as ClarificationsPayload, {
      footer: 'comment',
      resumeLabel: deps.resumeLabel,
    });
    const marker = CLARIFICATION_REQUEST_MARKER;
    if (loc.prUrl) {
      await deps.postPRComment(deps.adapter, undefined, { pr: { url: loc.prUrl }, marker, body });
    } else {
      await deps.postIssueComment(deps.adapter, undefined, { issueRef: loc.issueRef ?? '', marker, body });
    }
  };
}
```
- Match the exact argument tuples the finalise-step uses for `postPRCommentHook` / `postIssueCommentHook` (copy from `finalise-step.ts`) — `(adapter, undefined, { … })`.
- `ClarificationsPayload` and `CLARIFICATION_REQUEST_MARKER` both export from `clarification-surface.ts`.

### Phase 2: Wire review-clarifications

**File:** `src/mastra/pipeline/steps/review-story-step.ts`

At the existing `review-clarifications` suspend call (line 162), add `onSuspend`. Note: `review-story-step.ts` currently imports only `resolveTrackerAdapter` — add `postPRCommentHook` / `postIssueCommentHook` imports too (`requestContext` is already in scope at the execute boundary, line 65):
```ts
return (await suspendForApproval(
  { state, setState, resumeData, suspend },
  {
    gate: 'review-clarifications',
    buildPayload: () => buildReviewClarificationsPayload(out.clarifications),
    resumeLabel: 'Answer review clarifications (QP1–QP3) before development proceeds',
    onSuspend: makeClarificationOnSuspend(
      { prUrl: state.prUrl, issueRef: state.trackerIssueRef ?? '' },
      {
        adapter: resolveTrackerAdapter(requestContext),
        postPRComment: postPRCommentHook,
        postIssueComment: postIssueCommentHook,
        resumeLabel: '…',
      },
    ),
  },
)) as never;
```

### Phase 3: Wire qa-clarifications (both points)

**File:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`

- qa-gate suspend (line 707): add the same `onSuspend`, payload `buildQaClarificationsPayload('qa-gate', out.clarifications, { gateVerdict })`. `trackerAdapter`, `trackerIssueRef`, and `state.prUrl` are already computed locally (lines 354-355, 742-743) — pass them straight in.
- qa-fix suspend (line 851): add the same `onSuspend`, payload `buildQaClarificationsPayload('qa-fix', fixOut.clarifications)`.
- **Decision (resolved):** both sites use a single shared `CLARIFICATION_REQUEST_MARKER` — one rolling "current questions" comment per the marker-upsert; qa-fix's comment replaces qa-gate's. The two points are temporally separated (the loop waits for answers before advancing), so a single comment is correct. No gate-keyed marker suffix.

### Phase 4: Tests

**Files:** extend `src/mastra/pipelines/develop-story/review-clarifications-gate.harness.ts` and `qa-clarifications-gate.harness.ts`; optionally `clarification-transport.spec.ts`.

- Stub tracker adapter records `postPRComment` / `postIssueComment` calls.
- Assert: gate active + clarifications ⇒ one comment with the questions; second suspend ⇒ same marker (upsert), call count reflects upsert semantics; `approvalGates: []` ⇒ zero calls.
- Reuse the harnesses' existing `buildInitialState(tree, ['review-clarifications'])` / `['qa-clarifications']` helpers.

## Key Patterns and References

- Copy the posting closure verbatim from `src/mastra/pipeline/steps/finalise-step.ts:90-111` (PR vs issue branch, marker upsert).
- `suspendForApproval` `onSuspend` seam: `src/mastra/pipeline/gates/approval-gate-step.ts`.
- Marker-upsert contract (the tracker adapter edits in place when the marker matches): same as `APPROVAL_REQUEST_MARKER`.
- Don't touch payload builders or resume schemas — they already exist and are consumed downstream.

## Testing Approach

- `npm run harness` for the two gate harnesses (suspend → post → upsert → gate-off parity).
- `npm test` for the optional factory spec (strip-safe only if it imports no `@mastra/core`; otherwise rely on the harness).
- `npm run typecheck && npm run lint` for the changed steps.
