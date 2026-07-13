---
id: story.8.2.plan
title: "Implementation Plan: GitHub implementation (octokit REST + GraphQL Projects)"
type: plan
story-ref: story.8.2.github-tracker-adapter.md
---

# Implementation Plan: GitHub implementation (octokit REST + GraphQL Projects)

> Requirements and acceptance criteria: [story.8.2.github-tracker-adapter.md](story.8.2.github-tracker-adapter.md)

## Overview

Implement the `'github'` `TrackerAdapter` behind Story 8.1's interface. Split into a **spec'd, octokit-runtime-free core** (`github-adapter.ts` — takes an injected `GitHubClient`, holds the marker-upsert / board-move / verify-retry logic) and a **thin factory** (`github-factory.ts` — the only module that imports `octokit` and constructs `new Octokit(...)`). Add a small `with-retry.ts` (`withRetry` + `nonBlocking`) for the bounded-retry / log-and-continue guarantees (FR16 / NFR2). Tests inject a fake `GitHubClient` — zero network. Nothing is wired into `resolveTracker()`'s defaults or `src/mastra/index.ts` (that is 8.5).

## Task-by-Task Implementation Guide

### Task 1: `with-retry.ts` — bounded retry + non-blocking guard

**Files to create:**
- `src/mastra/tools/develop-story/tracker/with-retry.ts` — relative-import-free (logger injected).

**Exact changes:**
```ts
export interface TrackerLogger { debug?(m: string): void; warn?(m: string): void; error?(m: string): void; }

/** Retry an async fn up to `attempts` times (default 2). On final failure, REJECTS — the caller's
 *  nonBlocking guard catches it. Small linear backoff; no unbounded loop (NFR2). */
export async function withRetry<T>(fn: () => Promise<T>, opts: { attempts?: number; backoffMs?: number } = {}): Promise<T> {
  const attempts = opts.attempts ?? 2;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); }
    catch (e) { lastErr = e; if (i < attempts - 1) await delay((opts.backoffMs ?? 50) * (i + 1)); }
  }
  throw lastErr;
}

/** Run fn; on ANY throw, log via the injected logger and return `fallback`. The single
 *  "log-and-continue" seam (FR16) — every adapter method body is wrapped in this. NEVER logs the token. */
export async function nonBlocking<T>(fn: () => Promise<T>, log: TrackerLogger, ctx: string, fallback: T): Promise<T> {
  try { return await fn(); }
  catch (e) { log.warn?.(`[tracker:github] ${ctx} failed (non-blocking): ${errMsg(e)}`); return fallback; }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
```

> `TrackerLogger` here may duplicate the one 8.1 declared in `resolve-tracker.ts`. Prefer **importing the 8.1 type** if it is exported (`import type { TrackerLogger } from './resolve-tracker'`); only re-declare if 8.1 kept it un-exported. Keep one canonical shape.

**Spec (`with-retry.spec.ts`):** `withRetry` succeeds on a late attempt; rejects after the bound (assert call count == attempts); `nonBlocking` returns the fallback and calls `log.warn` once on a thrown fn.

### Task 2: `GitHubClient` seam + GraphQL response types

**Files to create:**
- `src/mastra/tools/develop-story/tracker/github-adapter.ts` (start here; methods filled in Tasks 3–5).

