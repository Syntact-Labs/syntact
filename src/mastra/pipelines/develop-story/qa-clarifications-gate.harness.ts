/**
 * Verification harness for Story 13.8 — the `qa-clarifications` gate (FR28).
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipelines/develop-story/qa-clarifications-gate.harness.ts
 *
 * It builds a THROWAWAY workflow whose `stateSchema` is the real `developStoryStateSchema`, composing a
 * gate stub that replicates `qaLoopBodyStep`'s Task-4 two-suspend-point logic (qa-gate after the qa-story
 * agent, qa-fix after the qa-fix agent) over STUB qa-story / qa-fix outputs (no `qaStoryAgent`/`qaFixAgent`
 * model call, no real git) UNDER `.dountil` — exactly as the spine composes the QA loop
 * (`develop-story-workflow.ts:149`). It uses a real `Mastra` + `LibSQLStore` and resumes via the
 * production `resumeDevelopStoryRun` entrypoint, exercising the THREE design risks of this story
 * (loop-body suspend + counter idempotency + multi-point disambiguation) across five scenarios:
 *
 *   - WAIVER-GRANTED (IV1/AC2): FAIL gate + ≥1 qa-gate clarification suspends at point 'qa-gate'; a waiver
 *     resume { approver, reason } makes the gate WAIVED, isQaGateExit true, the loop exits, approvalLog has
 *     one entry, the approver is recorded, qaResumePoint/markers cleared, and the counter is NOT
 *     re-incremented (the highest-risk loop-body-suspend + idempotency unknown). If this fails, STOP and
 *     take the documented dedicated-linear-step fallback before wiring production.
 *   - WAIVER-REJECTED (IV1/AC2): the same suspend resumed with a bare { decision:'approve' } keeps the gate
 *     FAIL and does NOT exit as WAIVED.
 *   - FIX-APPROACH (IV2/AC1): a non-exit gate + a qa-fix output with ≥1 clarification suspends at point
 *     'qa-fix'; resume with answers records the approach and the cycle continues past commit/push.
 *   - CLEAN-PASS (IV3/AC3): a PASS gate with zero clarifications never suspends; the cycle exits via the
 *     R3-19 gate-exit check; approvalLog stays empty.
 *   - GATE-UNSET (IV4/AC6): approvalGates [] with a non-empty stub clarifications never suspends; the
 *     counter increments exactly once; the new State fields stay unset; approvalLog stays empty (D1).
 *
 * Mirrors `review-clarifications-gate.harness.ts` (the verified Story-13.7 template) but composes under
 * `.dountil` instead of `.branch`; imports `resumeDevelopStoryRun` cross-dir from `../../pipeline/workspace/`.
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
import { appendApprovalLog } from '../../pipeline/gates/approval-decision';
import { suspendForApproval } from '../../pipeline/gates/approval-gate-step';
import { gatesForStage } from '../../pipeline/gates/approval-gates';
import { CLARIFICATION_REQUEST_MARKER } from '../../pipeline/gates/clarification-surface';
import { makeClarificationOnSuspend } from '../../pipeline/gates/clarification-transport';
import {
  buildQaClarificationsPayload,
  qaClarificationsResumeSchema,
  extractAnswers,
  applyWaiverDecision,
} from '../../pipeline/gates/payloads/qa-clarifications-payload';
import { isQaGateExit, shouldExitQaLoop } from '../../pipeline/loops/qa-loop-check';
import type { QaGate } from '../../agents/shared/qa-gate-output';
import type { Clarification } from '../../agents/shared/clarification';
import type { TrackerAdapter } from '../../pipeline/tracker/tracker-adapter';
import { postIssueCommentHook, postPRCommentHook } from '../../pipeline/tracker/tracker-hooks';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../../pipeline/workspace/resume-run';

const STORY_BRANCH = 'feature/story.13.8.qa-clarifications-gate';
const GATE = 'qa-clarifications';
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-qa-clar-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

// ── Module-level scenario knobs + observation log ──
let stubGate: QaGate;
let stubGateClarifications: Clarification[] = [];
let stubFixClarifications: Clarification[] = [];
let committedCycles = 0; // incremented at the stub commit/push tail — proves the cycle reached Step 9
let recordedFixAnswers: { question: string; answer: string }[] = []; // answers threaded into the fix
// Task 31 — records tracker comments the onSuspend transport posts via the REAL posting hooks against the
// stub adapter, proving the QA questions reach the PR (and that both suspend points share one upsert marker).
type TrackerCall = { kind: 'pr' | 'issue'; ref: string; marker: string; body: string };
let trackerCalls: TrackerCall[] = [];
const resetScenario = (opts: {
  gate: QaGate;
  gateClarifications: Clarification[];
  fixClarifications: Clarification[];
}) => {
  stubGate = opts.gate;
  stubGateClarifications = opts.gateClarifications;
  stubFixClarifications = opts.fixClarifications;
  committedCycles = 0;
  recordedFixAnswers = [];
  trackerCalls = [];
};

/** Recording stub adapter — the two comment methods log; the rest are inert no-ops (never called here). */
const stubTrackerAdapter = {
  provider: 'none',
  signalStart: async () => {},
  transitionStatus: async () => {},
  setPriority: async () => {},
  openPR: async () => ({ url: '' }),
  postPRComment: async (input: { pr: { url: string }; marker: string; body: string }) => {
    trackerCalls.push({ kind: 'pr', ref: input.pr.url, marker: input.marker, body: input.body });
  },
  postIssueComment: async (input: { issueRef: string; marker: string; body: string }) => {
    trackerCalls.push({
      kind: 'issue',
      ref: input.issueRef,
      marker: input.marker,
      body: input.body,
    });
  },
  closeIssue: async () => {},
  moveBoard: async () => {},
} as unknown as TrackerAdapter;

