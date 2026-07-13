---
id: story.8.1.plan
title: "Implementation Plan: TrackerAdapter interface + resolveTracker() auto-detection"
type: plan
story-ref: story.8.1.tracker-adapter-interface.md
---

# Implementation Plan: TrackerAdapter interface + resolveTracker() auto-detection

> Requirements and acceptance criteria: [story.8.1.tracker-adapter-interface.md](story.8.1.tracker-adapter-interface.md)

## Overview

Ship the provider-agnostic tracker seam as **type module + pure selector**, no provider IO. Three new files under `src/mastra/tools/develop-story/tracker/` (next to the existing `creds.ts`): the `TrackerAdapter` interface, a `resolve-tracker.ts` holding `detectProvider()` / `resolveTracker()` / `noTrackerAdapter`, and one co-located `node:test` spec. The real providers (8.2–8.4) plug into the `TrackerAdapterFactory` seam later; this story leaves that branch dormant and lands every path on the log-only `noTrackerAdapter`.

## Task-by-Task Implementation Guide

### Task 1: `tracker-adapter.ts` — interface + types

**Files to create:**
- `src/mastra/tools/develop-story/tracker/tracker-adapter.ts` — type-only, **no runtime imports** (so the spec type-strips cleanly and importing it is free).

**Exact changes** — see the indicative shape in the story's *API / Interface Specification*. Hold to:
- `export type TrackerProvider = 'github' | 'jira' | 'bitbucket' | 'none';`
- `MarkerComment { marker: string; body: string }`, `PullRequestRef { url: string; number?: number }`.
- `interface TrackerAdapter` with `readonly provider: TrackerProvider` and the 8 async methods (`signalStart`, `transitionStatus`, `setPriority`, `openPR`, `postPRComment`, `postIssueComment`, `closeIssue`, `moveBoard`).
- `export type TrackerAdapterFactory = (ctx: TrackerContext) => TrackerAdapter;` — and a minimal `TrackerContext` carrying what providers will need (`{ token: string | null; repoOwner?: string; repoName?: string; jiraBaseUrl?: string; logger?: TrackerLogger }`). Keep `TrackerContext` deliberately small; 8.2–8.4 widen it additively if needed.
- **JSDoc each mutating method with its ADR 0001 idempotency rule** (verbatim intent from `adr.0001` invariant 4). This JSDoc *is* the contract IV2 / 8.2 verify — do not skip it.

**Naming/standards:** named exports only; `PascalCase` types; ESM; no `.ts` extension on relative imports *within source* (this module has none anyway).

### Task 2 + 4: `resolve-tracker.ts` — `detectProvider()` and `resolveTracker()`

**Files to create:**
- `src/mastra/tools/develop-story/tracker/resolve-tracker.ts` — may import the two **same-dir** siblings (`./creds` — import-free; `./tracker-adapter` — type-only), which type-strip cleanly under `node --experimental-strip-types`. Keep `resolveSecret` injected; do **not** import `secret-backend`. Inline the host check (decision below) rather than cross-importing `repo-url.ts`.

> **Decision — host detection (inline, do not cross-import `parseRepoUrl`):** `repo-url.ts` lives under `workflows/develop-story/` (a different dir). Cross-importing it would couple `tracker/` to `workflows/` for no benefit — detection needs only the **host**, not owner/name (owner/name reach the providers via state). **Inline a minimal host check** (`new URL(...)` host + `includes('github')` / `includes('bitbucket')` + `repoHost` override, all wrapped so it never throws) inside `detectProvider`. Add a `// keep host rules in sync with workflows/develop-story/repo-url.ts:60-69` comment so the duplication is intentional and traceable. (Same-dir sibling imports like `./creds` are fine and encouraged — DRY; only the *cross-dir* `repo-url.ts` import is avoided.)

**`detectProvider` shape:**
```ts
export type TrackerProvider = 'github' | 'jira' | 'bitbucket' | 'none';

export function detectProvider(args: {
  repoUrl: string;
  repoHost?: 'github' | 'bitbucket';
  jiraBaseUrl?: string;
  trackerOverride?: 'github' | 'jira' | 'bitbucket';
}): TrackerProvider {
  if (args.trackerOverride) return args.trackerOverride;        // CR4 — explicit wins
  if (args.jiraBaseUrl) return 'jira';                          // FR15 — presence selects Jira
  const host = hostFromRepoUrl(args.repoUrl, args.repoHost);    // IO-free; never git remote
  return host ?? 'none';                                        // unparseable/unmapped → log-only
}
```
`hostFromRepoUrl` returns `'github' | 'bitbucket' | undefined` and **never throws** (wrap the URL parse in try/catch, fold failure to `undefined`). Honour `repoHost` override for self-hosted hosts the string can't disambiguate.

