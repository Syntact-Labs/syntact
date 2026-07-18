---
id: story.12.4.plan
title: "Implementation Plan: Additive registration"
type: plan
story-ref: story.12.4.additive-registration.md
---

# Implementation Plan: Additive registration

> Requirements and acceptance criteria: [story.12.4.additive-registration.md](story.12.4.additive-registration.md)
>
> **As-built.** The registration is complete — shipped by Story 10.1 (commit `b390a0c`, PR #103,
> 2026-06-10). This plan documents the *exact wiring* that landed and how to re-verify it, rather than a
> forward implementation guide. There is no source left to write.

## Overview

A two-line additive edit to the single composition root (`src/mastra/index.ts`): import the committed
`developStoryWorkflow` and register it under a new `workflows` constructor key, without touching the
existing `weatherAgent` composition. The deliverable is "the spine resolves from the Mastra instance"
(IV3) with the legacy composition unchanged (CR1/NFR5).

## Task-by-Task Implementation Guide

### Task 1: Register `developStoryWorkflow` additively

**Files modified:**

- `src/mastra/index.ts` — one import line + one constructor key (3 insertions, 0 deletions).

**Exact changes (as landed in `b390a0c`):**

1. Import the workflow (top-of-file import block):

```ts
import { developStoryWorkflow } from './workflows/develop-story/develop-story-workflow';
```

[Source: src/mastra/index.ts:22]

2. Add a **new** `workflows` key to the `new Mastra({...})` argument. The repo had zero workflows before,
   so this key is itself the additive change — it sits between `agents` and `scorers`:

```ts
export const mastra = new Mastra({
  agents: {
    weatherAgent,
    // …develop-story + Story 9.7 analysis agents (added by Epics 9/10, also additive)…
  },
  // Story 10.1 — the develop-story linear `.then()` spine, registered additively (IV2).
  workflows: { developStoryWorkflow },
  scorers: { weatherScorer, answerRelevancyScorer },
  storage: /* …composite store, unchanged… */,
  logger: /* …PinoLogger, unchanged… */,
  observability: /* …Observability, unchanged… */,
  editor: new MastraEditor(),
});
```

[Source: src/mastra/index.ts:29-90]

**Additivity invariant:** the diff must be insertions-only against the pre-existing constructor. The
landed change was exactly `src/mastra/index.ts | 3 +` — no existing `agents` / `scorers` / `storage` /
`logger` / `observability` / `editor` entry was modified [Source: commit b390a0c diff].

### Task 2: Verify CR1 / NFR5 and IV1–IV3

**No code change — verification only.**

- **IV2 (`tsc --noEmit` clean):** run from repo root; must exit 0 with the new key present.
- **IV1 (existing workflows unaffected):** trivially satisfied — `developStoryWorkflow` is the first and
  only `workflows` entry; nothing pre-existing in that key to break.
- **IV3 (resolves from instance):** `mastra dev` → Studio lists **developStoryWorkflow** and renders its
  step graph.
- **CR1 / NFR5 (legacy composition unchanged):** Studio still loads **Weather Agent**; composite store,
  logger, observability, and editor initialise without error.

All four were recorded green at the Story 10.1 merge: *"tsc --noEmit clean (IV3); 441/441 tests pass;
mastra build ok"* [Source: commit b390a0c message].

## Key Patterns and References

- **Single composition root** — one `new Mastra({...})` in `src/mastra/index.ts`; later epics extend the
  constructor argument additively (new keys, or new entries in existing object keys) without mutating
  prior surfaces. The in-code comment at `index.ts:26-29` states this contract explicitly.
- **Additive-agent precedent** — the same pattern is visible for agents: the develop-story reasoning
  agents and the seven Story 9.7 analysis agents were appended to the existing `agents` object, leaving
  `weatherAgent` first and unchanged [Source: src/mastra/index.ts:9-21, 30-46]. Story 12.4's own scope is
  the **workflow** key; that agent work belongs to Epics 9/10.
- **Strip-types constraint** — `index.ts` imports `@mastra/core`, which does not load under
  `node --experimental-strip-types`; the composition root is verified by `tsc`, not `node:test`
  [Source: project memory — test-runner-strip-types-constraints].

## Testing Approach

There is no dedicated unit test for the registration line (it is declarative composition wiring). Its
verification is the **type-check + build gate** plus the standing IV3 proof:

1. `npx tsc --noEmit` — clean with the additive `workflows` key (IV2).
2. `mastra build` — succeeds.
3. Studio render — `developStoryWorkflow` resolves and draws its step graph (IV3); Weather Agent still
   answers (CR1/NFR5).
4. **Continuous proof:** every Epic 7–11 story that resolves `developStoryWorkflow` from the Mastra
   instance and runs it re-confirms the registration is live — a far stronger guard than a static assertion.
