// tracker-stage-wiring.ts — per-stage tracker orchestration on top of the `tracker-hooks.ts` seam
// (Task 15). Each helper composes the thin, non-blocking hooks into the exact transition + comment
// sequence a pipeline stage needs, so the steps (`create-pr-step`, `qa-loop-body-step`,
// `finalise-step`) stay declarative and the orchestration logic is unit-testable WITHOUT importing
// the steps themselves — those pull in `@mastra/core/workflows`, which does not load under
// `node --experimental-strip-types --test`. This module imports only same-dir, strip-types-safe
// modules (`./tracker-hooks.ts` value import with the loader-required `.ts` extension, plus type-only
// imports), so its co-located spec runs under the same loader as `tracker-hooks.spec.ts`.
//
// Every call delegates to a `*Hook`, so the FR16 non-blocking guarantee is inherited unchanged: a
// throwing adapter logs-and-returns and never breaks the stage's control flow. No new adapter surface.

import {
  transitionStatusHook,
  postPRCommentHook,
  postIssueCommentHook,
  TRACKER_MARKERS,
  IN_REVIEW_CANDIDATES,
  DONE_CANDIDATES,
  qaCycleMarker,
  qaFixMarker,
  qaCodeReviewMarker,
} from './tracker-hooks.ts';
import type { PullRequestRef, TrackerAdapter, TrackerLogger } from './tracker-adapter';

/**
 * Post a marker-keyed comment to the PR when a PR URL exists, else to the issue — the same PR-or-issue
 * fallback the pre-finalise gate already models (`finalise-step.ts`). Internal to this module.
 */
const postComment = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; prUrl?: string; marker: string; body: string },
): Promise<void> =>
  args.prUrl
    ? postPRCommentHook(adapter, log, {
        pr: { url: args.prUrl },
        marker: args.marker,
        body: args.body,
      })
    : postIssueCommentHook(adapter, log, {
        issueRef: args.issueRef,
        marker: args.marker,
        body: args.body,
      });

/**
 * Stage 4 (create-pr) — move the issue to In Review and post the PR-opened comment. The transition
 * always fires (idempotent; silent skip when no candidate matches); the comment fires only when a PR
 * was actually opened (`pr.url` non-empty — `openPRHook`'s fallback is `{ url: '' }`). [task.15 Phase 1]
 */
export const wirePrOpened = async (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; pr: PullRequestRef },
): Promise<void> => {
  await transitionStatusHook(adapter, log, {
    issueRef: args.issueRef,
    candidates: IN_REVIEW_CANDIDATES,
  });
  if (args.pr.url) {
    await postPRCommentHook(adapter, log, {
      pr: args.pr,
      marker: TRACKER_MARKERS.prOpened,
      body: `🔀 PR opened — ${args.pr.url}`,
    });
  }
};

/**
 * Stages 5–6 (qa-loop) — post a per-cycle gate-result comment keyed by `qaCycleMarker(cycle)` so each
 * cycle is a distinct comment, not an upsert over the previous cycle. [task.15 Phase 2]
 */
export const wireQaCycleComment = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; prUrl?: string; cycle: number; gate: string; summary?: string },
): Promise<void> =>
  postComment(adapter, log, {
    issueRef: args.issueRef,
    prUrl: args.prUrl,
    marker: qaCycleMarker(args.cycle),
    body: `🔍 QA cycle ${args.cycle} — gate: ${args.gate}${args.summary ? `\n${args.summary}` : ''}`,
  });

/**
 * Stages 5–6 (qa-loop) — post a per-cycle qa-fix summary comment keyed by `qaFixMarker(cycle)` after a
 * fix is committed. Distinct per cycle (see `wireQaCycleComment`). [task.15 Phase 2]
 */
export const wireQaFixComment = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; prUrl?: string; cycle: number; commitHash?: string },
): Promise<void> =>
  postComment(adapter, log, {
    issueRef: args.issueRef,
    prUrl: args.prUrl,
    marker: qaFixMarker(args.cycle),
    body: `🔧 QA fix cycle ${args.cycle} applied${args.commitHash ? ` — ${args.commitHash}` : ''}`,
  });

/**
 * Stages 5–6 (qa-loop) — post a per-cycle ADVISORY code-review summary comment keyed by
 * `qaCodeReviewMarker(cycle)` (task.40). Always posted when the code-review agent ran (advisory by
 * default); distinct per cycle (see `wireQaCycleComment`). Non-blocking like all tracker wiring.
 */
export const wireQaCodeReviewComment = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; prUrl?: string; cycle: number; summary: string },
): Promise<void> =>
  postComment(adapter, log, {
    issueRef: args.issueRef,
    prUrl: args.prUrl,
    marker: qaCodeReviewMarker(args.cycle),
    body: `🧐 Code review (cycle ${args.cycle}) — advisory\n${args.summary}`,
  });

/**
 * Stage 7 (finalise, accept path only) — post the DoD-summary comment (`finalised` marker) and move
 * the issue to Done. Caller MUST gate this behind the non-halt, non-deny accept path; the pre-finalise
 * deny `bail()`s earlier and never reaches here. Comment first, then transition (order is immaterial —
 * both are independent non-blocking calls). [task.15 Phase 3]
 */
export const wireFinalised = async (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; prUrl?: string; body: string },
): Promise<void> => {
  await postComment(adapter, log, {
    issueRef: args.issueRef,
    prUrl: args.prUrl,
    marker: TRACKER_MARKERS.finalised,
    body: args.body,
  });
  await transitionStatusHook(adapter, log, {
    issueRef: args.issueRef,
    candidates: DONE_CANDIDATES,
  });
};
