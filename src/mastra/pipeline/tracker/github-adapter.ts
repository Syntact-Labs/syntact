// GitHub TrackerAdapter core (Epic 8, Story 8.2). Implements Story 8.1's `TrackerAdapter` against
// GitHub: REST comments / PRs / issue-close via `client.rest.*`, Projects v2 board moves via
// `client.graphql(...)`. Every mutating method is idempotent on re-entry (ADR 0001 invariant 4) and
// non-blocking (FR16) — a failure logs-and-returns, never throws.
//
// Spec'd + octokit-runtime-free on purpose: the adapter depends on the injected structural
// `GitHubClient` seam, NOT the concrete `Octokit` type. The only `octokit` import lives in the thin
// `github-factory.ts`. Runtime imports are limited to `./with-retry.ts` (value, `.ts` extension for
// the node:test loader); the 8.1 interface is `import type` (no extension), so this module
// type-strips under `node --experimental-strip-types` without pulling a provider runtime.

import { nonBlocking, withRetry } from './with-retry.ts';
import type {
  MarkerComment,
  PullRequestRef,
  TrackerAdapter,
  TrackerLogger,
  TrackerProvider,
} from './tracker-adapter';

/**
 * Minimal structural GitHub client the adapter depends on (injected, NOT the concrete `Octokit`).
 * Only the surface the adapter actually calls is declared — `octokit`'s real types are a structural
 * superset, so the factory casts a real `Octokit` to this shape and the spec passes a hand-written
 * fake. `issues.get` backs `closeIssue`'s read-before-write no-op; there is no `issues.create`
 * (the adapter never creates issues).
 */
export interface GitHubClient {
  rest: {
    issues: {
      listComments(p: {
        owner: string;
        repo: string;
        issue_number: number;
      }): Promise<{ data: Array<{ id: number; body?: string }> }>;
      createComment(p: {
        owner: string;
        repo: string;
        issue_number: number;
        body: string;
      }): Promise<{ data: { id: number; html_url: string } }>;
      updateComment(p: {
        owner: string;
        repo: string;
        comment_id: number;
        body: string;
      }): Promise<unknown>;
      update(p: {
        owner: string;
        repo: string;
        issue_number: number;
        state?: 'open' | 'closed';
      }): Promise<unknown>;
      get(p: {
        owner: string;
        repo: string;
        issue_number: number;
      }): Promise<{ data: { state: 'open' | 'closed' } }>;
    };
    pulls: {
      create(p: {
        owner: string;
        repo: string;
        head: string;
        base: string;
        title: string;
        body: string;
      }): Promise<{ data: { html_url: string; number: number } }>;
      list(p: {
        owner: string;
        repo: string;
        head?: string;
        base?: string;
        state?: 'open' | 'closed' | 'all';
      }): Promise<{ data: Array<{ html_url: string; number: number }> }>;
    };
  };
  graphql<T = unknown>(query: string, vars?: Record<string, unknown>): Promise<T>;
}

// ── GraphQL response shapes (local interfaces, cast the parsed result — coding-standards#tools) ──

interface ProjectV2Option {
  id: string;
  name: string;
}
interface ProjectV2SingleSelectField {
  id: string;
  name: string;
  options: ProjectV2Option[];
}
interface ProjectItemNode {
  id: string;
  /** The item's current single-select value for the queried field (or null when unset). */
  fieldValueByName: { name?: string } | null;
  project: {
    id: string;
    number: number;
    title: string;
    fields: { nodes: Array<ProjectV2SingleSelectField | Record<string, never>> };
  };
}
interface ProjectItemsQuery {
  repository: { issue: { projectItems: { nodes: ProjectItemNode[] } } | null } | null;
}

/** What `makeGithubAdapter` needs. `repoOwner`/`repoName` come from run state; `projectBoardNumber`
 *  (when present) selects the board, else the issue's first board (`nodes[0]`) is used. */
export interface GithubAdapterCtx {
  repoOwner: string;
  repoName: string;
  projectBoardNumber?: number;
  logger?: TrackerLogger;
}