/** Task 31 — the shared onSuspend used at both QA suspend points (PR exists at QA time ⇒ PR comments). */
const makeQaOnSuspend = (state: DevelopStoryState, resumeLabel: string) =>
  makeClarificationOnSuspend(
    { prUrl: state.prUrl, issueRef: state.trackerIssueRef ?? '' },
    {
      adapter: stubTrackerAdapter,
      postPRComment: postPRCommentHook,
      postIssueComment: postIssueCommentHook,
      resumeLabel,
    },
  );

const Q: Clarification[] = [
  {
    question: 'Waive the high-severity finding or fix it?',
    header: 'Waiver',
    options: [
      { label: 'waive', description: 'accept the risk with an attributable waiver' },
      { label: 'fix', description: 'address it in this cycle' },
    ],
  },
];

const FIX_Q: Clarification[] = [
  {
    question: 'Which fix approach for the failing auth test?',
    header: 'Approach',
    options: [
      { label: 'mock', description: 'mock the dependency' },
      { label: 'integration', description: 'wire a real integration fixture' },
    ],
  },
];

/** Build a minimal-but-valid QaGate fixture for the requested verdict + issues. */
function makeGate(verdict: 'PASS' | 'FAIL', issues: QaGate['top_issues']): QaGate {
  return {
    schema: 1,
    story: '13.8',
    story_title: 'qa-clarifications gate',
    gate: verdict,
    status_reason:
      verdict === 'PASS' ? 'all checks within thresholds' : 'high-severity issue present',
    reviewer: 'QA Story Agent',
    updated: '2026-06-12T00:00:00Z',
    top_issues: issues,
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: verdict === 'PASS' ? 100 : 60,
    evidence: {
      tests_reviewed: 1,
      risks_identified: issues.length,
      trace: { ac_covered: [1], ac_gaps: [] },
    },
    nfr_validation: {
      security: { status: verdict === 'PASS' ? 'PASS' : 'CONCERNS', notes: '' },
      performance: { status: 'PASS', notes: '' },
      reliability: { status: 'PASS', notes: '' },
      maintainability: { status: 'PASS', notes: '' },
    },
  };
}

const HIGH_ISSUE: QaGate['top_issues'] = [
  {
    id: 'SEC-1',
    severity: 'high',
    finding: 'unsafe token handling',
    suggested_action: 'sanitize',
    suggested_owner: 'dev',
  },
];