**`resolveTracker` shape:**
```ts
type ResolveTrackerSecretFn = (ref: string, key: 'tracker-token') => string | undefined;

export function resolveTracker(args: {
  repoUrl: string;
  repoHost?: 'github' | 'bitbucket';
  jiraBaseUrl?: string;
  trackerOverride?: 'github' | 'jira' | 'bitbucket';
  credentialsRef: string;
  resolveSecret: ResolveTrackerSecretFn;
  factories?: Partial<Record<Exclude<TrackerProvider, 'none'>, TrackerAdapterFactory>>;
  logger?: TrackerLogger;
}): TrackerAdapter {
  const provider = detectProvider(args);
  const token = resolveTrackerToken({ credentialsRef: args.credentialsRef, resolveSecret: args.resolveSecret }); // null when absent (FR16)
  const factory = provider !== 'none' ? args.factories?.[provider] : undefined;
  if (provider === 'none' || token === null || !factory) {
    return makeNoTrackerAdapter(args.logger);   // AC7 — always returns an adapter
  }
  return factory({ token, repoOwner: undefined, repoName: undefined, jiraBaseUrl: args.jiraBaseUrl, logger: args.logger });
}
```
- **Token resolution — reuse `resolveTrackerToken`, do not re-declare it.** `import { resolveTrackerToken } from './creds';` (no `.ts` extension in source per `moduleResolution: bundler`) and pass the injected `resolveSecret` straight through. This is DRY and matches `creds.ts`'s own header ("the seam `resolveTracker()` consumes"). The spec still type-strips: `creds.ts` is import-free, and same-dir sibling imports are already standard (`branch-tool.ts` → `./branch`, `creds.spec.ts` → `./creds.ts`). Only `resolveSecret` is injected at the `resolveTracker` boundary — never imported here.

### Task 3: `noTrackerAdapter` (log-only no-op)

In `resolve-tracker.ts`:
```ts
export interface TrackerLogger { debug?(msg: string): void; warn?(msg: string): void; }
const NO_OP_LOGGER: TrackerLogger = {};

export function makeNoTrackerAdapter(logger: TrackerLogger = NO_OP_LOGGER): TrackerAdapter {
  const log = (m: string) => logger.debug?.(`[tracker:none] ${m}`);
  return {
    provider: 'none',
    async signalStart()      { log('signalStart no-op'); },
    async transitionStatus() { log('transitionStatus no-op'); },
    async setPriority()      { log('setPriority no-op'); },
    async openPR()           { log('openPR no-op'); return { url: '' }; },
    async postPRComment()    { log('postPRComment no-op'); },
    async postIssueComment() { log('postIssueComment no-op'); },
    async closeIssue()       { log('closeIssue no-op'); },
    async moveBoard()        { log('moveBoard no-op'); },
  };
}
```
Every method is trivially idempotent (pure no-op) → satisfies IV2 directly. `openPR` returns an empty `PullRequestRef` (`url: ''`) — callers in 8.5 treat an empty url as "no PR opened" (non-blocking).

> Export a stable `noTrackerAdapter` const too (`export const noTrackerAdapter = makeNoTrackerAdapter();`) for callers that don't need a logger.

### Task 5: `resolve-tracker.spec.ts`

`src/mastra/tools/develop-story/tracker/resolve-tracker.spec.ts`, copying `creds.spec.ts` structure exactly (`node:test`, `node:assert/strict`, `.ts` import extension, `stubResolver`).

**`detectProvider` matrix (IV1):**
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectProvider, resolveTracker, makeNoTrackerAdapter } from './resolve-tracker.ts';

