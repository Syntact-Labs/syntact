---
id: story.8.5.plan
title: "Implementation Plan: Wire adapter calls into stages (non-blocking)"
type: plan
story-ref: story.8.5.wire-tracker-into-stages.md
---

# Implementation Plan: Wire adapter calls into stages (non-blocking)

> Requirements and acceptance criteria: [story.8.5.wire-tracker-into-stages.md](story.8.5.wire-tracker-into-stages.md)

## Overview

Story 8.5 is the **terminal integration** of Epic 8. It does **not** add provider logic — that is
8.2–8.4. It ships two small additive modules that turn "a resolved `TrackerAdapter` exists" into
"pipeline stages signal progress, non-blocking, exactly once, idempotent on resume":

1. **`resolve-tracker-step.ts`** (workflow layer) — a deterministic step that calls `resolveTracker()`
   **once** with the three real provider factories and publishes the adapter to `requestContext`.
2. **`tracker-hooks.ts`** (tool/library layer) — five non-blocking, exactly-once stage-hook helpers
   (one per side-effect purpose) + a `resolveTrackerAdapter(requestContext)` reader. These are the seam
   the concrete pipeline stages call.

The concrete stages (create-branch, PR-open, finalise…) are assembled by global Epic 10/12 and do not
exist yet — so 8.5 delivers the seam + a documented call-site contract and verifies everything against
**scripted hook sequences**, not an assembled workflow. `src/mastra/index.ts` and `package.json` are
untouched.

## Pre-flight (verify the 8.1–8.4 surface before writing)

These names come from the 8.1–8.4 drafts. Before coding, confirm the **merged** exports — the drafts
flag final field/arg names as implementation details:

```bash
# 8.1 — interface + resolver + fallback
grep -n "export" src/mastra/tools/develop-story/tracker/tracker-adapter.ts
grep -n "resolveTracker\|noTrackerAdapter\|TrackerAdapterFactory\|TrackerContext" src/mastra/tools/develop-story/tracker/resolve-tracker.ts
# 8.2/8.3/8.4 — factory exports + shared with-retry
grep -rn "TrackerFactory\|export const nonBlocking\|export function nonBlocking" src/mastra/tools/develop-story/tracker/
```

Match the hook arg shapes and the `factories` map keys to whatever those greps return. If a name
differs (e.g. `makeNonBlocking` vs `nonBlocking`, or `githubFactory` vs `githubTrackerFactory`), use
the merged name — do not introduce an alias.

## Task-by-Task Implementation Guide

### Task 1: `resolve-tracker-step.ts`

**Files to add:**
- `src/mastra/workflows/develop-story/steps/resolve-tracker-step.ts`

**Pattern to mirror:** `resolve-credentials-step.ts` (same imports, same `createStep` shape, same
`requestContext.set` discipline). Copy its header-comment style (NFR8 note).

**Exact shape:**

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryInputSchema } from '../input-schema';
import { developStoryStateSchema } from '../state';
import { resolveSecret } from '../../../tools/develop-story/auth/secret-backend';
import { resolveTracker } from '../../../tools/develop-story/tracker/resolve-tracker';
import { githubTrackerFactory } from '../../../tools/develop-story/tracker/github-factory';
import { jiraTrackerFactory } from '../../../tools/develop-story/tracker/jira-factory';
import { bitbucketTrackerFactory } from '../../../tools/develop-story/tracker/bitbucket-factory';

const resolveTrackerOutputSchema = z.object({ ok: z.literal(true) });

/**
 * Resolve the per-run TrackerAdapter ONCE and publish it to requestContext (ephemeral, NFR8).
 * Non-blocking by construction: resolveTracker() cannot throw (Story 8.1 contract) and falls
 * back to noTrackerAdapter on a missing token/factory/provider, so this step is always { ok: true }.
 * Deterministic, no agent. The adapter holds a live token → requestContext only, NEVER setState.
 */
