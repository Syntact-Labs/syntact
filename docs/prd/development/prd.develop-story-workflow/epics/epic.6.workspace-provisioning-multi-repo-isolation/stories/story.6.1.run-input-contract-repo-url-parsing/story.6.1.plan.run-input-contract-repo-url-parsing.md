---
id: story.6.1.plan
title: "Implementation Plan: Run-Input Contract + repo-URL parsing"
type: plan
story-ref: story.6.1.run-input-contract-repo-url-parsing.md
---

# Implementation Plan: Run-Input Contract + repo-URL parsing

> Requirements and acceptance criteria: [story.6.1.run-input-contract-repo-url-parsing.md](story.6.1.run-input-contract-repo-url-parsing.md)

## Overview

Five additive modules under a new `src/mastra/workflows/develop-story/` directory: the Run-Input
Contract `inputSchema`, the partial `stateSchema` (repo fields), a pure `parseRepoUrl` parser with a
typed error, a co-located `node:test` spec, and a deterministic `createStep` that writes the parsed
fields to state and converts a parse failure into a clean blocking outcome. `src/mastra/index.ts` is
**not** touched. Verify with `npm test` (native runner) + `npx tsc --noEmit`.

> **Verify API shapes first.** Before writing the step, confirm `createStep` and the `execute`
> `{ inputData, setState, ... }` surface against the installed `@mastra/core@1.38.0` (use the `mastra`
> skill / `node_modules/@mastra/core`). Do not rely on memory. The snippets below are illustrative of
> the conventions in `coding-standards.md`, not a copy-paste contract.

## Task-by-Task Implementation Guide

### Task 1: Scaffold the module directory

**Create:** `src/mastra/workflows/develop-story/` (and `steps/` under it).

No `index.ts` change. `git status` after the story must show `src/mastra/index.ts` unmodified (IV2).

### Task 2: Run-Input Contract `inputSchema`

**File:** `src/mastra/workflows/develop-story/input-schema.ts`

```ts
import { z } from 'zod';

/**
 * Run-Input Contract for developStoryWorkflow.
 * Source of truth: prd.develop-story-workflow.md#run-input-contract.
 * NOTE: this is the contract schema only — the workflow that consumes it is
 * assembled in the Workflow Foundation epic.
 */
export const developStoryInputSchema = z.object({
  repoUrl: z
    .string()
    .url()
    .describe('Canonical clone URL of the target repo (e.g. https://github.com/org/name.git).'),
  storyRef: z
    .string()
    .describe('Story reference (path / dir / bare filename / GH issue / Jira key), relative to the clone.'),
  credentialsRef: z
    .string()
    .describe('Opaque secret reference resolved per-run to git + tracker tokens. Never the secret itself.'),
  baseBranch: z
    .string()
    .default('develop')
    .describe('Integration branch epic branches are cut from (git-strategy §2A).'),
  jiraBaseUrl: z
    .string()
    .url()
    .optional()
    .describe('Per-run Jira base URL; its presence selects Jira as the tracker.'),
  trackerOverride: z
    .enum(['github', 'jira', 'bitbucket'])
    .optional()
    .describe('Explicit tracker; otherwise auto-detected.'),
  repoHost: z
    .enum(['github', 'bitbucket'])
    .optional()
    .describe('Host-type override for enterprise/self-hosted hosts the parser cannot infer.'),
  approvalGates: z
    .array(z.enum(['review-clarifications', 'qa-clarifications', 'pre-finalise', 'on-halt']))
    .default([])
    .describe('Opt-in supervised-execution gates. Empty ⇒ fully autonomous.'),
});

export type DevelopStoryInput = z.infer<typeof developStoryInputSchema>;
```

> `z.string().url()` is zod v4 — confirm the exact validator name against the installed `zod@^4.4.3`
> (v4 kept `.url()`; if a deprecation warning appears, switch to the v4-preferred form). Keep `repoUrl`
> a URL string so Studio renders a sensible field and obvious garbage is rejected before `parseRepoUrl`.

### Task 3: `stateSchema` repo fields

**File:** `src/mastra/workflows/develop-story/state.ts`

```ts
import { z } from 'zod';

/**
 * Partial port of the develop-pipeline.lock state model — repo fields only.
 * Later stories extend this schema additively (workspace, auth, sandbox, resume,
 * approvals, pipeline-progress fields). Do NOT treat this as the complete state model.
 */
export const developStoryStateSchema = z.object({
  repoUrl: z.string().url().describe('Echoed target repo clone URL.'),
  repoHost: z.enum(['github', 'bitbucket']).describe('Parsed host type (replaces gh repo view).'),
  repoOwner: z.string().describe('Parsed owner/org/workspace segment.'),
  repoName: z.string().describe('Parsed repo name (trailing .git stripped).'),
  baseBranch: z.string().default('develop').describe('Integration branch.'),
});

export type DevelopStoryState = z.infer<typeof developStoryStateSchema>;
```

### Task 4: The pure parser

**File:** `src/mastra/workflows/develop-story/repo-url.ts`

