/**
 * Verification harness for Story 13.4 — the cross-cutting `on-halt` gate (`suspendOnHalt`).
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipeline/gates/on-halt-gate-step.harness.ts
 *
 * It builds a THROWAWAY `.dountil` workflow whose `stateSchema` is the real `developStoryStateSchema`,
 * with a body step that replicates the qa-loop cap-HALT branch (delegating to `suspendOnHalt`), a real
 * `Mastra` + `LibSQLStore`, and resumes via the production `resumeDevelopStoryRun` entrypoint on the WARM
 * path. It asserts the full IV set:
 *   - IV1/AC1 (active, continue): start → status 'suspended', suspendedFor='approval',
 *       pendingApproval.gate='on-halt', payload carries the escalation string; resume {decision:'continue'}
 *       → run advances past the halt ('advanced' recorded), approvalLog gains one `continue` entry,
 *       pending markers cleared.
 *   - IV1/AC1 (active, abort): resume {decision:'abort'} → bail (no 'advanced'), terminalReason='abort',
 *       approvalLog gains an `abort` entry, classifyCleanup({status:'bailed', terminalReason:'abort'})==='cleanup'.
 *   - IV2/IV3/AC3 (gate-unset baseline): approvalGates:[] → the cap HALT does NOT suspend (never
 *       'suspended'), terminalReason='halt', qaHalted===true, the loop exits at the bound, approvalLog empty.
 *
 * Mirrors `approval-gate-step.harness.ts` (the verified Story-13.2 template); imports
 * `resumeDevelopStoryRun` + `classifyCleanup` cross-dir from `../../pipeline/workspace/`.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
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
import { onHaltResumeSchema } from './on-halt-decision';
import { suspendOnHalt } from './on-halt-gate-step';
import { shouldExitQaLoop, MAX_QA_CYCLES } from '../loops/qa-loop-check';
import type { ApprovalLogEntry, PendingApproval } from './approval-decision';
import { renderApprovalRequestComment, renderApprovalDecisionRows } from './approval-transport';
import { postIssueCommentHook, TRACKER_MARKERS } from '../tracker/tracker-hooks';
import {
  bootstrapReport,
  appendApprovalDecisions,
} from '../../tools/develop-story/implementation-report';
import type { TrackerAdapter } from '../tracker/tracker-adapter';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../workspace/resume-run';
import { classifyCleanup } from '../workspace/cleanup';

const STORY_BRANCH = 'feature/story.13.4.on-halt-gate';
const GATE = 'on-halt';
const CAP_ESCALATION = `## QA Escalation — Cycle cap reached (${MAX_QA_CYCLES})`;
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-onhalt-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

// Module-level execution log — the body/continuation steps append so we can observe what happened.
let execLog: string[] = [];
// Story 13.5 — optional transport+audit closures the body spreads into `suspendOnHalt`'s opts. Default
// EMPTY ⇒ byte-identical Story-13.4 behaviour (Scenarios 1-3 exercise the no-closure baseline).
let transportClosures: {
  onSuspend?: (pending: PendingApproval) => Promise<void>;
  onResolve?: (entry: ApprovalLogEntry) => Promise<void>;
} = {};
const resetLog = () => {
  execLog = [];
  transportClosures = {};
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
const qaBodyOutputSchema = z.object({
  qaCycleCount: z.number().int(),
  qaHalted: z.boolean(),
  lastQaGate: z.string(),
});

/**
 * Throwaway body replicating the qa-loop cap-HALT branch: it unconditionally treats this cycle as the
 * cap and delegates to `suspendOnHalt` (stage 'qa-loop-body', site 'qa-cap'). Mirrors the uniform
 * 4-branch edit in qa-loop-body-step.ts.
 */
const capHaltBody = createStep({
  id: 'hx-onhalt-cap-body',
  description:
    'Throwaway qa-loop cap-HALT body — delegates to suspendOnHalt (the Story 13.4 helper).',
  inputSchema: passthrough,
  outputSchema: qaBodyOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: onHaltResumeSchema,
  execute: async ({ state, setState, resumeData, suspend, bail }) => {
    const s = state as DevelopStoryState;
    const cycleNum = (s.qaCycleCount ?? 0) + 1;
    const qaGate = 'NONE';
    const haltedOutput = { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: qaGate };
    const r = await suspendOnHalt(
      { state: s, setState, resumeData, suspend },
      {
        stage: 'qa-loop-body',
        site: 'qa-cap',
        escalation: CAP_ESCALATION,
        resumeLabel: 'Stuck run (QA) — continue / override / abort?',
        ...transportClosures, // Story 13.5 — empty by default (byte-compat); set in the transport scenario.
      },
    );
    if (r.kind === 'suspend') {
      execLog.push('suspend');
      return r.suspend as never;
    }
    if (r.kind === 'teardown') {
      execLog.push(`teardown:${r.decision}`);
      return bail(haltedOutput);
    }
    if (r.kind === 'proceed') {
      execLog.push(`proceed:${r.decision}`);
      await setState({ ...r.state, qaCycleCount: cycleNum, qaHalted: true, lastQaGate: qaGate });
      return haltedOutput;
    }
    // r.kind === 'halt' — gate inactive: preserve path with explicit terminalReason:'halt' (IV2).
    execLog.push('halt');
    await setState({
      ...s,
      qaCycleCount: cycleNum,
      qaHalted: true,
      lastQaGate: qaGate,
      terminalReason: 'halt',
    });
    return haltedOutput;
  },
});