**Exact changes — the injected structural client (depend on this, NOT concrete `Octokit`):**
```ts
import type { TrackerAdapter, TrackerProvider, PullRequestRef, MarkerComment } from './tracker-adapter';
import type { TrackerLogger } from './resolve-tracker';
import { withRetry, nonBlocking } from './with-retry';

export interface GitHubClient {
  rest: {
    issues: {
      listComments(p: { owner: string; repo: string; issue_number: number }): Promise<{ data: Array<{ id: number; body?: string }> }>;
      createComment(p: { owner: string; repo: string; issue_number: number; body: string }): Promise<{ data: { id: number; html_url: string } }>;
      updateComment(p: { owner: string; repo: string; comment_id: number; body: string }): Promise<unknown>;
      update(p: { owner: string; repo: string; issue_number: number; state?: 'open' | 'closed' }): Promise<unknown>;
      get(p: { owner: string; repo: string; issue_number: number }): Promise<{ data: { state: 'open' | 'closed' } }>;
    };
    pulls: {
      create(p: { owner: string; repo: string; head: string; base: string; title: string; body: string }): Promise<{ data: { html_url: string; number: number } }>;
      list(p: { owner: string; repo: string; head?: string; base?: string; state?: 'open' | 'closed' | 'all' }): Promise<{ data: Array<{ html_url: string; number: number }> }>;
    };
  };
  graphql<T = unknown>(query: string, vars?: Record<string, unknown>): Promise<T>;
}
```

> Keep the interface **minimal** — only the methods actually called. octokit's real types are wider; the structural subset is what keeps the spec free of the `octokit` runtime and keeps `tsc` honest about the call sites. The fake in the spec implements exactly this shape.

**GraphQL response interfaces (local, cast the parsed result — coding-standards#tools):**
```ts
interface ProjectV2Option { id: string; name: string; }
interface ProjectV2SingleSelectField { id: string; name: string; options: ProjectV2Option[]; }
interface ProjectItemNode { id: string; project: { id: string; number: number; title: string; fields: { nodes: Array<ProjectV2SingleSelectField | Record<string, never>> } }; fieldValues?: unknown; }
interface ProjectItemsQuery { repository: { issue: { projectItems: { nodes: ProjectItemNode[] } } | null } | null; }
```

### Task 3: REST methods — comments (upsert), openPR, closeIssue

**`makeGithubAdapter` skeleton + comment upsert:**
```ts
export interface GithubAdapterCtx {
  token: string;
  repoOwner: string;
  repoName: string;
  projectBoardNumber?: number;   // read from clone's project.yml by the factory/wiring
  logger?: TrackerLogger;
}

export function makeGithubAdapter(client: GitHubClient, ctx: GithubAdapterCtx): TrackerAdapter {
  const owner = ctx.repoOwner, repo = ctx.repoName;
  const log: TrackerLogger = ctx.logger ?? {};

  async function upsertComment(issue_number: number, { marker, body }: MarkerComment): Promise<void> {
    const withMarker = body.includes(marker) ? body : `${marker}\n${body}`;
    const { data } = await client.rest.issues.listComments({ owner, repo, issue_number });
    const existing = data.find((c) => c.body?.includes(marker));
    if (existing) await client.rest.issues.updateComment({ owner, repo, comment_id: existing.id, body: withMarker });
    else await client.rest.issues.createComment({ owner, repo, issue_number, body: withMarker });
  }

  return {
    provider: 'github' as TrackerProvider,
    // ... methods below
  };
}
```

- **`postPRComment` / `postIssueComment`** → `nonBlocking(() => withRetry(() => upsertComment(n, input)), log, 'postComment', undefined)`. PR comments and issue comments are the **same** issues endpoint on GitHub (a PR is an issue) — `pr.number` is the issue number.
- **`openPR`** (idempotent):
  ```ts
  async openPR({ head, base, title, body }) {
    return nonBlocking(() => withRetry(async () => {
      const open = await client.rest.pulls.list({ owner, repo, head: `${owner}:${head}`, base, state: 'open' });
      if (open.data[0]) return { url: open.data[0].html_url, number: open.data[0].number };
      const created = await client.rest.pulls.create({ owner, repo, head, base, title, body });
      return { url: created.data.html_url, number: created.data.number };
    }), log, 'openPR', { url: '' } as PullRequestRef);
  }
  ```
- **`closeIssue`** (no-op when already closed):
  ```ts
  async closeIssue({ issueRef }) {
    const n = issueNumber(issueRef);
    await nonBlocking(() => withRetry(async () => {
      const { data } = await client.rest.issues.get({ owner, repo, issue_number: n });
      if (data.state === 'closed') return;                       // ADR 0001 no-op
      await client.rest.issues.update({ owner, repo, issue_number: n, state: 'closed' });
    }), log, 'closeIssue', undefined);
  }
  ```

> `issueNumber(issueRef)` — small helper parsing the numeric id from the issue ref (the ref shape is the Story 8.1 `issueRef` string; for GitHub it resolves to the numeric issue number). Keep it local + defensive (non-numeric → warn + no-op).

### Task 4: Projects v2 board move via GraphQL (the hard part)

**Resolve board field + current option, then set-only-when-different + verify-then-retry:**
```ts
const STATUS_FIELD = 'Status';

async function readBoard(issueNumber: number): Promise<{ projectId: string; itemId: string; fieldId: string; options: ProjectV2Option[]; current?: string } | null> {
  const q = `query($owner:String!,$repo:String!,$num:Int!){ repository(owner:$owner,name:$repo){ issue(number:$num){ projectItems(first:10){ nodes{ id project{ id number title fields(first:50){ nodes{ ... on ProjectV2SingleSelectField { id name options{ id name } } } } } } } } } } }`;
  const data = await client.graphql<ProjectItemsQuery>(q, { owner, repo, num: issueNumber });
  const nodes = data.repository?.issue?.projectItems.nodes ?? [];
  const node = ctx.projectBoardNumber ? nodes.find((n) => n.project.number === ctx.projectBoardNumber) : nodes[0];
  if (!node) return null;                                         // not on board → caller warns
  const field = node.project.fields.nodes.find((f): f is ProjectV2SingleSelectField => 'name' in f && f.name === STATUS_FIELD);
  if (!field) return null;
  return { projectId: node.project.id, itemId: node.id, fieldId: field.id, options: field.options /*, current: read via a 2nd field-value query */ };
}

async function setStatus(board, optionId: string): Promise<void> {
  const m = `mutation($p:ID!,$i:ID!,$f:ID!,$o:String!){ updateProjectV2ItemFieldValue(input:{projectId:$p,itemId:$i,fieldId:$f,value:{singleSelectOptionId:$o}}){ projectV2Item{ id } } }`;
  await client.graphql(m, { p: board.projectId, i: board.itemId, f: board.fieldId, o: optionId });
}
```

