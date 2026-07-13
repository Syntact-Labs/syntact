/**
 * Verification harness for Story 13.7 — the `review-clarifications` gate (FR27).
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipelines/develop-story/review-clarifications-gate.harness.ts
 *
 * It builds a THROWAWAY workflow whose `stateSchema` is the real `developStoryStateSchema`, composing a
 * gate stub that replicates `reviewStoryStep`'s Task-4 gate branch over a STUB `out.clarifications`
 * (no `reviewAgent`/model call) UNDER `.branch` — exactly as the spine composes the run-review arm
 * (`develop-story-workflow.ts:124-127`) — followed by a stub develop body that records the prompt it
 * assembles from `state.reviewClarificationAnswers`. It uses a real `Mastra` + `LibSQLStore` and resumes
 * via the production `resumeDevelopStoryRun` entrypoint, proving the THREE IV scenarios:
 *
 *   - GO/NO-GO (IV1/AC2): the AMBIGUOUS scenario suspends from inside the `.branch` arm and round-trips
 *     to `status==='success'` on resume — the highest-risk unknown (branch-arm suspend). If this fails,
 *     STOP and take the documented post-`.branch` dedicated-linear-step fallback before wiring production.
 *   - IV2/AC3: the CLEAN-DOC scenario (empty clarifications) never suspends; the develop body runs;
 *     `approvalLog` stays empty.
 *   - IV3/AC5: the GATE-UNSET scenario (`approvalGates: []`, non-empty clarifications) never suspends;
 *     `reviewClarificationAnswers` stays unset; `approvalLog` stays empty.
 *
 * Mirrors `approval-gate-step.harness.ts` (the verified Story-13.2 template); imports
 * `resumeDevelopStoryRun` cross-dir from `../../pipeline/workspace/`.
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
  buildReviewClarificationsPayload,
  reviewClarificationsResumeSchema,
  extractAnswers,
} from '../../pipeline/gates/payloads/review-clarifications-payload';
import type { Clarification } from '../../agents/shared/clarification';
import type { TrackerAdapter } from '../../pipeline/tracker/tracker-adapter';
import { postIssueCommentHook, postPRCommentHook } from '../../pipeline/tracker/tracker-hooks';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../../pipeline/workspace/resume-run';

const STORY_BRANCH = 'feature/story.13.7.review-clarifications-gate';
const GATE = 'review-clarifications';
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-review-clar-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

// ── Module-level scenario knobs + observation log (mirror approval-gate-step.harness execLog pattern) ──
let stubClarifications: Clarification[] = [];
let developBodyRan = false;
let recordedPrompt = '';
// Task 31 — records tracker comments the onSuspend transport posts via the REAL posting hooks against
// this stub adapter, so the harness asserts the questions reach the tracker (and only when gated).
type TrackerCall = { kind: 'pr' | 'issue'; ref: string; marker: string; body: string };
let trackerCalls: TrackerCall[] = [];
const resetScenario = (clarifications: Clarification[]) => {
  stubClarifications = clarifications;
  developBodyRan = false;
  recordedPrompt = '';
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

const Q: Clarification[] = [
  {
    question: 'Which auth scope should the gate request?',
    header: 'Auth',
    options: [
      { label: 'read', description: 'read-only access' },
      { label: 'write', description: 'read + write access' },
    ],
  },
];

/** Seed a real git working tree → drives the production resume entrypoint's warm re-attach path. */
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

// `.branch` requires each arm's input type to match the prior step's union output INVARIANTLY; the gate
// stub and develop body read only from `state`/passthrough, so we widen the input via the same local
// cast escape hatch the production spine uses (`develop-story-workflow.ts:88`).
const asLinkedStep = (step: unknown): never => step as never;

/**
 * Throwaway gate stub — REPLICATES `reviewStoryStep`'s Task-4 gate branch over a STUB `out.clarifications`
 * (no `reviewAgent` call). The resume pass persists answers via the primitive's `onResolve` hook, exactly
 * as the production step does (AC4/IV1 safety — single approvalLog entry, markers cleared).
 */