const continueStep = createStep({
  id: 'hx-onhalt-continue',
  description:
    'Throwaway continuation — proves the run advances past the halt on a proceed decision.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  execute: async () => {
    execLog.push('advanced');
    return {};
  },
});

// `.dountil` re-enters the cap-HALT body until shouldExitQaLoop (state.qaHalted === true). The body
// sets qaHalted on the halt/proceed paths (loop exits → continuation runs) or suspends (active first
// pass) or bails (abort). Mirrors the real spine `.dountil(qaLoopBodyStep, ({state}) => shouldExitQaLoop(state))`.
const harnessWorkflow = createWorkflow({
  id: 'hx-onhalt-round-trip',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  .dountil(capHaltBody, async ({ state }) => shouldExitQaLoop(state as DevelopStoryState))
  .then(continueStep)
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
    currentStage: 'qa-loop-body',
    reportPath: '/work/story.13.4.implementation.1.md',
    approvalGates,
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
  const payload = startState.pendingApproval?.payload as { escalation?: string } | undefined;
  assert.equal(
    payload?.escalation,
    CAP_ESCALATION,
    'suspend payload must carry the escalation string (AC2)',
  );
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

  // ── Scenario 1: on-halt ACTIVE / continue (IV1/AC1/AC4) ──
  resetLog();
  {
    const { run, snapshotState } = await startSuspended(
      workflow,
      buildInitialState(warmTree, ['on-halt']),
    );
    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState,
      resumeData: { decision: 'continue' },
      outputOptions: { includeState: true },
    });
    assert.equal(
      resumeResult.status,
      'success',
      `continue: expected success, got ${resumeResult.status}`,
    );
    assert.ok(
      execLog.includes('proceed:continue'),
      'continue: body did not take the proceed branch',
    );
    assert.ok(execLog.includes('advanced'), 'continue: run did not advance past the halt');
    const finalState = resumeResult.state as DevelopStoryState;
    assert.equal(
      finalState.suspendedFor,
      undefined,
      'continue: suspendedFor not cleared on resume',
    );
    assert.equal(
      finalState.pendingApproval,
      undefined,
      'continue: pendingApproval not cleared on resume',
    );
    assert.notEqual(
      finalState.terminalReason,
      'halt',
      'continue: must NOT preserve-as-halt on a proceed (NFR1/AC4)',
    );
    assert.equal(
      finalState.approvalLog.length,
      1,
      'continue: approvalLog should have exactly one entry',
    );
    assert.equal(
      finalState.approvalLog[0].decision,
      'continue',
      'continue: approvalLog entry decision mismatch',
    );
    assert.equal(finalState.approvalLog[0].gate, GATE, 'continue: approvalLog entry gate mismatch');
  }

  // ── Scenario 2: on-halt ACTIVE / abort (IV1/AC1) ──
  resetLog();
  {
    const { run, snapshotState } = await startSuspended(
      workflow,
      buildInitialState(warmTree, ['on-halt']),
    );
    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState,
      resumeData: { decision: 'abort', note: 'tearing down' },
      outputOptions: { includeState: true },
    });
    // `bail()` early-finishes the run; the resume-result status surfaces as 'success' in this @mastra
    // version. The teardown proof is the body branch (teardown:abort), the absence of 'advanced', and
    // terminalReason — NOT the resume-result status. The 'bailed' lifecycle status classifyCleanup keys
    // on is asserted as a pure call below.
    assert.equal(
      resumeResult.status,
      'success',
      `abort: expected success (bail early-finish), got ${resumeResult.status}`,
    );
    assert.ok(execLog.includes('teardown:abort'), 'abort: body did not take the teardown branch');
    assert.ok(
      !execLog.includes('advanced'),
      'abort: run advanced past the halt (should have bailed)',
    );
    const finalState = resumeResult.state as DevelopStoryState;
    assert.equal(
      finalState.terminalReason,
      'abort',
      'abort: terminalReason not set to abort (AC1)',
    );
    assert.equal(finalState.suspendedFor, undefined, 'abort: suspendedFor not cleared on resume');
    assert.equal(
      finalState.approvalLog.length,
      1,
      'abort: approvalLog should have exactly one entry',
    );
    assert.equal(
      finalState.approvalLog[0].decision,
      'abort',
      'abort: approvalLog entry decision mismatch',
    );
    assert.equal(
      classifyCleanup({ status: 'bailed', terminalReason: 'abort' }),
      'cleanup',
      'abort: classifyCleanup should dispose CLEANUP for bailed+abort (FR23)',
    );
  }

  // ── Scenario 3: gate-UNSET baseline → never suspends, preserves D2 halt (IV2/IV3/AC3) ──
  resetLog();
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, []),
      outputOptions: { includeState: true },
    });
    assert.notEqual(
      startResult.status,
      'suspended',
      'gate-unset: must NOT suspend with on-halt absent (AC3)',
    );
    assert.ok(
      execLog.includes('halt'),
      'gate-unset: body did not take the inactive D2 halt branch',
    );
    assert.ok(
      !execLog.includes('suspend'),
      'gate-unset: body suspended despite an empty approvalGates',
    );
    const finalState = startResult.state as DevelopStoryState;
    assert.equal(
      finalState.terminalReason,
      'halt',
      'gate-unset: terminalReason must be halt (IV2)',
    );
    assert.equal(finalState.qaHalted, true, 'gate-unset: qaHalted must be true (IV2)');
    assert.equal(
      finalState.approvalLog.length,
      0,
      'gate-unset: approvalLog must be empty (no decision recorded)',
    );
  }

  // ── Scenario 4: Story 13.5 transport+audit seam through suspendOnHalt (issue-comment path) ──
  resetLog();
  {
    // Recording stub adapter — on-halt has no PR ref, so the issue-comment hook is exercised.
    const recorded: Array<{ marker: string; body: string }> = [];
    const noop = async (): Promise<void> => {};
    const stub: TrackerAdapter = {
      provider: 'none',
      signalStart: noop,
      transitionStatus: noop,
      setPriority: noop,
      openPR: async () => ({ url: '' }),
      postPRComment: noop,
      postIssueComment: async ({ marker, body }) => {
        recorded.push({ marker, body });
      },
      closeIssue: noop,
      moveBoard: noop,
    };
    const reportDir = path.join(tmpRoot, 'story.13.4-transport');
    mkdirSync(reportDir, { recursive: true });
    const reportPath = bootstrapReport({
      storyDirAbs: reportDir,
      epicId: '13',
      storyId: '4',
      startedAt: '2026-06-12T00:00:00.000Z',
    });
    transportClosures = {
      onSuspend: async (pending) =>
        postIssueCommentHook(stub, undefined, {
          issueRef: 'story-13.4',
          marker: TRACKER_MARKERS.approvalRequested,
          body: renderApprovalRequestComment(pending, {
            resumeLabel: 'on-halt — continue / abort?',
          }),
        }),
      onResolve: async (entry) =>
        appendApprovalDecisions({ reportPath, rows: renderApprovalDecisionRows([entry]) }),
    };

    const { run, snapshotState } = await startSuspended(
      workflow,
      buildInitialState(warmTree, ['on-halt']),
    );
    // onSuspend fired exactly once → one issue comment carrying the on-halt gate name.
    assert.equal(recorded.length, 1, '13.5/on-halt: expected exactly one issue comment on suspend');
    assert.equal(
      recorded[0].marker,
      TRACKER_MARKERS.approvalRequested,
      '13.5/on-halt: marker mismatch',
    );
    assert.match(recorded[0].body, /on-halt/, '13.5/on-halt: comment missing the gate name');

    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState,
      resumeData: { decision: 'continue' },
      outputOptions: { includeState: true },
    });
    assert.equal(resumeResult.status, 'success', '13.5/on-halt: continue resume should succeed');
    // onResolve fired on resume → the temp report gained an on-halt ## Approvals row.
    const reportText = readFileSync(reportPath, 'utf8');
    assert.match(
      reportText,
      /\*\*on-halt\*\* · continue/,
      '13.5/on-halt: report missing the on-halt approval row',
    );
  }

  console.log('✅ Story 13.4 on-halt-gate suspend/resume harness PASSED');
  console.log(
    '   continue: suspended → proceed advances past halt, approvalLog[continue], no terminalReason=halt (NFR1)',
  );
  console.log(
    '   abort:    bail early-finish, terminalReason=abort, approvalLog[abort], classifyCleanup(bailed,abort)=cleanup',
  );
  console.log(
    '   unset:    never suspended, terminalReason=halt, qaHalted=true, approvalLog empty (D2 baseline preserved)',
  );
  console.log(
    '   13.5 seam: onSuspend posts one issue comment, onResolve appends an on-halt ## Approvals row',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 13.4 on-halt-gate harness FAILED');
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