export const resolveTrackerStep = createStep({
  id: 'resolve-tracker',
  description: 'Resolve the per-run TrackerAdapter via resolveTracker() and publish it to requestContext (non-blocking, NFR8).',
  inputSchema: developStoryInputSchema,
  outputSchema: resolveTrackerOutputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ inputData, state, requestContext }) => {
    const credentialsRef = inputData?.credentialsRef ?? state?.credentialsRef ?? '';
    const adapter = resolveTracker({
      repoUrl: state?.repoUrl ?? inputData?.repoUrl ?? '',
      repoHost: state?.repoHost ?? inputData?.repoHost,
      jiraBaseUrl: inputData?.jiraBaseUrl,
      trackerOverride: inputData?.trackerOverride,
      credentialsRef,
      resolveSecret,
      factories: {
        github: githubTrackerFactory,
        jira: jiraTrackerFactory,
        bitbucket: bitbucketTrackerFactory,
      },
      // logger: optionally thread a pino child via requestContext/mastra if available
    });
    requestContext.set('trackerAdapter', adapter); // ephemeral — never snapshotted (live token)
    return { ok: true as const };
  },
});
```

**Notes / gotchas:**
- `resolveTracker` already calls `resolveTrackerToken` internally — you do **not** need to read
  `trackerToken` from `requestContext` for correctness. Reading it is only an option if 8.1's
  `resolveTracker` was built to accept a pre-resolved token; if it takes `resolveSecret` (per the 8.1
  draft), just pass `resolveSecret` and let it resolve. Pick whichever the merged 8.1 signature
  supports — do not pass both a token and `resolveSecret` unless 8.1 documents that.
- Output schema is a plain `{ ok: true }` (this step has no blocking variant — unlike
  `resolve-credentials-step`, a tracker failure is never blocking).
- Do **not** `setState` the adapter. The only `requestContext.set` is `'trackerAdapter'`.

### Task 2: `tracker-hooks.ts`

**Files to add:**
- `src/mastra/tools/develop-story/tracker/tracker-hooks.ts`

**Reuse:** `nonBlocking` from `./with-retry` (created by whichever of 8.2/8.3/8.4 landed first — do
not re-create it). `nonBlocking(fn, log, ctx, fallback)` returns `fallback` on rejection.

**Exact shape** (match method args to the merged 8.1 `TrackerAdapter`):

```ts
import { nonBlocking } from './with-retry';
import { noTrackerAdapter } from './resolve-tracker';
import type { TrackerAdapter, PullRequestRef } from './tracker-adapter';

/** Stable per-purpose comment markers — the adapter's marker-keyed upsert converges on these. */
export const TRACKER_MARKERS = {
  workStarted: '<!-- tracker:work-started -->',
  prOpened: '<!-- tracker:pr-opened -->',
  finalised: '<!-- tracker:finalised -->',
} as const;

type Log = { warn?: (msg: string) => void; debug?: (msg: string) => void } | undefined;

// One adapter call each, wrapped non-blocking. NO read-before-write, NO retry — adapter owns that.
export const signalStartHook = (a: TrackerAdapter, log: Log, args: { issueRef: string }) =>
  nonBlocking(() => a.signalStart(args), log, { op: 'signalStart' }, undefined);

export const transitionStatusHook = (
  a: TrackerAdapter, log: Log, args: { issueRef: string; candidates: readonly string[] },
) => nonBlocking(() => a.transitionStatus(args), log, { op: 'transitionStatus' }, undefined);

export const openPRHook = (
  a: TrackerAdapter, log: Log, args: { head: string; base: string; title: string; body: string },
) => nonBlocking(() => a.openPR(args), log, { op: 'openPR' }, { url: '' } as PullRequestRef);

export const postPRCommentHook = (
  a: TrackerAdapter, log: Log, args: { pr: PullRequestRef; marker: string; body: string },
) => nonBlocking(() => a.postPRComment(args), log, { op: 'postPRComment' }, undefined);

export const closeIssueHook = (a: TrackerAdapter, log: Log, args: { issueRef: string }) =>
  nonBlocking(() => a.closeIssue(args), log, { op: 'closeIssue' }, undefined);

/** Centralised requestContext read — returns the published adapter or the safe log-only fallback. */
export const resolveTrackerAdapter = (rc: { get(k: string): unknown } | undefined): TrackerAdapter =>
  (rc?.get('trackerAdapter') as TrackerAdapter | undefined) ?? noTrackerAdapter;
