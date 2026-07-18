# Coding Standards

> Always-loaded development context. These are the conventions observed across the existing
> `src/mastra` scaffold — new code must read like the code already here.

## Modules & imports

- **ESM only.** Use `import`/`export`; no `require`, no `module.exports`.
- **No file extensions on relative imports** (`moduleResolution: bundler`):
  `import { weatherTool } from '../tools/weather-tool'`.
- Import framework pieces from their **subpath**: `@mastra/core/agent`, `@mastra/core/tools`,
  `@mastra/core/workflows`, `@mastra/core/mastra`, `@mastra/core/storage`.
- **Named exports**, not default exports (`export const weatherAgent = ...`; workflows use a trailing
  `export { weatherWorkflow }` after `.commit()`).

## Naming

- **Files:** lower-`kebab-case`, suffixed by kind — `*-agent.ts`, `*-workflow.ts`, `*-tool.ts`,
  `*-scorer.ts` (e.g. `daily-standup-workflow.ts`).
- **Exported symbols:** `camelCase` (`weatherTool`, `dailyStandupWorkflow`).
- **`id` fields:** kebab-case string matching the concept (`id: 'get-weather'`, `id: 'weather-agent'`,
  `id: 'fetch-weather'`).
- **Agent `name`:** human-readable Title Case (`name: 'Weather Agent'`).
- **Types/interfaces:** `PascalCase` (`GeocodingResponse`).
- **Structured-output schema modules:** an agent's zod output schema lives in a **pure,
  `@mastra/core`-free** sibling (`agents/shared/<name>-output.ts`) so it loads under the
  `--experimental-strip-types` test runner without pulling in `@mastra/core`. Keep the same discipline
  for any heuristic scorer's pure core (`scorers/<name>.ts` beside `<name>-scorer.ts`).

## Schemas (zod)

- Every tool and step declares an **`inputSchema` and `outputSchema`** with `zod`.
- Use `.describe(...)` on fields that an LLM or Studio form will see
  (`z.string().describe('City name')`).
- For agents that must return structured data, read the parsed object via `result.object` (the
  deprecated `output`/`experimental_output` form is not used). In the **pipeline**, do NOT hand-write
  `structuredOutput: { schema }`; use the two helpers in
  `src/mastra/pipeline/agents/require-agent-object.ts`:

  ```ts
  const out = await generateStructured(
    () => agent.generate(prompt, { requestContext, structuredOutput: jsonStructuredOutput(schema) }),
    'stage/agentName',
    { schema }, // (or `{ attempts: 2, schema }` for expensive workspace-mutating agents)
  );
  ```

  - `jsonStructuredOutput(schema)` pins `jsonPromptInjection: true` (the only mode that works across our
    Anthropic/Gemini/OpenModel/OpenRouter/DeepSeek/OpenAI-compatible providers — not all support native
    `response_format: json_schema`) **and** `errorStrategy: 'warn'`.
  - `generateStructured(thunk, label, { schema })` retries empty/invalid output and, crucially, recovers
    a schema-valid object from `result.text` when the model wrapped its JSON in prose or a Markdown JSON
    code fence. **Why:** reasoning models (e.g. DeepSeek `deepseek-v4-*`) prepend a preamble
    ("Here is my review:") and fence the JSON instead of returning it bare; Mastra's parser only strips a
    fence anchored at the **start** of the text, so the raw call returns `result.object === undefined`
    and throws `expected object, received undefined`. `errorStrategy: 'warn'` keeps `result.text` alive
    so the recovery runs with no extra model call. [See project memory: `deepseek-structured-output-fence`.]

  Pass the SAME `schema` to both helpers. For call sites that read `result.object` directly outside
  `generateStructured` (e.g. try/catch with a deterministic fallback, eval/smoke harnesses), still use
  `jsonStructuredOutput(schema)` and recover inline via `extractJsonObject(result.text)` + `schema.safeParse`.

## Tools

```ts
export const weatherTool = createTool({
  id: 'get-weather',
  description: 'Get current weather for a location',
  inputSchema: z.object({ location: z.string().describe('City name') }),
  outputSchema: z.object({ /* ... */ }),
  execute: async (inputData) => { /* ... */ },
});
```

- Keep the network/IO helper as a separate function below the export; the `execute` stays thin.
- **Throw `Error` with a clear message** on unrecoverable conditions (`throw new Error("Location 'x' not found")`).
- Type external API responses with a local `interface` and cast the parsed JSON.

## Agents

```ts
export const weatherAgent = new Agent({
  id: 'weather-agent',
  name: 'Weather Agent',
  instructions: `...`,
  model: analysisModelConfig, // per-role tier from agents/model-config.ts (task.8)
  tools: { weatherTool },
  scorers: { /* ratio-sampled scorers */ },
  memory: new Memory(),
});
```

- `instructions` is a clear, behaviorally-scoped prompt; tools are wired in by import (not registered
  on the instance).

## Workflows

- Build steps with `createStep({ id, description, inputSchema, outputSchema, execute })`.
- Compose with `.then()` / `.branch()` / `.dountil()` / `.map()` and finalize with `.commit()` before
  exporting.
- Inside a step, reach the instance via the injected `mastra` (`mastra.getAgent('weatherAgent')`) and
  guard for missing dependencies (`if (!agent) throw new Error(...)`).
- Validate `inputData` presence at the top of `execute`.

## Registration

- Register new agents/workflows/scorers **additively** in `src/mastra/index.ts`; never alter or remove
  existing registrations.

## Patterns to avoid

- ❌ Default exports; ❌ CommonJS; ❌ file extensions on relative imports.
- ❌ Hard-coded secrets — read from `.env`; rely on `SensitiveDataFilter` to keep secrets out of traces.
- ❌ Editing files under `src/mastra/public/` (generated runtime DBs).
- ❌ Relying on `@mastra/core` API shape from memory — verify against the lockfile-resolved version (the lockfile is the source of truth).
- ❌ Skipping `inputSchema`/`outputSchema` on a tool or step.
- ❌ Hand-writing `structuredOutput: { schema, jsonPromptInjection: true }` in pipeline agent calls —
  use `jsonStructuredOutput(schema)` + `generateStructured(..., { schema })` so reasoning-model output
  (fenced/prose-wrapped JSON) is recovered instead of throwing (see **Schemas (zod)**).
</content>