**`moveBoard` / `transitionStatus` with case-insensitive match + verify-retry (R3-4):**
```ts
async function applyColumn(issueNumber: number, candidates: readonly string[], purpose: string): Promise<void> {
  const board = await readBoard(issueNumber);
  if (!board) return warnNoBoard(issueNumber, purpose);                          // R3-7
  const match = candidates
    .map((c) => board.options.find((o) => o.name.toLowerCase() === c.toLowerCase()))
    .find(Boolean);
  if (!match) return warnNoBoard(issueNumber, purpose);                          // option absent → warn
  if (board.current && board.current.toLowerCase() === match.name.toLowerCase()) return; // set-same-option no-op (AC4)

  await setStatus(board, match.id);
  if (await verifyStatus(issueNumber, match.name)) return;                       // landed
  await setStatus(board, match.id);                                              // retry ONCE (R3-4)
  if (await verifyStatus(issueNumber, match.name)) return;
  await warnNoBoard(issueNumber, purpose);                                       // still failed → warn
}

async function verifyStatus(issueNumber: number, expected: string): Promise<boolean> {
  const board = await readBoard(issueNumber);
  return !!board && board.current?.toLowerCase() === expected.toLowerCase();
}
```
- `transitionStatus({ issueRef, candidates })` → `nonBlocking(() => applyColumn(n, candidates, 'transition'), ...)`.
- `moveBoard({ issueRef, column })` → `applyColumn(n, [column], 'board-move')`.
- **Reading `board.current`:** the option-list query above gets field metadata; the *current* value needs the item's `fieldValueByName(name:"Status")` (or `fieldValues`) — fold that into `readBoard` so the no-op check (AC4) and `verifyStatus` work. Port the exact projection from `set-github-project-priority.sh` and extend it with the current-value selection.

