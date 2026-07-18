// tracker-hooks.ts — the non-blocking, exactly-once stage-hook seam (Epic 8, Story 8.5).
//
// One helper per side-effect purpose the epic enumerates (start signal, status transition, PR open,
// PR comment, issue close). Each helper makes a SINGLE adapter call wrapped in the shared
// `nonBlocking` guard (FR16): a thrown/rejected adapter call logs-and-returns a fallback rather than
// propagating into the stage's control flow. There is NO read-before-write, NO poll, NO de-dup here —
// idempotency + verify-then-retry are owned entirely by the adapter (Story 8.1 / ADR 0001 invariant
// 4), so a resumed stage re-fires its one call and the adapter converges.
//
// Relative-import-free at runtime apart from `./with-retry.ts` (nonBlocking) and a value import of
// `noTrackerAdapter` from `./resolve-tracker.ts` (both type-strip-safe), plus a type-only import of the
// 8.1 interface — so the co-located spec runs under `node --experimental-strip-types --test`. The
// `.ts` extensions on the value imports are required by that loader.

import { nonBlocking } from './with-retry.ts';
import { noTrackerAdapter } from './resolve-tracker.ts';
import type { PullRequestRef, TrackerAdapter, TrackerLogger } from './tracker-adapter';

/**
 * Stable per-purpose comment markers. The adapter's marker-keyed upsert (Story 8.1) converges on
 * these on re-entry — they must be stable constants, never per-run-unique. Markers are consumed ONLY
 * by the comment methods (`postPRComment` / `postIssueComment`); `signalStart` / `openPR` /
 * `closeIssue` take no marker (their markers, if any, live inside the provider adapter, 8.2–8.4).
 */
export const TRACKER_MARKERS = {
  workStarted: '<!-- tracker:work-started -->',
  prOpened: '<!-- tracker:pr-opened -->',
  finalised: '<!-- tracker:finalised -->',
  // Story 13.5 — the approval-request comment marker. Kept identical to `APPROVAL_REQUEST_MARKER` in
  // `pipeline/gates/approval-transport.ts` (a single stable literal, duplicated rather than
  // cross-package imported to keep this module's strip-types-safe same-dir-only import discipline). A
  // resumed/re-entered suspend upserts in place on this key rather than posting a duplicate (IV2).
  approvalRequested: '<!-- tracker:approval-requested -->',
  // Task 30 — the clarification-request comment marker. Kept identical to `CLARIFICATION_REQUEST_MARKER`
  // in `pipeline/gates/clarification-surface.ts` (a single stable literal, duplicated rather than
  // cross-package imported to keep this module's strip-types-safe same-dir-only import discipline). A
  // resumed/re-entered clarifications suspend upserts in place on this key rather than posting a
  // duplicate, mirroring `approvalRequested` above.
  clarificationRequested: '<!-- tracker:clarification-requested -->',
} as const;

/**
 * Per-QA-cycle comment markers (Task 15). Unlike the stable `TRACKER_MARKERS` singletons, these are
 * cycle-scoped so each QA cycle leaves a DISTINCT comment (an audit trail) rather than an upsert that
 * overwrites the prior cycle. `qaCycleMarker(2)` keys cycle 2's gate-result comment; `qaFixMarker(2)`
 * keys cycle 2's qa-fix comment. Re-entry of the SAME cycle still upserts in place (the marker is
 * deterministic in `cycle`), preserving idempotency on resume (IV2). [Source: task.15 Phase 2]
 */
export const qaCycleMarker = (cycle: number): string => `<!-- tracker:qa-cycle-${cycle} -->`;
export const qaFixMarker = (cycle: number): string => `<!-- tracker:qa-fix-${cycle} -->`;
// task.40 — per-cycle advisory code-review comment marker (distinct from the gate-result comment so a
// cycle leaves both a code-review summary AND its gate verdict). Cycle-scoped like the siblings above.
export const qaCodeReviewMarker = (cycle: number): string =>
  `<!-- tracker:qa-code-review-${cycle} -->`;

/**
 * Ordered status-transition candidate lists, one per stage that drives the tracker state machine
 * (Task 15). The adapter matches the FIRST candidate by name (case-insensitive) and silently skips
 * when none match — never guessing — per `jira-transition-protocol.md`. Stage 1 (`['In Progress']`)
 * is owned by `signalStart`, so it is not re-declared here. [Source: task.15 Phases 1 & 3]
 */
export const IN_REVIEW_CANDIDATES = ['In Review', 'Code Review', 'Ready for Review'] as const;
export const DONE_CANDIDATES = ['Done', 'Closed', 'Resolved'] as const;

/** `nonBlocking` writes to `log.warn?.()` on the failure path — coalesce undefined to a no-op logger. */
const safeLog = (log?: TrackerLogger): TrackerLogger => log ?? {};

/** Signal work-started on the issue. One call, non-blocking. */
export const signalStartHook = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string },
): Promise<void> =>
  nonBlocking<void>(() => adapter.signalStart(args), safeLog(log), 'signalStart', undefined);

/** Move status to the first available candidate. One call, non-blocking. */
export const transitionStatusHook = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; candidates: readonly string[] },
): Promise<void> =>
  nonBlocking<void>(
    () => adapter.transitionStatus(args),
    safeLog(log),
    'transitionStatus',
    undefined,
  );

/** Open a PR. One call, non-blocking — the fallback is an empty ref ("no PR opened"). */
export const openPRHook = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { head: string; base: string; title: string; body: string },
): Promise<PullRequestRef> =>
  nonBlocking<PullRequestRef>(() => adapter.openPR(args), safeLog(log), 'openPR', { url: '' });

/** Marker-keyed upsert of a PR comment. The caller supplies a stable `TRACKER_MARKERS` value. */
export const postPRCommentHook = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { pr: PullRequestRef; marker: string; body: string },
): Promise<void> =>
  nonBlocking<void>(() => adapter.postPRComment(args), safeLog(log), 'postPRComment', undefined);

/**
 * Marker-keyed upsert of an ISSUE comment (the no-PR fallback transport, Story 13.5). Mirrors
 * `postPRCommentHook` — the adapter already declares `postIssueComment` (tracker-adapter.ts:90-95) but
 * no hook wrapped it until now. The caller supplies a stable `TRACKER_MARKERS` value.
 */
export const postIssueCommentHook = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string; marker: string; body: string },
): Promise<void> =>
  nonBlocking<void>(
    () => adapter.postIssueComment(args),
    safeLog(log),
    'postIssueComment',
    undefined,
  );

/** Close the issue. One call, non-blocking. */
export const closeIssueHook = (
  adapter: TrackerAdapter,
  log: TrackerLogger | undefined,
  args: { issueRef: string },
): Promise<void> =>
  nonBlocking<void>(() => adapter.closeIssue(args), safeLog(log), 'closeIssue', undefined);

/**
 * Centralised `requestContext` read — returns the published adapter or the safe log-only fallback, so
 * a stage that runs before/without the resolution step still gets a valid adapter (mirrors how
 * `repoRoot(requestContext)` centralises a requestContext read).
 */
export const resolveTrackerAdapter = (
  requestContext: { get(key: string): unknown } | undefined,
): TrackerAdapter =>
  (requestContext?.get('trackerAdapter') as TrackerAdapter | undefined) ?? noTrackerAdapter;
