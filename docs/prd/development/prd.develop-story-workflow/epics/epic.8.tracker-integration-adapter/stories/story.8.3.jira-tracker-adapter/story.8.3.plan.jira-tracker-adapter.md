---
id: story.8.3.plan
title: "Implementation Plan: Jira implementation (REST + ADF + transitions)"
type: plan
story-ref: story.8.3.jira-tracker-adapter.md
---

# Implementation Plan: Jira implementation (REST + ADF + transitions)

> Requirements and acceptance criteria: [story.8.3.jira-tracker-adapter.md](story.8.3.jira-tracker-adapter.md)

## Overview

Implement the `'jira'` `TrackerAdapter` behind Story 8.1's interface. Split into a **spec'd, Jira-runtime-free core** (`jira-adapter.ts` — takes an injected `JiraClient`, holds `toADF`, marker-keyed comment upsert, and the **ordered-candidate / no-fallback transition protocol** ported from `jira-transition-protocol.md`) and a **thin factory** (`jira-factory.ts` — the only module that imports the real Jira client and constructs it from `jiraBaseUrl` + token). Reuse the `with-retry.ts` (`withRetry` + `nonBlocking`) introduced by 8.2 — create it here only if 8.2 has not yet merged. The two substantive behaviours that distinguish Jira from GitHub: **ADF-rendered comment bodies** (AC1) and **no-fallback transition matching** (AC2/AC3). Priority is a **deliberate no-op** (R3-3). Tests inject a fake `JiraClient` — zero network. Nothing is wired into `resolveTracker()`'s defaults or `src/mastra/index.ts` (that is 8.5).

## Task-by-Task Implementation Guide

### Task 1: `with-retry.ts` — bounded retry + non-blocking guard (shared with 8.2)