```ts
export interface RepoInfo {
  repoHost: 'github' | 'bitbucket';
  repoOwner: string;
  repoName: string;
}

export class RepoUrlParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepoUrlParseError';
  }
}

interface ParseOpts {
  /** Host-type override for enterprise/self-hosted hosts (from input.repoHost). */
  repoHost?: 'github' | 'bitbucket';
}

/**
 * Deterministic, IO-free parse of a git clone URL into { repoHost, repoOwner, repoName }.
 * Supports HTTPS (https://host/owner/name(.git)) and SSH (git@host:owner/name(.git)).
 * Throws RepoUrlParseError on any unparseable input. No process.cwd(), no network.
 */
export function parseRepoUrl(repoUrl: string, opts: ParseOpts = {}): RepoInfo {
  if (!repoUrl || typeof repoUrl !== 'string') {
    throw new RepoUrlParseError('repoUrl is required and must be a string');
  }

  const { host, pathname } = splitHostAndPath(repoUrl);

  // owner/name = first two non-empty path segments; strip a trailing `.git`.
  const segments = pathname.replace(/\.git$/i, '').split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new RepoUrlParseError(
      `Cannot derive owner/name from repoUrl path "${pathname}" — expected host/owner/name`,
    );
  }
  const [repoOwner, repoName] = segments;

  const repoHost = resolveHost(host, opts.repoHost);
  return { repoHost, repoOwner, repoName };
}

/** Normalise HTTPS and SSH (scp-like) forms to { host, pathname }. */
function splitHostAndPath(repoUrl: string): { host: string; pathname: string } {
  // SCP-like SSH: git@host:owner/name(.git)
  const ssh = repoUrl.match(/^[^@]+@([^:]+):(.+)$/);
  if (ssh) {
    return { host: ssh[1].toLowerCase(), pathname: ssh[2] };
  }
  try {
    const u = new URL(repoUrl); // handles https:// and ssh://host/owner/name
    return { host: u.hostname.toLowerCase(), pathname: u.pathname };
  } catch {
    throw new RepoUrlParseError(`Unparseable repoUrl: "${repoUrl}"`);
  }
}

/** github.com → github, bitbucket.org → bitbucket; else infer by substring; else override; else throw. */
function resolveHost(host: string, override?: 'github' | 'bitbucket'): 'github' | 'bitbucket' {
  if (host === 'github.com') return 'github';
  if (host === 'bitbucket.org') return 'bitbucket';
  if (host.includes('github')) return 'github';
  if (host.includes('bitbucket')) return 'bitbucket';
  if (override) return override;
  throw new RepoUrlParseError(
    `Cannot determine host type for "${host}". Pass an explicit repoHost ('github'|'bitbucket').`,
  );
}
```

**Decision — host inference order:** exact match (`github.com`/`bitbucket.org`) → hostname substring →
explicit `repoHost` override → throw. Substring inference precedes the override so a clearly-named
enterprise host (`github.acme.com`) needs no override, while a truly ambiguous host (`git.acme.io`)
requires one. This is the cleanest deterministic rule consistent with the contract's "overridable for
enterprise/self-hosted hosts" note. If review prefers the override to win unconditionally, swap the
last two checks — record the choice in the implementation report.

**Note on scope:** deep-path forms (Bitbucket Server `/scm/PROJ/repo.git`, GitLab subgroups) are
**out of MVP scope** — the first-two-segments rule will mis-derive them. Document this as a known
limitation rather than adding speculative host-specific branches; later stories can extend `resolveHost`
+ segment logic when a concrete enterprise fixture demands it.

### Task 5: The deterministic parse step

**File:** `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts`

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryInputSchema } from '../input-schema';
import { parseRepoUrl, RepoUrlParseError } from '../repo-url';

const parseRepoUrlOutputSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    repoHost: z.enum(['github', 'bitbucket']),
    repoOwner: z.string(),
    repoName: z.string(),
  }),
  z.object({
    ok: z.literal(false),
    blockingIssues: z.array(z.string()),
  }),
]);

/**
 * Phase -1 (parse) seam. Deterministic — no agent, no IO. Story 6.2 extends this
 * step (or its successor) with clone + sandbox binding. On a parse failure it returns
 * a clean blocking outcome; the assembled workflow converts that into a bail()/HALT.
 */
export const parseRepoUrlStep = createStep({
  id: 'parse-repo-url',
  description: 'Parse repoUrl into host/owner/name and write repo fields to state.',
  inputSchema: developStoryInputSchema,
  outputSchema: parseRepoUrlOutputSchema,
  execute: async ({ inputData, setState, getState }) => {
    if (!inputData?.repoUrl) {
      return { ok: false as const, blockingIssues: ['Missing repoUrl in run input'] };
    }
    try {
      const info = parseRepoUrl(inputData.repoUrl, { repoHost: inputData.repoHost });
      setState({
        ...getState(),
        repoUrl: inputData.repoUrl,
        repoHost: info.repoHost,
        repoOwner: info.repoOwner,
        repoName: info.repoName,
        baseBranch: inputData.baseBranch ?? 'develop',
      });
      return { ok: true as const, ...info };
    } catch (err) {
      if (err instanceof RepoUrlParseError) {
        return { ok: false as const, blockingIssues: [err.message] };
      }
      throw err; // unexpected — let it surface
    }
  },
});
```

> **Confirm the `execute` signature** (`inputData` / `setState` / `getState`) against
> `@mastra/core@1.38.0`. If `setState` merges (rather than replaces) state, drop the
> `...getState()` spread. If the installed API differs, adapt — the contract is: validate input → parse
> → write repo fields to state on success → return a clean blocking outcome on `RepoUrlParseError`.

### Task 6: Native test runner + `npm test`

**File:** `src/mastra/workflows/develop-story/repo-url.spec.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRepoUrl, RepoUrlParseError } from './repo-url.ts'; // explicit .ts — run-by-node exception

