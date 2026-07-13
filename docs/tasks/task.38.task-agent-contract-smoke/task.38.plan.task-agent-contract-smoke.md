---
id: task.38.plan
title: "Implementation Plan: Live agent-contract smoke for the develop-task agents"
type: plan
task-ref: task.38.task-agent-contract-smoke.md
---

# Implementation Plan: Live agent-contract smoke

> Requirements and success criteria: [task.38.task-agent-contract-smoke.md](task.38.task-agent-contract-smoke.md)

## Overview

One guarded `scripts/agent-contract-smoke.ts` that calls each of the six develop-task role agents through the production `generateStructured` wrapper with the agent's real output schema, on the configured model tier, and prints a per-agent PASS/FAIL + fallback-used report. No repo/tracker provisioning.

## Phase-by-Phase Implementation Guide

### Phase 1 — Runner scaffold + guard

**Files to create:**
- `scripts/agent-contract-smoke.ts`

**Files to modify:**
- `package.json` — add to `scripts`: `"smoke:agents": "node --env-file-if-exists=.env --import tsx scripts/agent-contract-smoke.ts"` (mirror how `pipeline` is wired).

**Guard first (cost safety):**

```ts
async function main(): Promise<number> {
  const args = new Set(process.argv.slice(2));
  if (!args.has('--run') && process.env.SMOKE !== '1') {
    console.log('agent-contract-smoke: spends tokens. Re-run with --run (or SMOKE=1) to execute.');
    return 0; // no spend
  }
  // ...
}
```

Set `workingDir` on the `requestContext` to a **plain `mkdtempSync` throwaway directory**. This is required, not optional: five of the six task agents carry tools (only `commitTaskAgent` has `tools: {}`) and those tools call `repoRoot(requestContext)`, which **throws** without `workingDir` (`src/mastra/pipeline/tools/repo-root.ts:22-30`). `repoRoot()` only returns the directory string — it does **not** require a git repo — so a bare temp dir is sufficient; tear it down after the run. Do **not** pass a context with no `workingDir` — the first tool call would throw and the run would be unrepresentative.

```ts
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const workingDir = mkdtempSync(join(tmpdir(), 'agent-smoke-'));
requestContext.set(WORKING_DIR_KEY, workingDir); // repoRoot() now resolves; tools no-op
try {
  // ... run CASES ...
} finally {
  rmSync(workingDir, { recursive: true, force: true });
}
```

> Do **not** reach for task.37's `seedColdOrigin`/`seedWorkingTree`: both are private, non-exported functions in `develop-task-resume.harness.ts`, and `seedColdOrigin` returns a bare-repo `file://` *origin URL* (for cloning), not a working-dir path. They are git fixtures for the cold-resume harness — wrong shape and heavier than this smoke needs. (Seed an isolated temp dir, never the repo root: `repoRoot` throws rather than defaulting to `process.cwd()`, so there is no clobber risk, but isolation keeps the smoke clean.)

### Phase 2 — Per-agent contract checks

**Registry of agents under test** — derive prompts from the real step prompts:

Each task agent **re-exports its own output schema**, so import the `{ agent, schema }` pair from one module per agent — no scattered `develop-story`/`shared` imports, and a schema rename breaks the smoke at author time:

```ts
import { generateStructured, jsonStructuredOutput } from '../src/mastra/pipeline/agents/require-agent-object.ts';
import { reviewTaskAgent,   reviewOutputSchema }   from '../src/mastra/agents/develop-task/review-task-agent.ts';
import { developTaskAgent,  developOutputSchema }  from '../src/mastra/agents/develop-task/develop-task-agent.ts';
import { qaTaskAgent,       qaAgentOutputSchema }  from '../src/mastra/agents/develop-task/qa-task-agent.ts';
import { qaFixTaskAgent,    qaFixOutputSchema }    from '../src/mastra/agents/develop-task/qa-fix-task-agent.ts';
import { finaliseTaskAgent, finaliseOutputSchema } from '../src/mastra/agents/develop-task/finalise-task-agent.ts';
import { commitTaskAgent,   commitOutputSchema }   from '../src/mastra/agents/develop-task/commit-task-agent.ts';

// `generate` options mirror the real step call (see Phase 2 note): code-tier agents need maxSteps.
const CASES = [
  { name: 'review',   agent: reviewTaskAgent,   schema: reviewOutputSchema,   prompt: makeReviewPrompt(),   gen: {} },
  { name: 'develop',  agent: developTaskAgent,  schema: developOutputSchema,  prompt: makeDevelopPrompt(),  gen: { maxSteps: 50, attempts: 2 } },
  { name: 'qa',       agent: qaTaskAgent,       schema: qaAgentOutputSchema,  prompt: makeQaPrompt(),       gen: {} },
  { name: 'qaFix',    agent: qaFixTaskAgent,    schema: qaFixOutputSchema,    prompt: makeQaFixPrompt(),    gen: { maxSteps: 50 } },
  { name: 'finalise', agent: finaliseTaskAgent, schema: finaliseOutputSchema, prompt: makeFinalisePrompt(), gen: {} },
  { name: 'commit',   agent: commitTaskAgent,   schema: commitOutputSchema,   prompt: makeCommitPrompt(),   gen: {} },
];
```

