---
id: story.3.2.plan
title: "Implementation Plan: PinoLogger"
type: plan
story-ref: story.3.2.pino-logger.md
---

# Implementation Plan: PinoLogger

> Requirements and acceptance criteria: [story.3.2.pino-logger.md](story.3.2.pino-logger.md)

## Overview

Promote `@mastra/loggers` from a transitive dependency to a recorded direct dependency, then add a single
additive `logger:` key to the existing `new Mastra({...})` composition root in `src/mastra/index.ts`,
wiring `new PinoLogger({ name: 'Mastra', level: 'info' })`. Verify with `tsc --noEmit` and a Studio boot
that shows structured log lines in the terminal. One source file changes; the registration is purely
additive (CR2).

## Task-by-Task Implementation Guide

### Task 1: Install `@mastra/loggers` at `@latest`

**Files to modify:**
- `package.json` — adds `@mastra/loggers` under `dependencies`
- `package-lock.json` — updated lockfile (committed)

**Exact changes:**
```bash
npm install @mastra/loggers@latest
```
- The package already resolves transitively at `1.1.1` (pulled in via `@mastra/core`), so this is unlikely
  to change the installed tree — it promotes the package to an explicit `dependencies` entry so the
  `PinoLogger` import is owned rather than incidental.
- After install, record the actual installed version in the Dev Agent Record → Completion Notes (FR16
  reconciliation note). `tech-stack.md` already lists `^1.1.1`, so no divergence is expected.

### Task 2: Verify the installed API before wiring

**Files to read (no modification):**
- `node_modules/@mastra/loggers/dist/index.d.ts` — confirms `export { PinoLogger } from './pino.js'`
- `node_modules/@mastra/loggers/dist/pino.d.ts` — confirms the constructor + `PinoLoggerOptions`
- `node_modules/@mastra/core/dist/mastra/index.d.ts` (~L93) — confirms `logger?: TLogger | false`

**What to confirm (verified at story-authoring time; re-confirm post-install):**
- `PinoLogger` is exported from the **package root** `@mastra/loggers`.
- Constructor signature: `constructor(options?: PinoLoggerOptions)` where `PinoLoggerOptions` includes
  `name?`, `level?: 'debug' | 'info' | 'warn' | 'error'`, `prettyPrint?` (default `true`), `transports?`,
  and advanced Pino pass-throughs.
- The `Mastra` config `logger?:` option accepts a `PinoLogger` instance (embedded JSDoc example:
  `logger: new PinoLogger({ name: 'MyApp' })`).

If any of these differ post-install, prefer the installed `.d.ts` over the shapes quoted here — API drift
is the epic's Primary Risk (low for this story, but the verification step is mandatory).

### Task 3: Register `PinoLogger` on the instance

**Files to modify:**
- `src/mastra/index.ts` — add the import and the additive `logger:` key

**Exact changes — import (top of file, grouped with the other `@mastra/*` named imports):**
```typescript
import { PinoLogger } from '@mastra/loggers';
```

**Exact changes — additive `logger:` key on the existing `new Mastra({...})` call.**

Current state (Epic 2 baseline — `agents` + `storage` only):
```typescript
export const mastra = new Mastra({
  agents: { weatherAgent },
  storage: new MastraCompositeStore({ /* ...unchanged... */ }),
});
```

After this story (add `logger:` — do **not** mutate `agents` or `storage`):
```typescript
export const mastra = new Mastra({
  agents: { weatherAgent },
  storage: new MastraCompositeStore({ /* ...unchanged... */ }),
  // Structured logging (FR13). PinoLogger writes pretty-printed structured
  // lines to stdout under `mastra dev`. Additive only — no existing entry changes.
  logger: new PinoLogger({
    name: 'Mastra',
    level: 'info',
  }),
});
```

**If Story 3.1 has already landed** (an `observability:` key is present), add `logger:` alongside it —
leave `observability` untouched:
```typescript
export const mastra = new Mastra({
  agents: { weatherAgent },
  storage: new MastraCompositeStore({ /* ...unchanged... */ }),
  observability: new Observability({ /* ...Story 3.1, unchanged... */ }),
  logger: new PinoLogger({ name: 'Mastra', level: 'info' }),
});
```

**Notes:**
- `prettyPrint` defaults to `true`; do **not** set `prettyPrint: false` (that emits raw JSON, which is for
  aggregators and is out of scope — AC2 is satisfied by pretty structured output).
- No transport is configured → logs go to stdout; no file path, no `src/mastra/public/` artifact, no
  `.gitignore` change.

### Task 4: Verify type-check, structured logs, and no regression

**Commands:**
```bash
npx tsc --noEmit          # NFR1 — expect zero errors
npm run dev               # boot Studio at http://localhost:4111
```

**What to observe:**
- `tsc --noEmit` → zero errors.
- On `npm run dev`, the terminal shows Pino pretty-printed structured lines (level, timestamp,
  `name: "Mastra"`, message, key-value fields) during boot / request serving (AC2). If the idle server is
  quiet, invoke the `weatherAgent` to force log activity.
- The `weatherAgent` still appears in Studio and runs; both stores still work (IV1). Invoking the agent
  requires `GOOGLE_API_KEY` in `.env`.

## Key Patterns and References

- **Additive registration convention** — established by Story 2.2 (composite storage) and Story 3.1
  (observability): each new capability adds exactly one key to the single `new Mastra({...})` composition
  root in `src/mastra/index.ts` without mutating existing entries (`source-tree.md#registration`,
  `coding-standards.md#registration`, CR2).
- **Package-root import, ESM, named, extension-less** — `import { PinoLogger } from '@mastra/loggers'`
  matches the existing import style in `index.ts` (`coding-standards.md#modules--imports`).
- **Mirror Story 3.1's task structure** — install → verify-API → register → verify gates. 3.2 is the
  simpler sibling (no token gating, no `.env.example` change, no redaction verification).

## Testing Approach

- **Type-check:** `npx tsc --noEmit` (the only automated gate; no test runner is configured — `npm test`
  is a stub).
- **Manual smoke (per `docs/runbooks/run-mastra-server.md`):** boot Studio, confirm structured log lines
  in the terminal (AC2), confirm `weatherAgent` + stores still load and run (IV1).
- **No `.spec.ts` files** are added — out of scope at this project stage.
- **Mocking strategy:** none — the verification is a real Studio boot, not a unit test.
