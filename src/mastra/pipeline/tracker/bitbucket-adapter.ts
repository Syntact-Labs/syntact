// Bitbucket TrackerAdapter core (Epic 8, Story 8.4). Implements Story 8.1's `TrackerAdapter` against
// Bitbucket Cloud REST v2: `openPR` (idempotent create-or-return — ADR 0001 invariant 4) and
// `postPRComment` (marker-keyed markdown upsert — Bitbucket `content.raw` is markdown, so NO ADF,
// unlike Jira/8.3). The other six interface methods are deliberate degraded no-ops — Bitbucket/8.4
// scope is `openPR` + `postPRComment` only (epic.8 §"Story 8.4"); Bitbucket-Cloud issue/board
// transitions are out of this epic. Every method is non-blocking (FR16): a failure logs-and-returns,
// never throws (openPR fallback `{ url: '' }`, postPRComment void).
//
// Spec'd + HTTP-runtime-free on purpose: the adapter depends on the injected structural `BitbucketClient`
// seam, NOT on `fetch`. The only module performing real `fetch` is the thin `bitbucket-factory.ts`.
// Runtime imports are limited to `./with-retry.ts` (value, `.ts` extension for the node:test loader);
// the 8.1 interface is `import type` (no extension), so this module type-strips under
// `node --experimental-strip-types` without pulling any HTTP runtime.

import { nonBlocking, withRetry } from './with-retry.ts';
import type {
  PullRequestRef,
  TrackerAdapter,
  TrackerLogger,
  TrackerProvider,
} from './tracker-adapter';

// ── Local Bitbucket REST v2 response shapes (cast the parsed JSON — coding-standards#tools) ───────
// Minimal structural subset of the wider REST responses — only what the adapter consumes. The
// head→base filtering of open PRs happens inside the seam/factory (which reads `source`/`destination`
// branch names from the wider wire shape), so `BitbucketPr` here carries NO branch fields.
interface BitbucketPr {
  id: number;
  links: { html: { href: string } };
}
interface BitbucketComment {
  id: number;
  content: { raw: string };
}

/**
 * Minimal injected client seam — only the surface the adapter calls. The concrete REST responses are
 * wider; this structural subset keeps the spec free of any HTTP runtime and keeps `tsc` honest. The
 * fake in the spec implements exactly this shape; only `bitbucket-factory.ts` performs real `fetch`.
 * `listOpenPullRequests` receives `head`/`base` and the seam returns ONLY the PRs matching that pair
 * (the factory does the `source.branch.name` / `destination.branch.name` filter on the wire shape).
 */
export interface BitbucketClient {
  listOpenPullRequests(input: { head: string; base: string }): Promise<{ values: BitbucketPr[] }>;
  createPullRequest(input: {
    title: string;
    body: string;
    head: string;
    base: string;
  }): Promise<BitbucketPr>;
  listPRComments(prId: number): Promise<{ values: BitbucketComment[] }>;
  createPRComment(prId: number, raw: string): Promise<{ id: number }>;
  updatePRComment(prId: number, commentId: number, raw: string): Promise<unknown>;
}

/** The adapter core needs only the logger; workspace/repo_slug + Bearer token live in the factory. */
export interface BitbucketAdapterCtx {
  logger?: TrackerLogger;
}

/**
 * Build the Bitbucket `TrackerAdapter`. `client` is the injected structural seam; `ctx` carries the
 * logger. The adapter is the single owner of idempotency (ADR 0001 invariant 4) — callers invoke each
 * method exactly once and rely on the list-before-write checks for resume-safety.
 */
export function makeBitbucketAdapter(
  client: BitbucketClient,
  ctx: BitbucketAdapterCtx,
): TrackerAdapter {
  const log: TrackerLogger = ctx.logger ?? {};

  // Bitbucket/8.4 scope is openPR + postPRComment only (epic.8 §"Story 8.4"). The remaining six
  // interface methods are deliberate degraded no-ops (AC4): each logs at debug and resolves, performing
  // zero client calls and never throwing. These are NOT TODOs — Bitbucket signals progress via PR
  // comments only, not board/transition moves (the 8.5 wiring relies on this).
  const noop = (name: string) => async (): Promise<void> => {
    log.debug?.(`[tracker:bitbucket] ${name} not in 8.4 scope — no-op`);
  };

  return {
    provider: 'bitbucket' as TrackerProvider,

    // ── In scope ───────────────────────────────────────────────────────────────────────────────

    async openPR(input): Promise<PullRequestRef> {
      // Idempotent create-or-return (ADR 0001 invariant 4 / AC2): list the open PRs the seam has
      // already filtered to the head→base pair; if any exists, return its ref WITHOUT creating a
      // duplicate. Else create and return the new ref. Non-blocking fallback `{ url: '' }` (FR16).
      return nonBlocking<PullRequestRef>(
        async () => {
          const open = await withRetry(() =>
            client.listOpenPullRequests({ head: input.head, base: input.base }),
          );
          const existing = open.values[0];
          if (existing) return { url: existing.links.html.href, number: existing.id };
          const created = await withRetry(() => client.createPullRequest(input));
          return { url: created.links.html.href, number: created.id };
        },
        log,
        'bitbucket:openPR',
        { url: '' },
      );
    },

    async postPRComment({ pr, marker, body }): Promise<void> {
      // Marker-keyed markdown upsert (ADR 0001 invariant 4 / AC3): list the PR's comments, find the
      // one whose `content.raw` contains the per-purpose marker, edit-in-place if found, else create
      // — never append a duplicate. The body is plain markdown (`content.raw`, no ADF); the marker is
      // appended so a resumed run finds it on re-entry. Non-blocking (FR16).
      await nonBlocking(
        async () => {
          const prId = pr.number;
          if (prId == null) {
            log.warn?.('[tracker:bitbucket] postPRComment: pr.number absent — no-op');
            return;
          }
          const raw = `${body}\n\n${marker}`;
          const list = await withRetry(() => client.listPRComments(prId));
          const found = list.values.find((c) => c.content.raw.includes(marker));
          if (found) await withRetry(() => client.updatePRComment(prId, found.id, raw));
          else await withRetry(() => client.createPRComment(prId, raw));
        },
        log,
        'bitbucket:postPRComment',
        undefined,
      );
    },

    // ── Degraded no-ops (out of 8.4 scope — AC4 / IV1) ───────────────────────────────────────────

    transitionStatus: noop('transitionStatus'),
    moveBoard: noop('moveBoard'),
    closeIssue: noop('closeIssue'),
    setPriority: noop('setPriority'),
    signalStart: noop('signalStart'),
    postIssueComment: noop('postIssueComment'),
  };
}