```

**Notes / gotchas:**
- The `nonBlocking` signature (`fn, log, ctx, fallback`) comes from 8.2's plan — confirm via the
  pre-flight grep and adjust if the merged signature differs.
- `postPRCommentHook` does **not** invent the marker — the **caller (stage)** passes one of
  `TRACKER_MARKERS`. The hook just forwards it. (Exported markers keep the call sites stable.)
- If 8.1's `postPRComment` takes `{ pr } & MarkerComment` (i.e. `{ pr, marker, body }`), the arg
  shape above matches; reconcile with the merged interface.
- Keep this module free of any provider import — it depends only on the interface (`import type`),
  `noTrackerAdapter`, and `nonBlocking`. That is what keeps the co-located spec type-strippable.

### Task 3: Per-stage call-site contract (documentation only)

No code — this lives in the story's Dev Notes (the call-site table) and this plan. The deliverable is
the explicit hand-off so Epic 10/12 wires each hook at the right stage, exactly once, after the stage's
own work, never inside a retry loop:

| Stage (Epic 10/12) | After its own work succeeds, call once |
| --- | --- |
| create-branch / work-start | `signalStartHook(a, log, { issueRef })`; `transitionStatusHook(a, log, { issueRef, candidates: ['In Progress', 'In Development'] })` |
| PR-open | `const pr = await openPRHook(...)`; `postPRCommentHook(a, log, { pr, marker: TRACKER_MARKERS.prOpened, body })` |
| finalise / close | `transitionStatusHook(a, log, { issueRef, candidates: ['Done', 'Closed', 'Resolved'] })`; `closeIssueHook(a, log, { issueRef })` |

Each stage gets the adapter via `resolveTrackerAdapter(requestContext)` at the top of its `execute`.

### Task 4: Tests

**Files to add:**
- `src/mastra/tools/develop-story/tracker/tracker-hooks.spec.ts`
- `src/mastra/workflows/develop-story/steps/resolve-tracker-step.spec.ts`

**`tracker-hooks.spec.ts` — recording fake adapter:**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signalStartHook, openPRHook, postPRCommentHook, closeIssueHook, transitionStatusHook,
         resolveTrackerAdapter, TRACKER_MARKERS } from './tracker-hooks.ts';

function recordingAdapter(overrides = {}) {
  const calls: Record<string, number> = {};
  const bump = (k: string) => { calls[k] = (calls[k] ?? 0) + 1; };
  const base = {
    provider: 'github' as const,
    signalStart: async () => bump('signalStart'),
    transitionStatus: async () => bump('transitionStatus'),
    setPriority: async () => bump('setPriority'),
    openPR: async () => { bump('openPR'); return { url: 'u', number: 1 }; },
    postPRComment: async () => bump('postPRComment'),
    postIssueComment: async () => bump('postIssueComment'),
    closeIssue: async () => bump('closeIssue'),
    moveBoard: async () => bump('moveBoard'),
  };
  return { adapter: { ...base, ...overrides }, calls };
}

test('each hook invokes its adapter method exactly once (IV4)', async () => {
  const { adapter, calls } = recordingAdapter();
  await signalStartHook(adapter, undefined, { issueRef: 'i' });
  await openPRHook(adapter, undefined, { head: 'h', base: 'b', title: 't', body: 'x' });
  await postPRCommentHook(adapter, undefined, { pr: { url: 'u' }, marker: TRACKER_MARKERS.prOpened, body: 'x' });
  await closeIssueHook(adapter, undefined, { issueRef: 'i' });
  assert.equal(calls.signalStart, 1);
  assert.equal(calls.openPR, 1);
  assert.equal(calls.postPRComment, 1);
  assert.equal(calls.closeIssue, 1);
});

test('a rejecting adapter is non-blocking — hook logs and returns (IV2)', async () => {
  const rejecting = recordingAdapter({
    signalStart: async () => { throw new Error('boom'); },
    openPR: async () => { throw new Error('boom'); },
  }).adapter;
  await assert.doesNotReject(() => signalStartHook(rejecting, undefined, { issueRef: 'i' }));
  const ref = await openPRHook(rejecting, undefined, { head: 'h', base: 'b', title: 't', body: 'x' });
  assert.equal(ref.url, ''); // fallback returned, no throw
});

test('re-entry converges — idempotent adapter yields zero net new effects on second pass (IV3)', async () => {
  // Fake adapter that applies ADR-0001 upsert: createsOnce tracks distinct markers.
  const created = new Set<string>();
  let creates = 0;
  const adapter = { ...recordingAdapter().adapter,
    postPRComment: async ({ marker }: { marker: string }) => { if (!created.has(marker)) { created.add(marker); creates++; } } };
  const args = { pr: { url: 'u' }, marker: TRACKER_MARKERS.prOpened, body: 'x' };
  await postPRCommentHook(adapter, undefined, args);
  await postPRCommentHook(adapter, undefined, args); // resume re-entry
  assert.equal(creates, 1); // upsert, not duplicate
});

test('resolveTrackerAdapter falls back to noTrackerAdapter when requestContext lacks the key (AC7)', () => {
  const a = resolveTrackerAdapter({ get: () => undefined });
  assert.equal(a.provider, 'none');
});
```