const reviewGateStub = createStep({
  id: 'hx-review-gate',
  description: 'Throwaway gate step — replicates the Story 13.7 review-clarifications gate branch.',
  inputSchema: passthrough,
  outputSchema: gateOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: reviewClarificationsResumeSchema,
  execute: async ({ state, setState, resumeData, suspend }) => {
    const s = state as DevelopStoryState;

    // ── Resume pass: agent already "ran" on the first pass; persist answers via onResolve + proceed. ──
    if (resumeData !== undefined) {
      await suspendForApproval(
        { state: s, setState, resumeData, suspend },
        {
          gate: GATE,
          buildPayload: () => ({}),
          // onResolve fires AFTER the primitive's own resume-pass setState. Reconstruct the resolved
          // state from outcome.logEntry with the SAME appendApprovalLog reducer (so the single entry is
          // appended exactly once to the pre-resolution log) and add the answers in the SAME write.
          onResolve: async (outcome) =>
            await setState({
              ...s,
              suspendedFor: undefined,
              pendingApproval: undefined,
              approvalLog: appendApprovalLog(
                s.approvalLog,
                outcome.logEntry,
              ) as DevelopStoryState['approvalLog'],
              reviewClarificationAnswers: extractAnswers(resumeData),
            }),
        },
      );
      return { ok: true as const };
    }

    // ── First pass: gate branch over the STUB clarifications (FR19/AC3 no-op guard). ──
    if (
      gatesForStage('review-story', s.approvalGates).includes('review-clarifications') &&
      stubClarifications.length > 0
    ) {
      const reviewClarResumeLabel =
        'Answer review clarifications (QP1–QP3) before development proceeds';
      return (await suspendForApproval(
        { state: s, setState, resumeData, suspend },
        {
          gate: GATE,
          buildPayload: () => buildReviewClarificationsPayload(stubClarifications),
          resumeLabel: reviewClarResumeLabel,
          // Task 31 — mirrors the production review-story-step onSuspend wiring; no PR at review time, so
          // this exercises the issue-comment fallback against state.trackerIssueRef.
          onSuspend: makeClarificationOnSuspend(
            { prUrl: s.prUrl, issueRef: s.trackerIssueRef ?? '' },
            {
              adapter: stubTrackerAdapter,
              postPRComment: postPRCommentHook,
              postIssueComment: postIssueCommentHook,
              resumeLabel: reviewClarResumeLabel,
            },
          ),
        },
      )) as never; // first pass — propagate the suspend sentinel
    }

    return { ok: true as const };
  },
});

/** Throwaway skip arm — present so the `.branch` is a faithful total partition on `state.reviewSkip`. */
const skipStub = createStep({
  id: 'hx-skip-review',
  description: 'Throwaway skip arm — never runs in these scenarios (reviewSkip is unset).',
  inputSchema: passthrough,
  outputSchema: gateOutputSchema,
  stateSchema: developStoryStateSchema,
  execute: async () => ({ ok: true as const }),
});

/** Throwaway develop body — records the iteration-1 prompt it assembles from the persisted answers (FR6). */
const developBodyStub = createStep({
  id: 'hx-develop-body',
  description:
    'Throwaway develop body — records the prompt threaded from reviewClarificationAnswers.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  execute: async ({ state }) => {
    const s = state as DevelopStoryState;
    const answers = s.reviewClarificationAnswers ?? [];
    const block = answers.length
      ? `## Review Clarifications (operator answers)\n${answers.map((a) => `- ${a.question} → ${a.answer}`).join('\n')}`
      : '';
    recordedPrompt = [`Story file: stub`, block].filter(Boolean).join('\n\n');
    developBodyRan = true;
    return {};
  },
});

