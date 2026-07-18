---
id: story.8.4.plan
title: "Implementation Plan: Bitbucket implementation (REST v2 PRs)"
type: plan
story-ref: story.8.4.bitbucket-tracker-adapter.md
---

# Implementation Plan: Bitbucket implementation (REST v2 PRs)

> Requirements and acceptance criteria: [story.8.4.bitbucket-tracker-adapter.md](story.8.4.bitbucket-tracker-adapter.md)

## Overview

Implement the `'bitbucket'` `TrackerAdapter` behind Story 8.1's interface. Split into a **spec'd, HTTP-runtime-free core** (`bitbucket-adapter.ts` — takes an injected `BitbucketClient`, holds `openPR` create-or-return, the marker-keyed PR-comment upsert, and six degraded no-ops) and a **thin factory** (`bitbucket-factory.ts` — the only module that performs real `fetch`, building requests from `workspace`/`repo_slug` + a Bearer token). Reuse the `with-retry.ts` (`withRetry` + `nonBlocking`) introduced by 8.2/8.3 — create it here only if neither has merged. Bitbucket is the **simplest** provider: only `openPR` + `postPRComment` are in scope (epic 8.4), comments are plain **markdown** (`content.raw`, no ADF), and there is **no new dependency** (Node ≥22.13 global `fetch`). Tests inject a fake `BitbucketClient` — zero network. Nothing is wired into `resolveTracker()`'s defaults or `src/mastra/index.ts` (that is 8.5).

## Task-by-Task Implementation Guide

### Task 1: `with-retry.ts` — bounded retry + non-blocking guard (shared with 8.2/8.3)

**Files (create only if neither 8.2 nor 8.3 has merged):**
- `src/mastra/tools/develop-story/tracker/with-retry.ts` — relative-import-free (logger injected).

This is **the same module 8.2/8.3 introduce** — see `story.8.2.plan.github-tracker-adapter.md` §Task 1 for the canonical contract. Reproduced here for the parallel-build case:

```ts
export interface TrackerLogger { debug?(m: string): void; warn?(m: string): void; error?(m: string): void; }

export async function withRetry<T>(fn: () => Promise<T>, opts: { attempts?: number; backoffMs?: number } = {}): Promise<T> {
  const attempts = opts.attempts ?? 2;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); }
    catch (e) { lastErr = e; if (i < attempts - 1) await delay((opts.backoffMs ?? 50) * (i + 1)); }
  }
  throw lastErr;
}

export async function nonBlocking<T>(fn: () => Promise<T>, log: TrackerLogger, ctx: string, fallback: T): Promise<T> {
  try { return await fn(); }
  catch (e) { log.warn?.(`[tracker:bitbucket] ${ctx} failed (non-blocking): ${errMsg(e)}`); return fallback; }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
```

> **Coordination:** if 8.2/8.3 already merged, **import** the existing `with-retry.ts` unchanged — do not fork it. The `[tracker:bitbucket]` prefix is passed via the `ctx` arg, not hard-coded, so the shared module needs no per-provider edit. Prefer the 8.1 `TrackerLogger` type if 8.1 exported one; keep one canonical shape.

### Task 2: `BitbucketClient` structural seam + local response shapes

**Files to create:**
- `src/mastra/tools/develop-story/tracker/bitbucket-adapter.ts` (start here; methods filled in Tasks 3–5).

**Exact changes — minimal injected client + cast-target shapes:**
```ts
import type { TrackerAdapter, PullRequestRef, TrackerContext } from './tracker-adapter';
import { withRetry, nonBlocking, type TrackerLogger } from './with-retry';

// Local REST v2 response shapes — cast the parsed JSON (coding-standards#tools):
interface BitbucketPr { id: number; links: { html: { href: string } }; source?: { branch: { name: string } }; destination?: { branch: { name: string } } }
interface BitbucketComment { id: number; content: { raw: string } }

export interface BitbucketClient {
  listOpenPullRequests(input: { head: string; base: string }): Promise<{ values: BitbucketPr[] }>;
  createPullRequest(input: { title: string; body: string; head: string; base: string }): Promise<BitbucketPr>;
  listPRComments(prId: number): Promise<{ values: BitbucketComment[] }>;
  createPRComment(prId: number, raw: string): Promise<{ id: number }>;
  updatePRComment(prId: number, commentId: number, raw: string): Promise<unknown>;
}
```

> The adapter depends on `BitbucketClient` (injected), not on `fetch`. The spec passes a fake; only `bitbucket-factory.ts` (Task 6) performs real `fetch`. This is the same seam pattern as `branch.ts`'s `GitRunner` and 8.2's `GitHubClient` / 8.3's `JiraClient`.