const base = { credentialsRef: 'acme-bot' };
test('detect: github.com → github', () => assert.equal(detectProvider({ repoUrl: 'https://github.com/o/n.git' }), 'github'));
test('detect: bitbucket.org → bitbucket', () => assert.equal(detectProvider({ repoUrl: 'https://bitbucket.org/o/n.git' }), 'bitbucket'));
test('detect: jiraBaseUrl present → jira', () => assert.equal(detectProvider({ repoUrl: 'https://github.com/o/n.git', jiraBaseUrl: 'https://x.atlassian.net' }), 'jira'));
test('detect: trackerOverride beats host AND jiraBaseUrl', () => assert.equal(detectProvider({ repoUrl: 'https://github.com/o/n.git', jiraBaseUrl: 'https://x.atlassian.net', trackerOverride: 'bitbucket' }), 'bitbucket'));
test('detect: unparseable → none (no throw)', () => assert.equal(detectProvider({ repoUrl: 'not a url' }), 'none'));
test('detect: self-hosted via repoHost override', () => assert.equal(detectProvider({ repoUrl: 'https://git.acme.internal/o/n.git', repoHost: 'github' }), 'github'));
```

**`resolveTracker` always-returns-an-adapter (AC7):**
```ts
const stub = (v: string | undefined) => () => v;
test('resolve: none provider → noTracker', () => {
  const a = resolveTracker({ ...base, repoUrl: 'bad', resolveSecret: stub('trk') });
  assert.equal(a.provider, 'none');
});
test('resolve: null token → noTracker even when github detected', () => {
  const a = resolveTracker({ ...base, repoUrl: 'https://github.com/o/n.git', resolveSecret: stub(undefined) });
  assert.equal(a.provider, 'none');
});
test('resolve: github detected but no factory wired → noTracker', () => {
  const a = resolveTracker({ ...base, repoUrl: 'https://github.com/o/n.git', resolveSecret: stub('trk') });
  assert.equal(a.provider, 'none');
});
test('resolve: factory wired → that adapter', () => {
  const fake = { provider: 'github' } as any;
  const a = resolveTracker({ ...base, repoUrl: 'https://github.com/o/n.git', resolveSecret: stub('trk'), factories: { github: () => fake } });
  assert.equal(a.provider, 'github');
});
```

**No-op-on-re-entry (IV2):**
```ts
test('noTracker: re-invoking mutating methods is a no-op and never throws', async () => {
  const a = makeNoTrackerAdapter();
  await assert.doesNotReject(async () => {
    await a.postPRComment({ pr: { url: '' }, marker: 'm', body: 'b' });
    await a.postPRComment({ pr: { url: '' }, marker: 'm', body: 'b' }); // 2nd call — still no-op
    await a.transitionStatus({ issueRef: 'I-1', candidates: ['Done'] });
    await a.transitionStatus({ issueRef: 'I-1', candidates: ['Done'] });
    await a.moveBoard({ issueRef: 'I-1', column: 'Done' });
    await a.moveBoard({ issueRef: 'I-1', column: 'Done' });
  });
});
```

### Task 6: Verification
```bash
npm test                              # new tracker suite green + all existing
./node_modules/.bin/tsc --noEmit      # exit 0
git status src/mastra/index.ts        # no change (IV3)
```

## Key Patterns and References

- **Injection + relative-import-free** for `node:test` type-stripping: `src/mastra/tools/develop-story/tracker/creds.ts:4-9`, `auth/git-auth.ts:4-7`.
- **Token seam (reuse):** `resolveTrackerToken` — `src/mastra/tools/develop-story/tracker/creds.ts:17-25` (returns `null`, never throws — FR16).
- **Host parse rules (keep in sync):** `src/mastra/workflows/develop-story/repo-url.ts:60-69` (`github.com`/`bitbucket.org` + `includes` fallbacks + `repoHost` override).
- **Spec skeleton to copy:** `src/mastra/tools/develop-story/tracker/creds.spec.ts:1-39`.
- **Idempotency contract source:** `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` invariant 4.
- **Additive-only / no constructor edit:** `docs/architecture/concepts/coding-standards.md#registration`.

## Testing Approach

- Pure unit tests only (`node:test`); no network, no provider SDK. `resolveSecret` and `factories` are injected stubs.
- Three test groups: detection matrix (IV1), always-returns-adapter branches (AC7), no-op-on-re-entry (IV2).
- Gate: `npm test` green + `tsc --noEmit` exit 0 + `src/mastra/index.ts` untouched (IV3).
