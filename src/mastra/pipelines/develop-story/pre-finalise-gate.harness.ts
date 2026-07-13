/**
 * Verification harness for Story 13.3 — the `pre-finalise` gate wired into the finalise stage.
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipelines/develop-story/pre-finalise-gate.harness.ts
 *
 * Mirrors `approval-gate-step.harness.ts`: a THROWAWAY workflow whose `stateSchema` is the real
 * `developStoryStateSchema`, with a `gateStep` that REPLICATES `finaliseStep`'s gate branch (delegating
 * to `suspendForApproval` with `buildPreFinalisePayload`), then a STUB finalise body (`finaliseBodyStub`
 * → pushes `'accept-ran'`, the accept proxy) and a STUB tracker-close (`closeTrackerStub` → pushes
 * `'tracker-closed'`, the Stage-8 proxy). A real `Mastra` + `LibSQLStore`; resume via the production
 * `resumeDevelopStoryRun` entrypoint on the WARM path. No real `finaliseAgent` (no model call). It asserts:
 *   - APPROVE (IV1/AC1/AC2): start → 'suspended', suspendedFor='approval', pendingApproval.gate=
 *     'pre-finalise', payload carries prUrl + dodSummary; resume approve → 'success', execLog has
 *     'accept-ran' + 'tracker-closed', approvalLog[approve], pending markers cleared.
 *   - DENY (IV2/AC3): resume deny → execLog has NEITHER 'accept-ran' NOR 'tracker-closed' (un-accepted,
 *     tracker untouched), terminalReason='deny', approvalLog[deny], classifyCleanup(bailed,deny)='cleanup'.
 *   - GATE-UNSET (IV3): start with approvalGates:[] → never 'suspended', execLog has 'accept-ran'
 *     directly, approvalLog empty (the autonomous FR19 baseline).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkflow, createStep } from '@mastra/core/workflows';
import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { z } from 'zod';
import { developStoryStateSchema, type DevelopStoryState } from './state';
import { approvalResumeSchema, type ApprovalOutcome } from '../../pipeline/gates/approval-decision';
import { gatesForStage } from '../../pipeline/gates/approval-gates';
import { suspendForApproval } from '../../pipeline/gates/approval-gate-step';
import { buildPreFinalisePayload } from '../../pipeline/gates/payloads/pre-finalise-payload';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../../pipeline/workspace/resume-run';
import { classifyCleanup } from '../../pipeline/workspace/cleanup';

const STORY_BRANCH = 'feature/story.13.3.pre-finalise-gate';
const GATE = 'pre-finalise';
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-pre-finalise-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

// Module-level execution log — the steps append so we can observe exactly what ran.
let execLog: string[] = [];
const resetLog = () => {
  execLog = [];
};

/** Seed a real git working tree with STORY_BRANCH checked out → drives the WARM (re-attach) path. */
function seedWarmTree(): string {
  const dir = path.join(tmpRoot, 'warm-tree');
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  execFileSync('git', ['init', '-b', STORY_BRANCH, dir]);
  g(['config', 'user.email', 't@t.dev']);
  g(['config', 'user.name', 'T']);
  writeFileSync(path.join(dir, 'sentinel.txt'), 'in-progress work — survives a warm re-attach');
  g(['add', '-A']);
  g(['commit', '-m', 'seed story work']);
  return dir;
}

const passthrough = z.object({}).passthrough();
const gateOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Replicates finaliseStep's gate branch: when `pre-finalise` is active, delegate to suspendForApproval;
 * deny → bail (downstream accept/tracker-close never run); approve / gate-unset → ok:true, downstream runs.
 */
const gateStep = createStep({
  id: 'hx-pre-finalise-gate',
  description: 'Throwaway gate step — replicates finaliseStep pre-finalise branch (Story 13.3).',
  inputSchema: passthrough,
  outputSchema: gateOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: approvalResumeSchema,
  execute: async ({ state, setState, resumeData, suspend, bail }) => {
    if (
      gatesForStage('finalise', (state as DevelopStoryState).approvalGates).includes('pre-finalise')
    ) {
      const r = await suspendForApproval(
        { state: state as DevelopStoryState, setState, resumeData, suspend },
        {
          gate: GATE,
          buildPayload: () => buildPreFinalisePayload(state as DevelopStoryState),
          resumeLabel: 'Approve finalise — accept story, comment DoD, close tracker?',
        },
      );
      if (resumeData === undefined) return r as never; // first pass — propagate the suspend sentinel
      const outcome = r as ApprovalOutcome;
      if (outcome.kind === 'teardown') {
        execLog.push(`teardown:${outcome.decision}`);
        return bail({ ok: false as const, blockingIssues: [`${GATE} ${outcome.decision}`] });
      }
      // proceed (approve) → fall through; downstream stub body runs.
    }
    return { ok: true as const };
  },
});

