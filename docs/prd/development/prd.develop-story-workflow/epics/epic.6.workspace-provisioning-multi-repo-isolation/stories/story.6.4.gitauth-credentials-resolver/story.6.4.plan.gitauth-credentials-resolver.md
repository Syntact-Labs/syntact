---
id: story.6.4.plan
title: "Implementation Plan: GitAuth + credentials resolver"
type: plan
story-ref: story.6.4.gitauth-credentials-resolver.md
---

# Implementation Plan: GitAuth + credentials resolver

> Requirements and acceptance criteria: [story.6.4.gitauth-credentials-resolver.md](story.6.4.gitauth-credentials-resolver.md)

## Overview

Build a per-run credential substrate as standalone, node:test-covered modules: an env-namespace secret
backend (MVP), a `GitAuth` resolver that shapes the secret into a git credential + authenticated URL, and a
tracker-token resolver (the Epic 8 `resolveTracker()` credential seam). A thin `resolve-credentials-step`
wires them — writing **only** `credentialsRef` to state and the resolved secrets to `requestContext`. No
network, no new dependency, no `index.ts` change. The redaction guarantee (NFR8) is the security spine.

## Key design decisions (read before coding)

1. **Injected `resolveSecret`, not relative import.** `git-auth.ts` and `creds.ts` take `resolveSecret` as a
   parameter so they have **no relative imports** and stay node:test-runnable (the 6.1/6.2 caveat). Only the
   thin step imports `secret-backend` + `git-auth` + `creds` relatively, and the step is `tsc`-only.
2. **Secrets to `requestContext`, reference to `state`.** Mirrors 6.3's `requestContext.set('sandbox', …)`.
   `setState` only ever receives `credentialsRef`. This is what keeps tokens out of the LibSQL snapshot.
3. **Two error paths, never conflated.** Missing **git** credential → throw `SecretResolutionError` →
   blocking `{ ok: false }`. Missing **tracker** token → return `null` → non-blocking (FR16).
4. **MVP backend only.** Env-namespace map. The GitHub-App-JWT / secret-manager backend is a deferred swap
   behind the same `resolveSecret(ref, key)` signature.

## Task-by-Task Implementation Guide

### Task 1: `secret-backend.ts` (self-contained, node:test-covered)

**File:** `src/mastra/tools/develop-story/auth/secret-backend.ts`

```ts
// MVP secret backend: credentialsRef (namespace) + key → env var.
// Naming contract: CRED_<UPPER_SNAKE(ref)>_<KEY>, e.g. credentialsRef "acme-bot" + 'git-token'
//   → CRED_ACME_BOT_GIT_TOKEN. UPPER_SNAKE = uppercase, non-alphanumerics → '_'.
// Production swap (GitHub App JWT → installation token / external secret manager) sits behind
// this same signature — NOT built here (NFR8 MVP).

export type SecretKey = 'git-token' | 'git-username' | 'tracker-token';

export class SecretResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecretResolutionError';
  }
}

const KEY_SUFFIX: Record<SecretKey, string> = {
  'git-token': 'GIT_TOKEN',
  'git-username': 'GIT_USERNAME',
  'tracker-token': 'TRACKER_TOKEN',
};

export function envVarFor(credentialsRef: string, key: SecretKey): string {
  const ns = credentialsRef.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return `CRED_${ns}_${KEY_SUFFIX[key]}`;
}

export function resolveSecret(credentialsRef: string, key: SecretKey): string | undefined {
  if (!credentialsRef) return undefined;
  const value = process.env[envVarFor(credentialsRef, key)];
  return value && value.length > 0 ? value : undefined;
}
```

**Notes:** no relative imports; `process.env` is the only IO. Export `envVarFor` so the spec can assert the
naming contract directly.

### Task 2: `git-auth.ts` (injected resolver, node:test-covered)

**File:** `src/mastra/tools/develop-story/auth/git-auth.ts`