const WORK_STARTED_MARKER = '<!-- tracker:work-started -->';
const BOARD_WARNING_MARKER = '<!-- tracker:board-warning -->';

const STATUS_FIELD = 'Status';
const PRIORITY_FIELD = 'Priority';

const PRIORITY_CODE: Record<string, string> = {
  critical: 'P0',
  high: 'P1',
  medium: 'P2',
  low: 'P3',
};

const BOARD_QUERY = `query($owner:String!,$repo:String!,$num:Int!,$field:String!){
  repository(owner:$owner,name:$repo){
    issue(number:$num){
      projectItems(first:10){
        nodes{
          id
          fieldValueByName(name:$field){ ... on ProjectV2ItemFieldSingleSelectValue { name } }
          project{
            id number title
            fields(first:50){ nodes{ ... on ProjectV2SingleSelectField { id name options{ id name } } } }
          }
        }
      }
    }
  }
}`;

const SET_FIELD_MUTATION = `mutation($p:ID!,$i:ID!,$f:ID!,$o:String!){
  updateProjectV2ItemFieldValue(input:{projectId:$p,itemId:$i,fieldId:$f,value:{singleSelectOptionId:$o}}){ projectV2Item{ id } }
}`;

/** Parse the numeric GitHub issue number from an issue ref (`'77'`, `'#77'`, …). `null` → no-op. */
function issueNumber(ref: string): number | null {
  const m = String(ref).match(/\d+/);
  return m ? Number(m[0]) : null;
}

/**
 * Recover a PR number from its `html_url` (`.../pull/4`). The pipeline persists only `prUrl` as a
 * string (`create-pr-step` discards `openPR`'s `number`), so QA-cycle/finalise comments arrive as
 * `{ url }` with no `number`; without this fallback `postPRComment` would no-op. Same trailing-`/pull/N`
 * pattern already used to fetch PR state in `qa-loop-body-step.ts`. `null` → not parseable.
 */