const harnessWorkflow = createWorkflow({
  id: 'hx-review-clarifications-round-trip',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  // Mirror the spine's Stage-2 `.branch` total partition (develop-story-workflow.ts:124-127).
  .branch([
    [async ({ state }) => state.reviewSkip === true, asLinkedStep(skipStub)],
    [async ({ state }) => state.reviewSkip !== true, asLinkedStep(reviewGateStub)],
  ])
  .then(asLinkedStep(developBodyStub))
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
    currentStage: 'review-story',
    reportPath: '/work/story.13.7.implementation.1.md',
    approvalGates,
    // Task 31 — the linked issue the onSuspend transport falls back to (no PR exists at review time).
    trackerIssueRef: 'acme/repo#137',
    // reviewSkip unset ⇒ the run-review arm (reviewGateStub) is taken.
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

  // ── Scenario 1: AMBIGUOUS — suspend from the `.branch` arm + resume round-trip (GO/NO-GO; IV1/AC2) ──
  resetScenario(Q);
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, ['review-clarifications']),
      outputOptions: { includeState: true },
    });
    assert.equal(
      startResult.status,
      'suspended',
      `ambiguous: expected suspended (branch-arm suspend round-trip is the GO/NO-GO checkpoint), got ${startResult.status}`,
    );
    const startState = startResult.state as DevelopStoryState;
    assert.equal(
      startState.suspendedFor,
      'approval',
      'ambiguous: suspendedFor not set on suspend pass (AC2/IV1)',
    );
    assert.ok(
      startState.pendingApproval,
      'ambiguous: pendingApproval not set on suspend pass (IV1)',
    );
    assert.equal(
      startState.pendingApproval?.gate,
      GATE,
      'ambiguous: pendingApproval.gate mismatch (IV1)',
    );
    const payload = startState.pendingApproval?.payload as { questionCount?: number };
    assert.equal(
      payload?.questionCount,
      1,
      'ambiguous: payload questionCount should echo the stub clarifications (AC1)',
    );
    assert.ok(
      !developBodyRan,
      'ambiguous: develop body ran BEFORE the gate resolved (should be suspended)',
    );
    // Task 31 — the onSuspend transport posted exactly one comment with the questions. No PR at review
    // time ⇒ the issue-comment fallback against trackerIssueRef, keyed by the upsert marker.
    assert.equal(
      trackerCalls.length,
      1,
      'ambiguous: expected exactly one tracker comment on suspend',
    );
    assert.equal(
      trackerCalls[0].kind,
      'issue',
      'ambiguous: should fall back to an issue comment (no PR)',
    );
    assert.equal(
      trackerCalls[0].ref,
      'acme/repo#137',
      'ambiguous: issue comment posted to the linked ref',
    );
    assert.equal(
      trackerCalls[0].marker,
      CLARIFICATION_REQUEST_MARKER,
      'ambiguous: comment keyed by CLARIFICATION_REQUEST_MARKER (upsert)',
    );
    assert.match(
      trackerCalls[0].body,
      /Which auth scope should the gate request\?/,
      'ambiguous: comment body carries the rendered question',
    );

    const resumeResult = await resumeDevelopStoryRun({
      workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
      runId: run.runId,
      snapshotState: startState,
      resumeData: { decision: 'approve', answers: [{ question: Q[0].question, answer: 'read' }] },
      outputOptions: { includeState: true },
    });
    assert.equal(
      resumeResult.status,
      'success',
      `ambiguous: expected success on resume, got ${resumeResult.status}`,
    );
    const finalState = resumeResult.state as DevelopStoryState;
    assert.deepEqual(
      finalState.reviewClarificationAnswers,
      [{ question: Q[0].question, answer: 'read' }],
      'ambiguous: reviewClarificationAnswers not persisted on resume (AC2/AC4)',
    );
    assert.equal(
      finalState.suspendedFor,
      undefined,
      'ambiguous: suspendedFor not cleared on resume (IV1)',
    );
    assert.equal(
      finalState.pendingApproval,
      undefined,
      'ambiguous: pendingApproval not cleared on resume (IV1)',
    );
    assert.equal(
      finalState.approvalLog.length,
      1,
      'ambiguous: approvalLog should have exactly one entry (AC4/IV1)',
    );
    assert.equal(
      finalState.approvalLog[0].decision,
      'approve',
      'ambiguous: approvalLog entry decision mismatch',
    );
    assert.equal(
      finalState.approvalLog[0].gate,
      GATE,
      'ambiguous: approvalLog entry gate mismatch',
    );
    assert.ok(developBodyRan, 'ambiguous: develop body did not run after the gate resolved');
    assert.match(
      recordedPrompt,
      /## Review Clarifications/,
      'ambiguous: develop prompt missing the clarifications section (FR6)',
    );
    assert.match(
      recordedPrompt,
      /read/,
      'ambiguous: develop prompt missing the operator answer text (FR6)',
    );
  }

  // ── Scenario 2: CLEAN-DOC — empty clarifications never suspends (IV2/AC3) ──
  resetScenario([]);
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, ['review-clarifications']),
      outputOptions: { includeState: true },
    });
    assert.notEqual(
      startResult.status,
      'suspended',
      'clean-doc: must NOT suspend on zero questions (AC3)',
    );
    assert.equal(
      startResult.status,
      'success',
      `clean-doc: expected success, got ${startResult.status}`,
    );
    const finalState = startResult.state as DevelopStoryState;
    assert.ok(developBodyRan, 'clean-doc: develop body did not run directly');
    assert.equal(
      finalState.approvalLog.length,
      0,
      'clean-doc: approvalLog should stay empty (no gate fired)',
    );
    assert.equal(finalState.suspendedFor, undefined, 'clean-doc: suspendedFor should be unset');
    assert.equal(
      trackerCalls.length,
      0,
      'clean-doc: no tracker comment posted when no gate suspends (zero questions)',
    );
  }

  // ── Scenario 3: GATE-UNSET — non-empty clarifications but approvalGates [] never suspends (IV3/AC5) ──
  resetScenario(Q);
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
      'gate-unset: must NOT suspend when approvalGates is empty (FR19/AC5)',
    );
    assert.equal(
      startResult.status,
      'success',
      `gate-unset: expected success, got ${startResult.status}`,
    );
    const finalState = startResult.state as DevelopStoryState;
    assert.ok(developBodyRan, 'gate-unset: develop body did not run directly');
    assert.equal(
      finalState.reviewClarificationAnswers,
      undefined,
      'gate-unset: reviewClarificationAnswers should stay unset (IV3)',
    );
    assert.equal(
      finalState.approvalLog.length,
      0,
      'gate-unset: approvalLog should stay empty (IV3)',
    );
    assert.equal(finalState.suspendedFor, undefined, 'gate-unset: suspendedFor should be unset');
    assert.equal(
      trackerCalls.length,
      0,
      'gate-unset: no tracker comment posted on the autonomous path (approvalGates []) — FR19 parity',
    );
  }

  console.log('✅ Story 13.7 review-clarifications gate suspend/resume harness PASSED');
  console.log(
    '   ambiguous:  branch-arm suspend → resume success, answers persisted, approvalLog[approve], prompt threaded (GO)',
  );
  console.log(
    '   clean-doc:  zero questions → never suspended, develop body ran, approvalLog empty (AC3)',
  );
  console.log(
    '   gate-unset: approvalGates [] → never suspended, answers unset, approvalLog empty (FR19/AC5)',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 13.7 review-clarifications gate harness FAILED');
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