**`resolve-tracker-step.spec.ts` — stub requestContext + resolveSecret:**

- Build a fake `requestContext` that records `set(key, value)` and returns `undefined` from `get`.
- Drive `resolveTrackerStep.execute({ inputData, state, requestContext })` (call `.execute` directly,
  as the other step specs do — no full workflow needed).
- **Token present + github factory** (`repoUrl: 'https://github.com/o/n.git'`, `resolveSecret`
  returns a token) → assert `requestContext.set` was called with `('trackerAdapter', <adapter with
  provider 'github'>)` and the return is `{ ok: true }`.
- **Token absent** (`resolveSecret` returns `undefined` for `'tracker-token'`) → assert the published
  adapter is `noTrackerAdapter` (`provider: 'none'`) and the return is still `{ ok: true }` (IV1).

> If `resolve-tracker-step` imports the three real factories, the step spec will load them — keep the
> assertion at the `provider` discriminant level so it does not depend on real provider IO (detection
> picks the factory, but with a fake token the factory's adapter is constructed lazily / not called).
> If loading the real factories pulls a provider SDK into the type-strip test, prefer injecting the
> `factories` map (lift it to a parameter / module-level default) so the spec can pass a fake factory —
> decide based on whether `npm test` stays green.

### Task 5: Verification

```bash
npm test                              # all specs green incl. tracker-hooks + resolve-tracker-step
./node_modules/.bin/tsc --noEmit      # exit 0
git status src/mastra/index.ts        # NO change (AC6)
git diff --stat package.json          # NO change (no new dependency)
```

## Key Patterns and References

- **`requestContext.set` publish pattern** — `resolve-credentials-step.ts:54-58`
  (`gitCredential`/`trackerToken`), `bind-sandbox-step.ts:60` (`sandbox`). Publish the adapter the same
  way; never `setState` it (NFR8 — live token).
- **Deterministic step shape** — `resolve-credentials-step.ts` / `parse-repo-url-step.ts`
  (`createStep` with `inputSchema`/`outputSchema`/`stateSchema`, `execute` validating input at the top).
- **Inject-and-fake testing** — `creds.spec.ts`, `branch.spec.ts` (inject the collaborator, hand-write
  a recording fake, import the unit under test with the `.ts` extension).
- **`nonBlocking` guard** — `tracker/with-retry.ts` (from 8.2/8.3/8.4). The single log-and-continue
  seam (FR16); reuse it, do not fork.
- **ADR 0001 invariant 4** — the adapter owns idempotency + verify-then-retry; the hook is exactly-once
  and adds none of its own.

## Testing Approach

- **No external IO.** Hooks take an injected `TrackerAdapter` fake; the step spec injects a stub
  `requestContext` + stub `resolveSecret`. No network, no real SDK, no token.
- **One assertion per IV:** exactly-once (IV4), non-blocking-under-failure (IV2), no-op-on-re-entry
  (IV3), credentials-absent publishes `noTrackerAdapter` (IV1 / AC7).
- **The end-to-end "credentials absent completes" (epic IV)** is exercised here as a scripted hook
  sequence over `noTrackerAdapter`; the true in-workflow e2e runs once Epic 10 assembles the graph.
- Run `npm test` + `tsc --noEmit`; confirm `src/mastra/index.ts` and `package.json` are untouched.
