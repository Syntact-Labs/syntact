/**
 * Verification harness for Story 13.6 (Task 3, AC1 / IV1 + the teardown slice of IV5/NFR8) — the
 * deny/abort FULL-TEARDOWN end-to-end proof.
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipelines/develop-story/deny-teardown.harness.ts
 *
 * Story 13.2 proved the *disposition* (`classifyCleanup({status:'bailed',terminalReason:'deny'}) ===
 * 'cleanup'`). This harness proves the *effect*: a deny/abort drives the production
 * `createCleanupHooks().onFinish` end-to-end so the per-run working dir is actually removed from disk
 * and the bound sandbox's `destroy()` actually fires (FR23). It builds a THROWAWAY workflow whose gate
 * step delegates to the real `suspendForApproval` (Story 13.2), resumes via the production
 * `resumeDevelopStoryRun` on the WARM path, then drives the real Epic-11 cleanup hook against the
 * resumed result + the denied state:
 *
 *   - IV1 (deny):  resume `{ decision:'deny' }` → terminalReason='deny' + a `deny` approvalLog entry
 *                  (13.2 contract); then `createCleanupHooks().onFinish({ status, state, requestContext })`
 *                  removes `state.workingDir` (asserted gone on disk) and calls the stub sandbox's
 *                  `destroy()` (asserted recorded).
 *   - IV1 (abort): identical with `{ decision:'abort' }`.
 *   - NFR8 (IV5):  a fake secret threaded onto `requestContext` ('gitCredential') and a forced
 *                  `destroy()` failure → cleanup still removes the dir (best-effort), the captured
 *                  warning logs carry only the error message (never the secret), and the serialized
 *                  suspend/resume state never contains the secret.
 *
 * The cleanup effect (rm + destroy), not the resume-result status label, is asserted — `bail()`
 * early-finishes as `status:'success'` in `@mastra/core` 1.38.0, and `classifyCleanup` disposes
 * 'cleanup' for `'success'` AND for `'bailed'+deny/abort`, so the teardown fires either way.
 *
 * Mirrors `approval-gate-step.harness.ts` (Story 13.2 template); imports `resumeDevelopStoryRun` +
 * `createCleanupHooks` cross-dir from `../../pipeline/workspace/`.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkflow, createStep } from '@mastra/core/workflows';
import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { RequestContext } from '@mastra/core/request-context';
import { z } from 'zod';
import { developStoryStateSchema, type DevelopStoryState } from './state';
import type { ApprovalOutcome } from '../../pipeline/gates/approval-decision';
import { suspendForApproval } from '../../pipeline/gates/approval-gate-step';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../../pipeline/workspace/resume-run';
import { createCleanupHooks } from '../../pipeline/workspace/cleanup';

const STORY_BRANCH = 'feature/story.13.6.deny-teardown-and-resume-awareness';
const GATE = 'pre-finalise';
// A sentinel "resolved secret" threaded through the run to prove it never reaches state/snapshot/logs.
const FAKE_SECRET = 'glpat-HARNESS-FAKE-SECRET-do-not-leak-0xDEADBEEF';
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-deny-teardown-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

// Module-level execution log — the gate step appends its branch so we can observe what happened.
let execLog: string[] = [];
const resetLog = () => {
  execLog = [];
};

/** Seed a real git working tree with STORY_BRANCH checked out → drives the WARM (re-attach) path.
 *  Each scenario gets its own dir so a teardown removes only its own clone. */
function seedWarmTree(label: string): string {
  const dir = path.join(tmpRoot, `warm-tree-${label}`);
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  execFileSync('git', ['init', '-b', STORY_BRANCH, dir]);
  g(['config', 'user.email', 't@t.dev']);
  g(['config', 'user.name', 'T']);
  writeFileSync(
    path.join(dir, 'sentinel.txt'),
    'per-run working dir — removed on a deny/abort teardown',
  );
  g(['add', '-A']);
  g(['commit', '-m', 'seed story work']);
  return dir;
}

const passthrough = z.object({}).passthrough();
const gateOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