### Task 3: `openPR` — create-or-return (idempotent)

**In `bitbucket-adapter.ts`, inside `makeBitbucketAdapter(client, ctx)`:**

```ts
async openPR(input) {
  return nonBlocking(async () => {
    const open = await withRetry(() => client.listOpenPullRequests({ head: input.head, base: input.base }));
    const existing = open.values.find(
      (pr) => pr.source?.branch.name === input.head && pr.destination?.branch.name === input.base,
    );
    if (existing) return { url: existing.links.html.href, number: existing.id };   // ADR 0001 — no duplicate create
    const created = await withRetry(() => client.createPullRequest(input));
    return { url: created.links.html.href, number: created.id };
  }, ctx.logger ?? noopLog, 'openPR', { url: '' });   // FR16 fallback
}
```

- The `find` guards idempotency (IV2). If the client's `listOpenPullRequests` already filters server-side (`q=source.branch.name="…"`), the `find` is a cheap belt-and-braces re-check — keep it.
- Fallback `{ url: '' }` is the non-blocking sentinel (a failed PR-open must not halt the pipeline — FR16).

### Task 4: `postPRComment` — marker-keyed markdown upsert

```ts
async postPRComment(input) {     // input: { pr: PullRequestRef; marker: string; body: string }
  return nonBlocking(async () => {
    const prId = input.pr.number;
    if (prId == null) return;                       // no PR to comment on — degrade
    const raw = `${input.body}\n\n${input.marker}`; // marker appended; matched on content.raw
    const list = await withRetry(() => client.listPRComments(prId));
    const found = list.values.find((c) => c.content.raw.includes(input.marker));
    if (found) await withRetry(() => client.updatePRComment(prId, found.id, raw));   // edit-in-place
    else await withRetry(() => client.createPRComment(prId, raw));                   // create once
  }, ctx.logger ?? noopLog, 'postPRComment', undefined);
}
```

- **No ADF** — Bitbucket `content.raw` is markdown. The marker token is plain text appended to the body; the match is on the stored `content.raw`, so render-hiding is irrelevant (same decision as Jira/8.3, different from GitHub's HTML-comment marker).
- IV3: across two calls with the same marker, the fake must record exactly **one** `createPRComment` and one `updatePRComment`.

### Task 5: Degraded no-ops (the six out-of-scope methods)

```ts
// Bitbucket/8.4 scope is openPR + postPRComment only (epic.8 §"Story 8.4").
const noop = (name: string) => async () => { (ctx.logger ?? noopLog).debug?.(`[tracker:bitbucket] ${name} not in 8.4 scope — no-op`); };

transitionStatus: noop('transitionStatus'),
moveBoard:        noop('moveBoard'),
closeIssue:       noop('closeIssue'),
setPriority:      noop('setPriority'),
signalStart:      noop('signalStart'),
postIssueComment: noop('postIssueComment'),
```

- Each must satisfy the `TrackerAdapter` return type (most are `Promise<void>`; `transitionStatus`/`moveBoard`/`closeIssue`/`setPriority`/`signalStart`/`postIssueComment` all return `Promise<void>` per 8.1). They perform **zero** client calls and never throw (AC4 / IV1).
- These are deliberate degradations, **not** TODOs — Bitbucket signals progress via PR comments only.

### Task 6: `bitbucket-factory.ts` — the only `fetch` module

**Files to create:**
- `src/mastra/tools/develop-story/tracker/bitbucket-factory.ts`

```ts
import type { TrackerAdapterFactory, TrackerContext } from './tracker-adapter';
import { makeBitbucketAdapter, type BitbucketClient } from './bitbucket-adapter';

const BASE = 'https://api.bitbucket.org/2.0';

export const bitbucketTrackerFactory: TrackerAdapterFactory = (ctx: TrackerContext) => {
  const ws = ctx.repoOwner!;   // workspace
  const slug = ctx.repoName!;  // repo_slug
  const headers = { Authorization: `Bearer ${ctx.token}`, 'Content-Type': 'application/json' };
  const repo = `${BASE}/repositories/${ws}/${slug}`;

  const json = async (res: Response) => { if (!res.ok) throw new Error(`Bitbucket ${res.status}`); return res.json(); };

  const client: BitbucketClient = {
    listOpenPullRequests: async () =>
      json(await fetch(`${repo}/pullrequests?state=OPEN`, { headers })),
    createPullRequest: async ({ title, body, head, base }) =>
      json(await fetch(`${repo}/pullrequests`, { method: 'POST', headers, body: JSON.stringify({
        title, description: body,
        source: { branch: { name: head } }, destination: { branch: { name: base } },
      }) })),
    listPRComments: async (id) =>
      json(await fetch(`${repo}/pullrequests/${id}/comments`, { headers })),
    createPRComment: async (id, raw) =>
      json(await fetch(`${repo}/pullrequests/${id}/comments`, { method: 'POST', headers, body: JSON.stringify({ content: { raw } }) })),
    updatePRComment: async (id, commentId, raw) =>
      json(await fetch(`${repo}/pullrequests/${id}/comments/${commentId}`, { method: 'PUT', headers, body: JSON.stringify({ content: { raw } }) })),
  };
  return makeBitbucketAdapter(client, ctx);
};
```

- This is the **only** module performing real `fetch`; it is **not** unit-tested (mirrors `github-factory.ts` / `jira-factory.ts`). It is **not** registered into `resolveTracker()`'s defaults or `src/mastra/index.ts` (that is 8.5).
- `ctx.repoOwner!` / `ctx.repoName!` are non-null at the factory (8.1 only reaches the factory with a usable context); if 8.1 typed them optional, narrow with a guard rather than `!` to keep `tsc` strict-clean.

### Task 7: Tests + verification

**Files to create:**
- `src/mastra/tools/develop-story/tracker/bitbucket-adapter.spec.ts`

**Fake client skeleton (records calls):**
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBitbucketAdapter, type BitbucketClient } from './bitbucket-adapter.ts';

