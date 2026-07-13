// TrackerAdapter — the provider-agnostic tracker seam for the develop-story pipeline (Epic 8,
// Story 8.1). A single contract every provider implementation (GitHub octokit / Jira / Bitbucket,
// Stories 8.2–8.4) satisfies, plus the log-only `noTrackerAdapter` default that ships here.
//
// Type-only on purpose (no runtime relative imports): this module carries only interfaces/types,
// so importing it is free and its consumers type-strip cleanly under `node --experimental-strip-types`.
//
// Idempotency is the load-bearing contract (ADR 0001 invariant 4): every mutating method MUST be
// idempotent on re-entry and single-owned. The per-method JSDoc below IS that contract — it is what
// IV2 (here) and the per-provider IVs in 8.2/8.5 verify. The adapter (never the caller) owns any
// verify-then-retry loop; callers invoke each method exactly once, so a resumed/retried run
// converges rather than posting duplicate comments or re-firing transitions.

/** The tracker provider selected per run. `'none'` is the log-only default (no provider / no token). */
export type TrackerProvider = 'github' | 'jira' | 'bitbucket' | 'none';

/**
 * A per-purpose HTML-comment marker keying an upsert. The marker identifies the comment so a
 * re-entry edits it in place (edit-in-place, never duplicate).
 */
export interface MarkerComment {
  /** e.g. `'<!-- tracker:pr-opened -->'` — uniquely keys this comment for upsert. */
  marker: string;
  body: string;
}

/** A reference to an opened pull/merge request. An empty `url` means "no PR opened" (non-blocking). */
export interface PullRequestRef {
  url: string;
  /** GitHub/Bitbucket numeric id where applicable. */
  number?: number;
  /**
   * Tracker issue key for trackers decoupled from the PR host, e.g. Jira `RB-15`; populated by the
   * 8.5 wiring from the run's issue context. Ignored by git-host trackers that key off `number`.
   * Additive widen by Story 8.3 (mirrors 8.2's `TrackerContext.projectBoardNumber?`) — optional, so
   * GitHub/Bitbucket (8.2/8.4) are unaffected. `postPRComment` on the Jira adapter reads this field.
   */
  issueRef?: string;
}

/** Minimal logger the adapter writes to. Optional methods so a `{}` no-op logger is valid. */
export interface TrackerLogger {
  debug?(msg: string): void;
  warn?(msg: string): void;
}

/**
 * Provider-agnostic tracker contract. Every mutating method is idempotent on re-entry and
 * single-owned (ADR 0001 invariant 4) — see the per-method JSDoc for the exact convergence rule.
 */
export interface TrackerAdapter {
  /** The provider this adapter talks to. Discriminant for callers that branch on provider. */
  readonly provider: TrackerProvider;

  /**
   * Signal work-started on the issue.
   * Idempotent: re-entry converges — no duplicate start signal (marker-keyed where the provider
   * uses a comment; otherwise a transition that no-ops when already started).
   */
  signalStart(input: { issueRef: string }): Promise<void>;

  /**
   * Move status to the first available of an ordered candidate list.
   * No-op when the issue is already in the target state; the adapter owns the
   * read-current-then-transition loop, so callers invoke exactly once.
   */
  transitionStatus(input: { issueRef: string; candidates: readonly string[] }): Promise<void>;

  /**
   * Set the issue priority.
   * No-op when already at the target priority (set-same-value). Some providers deliberately skip
   * (e.g. the Jira impl — R3-3); that is still a valid, idempotent no-op.
   */
  setPriority(input: { issueRef: string; priority: string }): Promise<void>;

  /**
   * Open a pull/merge request and return a ref.
   * Idempotent on a pre-existing open PR for the same branch: the adapter detects and returns the
   * existing PR rather than opening a duplicate.
   */
  openPR(input: {
    head: string;
    base: string;
    title: string;
    body: string;
  }): Promise<PullRequestRef>;

  /**
   * Marker-keyed upsert of a comment on the PR.
   * The `marker` keys an edit-in-place: a second call with the same marker edits the existing
   * comment rather than posting a duplicate.
   */
  postPRComment(input: { pr: PullRequestRef } & MarkerComment): Promise<void>;

  /**
   * Marker-keyed upsert of a comment on the issue.
   * The `marker` keys an edit-in-place: a second call with the same marker edits the existing
   * comment rather than posting a duplicate.
   */
  postIssueComment(input: { issueRef: string } & MarkerComment): Promise<void>;

  /**
   * Close the issue.
   * No-op when the issue is already closed.
   */
  closeIssue(input: { issueRef: string }): Promise<void>;

  /**
   * Move the board card to a column.
   * Set-same-option is a no-op; an absent or failed board emits a marker-keyed warning rather than
   * throwing (non-blocking).
   */
  moveBoard(input: { issueRef: string; column: string }): Promise<void>;
}

/**
 * What a provider factory needs to build its adapter. Kept deliberately small for Story 8.1;
 * Stories 8.2–8.4 widen it additively as their real providers need more context.
 */
export interface TrackerContext {
  /** The resolved tracker token, or `null` when unresolvable (the factory is then not invoked). */
  token: string | null;
  repoOwner?: string;
  repoName?: string;
  jiraBaseUrl?: string;
  /**
   * GitHub Projects v2 board number (from the clone's `project.yml` `github.project_board_number`),
   * supplied by the Story 8.5 wiring. Additive widen by Story 8.2 — when absent the GitHub adapter
   * defaults to the issue's first board (`nodes[0]`). (Story 8.1 kept TrackerContext minimal; 8.2–8.4
   * widen it additively as their providers need more context.)
   */
  projectBoardNumber?: number;
  logger?: TrackerLogger;
}

/** The seam Stories 8.2–8.4 plug their real provider adapters into. */
export type TrackerAdapterFactory = (ctx: TrackerContext) => TrackerAdapter;