test('parses github.com HTTPS', () => {
  assert.deepEqual(parseRepoUrl('https://github.com/org/name.git'), {
    repoHost: 'github', repoOwner: 'org', repoName: 'name',
  });
});

test('parses bitbucket.org HTTPS', () => {
  assert.deepEqual(parseRepoUrl('https://bitbucket.org/workspace/repo.git'), {
    repoHost: 'bitbucket', repoOwner: 'workspace', repoName: 'repo',
  });
});

test('parses an enterprise github host by hostname substring', () => {
  assert.deepEqual(parseRepoUrl('https://github.enterprise.acme.com/acme/widgets.git'), {
    repoHost: 'github', repoOwner: 'acme', repoName: 'widgets',
  });
});

test('parses SSH scp-like form', () => {
  assert.deepEqual(parseRepoUrl('git@github.com:org/name.git'), {
    repoHost: 'github', repoOwner: 'org', repoName: 'name',
  });
});

test('parses a URL without a trailing .git', () => {
  assert.deepEqual(parseRepoUrl('https://github.com/org/name'), {
    repoHost: 'github', repoOwner: 'org', repoName: 'name',
  });
});

test('ambiguous enterprise host without override throws', () => {
  assert.throws(() => parseRepoUrl('https://git.acme.io/acme/widgets.git'), RepoUrlParseError);
});

test('ambiguous enterprise host WITH override parses', () => {
  assert.deepEqual(parseRepoUrl('https://git.acme.io/acme/widgets.git', { repoHost: 'bitbucket' }), {
    repoHost: 'bitbucket', repoOwner: 'acme', repoName: 'widgets',
  });
});

test('invalid repoUrl throws RepoUrlParseError', () => {
  assert.throws(() => parseRepoUrl('not-a-url'), RepoUrlParseError);
  assert.throws(() => parseRepoUrl('https://github.com/onlyowner'), RepoUrlParseError);
});
```

**`package.json`** — replace the stub:

```jsonc
"scripts": {
  "test": "node --experimental-strip-types --test \"src/**/*.spec.ts\"",
  // ...dev / build / start unchanged
}
```

> **Why the `.ts` extension in the spec import:** `node --experimental-strip-types` resolves relative
> specifiers as real paths (no bundler resolution), so `./repo-url.ts` is required there. Production
> code keeps extensionless imports (`'../repo-url'`) and stays `tsc`-clean. If the glob `src/**/*.spec.ts`
> isn't expanded by your shell, Node's `--test` accepts the glob directly on recent versions; otherwise
> pass an explicit path or add a `--test-name-pattern`. Verify `node --version` ≥ 22.13 supports
> `--experimental-strip-types` (it does; the flag is unnecessary on ≥ 22.18 where stripping is default —
> keeping it is harmless and explicit).

## Key Patterns and References

- **Exemplars to mirror:** `src/mastra/tools/weather-tool.ts` (named-const export, thin body, helpers
  below the export, `zod` schemas with `.describe(...)`), `src/mastra/agents/weather-agent.ts`.
- **Additive composition root:** `src/mastra/index.ts` is the single registration point and is
  **deliberately untouched** in this story (scope: modules only).
- **Coding standards:** ESM-only, no extensionless-import exceptions outside spec files, named exports,
  `kebab-case` filenames + `id`s, `PascalCase` types (`RepoInfo`, `RepoUrlParseError`).

## Testing Approach

- **Unit (native runner):** the `repo-url.spec.ts` fixtures above cover github / bitbucket / enterprise
  (substring + override) / SSH / no-`.git` / invalid — satisfying IV1 and AC2/AC4.
- **Type-check:** `npx tsc --noEmit` clean (IV3) — the discriminated `outputSchema` and the inferred
  `DevelopStoryInput`/`DevelopStoryState` types must compile under `strict`.
- **Regression:** `git status` confirms `src/mastra/index.ts` unchanged (IV2); optionally `npm run dev`
  boots the existing composition.
- **Step-level behaviour (manual):** a throwaway `node --experimental-strip-types` script invoking
  `parseRepoUrlStep.execute` with a bad `repoUrl` should return `{ ok: false, blockingIssues }` — assert
  no throw escapes. (A full step harness/spec arrives with the workflow assembly epic; mocking `setState`
  here is optional and only if the installed API makes it trivial.)