const gateStep = createStep({
  id: 'hx-deny-gate',
  description: 'Throwaway gate step — delegates to suspendForApproval (the Story 13.2 primitive).',
  inputSchema: passthrough,
  outputSchema: gateOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: z.object({ decision: z.string(), note: z.string().optional() }).passthrough(),
  execute: async ({ state, setState, resumeData, suspend, bail }) => {
    const r = await suspendForApproval(
      { state: state as DevelopStoryState, setState, resumeData, suspend },
      {
        gate: GATE,
        buildPayload: () => ({ gate: GATE, summary: 'DoD ok', prUrl: 'https://example.test/pr/1' }),
        resumeLabel: 'Approve finalise?',
      },
    );
    if (resumeData === undefined) return r as never; // first pass — propagate the suspend sentinel
    const outcome = r as ApprovalOutcome;
    if (outcome.kind === 'teardown') {
      execLog.push(`teardown:${outcome.decision}`);
      return bail({ ok: false as const, blockingIssues: [`${GATE} ${outcome.decision}`] });
    }
    execLog.push(`proceed:${outcome.decision}`);
    return { ok: true as const };
  },
});

const harnessWorkflow = createWorkflow({
  id: 'hx-deny-teardown',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  .then(gateStep)
  .commit();

function buildInitialState(warmTree: string): DevelopStoryState {
  return developStoryStateSchema.parse({
    repoUrl: 'https://github.com/acme/repo.git',
    repoHost: 'github',
    repoOwner: 'acme',
    repoName: 'repo',
    baseBranch: 'develop',
    credentialsRef: 'cred-ref-harness', // a REFERENCE handle, never the resolved secret (NFR8)
    workingDir: warmTree,
    storyBranch: STORY_BRANCH,
    provisioned: true,
    currentStage: 'finalise',
    reportPath: path.join(tmpRoot, 'report.md'),
  });
}

/** Drive a fresh run to the suspend point, asserting the suspend-pass markers (13.2 AC1). */
async function startSuspended(
  workflow: ReturnType<Mastra['getWorkflow']>,
  initialState: DevelopStoryState,
) {
  const run = await workflow.createRun();
  const startResult = await run.start({
    inputData: {},
    initialState,
    outputOptions: { includeState: true },
  });
  assert.equal(startResult.status, 'suspended', `expected suspended, got ${startResult.status}`);
  const startState = startResult.state as DevelopStoryState;
  assert.equal(startState.suspendedFor, 'approval', 'suspendedFor not set on suspend pass');
  assert.ok(startState.pendingApproval, 'pendingApproval not set on suspend pass');
  return { run, snapshotState: startState };
}

/** Resume a suspended run with a teardown decision; assert the 13.2 contract; return the final state. */
async function resumeWithDecision(
  workflow: ReturnType<Mastra['getWorkflow']>,
  snapshotState: DevelopStoryState,
  runId: string,
  decision: 'deny' | 'abort',
): Promise<{ status: string; finalState: DevelopStoryState }> {
  const resumeResult = await resumeDevelopStoryRun({
    workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
    runId,
    snapshotState,
    resumeData: { decision, note: `harness ${decision}` },
    outputOptions: { includeState: true },
  });
  const finalState = resumeResult.state as DevelopStoryState;
  // 13.2 contract: the primitive SETS terminalReason + appends an approvalLog entry on a teardown decision.
  assert.equal(
    finalState.terminalReason,
    decision,
    `${decision}: terminalReason not set (13.2 contract)`,
  );
  assert.ok(
    execLog.includes(`teardown:${decision}`),
    `${decision}: gate did not take the teardown branch`,
  );
  assert.ok(
    !execLog.includes('proceed:' + decision),
    `${decision}: gate proceeded (should have torn down)`,
  );
  assert.equal(
    finalState.approvalLog.at(-1)?.decision,
    decision,
    `${decision}: approvalLog entry missing`,
  );
  return { status: resumeResult.status, finalState };
}

async function main(): Promise<void> {
  const dbPath = path.join(tmpRoot, 'harness.db');
  const mastra = new Mastra({
    workflows: { harnessWorkflow },
    storage: new LibSQLStore({ id: 'harness-storage', url: `file:${dbPath}` }),
  });
  const workflow = mastra.getWorkflow('harnessWorkflow');

  // ── Scenarios 1 & 2: deny + abort each drive a clean FULL teardown (IV1) ──
  for (const decision of ['deny', 'abort'] as const) {
    resetLog();
    const warmTree = seedWarmTree(decision);
    const { run, snapshotState } = await startSuspended(workflow, buildInitialState(warmTree));
    const { status, finalState } = await resumeWithDecision(
      workflow,
      snapshotState,
      run.runId,
      decision,
    );

    // Pre-condition: the working dir still exists right after the deny resume (teardown is the hook's job).
    assert.ok(existsSync(warmTree), `${decision}: workingDir vanished before the cleanup hook ran`);

    // Bind a stub sandbox + a real RequestContext exactly as production does (Epic 6.3 seam).
    let destroyed = false;
    const stubSandbox = {
      destroy: async () => {
        destroyed = true;
      },
    };
    const requestContext = new RequestContext();
    requestContext.set('sandbox', stubSandbox);

    // DRIVE the production lifecycle hook against the resumed result + the denied state (IV1).
    const hooks = createCleanupHooks();
    await hooks.onFinish({ status, state: finalState, requestContext } as unknown as Parameters<
      typeof hooks.onFinish
    >[0]);

    // FR23 teardown EFFECTS — the dir is gone from disk and the sandbox was destroyed.
    assert.equal(
      existsSync(warmTree),
      false,
      `${decision}: workingDir NOT removed by cleanup hook (FR23)`,
    );
    assert.equal(
      destroyed,
      true,
      `${decision}: sandbox.destroy() NOT called by cleanup hook (FR23)`,
    );
  }

  // ── Scenario 3: NFR8 — fake secret + a forced destroy() failure must not leak (IV5) ──
  resetLog();
  {
    const warmTree = seedWarmTree('nfr8');
    const { run, snapshotState } = await startSuspended(workflow, buildInitialState(warmTree));
    const { status, finalState } = await resumeWithDecision(
      workflow,
      snapshotState,
      run.runId,
      'deny',
    );

    // Thread a fake resolved secret onto requestContext (the ephemeral 6.3/NFR8 seam) — cleanupRun
    // reads ONLY 'sandbox', never the credential, so the secret must never reach its warning logs.
    const warnings: string[] = [];
    const capturingLogger = { warn: (msg: string) => warnings.push(msg) };
    const requestContext = new RequestContext();
    requestContext.set('gitCredential', { token: FAKE_SECRET });
    requestContext.set('sandbox', {
      destroy: async () => {
        throw new Error('simulated sandbox destroy failure (no secret here)');
      },
    });

    const hooks = createCleanupHooks({ logger: capturingLogger });
    await hooks.onFinish({ status, state: finalState, requestContext } as unknown as Parameters<
      typeof hooks.onFinish
    >[0]);

    // Even when destroy() throws, rm is best-effort and still removes the dir (FR23 / NFR10).
    assert.equal(
      existsSync(warmTree),
      false,
      'nfr8: workingDir NOT removed when destroy() failed (best-effort rm)',
    );
    // The forced failure produced a warning, but it carries ONLY the error message — never the secret.
    assert.ok(warnings.length > 0, 'nfr8: expected a destroy()-failure warning to be logged');
    for (const w of warnings) {
      assert.ok(!w.includes(FAKE_SECRET), `nfr8: cleanup warning leaked the secret: ${w}`);
    }
    // The serialized suspend snapshot + final state never carry the resolved secret.
    assert.ok(
      !JSON.stringify(snapshotState).includes(FAKE_SECRET),
      'nfr8: suspend snapshot leaked the secret',
    );
    assert.ok(
      !JSON.stringify(finalState).includes(FAKE_SECRET),
      'nfr8: final state leaked the secret',
    );
  }

  console.log('✅ Story 13.6 deny/abort full-teardown harness PASSED');
  console.log(
    '   deny:  terminalReason=deny,  approvalLog[deny],  workingDir removed, sandbox.destroy() fired (FR23)',
  );
  console.log(
    '   abort: terminalReason=abort, approvalLog[abort], workingDir removed, sandbox.destroy() fired (FR23)',
  );
  console.log(
    '   nfr8:  forced destroy() failure → dir still removed, warning secret-free, state secret-free (NFR8)',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 13.6 deny-teardown harness FAILED');
    console.error(`   execLog at failure: [${execLog.join(', ')}]`);
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const fn of cleanup) {
      try {
        fn();
      } catch {
        /* best-effort */
      }
    }
  });