/** Stub finalise body — the accept-write proxy. Pushing 'accept-ran' stands in for status:accepted. */
const finaliseBodyStub = createStep({
  id: 'hx-finalise-body',
  description:
    'Throwaway accept proxy — proves the accept-write runs only past an approve / gate-unset.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  execute: async () => {
    execLog.push('accept-ran');
    return {};
  },
});

/** Stub Stage-8 tracker-close — the closeIssueHook proxy. 'tracker-closed' ⇒ the tracker side-effect fired. */
const closeTrackerStub = createStep({
  id: 'hx-close-tracker',
  description:
    'Throwaway tracker-close proxy — must NEVER run on a deny (bail short-circuits the spine).',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  execute: async () => {
    execLog.push('tracker-closed');
    return {};
  },
});

const harnessWorkflow = createWorkflow({
  id: 'hx-pre-finalise-round-trip',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  .then(gateStep)
  .then(finaliseBodyStub)
  .then(closeTrackerStub)
  .commit();

function buildInitialState(warmTree: string, approvalGates: string[]): DevelopStoryState {
  return developStoryStateSchema.parse({
    repoUrl: 'https://github.com/acme/repo.git',
    repoHost: 'github',
    repoOwner: 'acme',
    repoName: 'repo',
    baseBranch: 'develop',
    credentialsRef: 'cred-ref-harness',
    workingDir: warmTree,
    storyBranch: STORY_BRANCH,
    provisioned: true,
    currentStage: 'finalise',
    reportPath: '/work/story.13.3.implementation.1.md',
    epicId: '13',
    storyId: '3',
    prUrl: 'https://example.test/pr/1',
    lastQaGate: 'PASS',
    approvalGates,
  });
}

/** Drive a fresh run to the suspend point, asserting the suspend-pass State mutations + payload (IV1/AC1). */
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
  assert.equal(startState.suspendedFor, 'approval', 'suspendedFor not set on suspend pass (AC1)');
  assert.ok(startState.pendingApproval, 'pendingApproval not set on suspend pass (AC1)');
  assert.equal(startState.pendingApproval?.gate, GATE, 'pendingApproval.gate mismatch (AC1)');
  const payload = startState.pendingApproval?.payload as Record<string, unknown> | undefined;
  assert.ok(payload, 'pendingApproval.payload missing (AC1)');
  assert.equal(
    payload?.prUrl,
    'https://example.test/pr/1',
    'payload.prUrl not echoed from State (AC1)',
  );
  assert.equal(typeof payload?.dodSummary, 'string', 'payload.dodSummary missing (AC1)');
  assert.ok((payload?.dodSummary as string).length > 0, 'payload.dodSummary empty (AC1)');
  return { run, snapshotState: startState };
}

async function main(): Promise<void> {
  const warmTree = seedWarmTree();
  const dbPath = path.join(tmpRoot, 'harness.db');

  const mastra = new Mastra({
    workflows: { harnessWorkflow },
    storage: new LibSQLStore({ id: 'harness-storage', url: `file:${dbPath}` }),
  });
  const workflow = mastra.getWorkflow('harnessWorkflow');

  // ── Scenario 1: APPROVE round-trip (IV1/AC1/AC2) ──
  resetLog();
  {
    const { run, snapshotState } = await startSuspended(
      workflow,
      buildInitialState(warmTree, [GATE]),
    );
    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState,
      resumeData: { decision: 'approve' },
      outputOptions: { includeState: true },
    });
    assert.equal(
      resumeResult.status,
      'success',
      `approve: expected success, got ${resumeResult.status}`,
    );
    assert.ok(execLog.includes('accept-ran'), 'approve: finalise body (accept) did not run');
    assert.ok(execLog.includes('tracker-closed'), 'approve: tracker-close did not run');
    const finalState = resumeResult.state as DevelopStoryState;
    assert.equal(finalState.suspendedFor, undefined, 'approve: suspendedFor not cleared on resume');
    assert.equal(
      finalState.pendingApproval,
      undefined,
      'approve: pendingApproval not cleared on resume',
    );
    assert.equal(
      finalState.approvalLog.length,
      1,
      'approve: approvalLog should have exactly one entry',
    );
    assert.equal(
      finalState.approvalLog[0].decision,
      'approve',
      'approve: approvalLog entry decision mismatch',
    );
    assert.equal(finalState.approvalLog[0].gate, GATE, 'approve: approvalLog entry gate mismatch');
  }

  // ── Scenario 2: DENY round-trip → un-accepted, tracker untouched, teardown (IV2/AC3) ──
  resetLog();
  {
    const { run, snapshotState } = await startSuspended(
      workflow,
      buildInitialState(warmTree, [GATE]),
    );
    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState,
      resumeData: { decision: 'deny', note: 'hold' },
      outputOptions: { includeState: true },
    });
    // `bail()` early-finishes the run; the resume-result status surfaces as 'success' in this @mastra
    // version. The teardown proof is the gate branch (teardown:deny), the ABSENCE of accept-ran /
    // tracker-closed, and terminalReason — NOT the resume-result status. [approval-gate-step.harness.ts:205-222]
    assert.equal(
      resumeResult.status,
      'success',
      `deny: expected success (bail early-finish), got ${resumeResult.status}`,
    );
    assert.ok(execLog.includes('teardown:deny'), 'deny: gate did not take the teardown branch');
    assert.ok(
      !execLog.includes('accept-ran'),
      'deny: finalise body ran (story should be un-accepted — AC3/IV2)',
    );
    assert.ok(
      !execLog.includes('tracker-closed'),
      'deny: tracker-close ran (tracker should be untouched — AC3/IV2)',
    );
    const finalState = resumeResult.state as DevelopStoryState;
    assert.equal(finalState.terminalReason, 'deny', 'deny: terminalReason not set to deny (AC3)');
    assert.equal(finalState.suspendedFor, undefined, 'deny: suspendedFor not cleared on resume');
    assert.equal(
      finalState.approvalLog.length,
      1,
      'deny: approvalLog should have exactly one entry',
    );
    assert.equal(
      finalState.approvalLog[0].decision,
      'deny',
      'deny: approvalLog entry decision mismatch',
    );
    // FR23 disposition the lifecycle hook will act on (assert the classification, not a live rm).
    assert.equal(
      classifyCleanup({ status: 'bailed', terminalReason: 'deny' }),
      'cleanup',
      'deny: classifyCleanup should dispose CLEANUP for bailed+deny',
    );
  }

  // ── Scenario 3: GATE-UNSET baseline → no suspend, body runs directly (IV3/FR19) ──
  resetLog();
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, []),
      outputOptions: { includeState: true },
    });
    assert.notEqual(startResult.status, 'suspended', 'gate-unset: run must NOT suspend (FR19/IV3)');
    assert.ok(
      execLog.includes('accept-ran'),
      'gate-unset: finalise body did not run directly (FR19/IV3)',
    );
    assert.ok(
      execLog.includes('tracker-closed'),
      'gate-unset: tracker-close did not run (FR19/IV3)',
    );
    const finalState = startResult.state as DevelopStoryState;
    assert.equal(
      finalState.approvalLog.length,
      0,
      'gate-unset: approvalLog should stay empty (no gate fired)',
    );
    assert.equal(finalState.suspendedFor, undefined, 'gate-unset: suspendedFor should be unset');
  }

  console.log('✅ Story 13.3 pre-finalise gate suspend/resume harness PASSED');
  console.log(
    '   approve:   status=success, accept-ran + tracker-closed, approvalLog[approve], pending cleared',
  );
  console.log(
    '   deny:      bail early-finish, NO accept-ran / NO tracker-closed, terminalReason=deny, classifyCleanup(bailed)=cleanup',
  );
  console.log(
    '   gate-unset: never suspended, accept-ran ran directly, approvalLog empty (FR19 baseline)',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 13.3 pre-finalise gate harness FAILED');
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
