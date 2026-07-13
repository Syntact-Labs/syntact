---
id: story.1.4.plan
title: "Implementation Plan: Composition root & example agent/tool"
type: plan
story-ref: story.1.4.composition-root-example-agent.md
---

# Implementation Plan: Composition root & example agent/tool

> Requirements and acceptance criteria: [story.1.4.composition-root-example-agent.md](story.1.4.composition-root-example-agent.md)

## Overview

Create the `src/mastra/` composition root with one Studio-verifiable example: a `weatherTool` (zod-schema'd `createTool`), a `weatherAgent` (`new Agent` with a model-router string), and `index.ts` exporting a `Mastra` instance with the agent registered additively. **Verify the installed `@mastra/core@latest` API against `node_modules/@mastra/core/dist/docs/` before writing — the shapes below are the manual-install reference, not a guarantee for the installed version.**

## Task-by-Task Implementation Guide

### Task 1: `src/mastra/tools/weather-tool.ts`

```ts
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

export const weatherTool = createTool({
  id: 'get-weather',
  description: 'Get current weather for a location',
  inputSchema: z.object({
    location: z.string().describe('City name'),
  }),
  outputSchema: z.object({
    location: z.string(),
    temperatureC: z.number().describe('Temperature in Celsius'),
    conditions: z.string().describe('Human-readable conditions'),
  }),
  execute: async ({ context }) => {
    // Stubbed — the agent exists to prove the runtime, not fetch real weather.
    return { location: context.location, temperatureC: 21, conditions: 'Clear' };
  },
});
```

- Keep `execute` thin; if you later add a real fetch, put the IO helper as a separate function below the export and type the response with a local `interface`. (coding-standards.md#tools)
- **Confirm the `execute` signature** (`{ context }` vs `(inputData)`) against the installed package docs — it has changed across versions.

### Task 2: `src/mastra/agents/weather-agent.ts`

```ts
import { Agent } from '@mastra/core/agent';
import { weatherTool } from '../tools/weather-tool'; // extension-less

export const weatherAgent = new Agent({
  id: 'weather-agent',
  name: 'Weather Agent',
  instructions: 'You are a helpful weather assistant. Use the weather tool to answer questions about current conditions for a city.',
  model: '<provider>/<model-name>', // validate via provider-registry.mjs before committing
  tools: { weatherTool },
});
```

- The `model` string must be validated against the model router (`provider-registry.mjs` from the `mastra` skill). `coding-standards.md` shows `google/gemini-3.5-flash` as an example — pick + validate, don't assume.
- **Do not** add `memory`/`scorers` here (Epic 4).

### Task 3: `src/mastra/index.ts`

```ts
import { Mastra } from '@mastra/core/mastra';
import { weatherAgent } from './agents/weather-agent';

export const mastra = new Mastra({
  agents: { weatherAgent },
});
```

- This is the single composition root. Later epics extend the `new Mastra({...})` argument additively with `storage`, `logger`, `observability`, `scorers`, `editor` — never mutating the `agents` entry. (source-tree.md#registration)

### Task 4: Verify

```bash
npx tsc --noEmit   # AC4 — zero errors
grep -rn "from '.*\.ts'" src/   # expect no extension-ful relative imports
grep -rn "require(\|module.exports\|export default" src/  # expect none
```

## Key Patterns and References

- Subpath imports `@mastra/core/{tools,agent,mastra}`; named exports; kebab-case files. [coding-standards.md#modules-imports, #naming]
- Tools wired by import (`tools: { weatherTool }`), not registered on the instance. [source-tree.md#registration]
- Verify-against-installed-package rule. [coding-standards.md#patterns-to-avoid]
- Conventional Commit example: `feat(mastra): add composition root + example weather agent/tool`.

## Testing Approach

- No unit tests (no runner). Gate is `tsc --noEmit` + convention grep (AC4/IV1); live invocation is Story 1.6.
