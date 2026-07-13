---
id: task.37.plan
title: "Implementation Plan: Full-spine deterministic harness for the develop-task workflow"
type: plan
task-ref: task.37.develop-task-fullspine-harness.md
---

# Implementation Plan: Full-spine deterministic harness

> Requirements and success criteria: [task.37.develop-task-fullspine-harness.md](task.37.develop-task-fullspine-harness.md)

## Overview

Author one `*.harness.ts` that builds the **real** `createDevelopPipeline(taskDescriptor)` spine with stubbed role agents + `mock.module`-ed helper agents, drives it against a seeded `file://` repo, and asserts the happy path plus three gate-routing behaviours — all with zero model/API calls. Mirror `develop-task-resume.harness.ts` (setup) and `qa-loop-body-step.harness.ts` (gate scenarios).

## Phase-by-Phase Implementation Guide

### Phase 0 — `mock.module` feasibility spike (de-risk before building)

> **Why:** `mock.module` is **not** used anywhere in this repo today, and `qa-loop-body-step.harness.ts` does **not** mock helper agents — it tests the deterministic gate predicates *before* any agent fires (so there is no existing mock technique to copy). This harness pioneers `mock.module`-under-tsx, so prove it on **one** helper before sinking effort into fixtures and four scenarios.

```ts
import { mock } from 'node:test';
import test from 'node:test';
import assert from 'node:assert/strict';

// Register the mock BEFORE importing any module that consumes the helper.
mock.module('../../agents/shared/loop-audit-agent', { namedExports: {
  loopAuditAgent: { generate: async () => ({ object: { /* schema-valid */ }, text: '' }) },
  loopAuditOutputSchema, // re-export real schema
}});

test('mock.module neutralizes a helper agent under tsx', async () => {
  const consumer = await import('../../pipeline/loops/develop-loop-body-step');
  // assert via a spy that only the stub generate ran — zero real agent calls
});
```

**Decision gate:** if the spike is green → proceed to Phase 1 and extend the mock set to all six helpers. If `mock.module` timing proves brittle under tsx → switch to the Risk #2 fallback (thin injection seam, or the gate-FAIL/`skipJudge` predicate path) before continuing.

### Phase 1 — Fixtures & stubs

**Files to create:**
- `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts`

**Helper-agent module mocks (register FIRST, before importing the factory) — extends the Phase 0 spike to all six helpers.** Node 22 `node:test` `mock.module`:

```ts
import { mock } from 'node:test';
// each helper funnels through generateStructured(() => agent.generate(...), label, { schema })
// so a stub only needs generate() → { object: <schema-valid> }
const stubAgent = (object: unknown) => ({ generate: async () => ({ object, text: '' }) });

mock.module('../../agents/shared/loop-audit-agent', { namedExports: {
  loopAuditAgent: stubAgent(loopAuditOutputSchema.parse({ /* no-stall verdict */ })),
  loopAuditOutputSchema, // re-export the real schema so importers still get it
}});
// repeat for: agents/develop-story|shared surface-map-agent, test-triage-agent,
// traceability-mapper-agent, pr-body-summariser-agent
```

