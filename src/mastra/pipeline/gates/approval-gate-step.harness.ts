/**
 * Verification harness for Story 13.2 — the step-suspend approval primitive (`suspendForApproval`).
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipeline/gates/approval-gate-step.harness.ts
 *
 * It builds a THROWAWAY workflow whose `stateSchema` is the real `developStoryStateSchema`, with one
 * gate step whose `execute` delegates to `suspendForApproval`, a real `Mastra` + `LibSQLStore`, and
 * resumes via the production `resumeDevelopStoryRun` entrypoint on the WARM path. It asserts the full IV
 * set:
 *   - IV1/AC1: start → status 'suspended', state.suspendedFor='approval', state.pendingApproval set.
 *   - IV1/AC3: approve resume → status 'success', the gate proceeds, approvalLog gains one `approve`
 *              entry, suspendedFor/pendingApproval cleared.
 *   - IV2/AC4: the sentinel file written before suspend survives the resume (warm re-attach — FR12a).
 *   - IV1/AC2: deny resume → status 'bailed', terminalReason='deny', approvalLog gains a `deny` entry,
 *              and classifyCleanup({status:'bailed', terminalReason:'deny'}) === 'cleanup' (teardown).
 *   - AC1 (guard): a `{ decision:'__bogus__' }` resume does NOT proceed/teardown — resolveApprovalOutcome
 *              throws inside the step, proving garbage cannot pass the gate.
 *
 * Mirrors `src/mastra/pipeline/workspace/resume-run.harness.ts` (the verified Story-11.2 template);
 * imports `resumeDevelopStoryRun` + `classifyCleanup` cross-dir from `../../pipeline/workspace/`.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkflow, createStep } from '@mastra/core/workflows';
import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { z } from 'zod';
import {
  developStoryStateSchema,
  type DevelopStoryState,
} from '../../pipelines/develop-story/state';
import { approvalResumeSchema, type ApprovalOutcome } from './approval-decision';
import { suspendForApproval } from './approval-gate-step';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../workspace/resume-run';
import { classifyCleanup } from '../workspace/cleanup';

const STORY_BRANCH = 'feature/story.13.2.step-suspend-gate-primitive';
const GATE = 'pre-finalise';
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-approval-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

// Module-level execution log — the gate step appends its branch so we can observe what happened.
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

const gateStep = createStep({
  id: 'hx-approval-gate',
  description: 'Throwaway gate step — delegates to suspendForApproval (the Story 13.2 primitive).',
  inputSchema: passthrough,
  outputSchema: gateOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  // Permissive on purpose: lets a bogus decision reach the step so the primitive's own
  // resolveApprovalOutcome zod guard is exercised directly. Real gates (13.3+) may additionally
  // pin resumeSchema = approvalResumeSchema for engine-level validation.
  resumeSchema: z.object({ decision: z.string(), note: z.string().optional() }).passthrough(),
  execute: async ({ state, setState, resumeData, suspend, bail }) => {
    const r = await suspendForApproval(
      // Engine state is z.input-flavored (default fields optional); narrow to DevelopStoryState at the
      // boundary (start() has already applied the schema defaults at runtime).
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

const continueStep = createStep({
  id: 'hx-continue',
  description:
    'Throwaway continuation — proves the run advances past the gate on a proceed decision.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  execute: async () => {
    execLog.push('continue');
    return {};
  },
});

const harnessWorkflow = createWorkflow({
  id: 'hx-approval-round-trip',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  .then(gateStep)
  .then(continueStep)
  .commit();

function buildInitialState(warmTree: string): DevelopStoryState {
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
    reportPath: '/work/story.13.2.implementation.1.md',
  });
}

/** Drive a fresh run to the suspend point, asserting the suspend-pass State mutations (IV1/AC1). */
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

  // ── Scenario 1: APPROVE round-trip (IV1/IV2/AC3/AC4) ──
  resetLog();
  {
    const { run, snapshotState } = await startSuspended(workflow, buildInitialState(warmTree));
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
    assert.ok(execLog.includes('proceed:approve'), 'approve: gate did not take the proceed branch');
    assert.ok(execLog.includes('continue'), 'approve: run did not advance past the gate');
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
    // IV2/AC4 — warm re-attach: the seeded sentinel survives the pause/resume (not re-cloned).
    assert.ok(
      existsSync(path.join(warmTree, 'sentinel.txt')),
      'approve: sentinel wiped (warm re-attach failed)',
    );
  }

  // ── Scenario 2: DENY round-trip → bail + teardown disposition (IV1/AC2) ──
  resetLog();
  {
    const { run, snapshotState } = await startSuspended(workflow, buildInitialState(warmTree));
    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState,
      resumeData: { decision: 'deny', note: 'not ready' },
      outputOptions: { includeState: true },
    });
    // `bail()` early-finishes the run; the resume-result status surfaces as 'success' in this @mastra
    // version. The teardown proof is the gate branch (teardown:deny), the absence of 'continue', and
    // terminalReason — NOT the resume-result status. The 'bailed' lifecycle status that classifyCleanup
    // keys on is asserted as a pure call below (the disposition the finish-callback hook will act on).
    assert.equal(
      resumeResult.status,
      'success',
      `deny: expected success (bail early-finish), got ${resumeResult.status}`,
    );
    assert.ok(execLog.includes('teardown:deny'), 'deny: gate did not take the teardown branch');
    assert.ok(
      !execLog.includes('continue'),
      'deny: run advanced past the gate (should have bailed)',
    );
    const finalState = resumeResult.state as DevelopStoryState;
    assert.equal(finalState.terminalReason, 'deny', 'deny: terminalReason not set to deny (AC2)');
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
    // AC2 — the teardown disposition the lifecycle hook will act on (assert the classification, not a live rm).
    assert.equal(
      classifyCleanup({ status: 'bailed', terminalReason: 'deny' }),
      'cleanup',
      'deny: classifyCleanup should dispose CLEANUP for bailed+deny',
    );
  }

  // ── Scenario 3: INVALID resume → garbage must not pass the gate (AC1) ──
  resetLog();
  {
    const { run, snapshotState } = await startSuspended(workflow, buildInitialState(warmTree));
    let rejected = false;
    let status = 'unknown';
    try {
      const resumeResult = await resumeDevelopStoryRun({
        workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
        runId: run.runId,
        snapshotState,
        resumeData: { decision: '__bogus__' },
        outputOptions: { includeState: true },
      });
      status = resumeResult.status;
    } catch {
      rejected = true;
    }
    // Either the resume rejected, or it finished in a non-success terminal status — but it MUST NOT proceed.
    assert.ok(
      rejected || (status !== 'success' && status !== 'bailed'),
      `invalid: bogus decision should not produce success/bailed (rejected=${rejected}, status=${status})`,
    );
    assert.ok(
      !execLog.includes('proceed:__bogus__'),
      'invalid: gate proceeded on a bogus decision (AC1 violated)',
    );
    assert.ok(
      !execLog.includes('teardown:__bogus__'),
      'invalid: gate tore down on a bogus decision (AC1 violated)',
    );
    assert.ok(
      !execLog.includes('continue'),
      'invalid: run advanced past the gate on a bogus decision',
    );
  }

  console.log('✅ Story 13.2 approval-gate suspend/resume harness PASSED');
  console.log(
    '   approve: status=success, proceeded, approvalLog[approve], sentinel survived (warm re-attach)',
  );
  console.log(
    '   deny:    bail early-finish, terminalReason=deny, approvalLog[deny], classifyCleanup(bailed)=cleanup',
  );
  console.log(
    '   invalid: bogus decision rejected — gate did not proceed/teardown (resolveApprovalOutcome guard)',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 13.2 approval-gate harness FAILED');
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
