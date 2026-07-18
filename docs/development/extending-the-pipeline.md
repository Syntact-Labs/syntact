# Extending the pipeline

Task-oriented recipes for adding to syntact. These build on the layout in
[`../architecture/concepts/source-tree.md`](../architecture/concepts/source-tree.md) ("Where
things go") and the design in [`../architecture/concepts/agent-loops.md`](../architecture/concepts/agent-loops.md).
Read [`../../ARCHITECTURE.md`](../../ARCHITECTURE.md) first for the mental model.

## Ground rules (read once)

- **Registration is additive.** [`src/mastra/index.ts`](../../src/mastra/index.ts) is the single
  composition root; adding a module must never change existing entries.
- **One-way layering.** `pipelines/` (instances) → `factory/` → `pipeline/` (framework), never
  the reverse. The framework holds **no** product-specific strings or rules (ADR 0003/0004).
- **Typed handoffs only.** Every agent call goes through `jsonStructuredOutput` +
  `generateStructured` against a pure zod schema — no loose strings between steps.
- **Agents never get deterministic side-effect tools** (commit/push/tracker); those run in
  gates/steps the engine owns (ADR 0001).
- **Fastest path:** the `new-mastra-component` skill (`.agents/skills/new-mastra-component/`)
  scaffolds a born-compliant tool/agent/scorer with a co-located `*.spec.ts`. The recipes below
  are what it produces, by hand.

---

## Add a tool

1. Create `src/mastra/tools/<name>-tool.ts` exporting a `createTool({ id, description, inputSchema, outputSchema, execute })`.
2. Keep any pure logic in a helper you can unit-test without the tool harness.
3. Import it **directly** into the agent/step that uses it — tools are generally *not* registered on the Mastra instance.
4. Add `src/mastra/tools/<name>-tool.spec.ts`.

Deterministic pipeline tools (git/test/lint/file-edit) live under
`src/mastra/pipeline/tools/` instead, and are wired into gates/steps — never handed to an agent.

## Add an agent

Pick the right home:

- **Registered story-pipeline agent** → `src/mastra/agents/develop-story/<name>-agent.ts`.
- **Cross-work-item (analysis/utility) agent** → `src/mastra/agents/shared/<name>-agent.ts`.
- **Work-item-scoped agent** (consumed by a descriptor, *not* registered) → `src/mastra/agents/develop-task/<name>-task-agent.ts`.

Steps:

1. Define the agent with a `model` resolved from a tier in
   [`agents/model-config.ts`](../../src/mastra/agents/model-config.ts) (don't hardcode a provider string).
2. Put its output contract in a **pure** schema module `src/mastra/agents/shared/<name>-output.ts`
   (no `@mastra/core` import, so it loads under `--experimental-strip-types` in tests).
3. If it should be live on the instance, spread it into the `agents` map in `index.ts` **additively**.
4. Add a co-located `*.spec.ts`.

## Add a scorer

1. Create `src/mastra/scorers/<name>-scorer.ts`; keep any pure heuristic in a sibling
   `src/mastra/scorers/<name>.ts` core so it's unit-testable without the harness.
2. Register it additively in `index.ts`. Scorers are **observers** (ADR 0001): they must never
   mutate pipeline state, and a scorer error must never fail an agent call.

## Add a gate

Gates are the deterministic enforcement layer. Add one under `src/mastra/pipeline/gates/`:

1. Write a pure check that returns a structured verdict (pass/fail + actionable feedback).
2. Wire it into the spine (`pipeline/steps/`) or the QA loop (`pipeline/loops/`) at the right
   point — static/structural gates run **before** the LLM judge; runtime gates (test/lint/format)
   run the **target repo's own** tooling (ADR 0003).
3. A blocking failure should synthesize a `QaGate`, set `skipJudge=true`, and route to
   `qaFixAgent` for in-loop remediation before any PR opens — mirror the existing
   `test-runner-gate.ts` / `lint-gate.ts`.

## Add or repoint a model tier / provider

Model routing is centralised in
[`src/mastra/agents/model-config.ts`](../../src/mastra/agents/model-config.ts):

- **Repoint an existing tier** without code: set `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` /
  `MODEL_TIER_ANALYSIS` to a `provider/model-name` string in `.env` (overrides the primary only;
  the committed fallback is retained).
- **Add a provider seam** (e.g. an OpenAI-compatible gateway): add it alongside the existing
  OpenModel/DeepSeek/OpenRouter seams in `model-config.ts`, and — if it needs pre-resolution
  routing like the OpenModel gateway — ensure it's imported **first** in `index.ts`. Smoke-test
  with `npm run models:show` / `models:smoke-openai-compatible`.

## Add a new work-item type (e.g. `develop-epic`)

This is the big one — and by design it's mostly declarative, because the framework does the work.

1. Create `src/mastra/pipelines/develop-epic/`.
2. Write a `WorkItemDescriptor` (see the contract in
   `src/mastra/pipeline/descriptor/work-item-descriptor.ts`) supplying the per-work-item
   specifics: resolve/branch strategy, artifact naming, DoD seam, and the agent instruction
   fragments.
3. Assemble the workflow with `createDevelopPipeline(descriptor)` from `pipeline/factory/`; the
   generic spine (resolve → review → develop → QA loop → PR → finalise) comes for free.
4. Add any work-item-scoped agents under `src/mastra/agents/develop-epic/` (consumed by the
   descriptor; not registered on the instance).
5. Register the resulting workflow additively in `index.ts`'s `workflows` map.

You should **not** need to touch anything under `pipeline/` (singular) — if you do, that's a
sign the mechanic is generic and belongs in the framework, added there separately first.

---

## Worked example: a trivial "echo" tool end-to-end

```ts
// src/mastra/tools/echo-tool.ts
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

export const echoTool = createTool({
  id: "echo",
  description: "Return the input text unchanged (demo tool).",
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ text: z.string() }),
  execute: async ({ context }) => ({ text: context.text }),
});
```

```ts
// src/mastra/tools/echo-tool.spec.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { echoTool } from "./echo-tool.ts";

test("echo returns its input", async () => {
  const out = await echoTool.execute({ context: { text: "hi" } } as never);
  assert.equal(out.text, "hi");
});
```

Import `echoTool` into whichever agent or step should call it, then run the gate:

```sh
npm run typecheck && npm run lint && npm test
```

That is the full loop for any new component: **create → co-locate a spec → wire it in additively
→ pass the CI gate.** See [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md) for the PR flow.