> Schema names are the **real exports** (verified): `reviewOutputSchema`, `developOutputSchema`, `qaAgentOutputSchema`, `qaFixOutputSchema`, `finaliseOutputSchema`, `commitOutputSchema`. These are agent output schemas in `agents/shared/*-output.ts`, **not** the `*StepOutputSchema` envelopes in the `*-step.ts` files. Confirm each agent's `gen` options against its real step call before relying on the matrix.

**Run each through the production wrapper** (the exact path the pipeline uses — including the 3× retry + `extractJsonObject` fence fallback):

```ts
for (const c of CASES) {
  const t0 = Date.now;  // (avoid Date in workflow scripts; this is a plain Node script, Date is fine)
  try {
    const obj = await generateStructured(
      () => c.agent.generate(c.prompt, { requestContext, ...c.gen, structuredOutput: jsonStructuredOutput(c.schema) }),
      `smoke/${c.name}`,
      { schema: c.schema, attempts: c.gen.attempts ?? 3 },
    );
    c.schema.parse(obj);          // belt-and-braces: confirm validity
    results.push({ name: c.name, pass: true, /* model, fallbackUsed */ });
  } catch (err) {
    results.push({ name: c.name, pass: false, error: String(err) });
  }
}
```

> To surface whether the **fence fallback** fired (first-shot vs recovered), either log inside a thin wrapper around `generate`, or temporarily inspect `generateStructured`'s telemetry/log line (`label` is `smoke/<name>`). Recovered-but-passing is a yellow flag worth recording.

**Prompt fidelity:** `makeXPrompt()` should be a short but structurally faithful echo of what the corresponding step builds — read `develop-loop-body-step.ts`, `qa-loop-body-step.ts`, `create-pr-step.ts`, `finalise-step.ts`, `commit-step.ts` for the real prompt shapes. Keep them minimal to limit token spend.

### Phase 3 — Report + tier matrix

**Pre-flight config check** — resolve the tier's key/endpoint before spending, so a missing key reports as `CONFIG ERROR`, not `FAIL`:

```ts
// read model-config.ts resolution; if the primary model can't be constructed → print and exit 2
```

**Report:**

```
agent     tier      model              result   fallback
review    review    gemini-2.5-flash   PASS     no
develop   code      gemini-2.5-pro     PASS     no
qa        review    gemini-2.5-flash   PASS     yes   ← recovered via fence-fallback
...
```

Exit non-zero if any row is FAIL. Document in the implementation report:
- the default-Gemini result, and
- a second run with `MODEL_TIER_CODE=openmodel/<id>` etc. (memory `openmodel-gateway-routing`) to confirm the gateway path also parses.

**Optional `--helpers`:** extend `CASES` with the analysis-tier helpers (`surfaceMapAgent`, `testTriageAgent`, `loopAuditAgent`, `traceabilityMapperAgent`, `prBodySummariserAgent`) and their schemas for full coverage.

## Key Patterns and References

- **Production wrapper (test the real path):** `src/mastra/pipeline/agents/require-agent-object.ts` — `generateStructured`, `jsonStructuredOutput`, `extractJsonObject`.
- **Schema seam:** each `agents/develop-task/*-agent.ts` re-exports its output schema (canonical defs in `agents/shared/*-output.ts`); import `{ agent, schema }` together.
- **`workingDir` requirement:** `src/mastra/pipeline/tools/repo-root.ts` (throws without `workingDir`; returns the dir string, no git needed). Set a plain `mkdtempSync` temp dir as `workingDir` — do **not** reuse task.37's `seedColdOrigin`/`seedWorkingTree` (private git fixtures; `seedColdOrigin` returns an origin URL, not a working dir).
- **Real `generate` options (maxSteps):** `src/mastra/pipeline/loops/develop-loop-body-step.ts:342-352` — the documented reason code-tier agents need `maxSteps: 50`.
- **Runner shape / tsx invocation:** `scripts/pipeline.ts` (header note on why `tsx` is required; `--env-file-if-exists=.env`).
- **Tier resolution + overrides:** `src/mastra/agents/model-config.ts`; memory `openmodel-gateway-routing` for the OpenModel path.
- **Fence mitigation context:** memory `deepseek-structured-output-fence` — the precise failure this smoke guards against.
- **Real prompt shapes:** the loop/step files listed above.

## Testing Approach

- Primary: run `--run` on the configured tier → all six PASS.
- Negative control: force a fence-prone model or disable the fallback for one agent → expect FAIL with a zod error (proves discrimination).
- Tier matrix: Gemini default + OpenModel gateway; record both.
- Confirm default CI (`npm test`, `npm run harness`) does not invoke it.
