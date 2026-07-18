import {
  CLARIFICATION_REQUEST_MARKER,
  renderClarificationsComment,
} from './clarification-surface.ts';
import type { ClarificationsPayload } from './clarification-surface';
import type { PendingApproval } from './approval-decision';
import type { TrackerAdapter } from '../tracker/tracker-adapter';
import type { postIssueCommentHook, postPRCommentHook } from '../tracker/tracker-hooks';

/**
 * Task 31 — the shared `onSuspend` transport for the two clarification gates (`review-clarifications`,
 * `qa-clarifications`).
 *
 * `suspendForApproval` (`approval-gate-step.ts`) fires `opts.onSuspend(pending)` once, on the first/suspend
 * pass, with the just-built `pendingApproval`. The clarification gates store their questions on
 * `pending.payload` (the `ClarificationsPayload` shape) but, unlike `pre-finalise`, attached no transport —
 * so the questions never reached the tracker. This factory returns that missing `onSuspend`: it renders the
 * questions via task.30's `renderClarificationsComment` and posts them with the stable
 * `CLARIFICATION_REQUEST_MARKER`, so a re-suspend (e.g. the QA loop re-entering, or qa-fix following qa-gate)
 * upserts one rolling comment in place rather than spamming duplicates.
 *
 * Mirrors the `pre-finalise` posting closure in `finalise-step.ts:90-111` exactly — same PR-vs-issue branch
 * and same `postPRCommentHook` / `postIssueCommentHook` `(adapter, undefined, { … })` call shape. The
 * posting hooks are `nonBlocking` (FR16), so a tracker throw is swallowed and never aborts the suspend.
 *
 * Strip-types-safe: the only runtime relative import is the pure `./clarification-surface.ts`; the adapter,
 * the two posting hooks, and the `PendingApproval` / `TrackerAdapter` / `ClarificationsPayload` types are all
 * injected or type-only (erased), so this module — and its co-located `.spec.ts` — load under
 * `node --experimental-strip-types`. [Source: task.31 plan; finalise-step.ts onSuspend; project memory —
 * test-runner-strip-types-constraints]
 */

/**
 * Where to post. `prUrl` present ⇒ PR comment; otherwise the issue comment falls back to the REAL linked
 * tracker issue (`state.trackerIssueRef`) — NEVER `workItemId` / `storyId` / branch, which fabricate a bogus
 * issue number (same guard as `finalise-step.ts` and `qa-loop-body-step.ts`).
 */
export interface ClarificationOnSuspendLoc {
  prUrl?: string | null;
  issueRef?: string | null;
}

/** Injected transport dependencies — the resolved adapter, the two posting hooks, and the resume label. */
export interface ClarificationOnSuspendDeps {
  adapter: TrackerAdapter;
  postPRComment: typeof postPRCommentHook;
  postIssueComment: typeof postIssueCommentHook;
  /** Surfaced as a blockquote under the heading so a reader knows the run is waiting on answers. */
  resumeLabel?: string;
}

/**
 * Build the `onSuspend(pending)` closure passed to `suspendForApproval` at a clarification suspend site.
 * Renders the payload's questions and posts a single marker-keyed comment (PR when a PR exists, else the
 * linked issue). Returns a no-arg-effect promise; failures are absorbed by the `nonBlocking` posting hooks.
 */
export function makeClarificationOnSuspend(
  loc: ClarificationOnSuspendLoc,
  deps: ClarificationOnSuspendDeps,
): (pending: PendingApproval) => Promise<void> {
  return async (pending: PendingApproval) => {
    const body = renderClarificationsComment(pending.payload as ClarificationsPayload, {
      footer: 'comment',
      resumeLabel: deps.resumeLabel,
    });
    const marker = CLARIFICATION_REQUEST_MARKER;
    if (loc.prUrl) {
      await deps.postPRComment(deps.adapter, undefined, {
        pr: { url: loc.prUrl },
        marker,
        body,
      });
    } else {
      await deps.postIssueComment(deps.adapter, undefined, {
        issueRef: loc.issueRef ?? '',
        marker,
        body,
      });
    }
  };
}