> **Wrap each `client.graphql` in `withRetry`** (already inside `nonBlocking`). The verify-then-retry here is the **adapter-owned** R3-4 loop — the caller (8.5) does NOT add its own retry (ADR 0001: verify/retry never split across caller and adapter).

### Task 5: signalStart, setPriority, marker-keyed warning

```ts
async function warnNoBoard(issueNumber: number, purpose: string): Promise<void> {
  await upsertComment(issueNumber, {
    marker: '<!-- tracker:board-warning -->',
    body: `⚠️ Tracker could not move the project board for this issue (${purpose}). Check the board / Status field manually.`,
  });                                                              // marker-keyed → resume edits, never stacks (AC4)
}
```
- **`signalStart({ issueRef })`** → move the board Status to the in-progress column (`applyColumn(n, ['In Progress', 'In progress'], 'signal-start')`) and/or `upsertComment(n, { marker: '<!-- tracker:work-started -->', body: '🚀 Work started.' })`. Idempotent via both the set-same-option no-op and the marker upsert.
- **`setPriority({ issueRef, priority })`** → reuse the board machinery on the **`Priority`** single-select (not `Status`): read the `Priority` field options, map `priority` → `P0/P1/P2/P3` (the mapping in `set-github-project-priority.sh`: critical→P0, high→P1, medium→P2, low→P3), set-same-option no-op. The GitHub side DOES set priority (contrast 8.3 Jira / R3-3).
- **The warning is non-blocking too** — it is itself an `upsertComment` already inside `nonBlocking` at the method boundary, so a failed warning still does not throw.

### Task 6: `github-factory.ts` — the only octokit-runtime importer

```ts
import { Octokit } from 'octokit';
import type { TrackerAdapterFactory } from './tracker-adapter';
import { makeGithubAdapter, type GitHubClient } from './github-adapter';

export const githubTrackerFactory: TrackerAdapterFactory = (ctx) => {
  const octokit = new Octokit({ auth: ctx.token! });              // token non-null: 8.1 guards null → noTrackerAdapter
  // octokit's runtime shape is a structural superset of GitHubClient — cast through the shared subset.
  const client = octokit as unknown as GitHubClient;
  return makeGithubAdapter(client, {
    token: ctx.token!,
    repoOwner: ctx.repoOwner!,
    repoName: ctx.repoName!,
    projectBoardNumber: /* read from clone project.yml — see note */ undefined,
    logger: ctx.logger,
  });
};
```
- **`project.yml` read:** the board number lives in the clone's `project.yml` (`github.project_board_number`). Either (a) the factory reads + parses it from `workingDir` (needs `TrackerContext` to carry `workingDir` — additive widen), or (b) the 8.5 wiring reads it and passes `projectBoardNumber` into the context. **Prefer (b)** — keep the factory IO-light and let the wiring (8.5) own the filesystem read; document the dependency in the story so 8.5 supplies it. For 8.2, default to `nodes[0]` when `projectBoardNumber` is absent (single-board repos, the common case) and leave the explicit-board path ready.
- This module is **not** spec'd (like `branch-tool.ts`); `tsc --noEmit` is its only gate. Do **not** add it to `resolveTracker()` defaults or `src/mastra/index.ts` (8.5's job).

### Task 7: Specs + verification

**`github-adapter.spec.ts` — fake `GitHubClient`:**
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGithubAdapter, type GitHubClient } from './github-adapter.ts';