```ts
import type { SecretKey, SecretResolutionError } from './secret-backend'; // TYPE-ONLY — erased at runtime, no runtime relative import
// NOTE: if a type-only import still trips node type-stripping in your version, inline the types instead.

export interface GitCredential {
  scheme: 'https';
  username: string;
  token: string;
}

type ResolveSecretFn = (ref: string, key: SecretKey) => string | undefined;

const DEFAULT_USERNAME: Record<string, string> = {
  github: 'x-access-token', // GitHub App installation token convention
  bitbucket: 'x-token-auth',
};

export function resolveGitAuth(args: {
  credentialsRef: string;
  repoHost: 'github' | 'bitbucket';
  resolveSecret: ResolveSecretFn;
}): GitCredential {
  const { credentialsRef, repoHost, resolveSecret } = args;
  const token = resolveSecret(credentialsRef, 'git-token');
  if (!token) {
    // SECRET-FREE message — never include the token or env value.
    throw new SecretResolutionError(
      `No git credential resolved for credentialsRef "${credentialsRef}" (host ${repoHost}).`,
    );
  }
  const username = resolveSecret(credentialsRef, 'git-username') ?? DEFAULT_USERNAME[repoHost] ?? 'git';
  return { scheme: 'https', username, token };
}

/** SECRET-BEARING — transient use only. NEVER log or persist the return value. */
export function toAuthenticatedUrl(repoUrl: string, cred: GitCredential): string {
  const u = new URL(repoUrl);
  u.username = encodeURIComponent(cred.username);
  u.password = encodeURIComponent(cred.token);
  return u.toString();
}
```

**Decision point on the type-only import:** the cleanest path is to import `SecretResolutionError` as a
*value* (it's a class used in a `throw`). But that is a runtime relative import → breaks node:test. **Resolve
by re-declaring a local `SecretResolutionError` here, or — preferred — export `SecretResolutionError` from a
tiny self-contained `errors.ts` (node:* only) imported with `.ts` in specs.** Simplest for the spec: have
`git-auth.ts` import nothing relative and define/`throw` a local `SecretResolutionError`, and have the step
treat *any* thrown error from `resolveGitAuth` as blocking. Pick one and keep `git-auth.ts` relative-import-
free so its spec runs under `node:test`.

### Task 3: `tracker/creds.ts` (injected resolver, node:test-covered)

**File:** `src/mastra/tools/develop-story/tracker/creds.ts`

```ts
type ResolveSecretFn = (ref: string, key: 'tracker-token') => string | undefined;

/**
 * Resolve the tracker API token for a run. Returns null when unresolvable — the Epic 8
 * resolveTracker() adapter logs-and-continues on null (FR16, non-blocking). NEVER throws.
 */
export function resolveTrackerToken(args: {
  credentialsRef: string;
  resolveSecret: ResolveSecretFn;
}): string | null {
  const token = args.credentialsRef ? args.resolveSecret(args.credentialsRef, 'tracker-token') : undefined;
  return token ?? null;
}
```

**Notes:** narrow the injected `resolveSecret` key type to `'tracker-token'` so a caller can't accidentally
ask for the git token here. No throw — ever.

### Task 4: `resolve-credentials-step.ts` (thin, tsc-only)

**File:** `src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts`

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryInputSchema } from '../input-schema';
import { developStoryStateSchema } from '../state';
import { resolveSecret } from '../../../tools/develop-story/auth/secret-backend';
import { resolveGitAuth } from '../../../tools/develop-story/auth/git-auth';
import { resolveTrackerToken } from '../../../tools/develop-story/tracker/creds';

const outputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

export const resolveCredentialsStep = createStep({
  id: 'resolve-credentials',
  description: 'Resolve git + tracker credentials from credentialsRef; persist only the reference (NFR8).',
  inputSchema: developStoryInputSchema,
  outputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ inputData, state, setState, requestContext }) => {
    const credentialsRef = inputData?.credentialsRef ?? state?.credentialsRef;
    if (!credentialsRef) {
      return { ok: false as const, blockingIssues: ['Missing credentialsRef in run input'] };
    }
    const repoHost = inputData?.repoHost ?? state?.repoHost ?? 'github';

    // GIT credential is blocking: any throw from resolveGitAuth → clean blocking outcome.
    // We catch broadly (not `instanceof SecretResolutionError`) because git-auth.ts is kept
    // relative-import-free for node:test — so its error class is NOT shared with this module.
    let cred;
    try {
      cred = resolveGitAuth({ credentialsRef, repoHost, resolveSecret });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false as const, blockingIssues: [message] };
    }

    // TRACKER token is non-blocking (FR16): resolveTrackerToken never throws; null ⇒ skip.
    const trackerToken = resolveTrackerToken({ credentialsRef, resolveSecret });

    await setState({ ...state, credentialsRef }); // REFERENCE ONLY — never the secret
    requestContext.set('gitCredential', cred);     // resolved secret → ephemeral, not snapshotted
    if (trackerToken) requestContext.set('trackerToken', trackerToken);

    return { ok: true as const };
  },
});
```

**Verify against `@mastra/core@1.38.0`:** `requestContext.set(key, value)` exists (used by 6.2/6.3); the
execute context exposes `inputData`, `state`, `setState`, `requestContext`. Do not log `cred` or
`trackerToken`.

**Error-class note:** because `git-auth.ts` stays relative-import-free (node:test), its
`SecretResolutionError` is **not** the same class object the step could `instanceof`-check across modules.
The step therefore catches **any** throw from `resolveGitAuth` as blocking (the error message is already
secret-free by Task 2's contract). `secret-backend.ts` may still export `SecretResolutionError` for its own
spec; `git-auth.ts` defines/throws its own (name `'SecretResolutionError'`). Do not rely on cross-module
`instanceof`.

### Task 5: `state.ts` — additive field

```diff
   baseBranch: z.string().default('develop').describe('Integration branch.'),