/** Seed a real git working tree → drives the production resume entrypoint's warm re-attach path. */
function seedWarmTree(): string {
  const dir = path.join(tmpRoot, 'warm-tree');
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  execFileSync('git', ['init', '-b', STORY_BRANCH, dir]);
  g(['config', 'user.email', 't@t.dev']);
  g(['config', 'user.name', 'T']);
  writeFileSync(path.join(dir, 'sentinel.txt'), 'in-progress QA work — survives a warm re-attach');
  g(['add', '-A']);
  g(['commit', '-m', 'seed story work']);
  return dir;
}

const passthrough = z.object({}).passthrough();
const loopOutputSchema = z.object({
  qaCycleCount: z.number().int(),
  qaHalted: z.boolean(),
  lastQaGate: z.string(),
});

// `.dountil` requires the step's inputSchema type to INVARIANTLY extend the prior step's output; the gate
// stub reads only from `state`/passthrough, so widen the input via the same local cast escape hatch the
// production spine uses (`develop-story-workflow.ts:88`).
const asLinkedStep = (step: unknown): never => step as never;

/**
 * Throwaway gate stub — REPLICATES `qaLoopBodyStep`'s Task-4 two-suspend-point logic + the resume
 * idempotency guard over STUB qa-story / qa-fix outputs (no agent call, no real git). The real loop body
 * runs tests / commits / writes gate files at Steps 4/9/11; the harness replaces those with bookkeeping
 * (committedCycles, recordedFixAnswers) so it can exercise the suspend/resume/idempotency contract without
 * a model call or a live PR. To keep the `.dountil` finite, the stub commit tail sets `qaHalted: true`
 * (the real step sets false and continues); the committedCycles counter proves the cycle reached Step 9.
 */