function fakeClient(overrides: Partial<...> = {}) {
  const calls: string[] = [];
  const client: GitHubClient = {
    rest: {
      issues: {
        listComments: async () => { calls.push('listComments'); return { data: [] }; },
        createComment: async () => { calls.push('createComment'); return { data: { id: 1, html_url: 'u' } }; },
        updateComment: async () => { calls.push('updateComment'); return {}; },
        update:        async () => { calls.push('update'); return {}; },
        get:           async () => { calls.push('get'); return { data: { state: 'open' } }; },
      },
      pulls: {
        create: async () => { calls.push('pulls.create'); return { data: { html_url: 'pr', number: 7 } }; },
        list:   async () => { calls.push('pulls.list'); return { data: [] }; },
      },
    },
    graphql: async () => { calls.push('graphql'); return {} as any; },
    ...overrides,
  };
  return { client, calls };
}
```

Test groups (one per IV / key AC):
1. **Marker upsert (IV3):** first `postPRComment` → `createComment`; with `listComments` returning a marked comment, second call → `updateComment`, **never** a 2nd create.
2. **openPR idempotency:** `pulls.list` returning an open PR → no `pulls.create`, returns that ref.
3. **closeIssue no-op (IV3):** `issues.get` → `{ state: 'closed' }` ⇒ no `issues.update`.
4. **Board case-insensitive + set-same-option no-op (IV3, AC2/AC4):** graphql fixture with `options:[{name:'Done'}]`, current already `Done`, `moveBoard({column:'done'})` ⇒ no `updateProjectV2ItemFieldValue`.
5. **Verify-then-retry (AC3):** first verify returns stale, second set + verify lands ⇒ exactly two set mutations, no warning.
6. **No-board warning (IV2):** graphql fixture with empty `projectItems.nodes` ⇒ a `board-warning` `createComment`; non-throwing.
7. **Forced rejection log-and-return (IV1):** a client whose method rejects ⇒ each adapter method resolves (no throw) and logs via the injected logger.

**Verification:**
```bash
npm test                              # github-adapter + with-retry suites green + all existing
./node_modules/.bin/tsc --noEmit      # exit 0
git status src/mastra/index.ts        # no change (IV4)
git diff --stat package.json          # only the octokit dependency line
```

## Key Patterns and References

- **Injected-collaborator seam (mirror exactly):** `branch.ts` injects `GitRunner`, `branch.spec.ts` passes a fake — `github-adapter.ts` injects `GitHubClient`, `github-adapter.spec.ts` passes a fake [`src/mastra/tools/develop-story/branch.ts:18-24`, `branch.spec.ts`].
- **Type-only cross-module import (type-strips):** `commit.ts:3-5` does `import type { GitCredential } from './auth/git-auth'` — do the same for the 8.1 interface [`src/mastra/tools/develop-story/commit.ts:3-5`].
- **Thin wrapper that owns the heavy runtime import:** `branch-tool.ts` imports `./branch` and is not spec'd — `github-factory.ts` imports `octokit` and is not spec'd [`src/mastra/tools/develop-story/branch-tool.ts`].
- **Projects v2 GraphQL (port verbatim, extend for `Status` + current value):** `set-github-project-priority.sh` — `projectItems → ProjectV2SingleSelectField → updateProjectV2ItemFieldValue` [`.claude/skills/create-story/references/set-github-project-priority.sh`].
- **Idempotency contract source:** `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` invariant 4.
- **octokit unified client:** `new Octokit({ auth })` → `octokit.rest.*` (REST) + `octokit.graphql<T>(q, vars)` (Projects v2) [octokit.js README].

## Testing Approach

- Pure unit tests only (`node:test`); no network, no real `octokit`, no token. `GitHubClient` is an injected fake recording calls + returning programmed fixtures.
- Cover every IV (IV1 log-and-return, IV2 no-board warning, IV3 re-entry edits/no-ops, IV4 tsc + index untouched) plus AC3 verify-then-retry and AC4 set-same-option no-op.
- Gate: `npm test` green + `tsc --noEmit` exit 0 + `src/mastra/index.ts` untouched + `package.json` diff is only `octokit`.
