---
id: task.1.plan
title: "Implementation Plan: Answer-Relevancy Eval Scorer on the Weather Agent"
type: plan
task-ref: task.1.answer-relevancy-scorer.md
---

# Implementation Plan: Answer-Relevancy Eval Scorer on the Weather Agent

> Requirements and success criteria:
> [task.1.answer-relevancy-scorer.md](task.1.answer-relevancy-scorer.md)

## Overview

Add one prebuilt LLM-judge scorer (`createAnswerRelevancyScorer`) from `@mastra/evals/scorers/prebuilt`,
export it as a named const, and register it additively next to the existing heuristic `weatherScorer` in
the composition root. Three tiny, ordered edits + verification. No dependency or agent changes.

## Phase-by-Phase Implementation Guide

### Phase 1: Add the prebuilt scorer file

**Files to create:**

- `src/mastra/scorers/answer-relevancy-scorer.ts` — the prebuilt scorer, configured with the agent's
  model string.

**Exact change:**

```ts
import { createAnswerRelevancyScorer } from '@mastra/evals/scorers/prebuilt';

// First production (LLM-judged) scorer. Unlike the heuristic `weatherScorer`
// (which uses the `createScorer` primitive from @mastra/core/evals), this comes
// from the @mastra/evals prebuilt library and asks an LLM whether a response
// actually addresses the user's question. Reuses the weatherAgent's model +
// GOOGLE_API_KEY wiring. (Task 1; builds on Epic 4 / FR15.)
export const answerRelevancyScorer = createAnswerRelevancyScorer({
  model: 'google/gemini-2.5-flash',
  // options is optional — DEFAULT_OPTIONS (scale: 1, uncertaintyWeight: 0.3) apply.
  // To emit 0–100 instead of 0–1: options: { scale: 100, uncertaintyWeight: 0.3 }
});
```

**Why this shape:**

- Subpath import `@mastra/evals/scorers/prebuilt` is the package's declared export
  (`node_modules/@mastra/evals/package.json` → `exports['./scorers/prebuilt']`). Do **not** import from
  the package root (`@mastra/evals`) — its root `index` is intentionally empty and re-exports nothing.
- `model: MastraModelConfig` accepts the `'provider/model'` string form (verified in
  `node_modules/@mastra/evals/dist/scorers/llm/answer-relevancy/index.d.ts`). Reusing
  `'google/gemini-2.5-flash'` keeps the env contract identical to `weatherAgent`.
- Named const export, kebab-case filename, extension-less imports — per `source-tree.md` / coding-standards.

### Phase 2: Register additively in the composition root

**Files to modify:**

- `src/mastra/index.ts` — add the import and extend the `scorers` map.

**Exact changes:**

Add alongside the existing scorer import (near `import { weatherScorer } from './scorers/weather-scorer';`):

```ts
import { answerRelevancyScorer } from './scorers/answer-relevancy-scorer';
```

Change the `scorers` entry from:

```ts
  scorers: { weatherScorer },
```

to:

```ts
  scorers: { weatherScorer, answerRelevancyScorer },
```

Leave every other constructor key (`agents`, `storage`, `logger`, `observability`, `editor`) untouched —
this is the additive-registration rule (CR2) the foundation enforces.

### Phase 3: Reconcile docs + verify

**Files to modify:**

- `docs/architecture/concepts/tech-stack.md` — the `@mastra/evals` entry currently reads, in the
  "Memory, evals & editor" subsection: *"`@mastra/evals` is installed for its library of prebuilt
  scorers."* and the table role notes the example uses `createScorer` from `@mastra/core/evals`. Update
  to state `@mastra/evals` is now exercised via `answerRelevancyScorer`
  (`@mastra/evals/scorers/prebuilt`), so the doc no longer implies it is unused.

**Verification commands:**

```bash
npx tsc --noEmit          # expect exit 0
npm run build             # expect "Build successful, you can now deploy the .mastra/output directory"

# Optional, needs GOOGLE_API_KEY in .env:
npm run dev &             # Studio on http://localhost:4111
curl -s http://localhost:4111/api/scorers   # expect answer-relevancy-scorer listed
```

## Key Patterns and References

- **Existing scorer to mirror for structure (not content):** `src/mastra/scorers/weather-scorer.ts` —
  same dir, same naming, same named-export convention. The difference is the *source*: weather-scorer
  uses the core `createScorer` primitive; this task uses a prebuilt factory.
- **Registration site:** `src/mastra/index.ts` `scorers: { … }` map (single composition root).
- **Model + env precedent:** `src/mastra/agents/weather-agent.ts` (`model: 'google/gemini-2.5-flash'`)
  and README's "Google key gotcha" (router reads `GOOGLE_API_KEY`).
- **API source of truth:** `node_modules/@mastra/evals/dist/scorers/llm/answer-relevancy/index.d.ts`
  and `node_modules/@mastra/evals/package.json` `exports` — verified, not assumed.

## Testing Approach

No test runner exists. Gate on `tsc --noEmit` (type) + `mastra build` (bundler resolves the subpath
import). Optional manual: boot Studio with a `GOOGLE_API_KEY`, confirm the scorer is listed and returns a
0–1 relevance score with a reason when run against a weather-agent response. Regression check: confirm
`weatherAgent` and `weatherScorer` still load (additive registration unchanged).
