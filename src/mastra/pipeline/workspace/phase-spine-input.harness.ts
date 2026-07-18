/**
 * Verification harness — the Phase -1/0 state-driven steps read the RUN INPUT via `getInitData()`,
 * not the prior step's piped `inputData`.
 *
 * Regression context: `parseRepoUrlStep`, `resolveCredentialsStep`, and `resolveTrackerStep`
 * previously declared `inputSchema: developStoryInputSchema` and read `inputData.*`. They are NOT the
 * first step in the spine, so at runtime Mastra (@mastra/core 1.38.0) pipes them the PRIOR step's
 * output and validates it against that schema — which fails with
 * `WORKFLOW_STEP_INPUT_VALIDATION_FAILED` (repoUrl/storyRef/credentialsRef undefined). The fix makes
 * their `inputSchema` permissive (`z.object({}).passthrough()`) and sources the run input from
 * `getInitData()`, matching the already-correct `resolveStoryStep` / `detectLiteModeStep`.
 *
 * This harness chains the three real fixed steps behind the real (resume-only) `rematerializeGateStep`
 * — the exact prefix that failed — through a real `Mastra` + `LibSQLStore`, started with run input
 * only (no `initialState`). It asserts the run advances past input-validation and that
 * `parseRepoUrlStep` populated the derived repo fields in state from the run input.
 *
 * NOT a `.spec.ts` (imports `@mastra/core`). Run directly:
 *     node_modules/.bin/tsx src/mastra/pipeline/workspace/phase-spine-input.harness.ts
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Mastra } from '@mastra/core/mastra';
import { createWorkflow } from '@mastra/core/workflows';
import { LibSQLStore } from '@mastra/libsql';
import { z } from 'zod';
import { developStoryInputSchema } from '../../pipelines/develop-story/input-schema';
import {
  type WorkItemPipelineState,
  workItemPipelineStateSchema,
} from '../state/work-item-extension';
import { resolveTrackerStep } from '../tracker/steps/resolve-tracker-step';
import { parseRepoUrlStep } from './steps/parse-repo-url-step';
import { rematerializeGateStep } from './steps/rematerialize-gate-step';
import { resolveCredentialsStep } from './steps/resolve-credentials-step';

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-phase-spine-'));
const cleanup = () => rmSync(tmpRoot, { recursive: true, force: true });

// resolveCredentialsStep → resolveGitAuth needs CRED_<UPPER(ref)>_GIT_TOKEN, else it returns a clean
// blocking outcome (not an input-validation error). Set it so the chain reaches resolve-tracker.
process.env.CRED_HARNESS_GIT_TOKEN = 'dummy-harness-token';

// Chain the EXACT failing prefix. The steps' inputSchemas are passthrough post-fix, so the linear
// `.then()` type-link holds without `asLinkedStep`; cast to keep the harness terse regardless.
const spine = createWorkflow({
  id: 'hx-phase-spine-input',
  inputSchema: developStoryInputSchema,
  outputSchema: z.object({}).passthrough(),
  stateSchema: workItemPipelineStateSchema,
})
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  .then(rematerializeGateStep as any)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  .then(parseRepoUrlStep as any)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  .then(resolveCredentialsStep as any)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  .then(resolveTrackerStep as any)
  .commit();

async function main(): Promise<void> {
  const dbPath = path.join(tmpRoot, 'harness.db');
  const mastra = new Mastra({
    workflows: { spine },
    storage: new LibSQLStore({ id: 'harness-storage', url: `file:${dbPath}` }),
  });
  const workflow = mastra.getWorkflow('spine');
  const run = await workflow.createRun();

  // Start with RUN INPUT ONLY — exactly what the REST `{ inputData: {...} }` body produces. No
  // `initialState`: the regression was that these steps could not see this input at all.
  const result = await run.start({
    inputData: {
      repoUrl: 'https://github.com/Gamaroff/syntact-dogfood.git',
      storyRef: '1.1',
      credentialsRef: 'harness',
      baseBranch: 'develop',
      // Mastra types `run.start({ inputData })` as the PARSED (output) shape, so the schema's
      // `.default()`ed fields are required at the type level even though runtime supplies them. Provide
      // the schema defaults explicitly so this harness type-checks; behaviour is identical to omitting them.
      approvalGates: [],
      codeReviewBlocking: true,
      skillTrust: 'untrusted',
      qaEarlyAccept: true, // task.98 schema default — required at the type level (see comment above)
    },
    outputOptions: { includeState: true },
  });

  // 1) The run must NOT die at step input-validation (the original bug surfaced as 'failed').
  assert.notEqual(
    result.status,
    'failed',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    `run failed (regression?) — status=${result.status}, error=${JSON.stringify((result as any).error ?? result)}`,
  );
  assert.equal(result.status, 'success', `expected success, got ${result.status}`);

  // 2) parseRepoUrlStep must have read the RUN INPUT via getInitData() and written the derived fields.
  const state = result.state as WorkItemPipelineState;
  assert.equal(
    state.repoUrl,
    'https://github.com/Gamaroff/syntact-dogfood.git',
    'repoUrl not echoed to state',
  );
  assert.equal(state.repoHost, 'github', 'repoHost not parsed into state');
  assert.equal(state.repoOwner, 'Gamaroff', 'repoOwner not parsed into state');
  assert.equal(state.repoName, 'syntact-dogfood', 'repoName not parsed into state');
  // 3) resolveCredentialsStep must have echoed the opaque reference (and not failed on input).
  assert.equal(state.credentialsRef, 'harness', 'credentialsRef not echoed to state');

  console.log(
    '✓ Phase -1/0 input-threading: run advanced past input-validation; state populated from run input',
  );
}

main()
  .then(cleanup)
  .catch((err) => {
    cleanup();
    console.error(err);
    process.exit(1);
  });