**Files (create only if 8.2 hasn't merged):**
- `src/mastra/tools/develop-story/tracker/with-retry.ts` — relative-import-free (logger injected).

This is **the same module 8.2 introduces** — see `story.8.2.plan.github-tracker-adapter.md` §Task 1 for the canonical contract. Reproduced here for the parallel-build case:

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
  catch (e) { log.warn?.(`[tracker:${ctx}] failed (non-blocking): ${errMsg(e)}`); return fallback; }  // parameterized: ctx is provider-qualified, e.g. 'jira:postComment'
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
```

> **Coordination (8.2 has merged — reuse + one small edit):** import the existing `with-retry.ts` — do not fork it. ⚠️ The **merged** `nonBlocking` does **not** match the idealized snippet above: it **hard-codes** the prefix `` `[tracker:github] ${ctx} failed …` `` (`with-retry.ts:47`), so `ctx` is the *method name*, not the provider. Parameterize it to `[tracker:${ctx}]`, pass provider-qualified ctx (`jira:<method>` from this adapter; update the github-adapter call sites to `github:<method>`), and extend `with-retry.spec.ts` to assert the parameterized prefix. This is a small, backward-compatible edit owned by 8.3. Import the canonical `TrackerLogger` **from `./tracker-adapter`** (8.1 exports it there; `with-retry.ts` imports it type-only and does not re-export it).

### Task 2: `toADF` — the ADF renderer (pure)

**Files to create:**
- `src/mastra/tools/develop-story/tracker/jira-adapter.ts` (start here; methods filled in Tasks 4–6).

**Exact changes — local ADF types + minimal renderer:**
```ts
interface AdfText { type: 'text'; text: string }
interface AdfParagraph { type: 'paragraph'; content: AdfText[] }
export interface AdfDoc { version: 1; type: 'doc'; content: AdfParagraph[] }

/** Minimal renderer: the comment text as one paragraph, plus a trailing marker paragraph when a
 *  marker token is supplied (the marker is how the upsert finds the existing comment on re-entry —
 *  HTML comments are NOT hidden in Jira ADF, so a plain token paragraph is used). */
export function toADF(text: string, marker?: string): AdfDoc {
  const content: AdfParagraph[] = [{ type: 'paragraph', content: [{ type: 'text', text }] }];
  if (marker) content.push({ type: 'paragraph', content: [{ type: 'text', text: marker }] });
  return { version: 1, type: 'doc', content };
}

/** Recover the plaintext + marker from a read-back ADF comment body (best-effort, defensive). */
function adfText(body: unknown): string {
  // walk { content: [{ content: [{ text }] }] }; tolerate unknown/foreign nodes
}
```

> Keep it paragraphs/text only — **no** full markdown→ADF parser (out of scope, AC1 only requires a well-formed ADF doc). `adfText` is the inverse used by the upsert's marker search (Task 4); make it tolerant of nodes it doesn't recognise (return the concatenated text of any `type:'text'` leaves).

**Spec:** `toADF('hi')` → `{ version:1, type:'doc', content:[{type:'paragraph',…'hi'}] }`; with a marker → a second paragraph carrying the token (IV4).

### Task 3: `JiraClient` seam + local response types

**Exact changes — the injected structural client (depend on this, NOT a concrete SDK):**
```ts
import type { TrackerAdapter, TrackerProvider, PullRequestRef, MarkerComment, TrackerLogger } from './tracker-adapter';  // canonical source (8.1)
import { withRetry, nonBlocking } from './with-retry';

interface JiraTransition { id: string; name: string; to: { name: string } }
interface JiraStatus { fields: { status: { name: string } } }
interface JiraComment { id: string; body: unknown }    // body is ADF on read

export interface JiraClient {
  getIssue(key: string): Promise<JiraStatus>;
  getComments(key: string): Promise<{ comments: JiraComment[] }>;
  addComment(key: string, body: AdfDoc): Promise<{ id: string }>;
  updateComment(key: string, commentId: string, body: AdfDoc): Promise<unknown>;
  getTransitions(key: string): Promise<{ transitions: JiraTransition[] }>;
  doTransition(key: string, transition: { id: string }): Promise<unknown>;
}
```

> Minimal surface only. The fake in the spec implements exactly this shape; the real `jira.js` client (or a `fetch` wrapper) is adapted to it in `jira-factory.ts`. This keeps the spec free of the Jira runtime and keeps `tsc` honest about call sites.

> **Additive interface widen (Option B) — `tracker-adapter.ts`:** add `issueRef?: string` to `PullRequestRef` (JSDoc: tracker issue key for PR-host-decoupled trackers, e.g. Jira; populated by 8.5; ignored by git-host trackers that key off `number`). Optional ⇒ backward-compatible for GitHub/Bitbucket. This is the field `postPRComment` reads (Task 4). Mirrors 8.2's additive `TrackerContext.projectBoardNumber?` widen — the established cross-story pattern, so it lands in 8.3's PR rather than a loose interface edit.

### Task 4: `makeJiraAdapter` skeleton + marker-keyed ADF comment upsert

```ts
export interface JiraAdapterCtx {
  token: string;
  jiraBaseUrl: string;
  logger?: TrackerLogger;
}

export function makeJiraAdapter(client: JiraClient, ctx: JiraAdapterCtx): TrackerAdapter {
  const log: TrackerLogger = ctx.logger ?? {};

  async function upsertComment(key: string, { marker, body }: MarkerComment): Promise<void> {
    const doc = toADF(body, marker);
    const { comments } = await client.getComments(key);
    const existing = comments.find((c) => adfText(c.body).includes(marker));
    if (existing) await client.updateComment(key, existing.id, doc);
    else await client.addComment(key, doc);
  }

  return {
    provider: 'jira' as TrackerProvider,
    // … methods below
  };
}
```

- **`postIssueComment`** → `nonBlocking(() => withRetry(() => upsertComment(issueKey(input.issueRef), input)), log, 'jira:postComment', undefined)`. `issueKey(issueRef)` is a small defensive helper — non-key input → warn + no-op.
- **`postPRComment`** → On Jira a PR comment maps to an **issue comment** (Jira has no separate PR-comment surface). Read the issue key from **`pr.issueRef`** (Option B — the additive `PullRequestRef` widen, see Task 3); when absent, **warn + no-op** (no URL-parsing heuristic). When present, funnel into the same `upsertComment`. ⚠️ Since `openPR` returns `{ url: '' }` on Jira, the **8.5 wiring populates `pr.issueRef`** from the run's issue context before calling `postPRComment`; git-host trackers (8.2/8.4) ignore the field. Use provider-qualified ctx (`'jira:postComment'`).

### Task 5: the transition protocol port (the heart of the story)

**Verbatim port of `jira-transition-protocol.md` — ordered-candidate, no-fallback, verify:**
```ts
const FINALISE = ['Done', 'Closed', 'Resolved'] as const;
const IN_PROGRESS = ['In Progress'] as const;

async function transition(key: string, candidates: readonly string[]): Promise<void> {
  // 1. read-before-write no-op (ADR 0001): already in a target status?
  const issue = await client.getIssue(key);
  const current = issue.fields.status.name;
  if (candidates.some((c) => c.toLowerCase() === current.toLowerCase())) return;          // no-op

  // 2. fetch available transitions
  const { transitions } = await client.getTransitions(key);

  // 3. first candidate (in order) matching to.name then name (case-insensitive) wins
  let matched: JiraTransition | undefined;
  for (const c of candidates) {
    matched = transitions.find((t) => t.to.name.toLowerCase() === c.toLowerCase())
           ?? transitions.find((t) => t.name.toLowerCase() === c.toLowerCase());
    if (matched) break;
  }

  // 4. NO MATCH → log + skip, NO fallback (FR14 / the bug this protocol prevents)
  if (!matched) {
    log.warn?.(`⚠️ No transition matching [${candidates.join(', ')}] for ${key}. ` +
               `Available: [${transitions.map((t) => t.to.name).join(', ')}]. Skipping.`);
    return;
  }

  // 5. transition + post-condition verify (warn-and-continue on mismatch)
  await client.doTransition(key, { id: matched.id });
  const after = await client.getIssue(key);
  if (after.fields.status.name.toLowerCase() !== matched.to.name.toLowerCase()) {
    log.warn?.(`Jira ${key} transition to ${matched.to.name} did not stick (now ${after.fields.status.name}).`);
  }
}
```

- `transitionStatus({ issueRef, candidates })` → `nonBlocking(() => withRetry(() => transition(issueKey(issueRef), candidates)), log, 'transitionStatus', undefined)`.
- **Hard rules (assert in spec):** never `doTransition` an id not from the exact-name match; never a fallback; never status-category inference; one transition per call. The `for` loop + `break` + the `if (!matched) return` are the entire guard — do not add an `else` that picks `transitions[0]`.

### Task 6: remaining interface methods (mapped / degraded)

```ts
// AC4 — deliberate no-op (R3-3)
async setPriority({ issueRef, priority }) {
  log.debug?.(`Jira priority not auto-set for ${issueKey(issueRef)} (${priority}) — project-specific scheme (R3-3).`);
}

// AC8 — map non-Jira-meaningful methods to the transition protocol
async closeIssue({ issueRef }) {
  return this.transitionStatus({ issueRef, candidates: FINALISE });
}
async moveBoard({ issueRef, column }) {                 // Jira board column == issue status
  return this.transitionStatus({ issueRef, candidates: [column] });
}
async signalStart({ issueRef }) {
  await this.transitionStatus({ issueRef, candidates: IN_PROGRESS });
  await this.postIssueComment({ issueRef, marker: 'tracker:work-started', body: '🚀 Work started.' });
}
// AC8 — Jira does not host git PRs; PR creation is an 8.5 wiring concern
async openPR(_input) {
  log.debug?.('Jira tracks issues, not PRs — openPR is a no-op for the Jira adapter (handled by the git host / 8.5).');
  return { url: '' } as PullRequestRef;
}
```

> Use a named local `transition` fn (Task 5) rather than `this.` if the returned object literal makes `this` binding awkward — close over the helpers instead. The point is: `closeIssue`/`moveBoard`/`signalStart` all funnel through the **one** protocol port, so the no-fallback + no-op + verify guarantees hold for every status-changing path.

### Task 7: `jira-factory.ts` — the only Jira-runtime importer

```ts
import { Version3Client } from 'jira.js';            // recommended; swappable behind JiraClient seam
import type { TrackerAdapterFactory } from './tracker-adapter';
import { makeJiraAdapter, type JiraClient } from './jira-adapter';

export const jiraTrackerFactory: TrackerAdapterFactory = (ctx) => {
  const v3 = new Version3Client({
    host: ctx.jiraBaseUrl!,                            // jiraBaseUrl non-null: detection routed here only when present
    authentication: { oauth2: { accessToken: ctx.token! } },  // or basic — depends on credential shape (8.5/6.4)
  });
  const client: JiraClient = {
    getIssue: (key) => v3.issues.getIssue({ issueIdOrKey: key, fields: ['status'] }) as Promise<JiraStatus>,
    getComments: (key) => v3.issueComments.getComments({ issueIdOrKey: key }) as Promise<{ comments: JiraComment[] }>,
    addComment: (key, body) => v3.issueComments.addComment({ issueIdOrKey: key, comment: body as any }) as Promise<{ id: string }>,
    updateComment: (key, id, body) => v3.issueComments.updateComment({ issueIdOrKey: key, id, comment: body as any }),
    getTransitions: (key) => v3.issues.getTransitions({ issueIdOrKey: key }) as Promise<{ transitions: JiraTransition[] }>,
    doTransition: (key, transition) => v3.issues.doTransition({ issueIdOrKey: key, transition }),
  };
  return makeJiraAdapter(client, { token: ctx.token!, jiraBaseUrl: ctx.jiraBaseUrl!, logger: ctx.logger });
};
```

- **Auth shape** (`oauth2` vs `basic` email+API-token) depends on what `resolveTrackerToken` yields and the 6.4 credential contract — confirm during implementation; the seam doesn't care, only the factory's client construction does. Keep the exact `jira.js` method names verified against the installed version (the README maps `issues.*` / `issueComments.*`).
- This module is **not** spec'd (like `branch-tool.ts` / `github-factory.ts`); `tsc --noEmit` is its only gate. Do **not** add it to `resolveTracker()` defaults or `src/mastra/index.ts` (8.5's job).
- **Alternative (no dependency):** a thin `fetch` wrapper over Jira REST v3 (`POST /rest/api/3/issue/{key}/comment`, `GET/POST /rest/api/3/issue/{key}/transitions`, `GET /rest/api/3/issue/{key}?fields=status`) implementing the same `JiraClient` shape — viable if avoiding a new dependency is preferred (mirrors Bitbucket/8.4). The core/spec are identical either way.

### Task 8: spec + verification

**`jira-adapter.spec.ts` — fake `JiraClient`:**
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeJiraAdapter, toADF, type JiraClient } from './jira-adapter.ts';

function fakeClient(overrides: Partial<JiraClient> = {}) {
  const calls: string[] = [];
  const client: JiraClient = {
    getIssue:       async () => { calls.push('getIssue'); return { fields: { status: { name: 'To Do' } } }; },
    getComments:    async () => { calls.push('getComments'); return { comments: [] }; },
    addComment:     async () => { calls.push('addComment'); return { id: '1' }; },
    updateComment:  async () => { calls.push('updateComment'); return {}; },
    getTransitions: async () => { calls.push('getTransitions'); return { transitions: [] }; },
    doTransition:   async () => { calls.push('doTransition'); return {}; },
    ...overrides,
  };
  return { client, calls };
}
```

Test groups (one per IV / key AC):
1. **ADF body (IV4):** `postIssueComment` → `addComment` is called with a `{ type:'doc', version:1, content:[…] }` body (capture the arg, assert shape), and the marker token appears in a trailing paragraph.
2. **Marker upsert (IV3):** first `postIssueComment` → `addComment`; with `getComments` returning a comment whose ADF text contains the marker, second call → `updateComment`, **never** a 2nd `addComment`.
3. **Ordered-candidate match:** `getTransitions` returns `[{name:'Review',to:{name:'In Review'},id:'21'}]`, candidates `['In Review',…]` ⇒ `doTransition({id:'21'})`. Case-insensitive variant asserted.
4. **No-match → log-and-skip (IV2):** `getIssue` status `In Progress`, `getTransitions` returns only `[{to:{name:'To Do'},id:'11'}]`, candidates `['In Review','Code Review','Ready for Review']` ⇒ **zero** `doTransition` calls; `log.warn` called once. This is the core regression assertion.
5. **Transition no-op when already target (IV3):** `getIssue` status `Done`, candidates `['Done',…]` ⇒ **no** `getTransitions`, **no** `doTransition`.
6. **Post-condition verify:** after a successful `doTransition`, `getIssue` is called again; a fixture where the status didn't stick logs a warning (does not throw).
7. **`setPriority` no-op (AC4):** zero client calls; optional debug log.
8. **`openPR` no-op (AC8):** returns `{ url: '' }`; zero client calls.
8b. **`postPRComment` issue-key contract (Option B; AC1, AC8):** with `pr.issueRef` set → upserts on that key (assert ADF body shape, same as group 1); with `pr.issueRef` **absent** → `log.warn` + **zero** client calls (warn-no-op, no guessing).
9. **Forced rejection log-and-return (IV1):** a client whose method rejects ⇒ each adapter method resolves (no throw) and logs via the injected logger.

**Verification:**
```bash
npm test                              # jira-adapter (+ with-retry if created here) suites green + all existing
./node_modules/.bin/tsc --noEmit      # exit 0
git status src/mastra/index.ts        # no change (IV5)
git diff --stat package.json          # only the Jira-client dependency line (if jira.js chosen)
```

## Key Patterns and References

- **Transition protocol (port verbatim — this is the spec):** `.agents/skills/develop-story/references/jira-transition-protocol.md` — the ordered-candidate match, the no-fallback skip, the post-condition verify, and the MUST-NOT clauses. The anti-example (silently reverting `In Progress` → `To Do`) is exactly what IV2 asserts cannot happen.
- **Injected-collaborator seam (mirror exactly):** `branch.ts` injects `GitRunner`, `branch.spec.ts` passes a fake — `jira-adapter.ts` injects `JiraClient`, `jira-adapter.spec.ts` passes a fake [`src/mastra/tools/develop-story/branch.ts:18-24`, `branch.spec.ts`].
- **Type-only cross-module import (type-strips):** `commit.ts:3-5` does `import type { … }` — do the same for the 8.1 interface [`src/mastra/tools/develop-story/commit.ts:3-5`].
- **Thin wrapper that owns the heavy runtime import:** `branch-tool.ts` imports `./branch` and is not spec'd — `jira-factory.ts` imports the Jira client and is not spec'd [`src/mastra/tools/develop-story/branch-tool.ts`; `story.8.2.plan` §Task 6 (github-factory)].
- **Shared retry/non-blocking guard:** `with-retry.ts` (`withRetry` + `nonBlocking`) — introduced by 8.2, shared with 8.3 [`story.8.2.plan` §Task 1].
- **Idempotency contract source:** `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` invariant 4.
- **Token resolver (already on disk):** `src/mastra/tools/develop-story/tracker/creds.ts` — `resolveTrackerToken` (non-blocking, never logs the token).

## Testing Approach

- Pure unit tests only (`node:test`); no network, no real Jira client, no token. `JiraClient` is an injected fake recording calls + returning programmed fixtures (transitions, status, comments).
- Cover every IV (IV1 log-and-return, IV2 no-match log-and-skip, IV3 re-entry edits/no-ops, IV4 ADF body shape, IV5 tsc + index untouched) plus AC4 `setPriority` no-op and AC8 `openPR` no-op.
- The **single most important test** is IV2: a workflow whose only available transition is unrelated must produce **zero** `doTransition` calls — the no-fallback guarantee. Treat a regression here as a release blocker.
- Gate: `npm test` green + `tsc --noEmit` exit 0 + `src/mastra/index.ts` untouched + `package.json` diff is only the Jira client (if `jira.js` chosen).