> Build each canned object by `.parse()`-ing a literal through the **real** exported schema, so a future schema change fails this file at author time (Risk #3). Enumerate the helper modules from the grep in the task doc §3 — missing one means a silent live call.

**Stub descriptor (role agents):**

```ts
import { taskDescriptor } from './task-descriptor';
import { developOutputSchema } from '../../agents/develop-story/develop-agent';
// ...import qa-gate-output, qa-fix-output, and the review/finalise/commit step schemas

const stubDescriptor = {
  ...taskDescriptor,
  agents: {
    review:   stubAgent(/* review schema literal */),
    develop:  stubAgent(developOutputSchema.parse({ /* testStatus: pass, status written, no blocker */ })),
    qa:       stubAgent(/* QaGate: PASS */),
    qaFix:    stubAgent(/* qaFixOutputSchema */),
    finalise: stubAgent(/* DoD pass → accepted */),
    commit:   stubAgent(/* commit verdict */),
  },
};
```

**Seed a minimal-green `file://` target repo** — reuse the `seedColdOrigin` shape from `develop-task-resume.harness.ts:66-84`, but add real content:
- `package.json` with `"scripts": { "test": "node -e \"process.exit(0)\"", "lint": "node -e \"process.exit(0)\"" }` (green by default; a scenario swaps these to fail).
- one source file (e.g. `src/index.js`).
- a resolvable task doc at `docs/tasks/task.<id>.<name>/task.<id>.<name>.md` with non-terminal `status` and the required structural sections (so `runStaticGate` passes on the happy path) — honor the five layout rules in `docs/development/dogfood-test-repo.md`.
- commit on `develop`, push to the bare origin; return `file://…`.

### Phase 2 — Happy-path spine assertion

**Assemble + run the real factory output:**

```ts
import { createDevelopPipeline } from '../../pipeline/factory/create-develop-pipeline';
import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { developTaskInputSchema } from './input-schema';

const wf = createDevelopPipeline(stubDescriptor);          // REAL spine
const mastra = new Mastra({
  workflows: { fullspine: wf },
  storage: new LibSQLStore({ id: 'fullspine-harness', url: `file:${path.join(tmpRoot, 'h.db')}` }),
});
const input = developTaskInputSchema.parse({
  repoUrl: coldOriginUrl,              // file://… → provider 'none' → noTrackerAdapter
  taskRef: 'docs/tasks/task.<id>.<name>/task.<id>.<name>.md',
  credentialsRef: CREDENTIALS_REF,     // CRED_<UPPER_SNAKE>_GIT_TOKEN set to a fake (file:// no-op)
  baseBranch: 'develop',
});
const run = await mastra.getWorkflow('fullspine').createRun();
const res = await run.start({ inputData: input, outputOptions: { includeState: true } });
```

**Assertions:**
- `res.status === 'success'` and `res.result` (or final state) → `{ ok: true, commitHash }`.
- branch `feature/task.<id>.<name>` exists in the working clone.
- PR step no-opped: `state.prUrl === ''` (noTrackerAdapter).
- finalise wrote `accepted`; report artifact path exists.
- **No live calls:** assert via a spy that the only `generate` invocations were the stubs (e.g. wrap each stub's `generate` in a counter and assert the helper-mock counters fired, none from real modules), OR assert the run completed with the network disabled.

### Phase 3 — Gate-routing scenarios

Each is an independent `test(...)` with its own seeded repo + run. Mirror the synthesis behaviour validated in `qa-loop-body-step.harness.ts`:

1. **Test Runner Gate route.** Seed `package.json` `test` script to exit non-zero (or have the `develop` stub leave it failing). Expect the QA loop's Step 2d to synthesize a `QaGate` with `skipJudge=true` and route to `qaFix`. Assert the qa-fix stub was invoked and the loop recorded the gate.
2. **Lint Gate scoped block (E1) + inverse (E2).** Add a `dod-json` block to the task doc's Success Criteria with `"lintCommandOverride": ["<lint>", "{{changed}}"]` and `"failOnLint": true`. (a) Make the **changed** file fail lint → assert the gate blocks → qa-fix route. (b) Put the violation in an **unchanged** file → assert the gate does NOT block (scoping works through the real spine).
3. **Static Gate HALT.** Seed a task doc missing a `requiredDocSections` section → `runStaticGate` FAIL → terminal HALT. Assert `{ ok: false, blockingIssues: [...] }` and that no PR/commit side effects occurred (no feature branch pushed, no commit hash).

Finally, run `npm run harness` to confirm the file is auto-discovered and green.

## Key Patterns and References

- **Setup pattern:** `develop-task-resume.harness.ts` — `seedColdOrigin`, throwaway `Mastra` + `LibSQLStore`, `CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN` env, `outputOptions.includeState`.
- **Gate-scenario pattern:** `qa-loop-body-step.harness.ts` — Scenarios A–D + E1–E6 show the exact gate-synthesis + `skipJudge` routing. Note: it does **not** mock `surfaceMap`/`testTriage` — it tests the gate predicates *before* those agents fire and avoids reaching them. The `mock.module` approach here is net-new (see Phase 0); the predicate/`skipJudge` path is the documented fallback if mocking is brittle.
- **Injection seam:** `create-develop-pipeline.ts:128-133` (role agents), `tracker/resolve-tracker.ts:74-107` (`noTrackerAdapter`).
- **Agent call wrapper:** `pipeline/agents/require-agent-object.ts` — `generateStructured` / `jsonStructuredOutput`; every agent goes through it, so stubbing `generate` → `{ object }` is sufficient.
- **Layout rules for the fixture doc:** `docs/development/dogfood-test-repo.md` "Non-negotiable layout rules".

## Testing Approach

- Two-pass determinism + a no-live-call spy assertion are the core self-tests (task doc §8).
- Build stub objects by `.parse()`-ing through the real schemas so drift fails at author time.
- Keep each scenario hermetic (own tmp origin + DB); clean up in `after()`.
- Verify `npm run typecheck`, `npm run lint`, `npm test`, and `npm run harness` are all green before handoff.