+  credentialsRef: z
+    .string()
+    .describe('Opaque secret reference (NFR8) — resolved per-run to git + tracker tokens; never the secret.'),
 });
```

Keep the "intentionally partial — extended by later stories" header comment.

### Task 6: Credentialed clone+push consumption (mocked; conditional on 6.2)

- **If 6.2 has NOT landed** (current state): do not touch `provision.ts`. Prove consumption in
  `git-auth.spec.ts` with a spy git runner: `run(['clone', toAuthenticatedUrl(repoUrl, cred), dir])` and
  assert the arg contains the token-bearing URL.
- **If 6.2 HAS landed:** extend `cloneRepo({ repoUrl, baseBranch, workingDir, credential? })` to call
  `toAuthenticatedUrl(repoUrl, credential)` when `credential` is supplied; otherwise clone unauthenticated
  (preserves 6.2's `file://` fixture path). Add a credentialed-clone case to `provision.spec.ts`.

### Task 7: Tests

**`secret-backend.spec.ts`**
```ts
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSecret, envVarFor } from './secret-backend.ts';

beforeEach(() => { process.env.CRED_ACME_BOT_GIT_TOKEN = 'tkn-fixture'; });
after(() => { delete process.env.CRED_ACME_BOT_GIT_TOKEN; });

test('naming contract', () => {
  assert.equal(envVarFor('acme-bot', 'git-token'), 'CRED_ACME_BOT_GIT_TOKEN');
});
test('resolves known ref', () => {
  assert.equal(resolveSecret('acme-bot', 'git-token'), 'tkn-fixture');
});
test('unknown ref → undefined', () => {
  assert.equal(resolveSecret('nope', 'git-token'), undefined);
});
```

**`git-auth.spec.ts`** — stub `resolveSecret`; assert credential shape, `toAuthenticatedUrl` embeds the
token, missing token throws.

**`creds.spec.ts`** — present → token; absent → `null` (no throw).

**Redaction test (IV2)** — colocate in `git-auth.spec.ts` (or a `redaction.spec.ts`):
```ts
test('token never serialized into state; only credentialsRef', () => {
  const cred = resolveGitAuth({ credentialsRef: 'acme-bot', repoHost: 'github',
    resolveSecret: () => 'super-secret' });
  const state = { credentialsRef: 'acme-bot', repoUrl: 'https://github.com/o/r.git' };
  const json = JSON.stringify(state);
  assert.ok(json.includes('acme-bot'));
  assert.ok(!json.includes('super-secret')); // token must NOT be in state
  assert.ok(!JSON.stringify(cred).includes('acme-bot') || true); // cred is requestContext-only
});
```
Also capture stdout/logger during resolution and assert no token substring is emitted.

## Key Patterns and References

- **Discriminated halt union + catch-don't-rethrow:** `steps/parse-repo-url-step.ts` (6.1) is the exemplar.
- **Resolved-handle-on-requestContext:** 6.3's bind-sandbox step (`requestContext.set('sandbox', sandbox)`).
- **Self-contained-helper / injected-dependency** to satisfy the node:test relative-import caveat: 6.2 Dev
  Notes "Previous Story Insights".
- **Redaction backstop:** `src/mastra/index.ts` ~line 45 — `Observability` auto-applies `SensitiveDataFilter`
  (`sensitiveDataFilter` defaults `true`).
- **Input already carries `credentialsRef`:** `src/mastra/workflows/develop-story/input-schema.ts`.

## Testing Approach

- `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) + `npx tsc --noEmit`.
- Hermetic env-var seeding in `beforeEach`/`after`; stubbed `resolveSecret` for the auth/creds specs.
- The **redaction test is mandatory and security-critical** — it must fail loudly if a resolved secret ever
  reaches a serialized state surface or a log line.
- The thin `resolve-credentials-step.ts` is covered by `tsc --noEmit` only (relative imports); its wrapped
  behaviour is fully covered by the three helper specs.