const qaGateStub = createStep({
  id: 'hx-qa-gate',
  description:
    'Throwaway gate step — replicates the Story 13.8 qa-clarifications two-suspend-point branch.',
  inputSchema: passthrough,
  outputSchema: loopOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: qaClarificationsResumeSchema,
  execute: async ({ state, setState, resumeData: incomingResume, suspend }) => {
    let resumeData = incomingResume;
    const qaClarGate = gatesForStage('qa-loop-body', state.approvalGates).includes(
      'qa-clarifications',
    );
    const resumingClar =
      resumeData !== undefined &&
      state.suspendedFor === 'approval' &&
      state.qaResumePoint !== undefined;
    let resolved: DevelopStoryState = state as DevelopStoryState;
    let cycleNum: number;
    let gate: QaGate;
    let skipToCommit = false;

    if (resumingClar && state.qaResumePoint === 'qa-gate') {
      await suspendForApproval(
        { state: state as DevelopStoryState, setState, resumeData, suspend },
        {
          gate: GATE,
          buildPayload: () => ({}),
          onResolve: async (outcome) => {
            resolved = {
              ...(state as DevelopStoryState),
              suspendedFor: undefined,
              pendingApproval: undefined,
              approvalLog: appendApprovalLog(
                state.approvalLog,
                outcome.logEntry,
              ) as DevelopStoryState['approvalLog'],
              qaResumePoint: undefined,
              qaClarificationAnswers: extractAnswers(resumeData),
            };
            await setState(resolved);
          },
        },
      );
      cycleNum = state.qaCycleCount ?? 1;
      gate = applyWaiverDecision(state.qaStoryGateDraft as QaGate, resumeData);
      resumeData = undefined;
    } else if (resumingClar && state.qaResumePoint === 'qa-fix') {
      await suspendForApproval(
        { state: state as DevelopStoryState, setState, resumeData, suspend },
        {
          gate: GATE,
          buildPayload: () => ({}),
          onResolve: async (outcome) => {
            resolved = {
              ...(state as DevelopStoryState),
              suspendedFor: undefined,
              pendingApproval: undefined,
              approvalLog: appendApprovalLog(
                state.approvalLog,
                outcome.logEntry,
              ) as DevelopStoryState['approvalLog'],
              qaResumePoint: undefined,
              qaClarificationAnswers: extractAnswers(resumeData),
            };
            await setState(resolved);
          },
        },
      );
      cycleNum = state.qaCycleCount ?? 1;
      gate = state.qaStoryGateDraft as QaGate;
      resumeData = undefined;
      skipToCommit = true;
    } else {
      // ── First pass — increment + the qa-gate suspend over the STUB qa-story output. ──
      cycleNum = (state.qaCycleCount ?? 0) + 1;
      await setState({ ...state, qaCycleCount: cycleNum });
      gate = stubGate;
      if (qaClarGate && resumeData === undefined && stubGateClarifications.length > 0) {
        const suspendState: DevelopStoryState = {
          ...(state as DevelopStoryState),
          qaCycleCount: cycleNum,
          qaStoryGateDraft: gate,
          qaResumePoint: 'qa-gate',
        };
        await setState(suspendState);
        const qaGateResumeLabel =
          'Answer QA gate clarifications (severity / waiver / priority) before the cycle proceeds';
        return (await suspendForApproval(
          { state: suspendState, setState, resumeData, suspend },
          {
            gate: GATE,
            buildPayload: () =>
              buildQaClarificationsPayload('qa-gate', stubGateClarifications, {
                gateVerdict: gate.gate,
              }),
            resumeLabel: qaGateResumeLabel,
            // Task 31 — mirrors the production qa-loop-body qa-gate onSuspend wiring.
            onSuspend: makeQaOnSuspend(suspendState, qaGateResumeLabel),
          },
        )) as never;
      }
      resolved = { ...(state as DevelopStoryState), qaCycleCount: cycleNum };
    }

    // ── Steps 4–8 — skipped on a qa-fix resume. ──
    if (!skipToCommit) {
      // Step 5 — gate-exit (WAIVED-aware via applyWaiverDecision on the qa-gate resume path).
      if (isQaGateExit(gate)) {
        await setState({
          ...resolved,
          qaCycleCount: cycleNum,
          qaHalted: true,
          lastQaGate: gate.gate,
        });
        return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
      }
      // Step 8 — stub qa-fix: record the operator answers threaded into the fix (Task 5).
      recordedFixAnswers = resolved.qaClarificationAnswers ?? [];
      // qa-fix suspend point.
      if (qaClarGate && resumeData === undefined && stubFixClarifications.length > 0) {
        const suspendState: DevelopStoryState = {
          ...resolved,
          qaCycleCount: cycleNum,
          qaStoryGateDraft: gate,
          qaResumePoint: 'qa-fix',
        };
        await setState(suspendState);
        const qaFixResumeLabel = 'Choose the qa-fix approach before the fix is committed';
        return (await suspendForApproval(
          { state: suspendState, setState, resumeData, suspend },
          {
            gate: GATE,
            buildPayload: () => buildQaClarificationsPayload('qa-fix', stubFixClarifications),
            resumeLabel: qaFixResumeLabel,
            // Task 31 — same shared-marker transport as the qa-gate point (one rolling comment).
            onSuspend: makeQaOnSuspend(suspendState, qaFixResumeLabel),
          },
        )) as never;
      }
    }

    // ── Steps 9–12 — stub commit/push (no real git). Exit the loop so the harness terminates. ──
    committedCycles += 1;
    recordedFixAnswers = resolved.qaClarificationAnswers ?? recordedFixAnswers;
    await setState({ ...resolved, qaCycleCount: cycleNum, lastQaGate: gate.gate, qaHalted: true });
    return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
  },
});

/** Throwaway tail — present so the workflow has a post-loop step (mirrors finalise/commit). */
const tailStub = createStep({
  id: 'hx-tail',
  description: 'Throwaway post-loop step — records that the QA loop exited.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  execute: async () => ({}),
});

const harnessWorkflow = createWorkflow({
  id: 'hx-qa-clarifications-round-trip',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  // Mirror the spine's Stage 5–6 .dountil(qaLoopBodyStep, shouldExitQaLoop) (develop-story-workflow.ts:149).
  .dountil(asLinkedStep(qaGateStub), async ({ state }) => shouldExitQaLoop(state))
  .then(asLinkedStep(tailStub))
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
    resolvedStoryFile: path.join(warmTree, 'sentinel.txt'),
    epicId: '13',
    storyId: '8',
    reportPath: '/work/story.13.8.implementation.1.md',
    approvalGates,
    // Task 31 — a PR exists by QA time, so the onSuspend transport posts PR comments.
    prUrl: 'https://github.com/acme/repo/pull/99',
    trackerIssueRef: 'acme/repo#137',
  });
}