function fakeClient(over: Partial<BitbucketClient> = {}) {
  const calls: string[] = [];
  const base: BitbucketClient = {
    listOpenPullRequests: async () => { calls.push('listOpenPullRequests'); return { values: [] }; },
    createPullRequest: async () => { calls.push('createPullRequest'); return { id: 7, links: { html: { href: 'https://bitbucket.org/ws/repo/pull-requests/7' } } }; },
    listPRComments: async () => { calls.push('listPRComments'); return { values: [] }; },
    createPRComment: async () => { calls.push('createPRComment'); return { id: 1 }; },
    updatePRComment: async () => { calls.push('updatePRComment'); return {}; },
  };
  return { client: { ...base, ...over }, calls };
}
```

**Coverage (one per IV / key AC):**
- `openPR` create on no-PR fixture → returns `{ url, number: 7 }`, `calls` includes `createPullRequest` (AC1).
- `openPR` idempotent: seed `listOpenPullRequests` with a matching open PR → returns existing ref, `calls` has **zero** `createPullRequest` (IV2).
- `postPRComment` create-then-update: first call (empty comment list) → `createPRComment`; second call (list now returns the marked comment) → `updatePRComment`; assert exactly one create across both (IV3).
- markdown body: assert the `raw` passed to create includes both the body and the marker token (AC3).
- degraded no-ops: call each of the six → `calls` is empty, no throw (AC4).
- forced rejection: inject a client whose `createPullRequest` / `createPRComment` reject → `openPR` resolves to `{ url: '' }`, `postPRComment` resolves without throwing (IV1).

**Verify:**
```bash
npm test                         # new bitbucket-adapter suite green
./node_modules/.bin/tsc --noEmit # exit 0
git status src/mastra/index.ts   # no change (IV4)
git diff --stat package.json     # no change — no dependency added
```

## Key Patterns and References

- **Structural injected-client seam:** `src/mastra/tools/develop-story/branch.ts:18-24` (`GitRunner`), `tracker/creds.ts:4-9` (injected `resolveSecret`). Sibling provider stories: 8.2 `GitHubClient`, 8.3 `JiraClient`.
- **Non-blocking vs blocking:** `auth/git-auth.ts:44-56` (throws — git is blocking) vs `tracker/creds.ts:11-25` (returns null — tracker is non-blocking). Bitbucket follows the non-blocking side.
- **Spec convention:** `tracker/creds.spec.ts` — `node:test` + `node:assert/strict`, import the unit with the `.ts` extension, inject a stub.
- **ADR 0001 invariant 4** (idempotency) and **invariant 2** (adapter never agent-callable): `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`.
- **Bitbucket Cloud REST v2:** `pullrequests` (create/list with `source`/`destination` branch shape) and `pullrequests/{id}/comments` (`content.raw` markdown). Bearer-token auth.

## Testing Approach

- **Framework:** Node native `node:test` + `node:assert/strict`; co-located `*.spec.ts`; `npm test`.
- **Zero IO:** inject a fake `BitbucketClient`; the spec'd core never calls real `fetch`. Only `bitbucket-factory.ts` does, and it is intentionally not unit-tested (same as 8.2/8.3 factories).
- **Test file:** `src/mastra/tools/develop-story/tracker/bitbucket-adapter.spec.ts`. Add `with-retry.spec.ts` only if this story creates `with-retry.ts` (neither 8.2 nor 8.3 merged yet).