function prNumberFromUrl(url: string | undefined): number | null {
  const m = String(url ?? '').match(/\/pull\/(\d+)(?:[/?#].*)?$/);
  return m ? Number(m[1]) : null;
}

interface BoardField {
  projectId: string;
  itemId: string;
  fieldId: string;
  options: ProjectV2Option[];
  current?: string;
}

/**
 * Build the GitHub `TrackerAdapter`. `client` is the injected structural seam; `ctx` carries the
 * repo coordinates + optional board number + logger. Holds the marker-keyed comment upsert, the
 * Projects v2 board read/set, and the adapter-owned verify-then-retry loop (R3-4) — callers invoke
 * each method exactly once (ADR 0001).
 */
export function makeGithubAdapter(client: GitHubClient, ctx: GithubAdapterCtx): TrackerAdapter {
  const owner = ctx.repoOwner;
  const repo = ctx.repoName;
  const log: TrackerLogger = ctx.logger ?? {};

  /**
   * Resolve the issue number for a tracker op, classifying a non-resolution so logs stay calm. An
   * ABSENT ref (empty / whitespace) is the EXPECTED "this work item has no linked tracker issue" case
   * — a routine skip, logged at `debug`. A NON-EMPTY ref that yields no number is a genuine anomaly
   * (malformed input) and keeps the `warn`. Returns null in both cases so callers no-op. [tracker UX]
   */
  function resolveIssueNumber(issueRef: string, op: string): number | null {
    const n = issueNumber(issueRef);
    if (n !== null) return n;
    if (String(issueRef ?? '').trim() === '') {
      log.debug?.(`[tracker:github] ${op}: no linked tracker issue — skipping`);
    } else {
      log.warn?.(`[tracker:github] ${op}: unparseable issueRef '${issueRef}' — no-op`);
    }
    return null;
  }

  /** Marker-keyed comment upsert: edit-in-place when a comment with `marker` exists, else create. */
  async function upsertComment(
    issue_number: number,
    { marker, body }: MarkerComment,
  ): Promise<void> {
    const withMarker = body.includes(marker) ? body : `${marker}\n${body}`;
    const { data } = await client.rest.issues.listComments({ owner, repo, issue_number });
    const existing = data.find((c) => c.body?.includes(marker));
    if (existing) {
      await client.rest.issues.updateComment({
        owner,
        repo,
        comment_id: existing.id,
        body: withMarker,
      });
    } else {
      await client.rest.issues.createComment({ owner, repo, issue_number, body: withMarker });
    }
  }

  /** Read the issue's board item for `fieldName`: the field's options + the item's current value. */
  async function readBoard(issue_number: number, fieldName: string): Promise<BoardField | null> {
    const data = await withRetry(() =>
      client.graphql<ProjectItemsQuery>(BOARD_QUERY, {
        owner,
        repo,
        num: issue_number,
        field: fieldName,
      }),
    );
    const nodes = data.repository?.issue?.projectItems.nodes ?? [];
    const node = ctx.projectBoardNumber
      ? nodes.find((n) => n.project.number === ctx.projectBoardNumber)
      : nodes[0];
    if (!node) return null; // issue not on a board
    const field = node.project.fields.nodes.find(
      (f): f is ProjectV2SingleSelectField =>
        'name' in f &&
        typeof f.name === 'string' &&
        f.name.toLowerCase() === fieldName.toLowerCase(),
    );
    if (!field) return null; // field absent on this board
    return {
      projectId: node.project.id,
      itemId: node.id,
      fieldId: field.id,
      options: field.options,
      current: node.fieldValueByName?.name,
    };
  }

  async function setField(board: BoardField, optionId: string): Promise<void> {
    await withRetry(() =>
      client.graphql(SET_FIELD_MUTATION, {
        p: board.projectId,
        i: board.itemId,
        f: board.fieldId,
        o: optionId,
      }),
    );
  }

  async function verifyField(
    issue_number: number,
    fieldName: string,
    expected: string,
  ): Promise<boolean> {
    const b = await readBoard(issue_number, fieldName);
    return !!b?.current && b.current.toLowerCase() === expected.toLowerCase();
  }

  /** Upsert the marker-keyed operator warning (resume edits in place, never stacks — AC4 / R3-7). */
  async function warnNoBoard(issue_number: number, purpose: string): Promise<void> {
    await withRetry(() =>
      upsertComment(issue_number, {
        marker: BOARD_WARNING_MARKER,
        body: `⚠️ Tracker could not update the project board for this issue (${purpose}). Check the board / field manually.`,
      }),
    );
  }

  /**
   * Set a single-select board field to the option chosen by `pick`. Set-same-option is a no-op (AC4);
   * after a consequential set, re-read and retry once (R3-4); an absent board / option / persistent
   * failure upserts the marker-keyed warning rather than throwing (R3-7).
   */
  async function applyField(
    issue_number: number,
    fieldName: string,
    pick: (options: ProjectV2Option[]) => ProjectV2Option | undefined,
    purpose: string,
  ): Promise<void> {
    const board = await readBoard(issue_number, fieldName);
    if (!board) return warnNoBoard(issue_number, purpose);
    const match = pick(board.options);
    if (!match) return warnNoBoard(issue_number, purpose);
    if (board.current && board.current.toLowerCase() === match.name.toLowerCase()) return; // AC4 no-op
    await setField(board, match.id);
    if (await verifyField(issue_number, fieldName, match.name)) return; // landed
    await setField(board, match.id); // retry once — R3-4
    if (await verifyField(issue_number, fieldName, match.name)) return;
    await warnNoBoard(issue_number, purpose); // still not landed → warn (non-blocking)
  }

  /** Case-insensitive exact match against an ordered candidate list (R3-7 "Done" match). */
  const pickStatus =
    (candidates: readonly string[]) =>
    (options: ProjectV2Option[]): ProjectV2Option | undefined =>
      candidates
        .map((c) => options.find((o) => o.name.toLowerCase() === c.toLowerCase()))
        .find((o): o is ProjectV2Option => Boolean(o));

  /** Map a priority word/code to a board option (exact word, or `Pn` code / `Pn …` prefix). */
  const pickPriority =
    (priority: string) =>
    (options: ProjectV2Option[]): ProjectV2Option | undefined => {
      const word = priority.toLowerCase();
      const code =
        PRIORITY_CODE[word] ?? (/^p[0-3]$/i.test(priority) ? priority.toUpperCase() : undefined);
      return options.find((o) => {
        const name = o.name.toLowerCase();
        if (name === word) return true;
        if (code && (name === code.toLowerCase() || name.startsWith(code.toLowerCase())))
          return true;
        return false;
      });
    };

  return {
    provider: 'github' as TrackerProvider,

    async signalStart({ issueRef }) {
      const n = resolveIssueNumber(issueRef, 'signalStart');
      if (n === null) return;
      await nonBlocking(
        async () => {
          await applyField(
            n,
            STATUS_FIELD,
            pickStatus(['In Progress', 'In progress']),
            'signal-start',
          );
          await withRetry(() =>
            upsertComment(n, { marker: WORK_STARTED_MARKER, body: '🚀 Work started.' }),
          );
        },
        log,
        'github:signalStart',
        undefined,
      );
    },

    async transitionStatus({ issueRef, candidates }) {
      const n = resolveIssueNumber(issueRef, 'transitionStatus');
      if (n === null) return;
      await nonBlocking(
        () => applyField(n, STATUS_FIELD, pickStatus(candidates), 'transition'),
        log,
        'github:transitionStatus',
        undefined,
      );
    },

    async moveBoard({ issueRef, column }) {
      const n = resolveIssueNumber(issueRef, 'moveBoard');
      if (n === null) return;
      await nonBlocking(
        () => applyField(n, STATUS_FIELD, pickStatus([column]), 'board-move'),
        log,
        'github:moveBoard',
        undefined,
      );
    },

    async setPriority({ issueRef, priority }) {
      const n = resolveIssueNumber(issueRef, 'setPriority');
      if (n === null) return;
      await nonBlocking(
        () => applyField(n, PRIORITY_FIELD, pickPriority(priority), 'set-priority'),
        log,
        'github:setPriority',
        undefined,
      );
    },

    async openPR({ head, base, title, body }) {
      return nonBlocking<PullRequestRef>(
        () =>
          withRetry(async () => {
            const open = await client.rest.pulls.list({
              owner,
              repo,
              head: `${owner}:${head}`,
              base,
              state: 'open',
            });
            const existing = open.data[0];
            if (existing) return { url: existing.html_url, number: existing.number };
            const created = await client.rest.pulls.create({
              owner,
              repo,
              head,
              base,
              title,
              body,
            });
            return { url: created.data.html_url, number: created.data.number };
          }),
        log,
        'github:openPR',
        { url: '' } as PullRequestRef,
      );
    },

    async postPRComment({ pr, marker, body }) {
      const n = pr.number ?? prNumberFromUrl(pr.url);
      if (n === null) {
        log.warn?.('[tracker:github] postPRComment: PR ref has no number — no-op');
        return;
      }
      await nonBlocking(
        () => withRetry(() => upsertComment(n, { marker, body })),
        log,
        'github:postPRComment',
        undefined,
      );
    },

    async postIssueComment({ issueRef, marker, body }) {
      const n = resolveIssueNumber(issueRef, 'postIssueComment');
      if (n === null) return;
      await nonBlocking(
        () => withRetry(() => upsertComment(n, { marker, body })),
        log,
        'github:postIssueComment',
        undefined,
      );
    },

    async closeIssue({ issueRef }) {
      const n = resolveIssueNumber(issueRef, 'closeIssue');
      if (n === null) return;
      await nonBlocking(
        () =>
          withRetry(async () => {
            const { data } = await client.rest.issues.get({ owner, repo, issue_number: n });
            if (data.state === 'closed') return; // ADR 0001 no-op
            await client.rest.issues.update({ owner, repo, issue_number: n, state: 'closed' });
          }),
        log,
        'github:closeIssue',
        undefined,
      );
    },
  };
}