async function main(): Promise<void> {
  const warmTree = seedWarmTree();
  const dbPath = path.join(tmpRoot, 'harness.db');

  const mastra = new Mastra({
    workflows: { harnessWorkflow },
    storage: new LibSQLStore({ id: 'harness-storage', url: `file:${dbPath}` }),
  });
  const workflow = mastra.getWorkflow('harnessWorkflow');

  // ── Scenario 1: WAIVER-GRANTED — qa-gate suspend → waiver resume → WAIVED exit (IV1/AC2) ──
  resetScenario({
    gate: makeGate('FAIL', HIGH_ISSUE),
    gateClarifications: Q,
    fixClarifications: [],
  });
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, ['qa-clarifications']),
      outputOptions: { includeState: true },
    });
    assert.equal(
      startResult.status,
      'suspended',
      `waiver-granted: expected suspended (loop-body suspend is the GO/NO-GO checkpoint), got ${startResult.status}`,
    );
    const s = startResult.state as DevelopStoryState;
    assert.equal(s.suspendedFor, 'approval', 'waiver-granted: suspendedFor not set on suspend');
    assert.equal(s.pendingApproval?.gate, GATE, 'waiver-granted: pendingApproval.gate mismatch');
    const payload = s.pendingApproval?.payload as { point?: string; questionCount?: number };
    assert.equal(payload?.point, 'qa-gate', 'waiver-granted: payload.point should be qa-gate');
    assert.equal(
      payload?.questionCount,
      1,
      'waiver-granted: payload.questionCount should echo the clarifications',
    );
    assert.equal(
      s.qaResumePoint,
      'qa-gate',
      'waiver-granted: qaResumePoint not persisted before suspend',
    );
    assert.equal(s.qaCycleCount, 1, 'waiver-granted: cycle counter should be 1 at the suspend');
    // Task 31 — the onSuspend transport posted exactly one PR comment with the qa-gate questions,
    // keyed by the shared upsert marker.
    assert.equal(
      trackerCalls.length,
      1,
      'waiver-granted: expected one tracker comment on the qa-gate suspend',
    );
    assert.equal(trackerCalls[0].kind, 'pr', 'waiver-granted: a PR exists at QA time ⇒ PR comment');
    assert.equal(
      trackerCalls[0].ref,
      'https://github.com/acme/repo/pull/99',
      'waiver-granted: posted to the PR URL',
    );
    assert.equal(
      trackerCalls[0].marker,
      CLARIFICATION_REQUEST_MARKER,
      'waiver-granted: comment keyed by the shared CLARIFICATION_REQUEST_MARKER',
    );
    assert.match(
      trackerCalls[0].body,
      /Waive the high-severity finding or fix it\?/,
      'waiver-granted: body carries the question',
    );
    assert.match(
      trackerCalls[0].body,
      /Source: `qa-gate`/,
      'waiver-granted: body marks the qa-gate source',
    );

    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState: s,
      resumeData: {
        decision: 'approve',
        answers: [{ question: Q[0].question, answer: 'waive' }],
        waiver: { approver: 'Jane', reason: 'low real-world impact' },
      },
      outputOptions: { includeState: true },
    });
    assert.equal(
      resumeResult.status,
      'success',
      `waiver-granted: expected success on resume, got ${resumeResult.status}`,
    );
    const f = resumeResult.state as DevelopStoryState;
    assert.equal(
      f.lastQaGate,
      'WAIVED',
      'waiver-granted: gate did not become WAIVED on the waiver resume',
    );
    assert.equal(f.qaHalted, true, 'waiver-granted: loop did not exit after the WAIVED gate');
    assert.equal(
      f.qaCycleCount,
      1,
      'waiver-granted: counter re-incremented on resume (idempotency violated!)',
    );
    assert.equal(
      f.approvalLog.length,
      1,
      'waiver-granted: approvalLog should have exactly one entry',
    );
    assert.equal(f.approvalLog[0].gate, GATE, 'waiver-granted: approvalLog entry gate mismatch');
    assert.equal(
      f.approvalLog[0].decision,
      'approve',
      'waiver-granted: approvalLog entry decision mismatch',
    );
    assert.equal(f.suspendedFor, undefined, 'waiver-granted: suspendedFor not cleared on resume');
    assert.equal(
      f.pendingApproval,
      undefined,
      'waiver-granted: pendingApproval not cleared on resume',
    );
    assert.equal(f.qaResumePoint, undefined, 'waiver-granted: qaResumePoint not cleared on resume');
    assert.deepEqual(
      f.qaClarificationAnswers,
      [{ question: Q[0].question, answer: 'waive' }],
      'waiver-granted: operator answers not persisted on resume',
    );
  }

  // ── Scenario 2: WAIVER-REJECTED — qa-gate suspend → bare approve → gate stays FAIL (IV1/AC2) ──
  resetScenario({
    gate: makeGate('FAIL', HIGH_ISSUE),
    gateClarifications: Q,
    fixClarifications: [],
  });
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, ['qa-clarifications']),
      outputOptions: { includeState: true },
    });
    assert.equal(
      startResult.status,
      'suspended',
      'waiver-rejected: expected suspended on the qa-gate point',
    );
    const s = startResult.state as DevelopStoryState;

    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState: s,
      resumeData: { decision: 'approve' }, // NO waiver → the gate must stand
      outputOptions: { includeState: true },
    });
    assert.equal(
      resumeResult.status,
      'success',
      `waiver-rejected: expected success on resume, got ${resumeResult.status}`,
    );
    const f = resumeResult.state as DevelopStoryState;
    assert.equal(
      f.lastQaGate,
      'FAIL',
      'waiver-rejected: gate must stay FAIL without an attributable waiver (AC2)',
    );
    assert.equal(
      f.qaCycleCount,
      1,
      'waiver-rejected: counter re-incremented on resume (idempotency violated!)',
    );
    assert.equal(
      f.approvalLog.length,
      1,
      'waiver-rejected: approvalLog should record the approve decision',
    );
    assert.ok(
      committedCycles >= 1,
      'waiver-rejected: the cycle should proceed past the gate (no WAIVED exit)',
    );
  }

  // ── Scenario 3: FIX-APPROACH — non-exit gate → qa-fix suspend → resume records the approach (IV2/AC1) ──
  resetScenario({
    gate: makeGate('FAIL', HIGH_ISSUE),
    gateClarifications: [],
    fixClarifications: FIX_Q,
  });
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, ['qa-clarifications']),
      outputOptions: { includeState: true },
    });
    assert.equal(
      startResult.status,
      'suspended',
      'fix-approach: expected suspended on the qa-fix point',
    );
    const s = startResult.state as DevelopStoryState;
    assert.equal(
      s.qaResumePoint,
      'qa-fix',
      'fix-approach: qaResumePoint should route the resume to qa-fix',
    );
    const payload = s.pendingApproval?.payload as { point?: string };
    assert.equal(payload?.point, 'qa-fix', 'fix-approach: payload.point should be qa-fix');
    // Task 31 — the qa-fix suspend posts via the SAME marker as the qa-gate point, so across the loop's
    // two points there is one rolling, upserted comment rather than a separate comment per point.
    assert.equal(
      trackerCalls.length,
      1,
      'fix-approach: expected one tracker comment on the qa-fix suspend',
    );
    assert.equal(trackerCalls[0].kind, 'pr', 'fix-approach: PR comment at QA time');
    assert.equal(
      trackerCalls[0].marker,
      CLARIFICATION_REQUEST_MARKER,
      'fix-approach: qa-fix shares the qa-gate upsert marker (one rolling comment)',
    );
    assert.match(
      trackerCalls[0].body,
      /Which fix approach for the failing auth test\?/,
      'fix-approach: body carries the fix question',
    );
    assert.match(
      trackerCalls[0].body,
      /Source: `qa-fix`/,
      'fix-approach: body marks the qa-fix source',
    );

    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState: s,
      resumeData: {
        decision: 'approve',
        answers: [{ question: FIX_Q[0].question, answer: 'mock' }],
      },
      outputOptions: { includeState: true },
    });
    assert.equal(
      resumeResult.status,
      'success',
      `fix-approach: expected success on resume, got ${resumeResult.status}`,
    );
    const f = resumeResult.state as DevelopStoryState;
    assert.equal(f.qaResumePoint, undefined, 'fix-approach: qaResumePoint not cleared on resume');
    assert.equal(
      f.qaCycleCount,
      1,
      'fix-approach: counter re-incremented on resume (idempotency violated!)',
    );
    assert.equal(f.approvalLog.length, 1, 'fix-approach: approvalLog should have one entry');
    assert.ok(
      committedCycles >= 1,
      'fix-approach: the cycle should continue past commit/push after the resume',
    );
    assert.deepEqual(
      f.qaClarificationAnswers,
      [{ question: FIX_Q[0].question, answer: 'mock' }],
      'fix-approach: chosen approach not recorded in qaClarificationAnswers',
    );
  }

  // ── Scenario 4: CLEAN-PASS — PASS gate + zero clarifications never suspends (IV3/AC3) ──
  resetScenario({ gate: makeGate('PASS', []), gateClarifications: [], fixClarifications: [] });
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, ['qa-clarifications']),
      outputOptions: { includeState: true },
    });
    assert.notEqual(
      startResult.status,
      'suspended',
      'clean-pass: must NOT suspend on a clean PASS (AC3)',
    );
    assert.equal(
      startResult.status,
      'success',
      `clean-pass: expected success, got ${startResult.status}`,
    );
    const f = startResult.state as DevelopStoryState;
    assert.equal(f.lastQaGate, 'PASS', 'clean-pass: gate should be PASS');
    assert.equal(f.qaHalted, true, 'clean-pass: loop should exit via the R3-19 gate-exit check');
    assert.equal(
      f.approvalLog.length,
      0,
      'clean-pass: approvalLog should stay empty (no gate fired)',
    );
    assert.equal(f.suspendedFor, undefined, 'clean-pass: suspendedFor should be unset');
    assert.equal(
      trackerCalls.length,
      0,
      'clean-pass: no tracker comment posted when no gate suspends (zero clarifications)',
    );
  }

  // ── Scenario 5: GATE-UNSET — approvalGates [] never suspends; counter increments once (IV4/AC6/D1) ──
  resetScenario({
    gate: makeGate('FAIL', HIGH_ISSUE),
    gateClarifications: Q,
    fixClarifications: FIX_Q,
  });
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, []), // gate unset
      outputOptions: { includeState: true },
    });
    assert.notEqual(
      startResult.status,
      'suspended',
      'gate-unset: must NOT suspend when approvalGates is empty (FR19/D1)',
    );
    assert.equal(
      startResult.status,
      'success',
      `gate-unset: expected success, got ${startResult.status}`,
    );
    const f = startResult.state as DevelopStoryState;
    assert.equal(
      f.qaCycleCount,
      1,
      'gate-unset: counter must increment exactly once (no double-increment)',
    );
    assert.equal(
      f.qaResumePoint,
      undefined,
      'gate-unset: qaResumePoint must stay unset on the autonomous path',
    );
    assert.equal(
      f.qaStoryGateDraft,
      undefined,
      'gate-unset: qaStoryGateDraft must stay unset on the autonomous path',
    );
    assert.equal(f.approvalLog.length, 0, 'gate-unset: approvalLog must stay empty (D1/IV4)');
    assert.ok(committedCycles >= 1, 'gate-unset: the autonomous cycle should reach commit/push');
    assert.equal(
      trackerCalls.length,
      0,
      'gate-unset: no tracker comment posted on the autonomous path (approvalGates []) — FR19 parity',
    );
  }

  console.log('✅ Story 13.8 qa-clarifications gate suspend/resume harness PASSED');
  console.log(
    '   waiver-granted:  qa-gate suspend → WAIVED exit, approver recorded, counter not re-incremented (IV1/AC2)',
  );
  console.log('   waiver-rejected: bare approve → gate stays FAIL, no WAIVED exit (IV1/AC2)');
  console.log(
    '   fix-approach:    qa-fix suspend → approach recorded, cycle continues past commit/push (IV2/AC1)',
  );
  console.log(
    '   clean-pass:      zero clarifications → never suspended, exits via R3-19, approvalLog empty (IV3/AC3)',
  );
  console.log(
    '   gate-unset:      approvalGates [] → never suspended, counter once, fields unset, log empty (IV4/AC6)',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 13.8 qa-clarifications gate harness FAILED');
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
