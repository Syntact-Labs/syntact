---
id: task.13.plan
title: "Implementation Plan: Scrub credentials from non-blocking tracker error logs"
type: plan
task-ref: task.13.scrub-nonblocking-error-logs.md
---

# Implementation Plan: Scrub credentials from non-blocking tracker error logs

> Requirements and success criteria: [task.13.scrub-nonblocking-error-logs.md](task.13.scrub-nonblocking-error-logs.md)

## Overview

Two small, additive phases: share the existing `scrub` helper, then apply it on the one unguarded
logging path (`nonBlocking` in `with-retry.ts`). Keep `with-retry.ts` strip-types-safe.

## Phase 1 — Share the scrub helper

- Create `src/mastra/pipeline/scrub.ts` (importable as `../scrub` from both `pipeline/tools/commit.ts`
  and `pipeline/tracker/with-retry.ts`):
  ```ts
  export function scrub(message: string): string {
    return message
      .replace(/https?:\/\/[^@\s]+@/g, 'https://***@')        // credentialed URL (parity with commit.ts)
      .replace(/\bBearer\s+[\w.\-]+/gi, 'Bearer ***')          // bearer tokens
      .replace(/\bAuthorization:\s*\S+/gi, 'Authorization: ***') // auth headers
      .replace(/\bgh[pousr]_[A-Za-z0-9]+/g, 'gh***')           // GitHub token prefixes
      .replace(/\bxox[baprs]-[A-Za-z0-9-]+/g, 'xox***');       // Slack token prefixes
  }
  ```
  (Finalise exact regexes during implementation; the above is the in-scope target.)
- `scrub.spec.ts`: assert credentialed URL, bearer/`Authorization`, and token-prefix shapes are masked;
  plain text unchanged.
- Re-point `commit.ts` (`pipeline/tools/commit.ts`) to import `scrub` from `../scrub` (delete its local
  copy at line 93) — pure refactor, existing `commit.spec.ts` push-error tests must stay green.

## Phase 2 — Scrub the non-blocking log + test

- `src/mastra/pipeline/tracker/with-retry.ts:52` — change to:
  ```ts
  log.warn?.(`[tracker:${ctx}] failed (non-blocking): ${scrub(errMsg(e))}`);
  ```
  Import `scrub` from `../scrub` (plain string→string; no runtime SDK import — strip-types stays clean).
- Add a `nonBlocking` test to the **existing** `pipeline/tracker/with-retry.spec.ts`: inject a
  `TrackerLogger` that captures `warn` calls; make `fn` reject with
  `new Error('https://x-access-token:ghp_SECRET@github.com/...')`; assert the captured line contains
  `https://***@` and not the token (add a bearer/token-prefix case too).

## Key Patterns / References

- Existing scrub + NFR8 usage: `pipeline/tools/commit.ts:93` (definition), `:165` and `:224` (call sites).
- Strip-types constraint on `with-retry.ts`: header comment lines 5–7 (type-only import only).
- Injected-logger test style: existing tracker `*-adapter.spec.ts` files in `pipeline/tracker/`.

## Testing Approach

`npm test` (adds scrub + nonBlocking assertions) and `npx tsc --noEmit` — both green; confirm
`with-retry.ts` still type-strips (its spec runs under `node --experimental-strip-types`).
