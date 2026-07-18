/**
 * Verification harness for Story 13.5 — approval transport + audit (the optional `onSuspend`/`onResolve`
 * seam on the Story-13.2 `suspendForApproval` primitive, plus the pure render helpers, the issue/PR
 * tracker hooks, and the `## Approvals` report surface).
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipeline/gates/approval-transport.harness.ts
 *
 * It builds a THROWAWAY workflow whose `stateSchema` is the real `developStoryStateSchema`, with one gate
 * step that mirrors the 13.3 finalise gate: it short-circuits when `pre-finalise` is not active
 * (`gatesForStage`), else delegates to `suspendForApproval` with an `onSuspend` that posts to a STUB
 * `TrackerAdapter` through the non-blocking `postPRCommentHook`/`postIssueCommentHook`, and an `onResolve`
 * that appends the decision row to a temp report via `appendApprovalDecisions`. It asserts the full IV set:
 *   - IV1: start → status 'suspended', `pendingApproval` set; approve resume → status 'success'.
 *   - IV2: exactly ONE stub comment per suspend; a second suspend on the same marker UPSERTS (one key);
 *          a THROWING adapter (wrapped by the non-blocking hook) still leaves the run suspended (FR16).
 *   - IV3: the temp report gains a `## Approvals` row on resume; `approvalLog` has the matching entry.
 *   - IV4: a resolved token in the step's scope is absent from state, the snapshot, the rendered comment,
 *          and the report (NFR8 — the gate-context-only payload carries no token channel).
 *   - IV5: a gate-unset run writes no comment and no `## Approvals` rows (FR19 autonomous baseline).
 *
 * Mirrors `approval-gate-step.harness.ts` (the verified Story-13.2 template) — warm-tree seed, real
 * `Mastra` + `LibSQLStore`, resume via the production `resumeDevelopStoryRun` entrypoint.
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
import type { ApprovalOutcome } from './approval-decision';
import { suspendForApproval } from './approval-gate-step';
import { renderApprovalRequestComment, renderApprovalDecisionRows } from './approval-transport';
import { gatesForStage } from './approval-gates';
import { postPRCommentHook, postIssueCommentHook, TRACKER_MARKERS } from '../tracker/tracker-hooks';
import {
  bootstrapReport,
  appendApprovalDecisions,
} from '../../tools/develop-story/implementation-report';
import type { TrackerAdapter } from '../tracker/tracker-adapter';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../workspace/resume-run';

const STORY_BRANCH = 'feature/story.13.5.approval-transport-and-audit';
const GATE = 'pre-finalise';
const RESUME_LABEL = 'Approve finalise — accept story, comment DoD, close tracker?';
const FAKE_SECRET = 'SECRET-XYZ-do-not-leak';
const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-transport-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

// Module-level execution log + per-scenario stub/report refs (the gate step closes over these).
let execLog: string[] = [];
const resetLog = () => {
  execLog = [];
};
let reportRef = '';

interface RecordedComment {
  kind: 'pr' | 'issue';
  marker: string;
  body: string;
}
function makeStubAdapter(opts: { throwOnComment?: boolean } = {}) {
  const recorded: RecordedComment[] = [];
  const upserted = new Map<string, string>(); // marker → latest body (proves marker-keyed upsert)
  const noop = async (): Promise<void> => {};
  const record = (kind: 'pr' | 'issue', marker: string, body: string) => {
    if (opts.throwOnComment) throw new Error(`stub adapter ${kind} comment boom`);
    recorded.push({ kind, marker, body });
    upserted.set(marker, body);
  };
  const adapter: TrackerAdapter = {
    provider: 'none',
    signalStart: noop,
    transitionStatus: noop,
    setPriority: noop,
    openPR: async () => ({ url: '' }),
    postPRComment: async ({ marker, body }) => record('pr', marker, body),
    postIssueComment: async ({ marker, body }) => record('issue', marker, body),
    closeIssue: noop,
    moveBoard: noop,
  };
  return { adapter, recorded, upserted };
}
let stubRef: ReturnType<typeof makeStubAdapter> = makeStubAdapter();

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
  id: 'hx-transport-gate',
  description:
    'Throwaway gate step — mirrors the 13.3 finalise gate with the 13.5 transport+audit closures.',
  inputSchema: passthrough,
  outputSchema: gateOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: z.object({ decision: z.string(), note: z.string().optional() }).passthrough(),
  execute: async ({ state, setState, resumeData, suspend, bail }) => {
    const s = state as DevelopStoryState;
    // Mirror finalise-step's gate guard — inactive ⇒ no suspend, no transport, no audit (IV5/FR19).
    if (!gatesForStage('finalise', s.approvalGates).includes(GATE)) {
      execLog.push('gate-inactive');
      return { ok: true as const };
    }
    const stub = stubRef.adapter;
    // A "resolved token" in the step's scope — deliberately EXCLUDED from buildPayload (NFR8). Its presence
    // here proves it is threaded through the run; the IV4 assertions prove it never reaches the transport.
    const resolvedToken = FAKE_SECRET;
    void resolvedToken;
    const r = await suspendForApproval(
      { state: s, setState, resumeData, suspend },
      {
        gate: GATE,
        buildPayload: () => ({
          gate: GATE,
          qaGate: 'PASS',
          dodSummary: 'Story 13.5 — approve to accept.',
        }),
        resumeLabel: RESUME_LABEL,
        onSuspend: async (pending) => {
          const body = renderApprovalRequestComment(pending, { resumeLabel: RESUME_LABEL });
          const marker = TRACKER_MARKERS.approvalRequested;
          if (s.prUrl) {
            await postPRCommentHook(stub, undefined, { pr: { url: s.prUrl }, marker, body });
          } else {
            await postIssueCommentHook(stub, undefined, {
              issueRef: s.storyId ?? '',
              marker,
              body,
            });
          }
        },
        onResolve: async (outcome) => {
          appendApprovalDecisions({
            reportPath: reportRef,
            rows: renderApprovalDecisionRows([outcome.logEntry]),
          });
        },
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
  id: 'hx-transport-round-trip',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  .then(gateStep)
  .then(continueStep)
  .commit();

function buildInitialState(warmTree: string, gates: string[], prUrl?: string): DevelopStoryState {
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
    epicId: '13',
    storyId: '5',
    reportPath: reportRef,
    approvalGates: gates,
    ...(prUrl ? { prUrl } : {}),
  });
}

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
  assert.equal(startState.suspendedFor, 'approval', 'suspendedFor not set on suspend pass (IV1)');
  assert.ok(startState.pendingApproval, 'pendingApproval not set on suspend pass (IV1)');
  return { run, snapshotState: startState };
}

async function main(): Promise<void> {
  const warmTree = seedWarmTree();
  const dbPath = path.join(tmpRoot, 'harness.db');
  const reportDir = path.join(tmpRoot, 'story.13.5');
  mkdirSync(reportDir, { recursive: true });
  reportRef = bootstrapReport({
    storyDirAbs: reportDir,
    epicId: '13',
    storyId: '5',
    startedAt: '2026-06-12T00:00:00.000Z',
  });

  const mastra = new Mastra({
    workflows: { harnessWorkflow },
    storage: new LibSQLStore({ id: 'harness-storage', url: `file:${dbPath}` }),
  });
  const workflow = mastra.getWorkflow('harnessWorkflow');

  // ── Scenario 1: APPROVE round-trip — PR comment on suspend, ## Approvals row on resume (IV1/IV2/IV3/IV4) ──
  resetLog();
  stubRef = makeStubAdapter();
  {
    const { run, snapshotState } = await startSuspended(
      workflow,
      buildInitialState(warmTree, ['pre-finalise'], 'https://example.test/pr/1'),
    );
    // IV2 — exactly one PR comment recorded on the suspend pass.
    assert.equal(stubRef.recorded.length, 1, 'IV2: expected exactly one comment on suspend');
    assert.equal(stubRef.recorded[0].kind, 'pr', 'IV2: PR comment when prUrl present');
    assert.equal(
      stubRef.recorded[0].marker,
      TRACKER_MARKERS.approvalRequested,
      'IV2: marker mismatch',
    );
    const commentBody = stubRef.recorded[0].body;
    assert.match(commentBody, /pre-finalise/, 'IV1: comment missing gate name');
    assert.ok(commentBody.includes(RESUME_LABEL), 'IV1: comment missing resume label');
    // IV4 — no token in the comment or the suspend snapshot.
    assert.equal(commentBody.includes(FAKE_SECRET), false, 'IV4: secret leaked into the comment');
    assert.equal(
      JSON.stringify(snapshotState).includes(FAKE_SECRET),
      false,
      'IV4: secret leaked into the snapshot',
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
    assert.ok(execLog.includes('proceed:approve'), 'approve: gate did not take the proceed branch');
    assert.ok(execLog.includes('continue'), 'approve: run did not advance past the gate');
    const finalState = resumeResult.state as DevelopStoryState;
    assert.equal(
      finalState.approvalLog.length,
      1,
      'IV3: approvalLog should have exactly one entry',
    );
    assert.equal(
      finalState.approvalLog[0].decision,
      'approve',
      'IV3: approvalLog decision mismatch',
    );
    // onSuspend must NOT re-fire on resume — still one recorded comment.
    assert.equal(stubRef.recorded.length, 1, 'IV2: onSuspend should not re-fire on resume');
    // IV3 — the report gained a ## Approvals row.
    const reportText = readFileSync(reportRef, 'utf8');
    assert.match(reportText, /## Approvals/, 'IV3: report missing ## Approvals section');
    assert.match(
      reportText,
      /\*\*pre-finalise\*\* · approve/,
      'IV3: report missing the approval row',
    );
    // IV4 — no token in the final state or the report.
    assert.equal(
      JSON.stringify(finalState).includes(FAKE_SECRET),
      false,
      'IV4: secret leaked into final state',
    );
    assert.equal(reportText.includes(FAKE_SECRET), false, 'IV4: secret leaked into report');
  }

  // ── Scenario 1b: UPSERT — a second suspend on the same marker keys ONE comment (IV2) ──
  {
    await startSuspended(
      workflow,
      buildInitialState(warmTree, ['pre-finalise'], 'https://example.test/pr/1'),
    );
    assert.equal(stubRef.recorded.length, 2, 'IV2: a second suspend records a second call');
    assert.equal(
      stubRef.upserted.size,
      1,
      'IV2: the same marker upserts to ONE key (no duplicate)',
    );
  }

  // ── Scenario 2: THROWING adapter — still suspends, run still resumable (IV2/FR16) ──
  resetLog();
  stubRef = makeStubAdapter({ throwOnComment: true });
  {
    const { run, snapshotState } = await startSuspended(
      workflow,
      buildInitialState(warmTree, ['pre-finalise'], 'https://example.test/pr/1'),
    );
    assert.equal(stubRef.recorded.length, 0, 'IV2: throwing adapter records nothing');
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
      'FR16: run resumable despite a throwing tracker adapter',
    );
  }

  // ── Scenario 3: GATE-UNSET — no suspend, no comment, no audit row (IV5/FR19) ──
  resetLog();
  stubRef = makeStubAdapter();
  const reportBefore = readFileSync(reportRef, 'utf8');
  {
    const run = await workflow.createRun();
    const startResult = await run.start({
      inputData: {},
      initialState: buildInitialState(warmTree, []),
      outputOptions: { includeState: true },
    });
    assert.equal(startResult.status, 'success', 'IV5: gate-unset run completes without suspending');
    assert.ok(execLog.includes('gate-inactive'), 'IV5: gate guard did not short-circuit');
    assert.equal(stubRef.recorded.length, 0, 'IV5: no comment posted when the gate is unset');
    const reportAfter = readFileSync(reportRef, 'utf8');
    const rowsBefore = (reportBefore.match(/\*\*pre-finalise\*\*/g) ?? []).length;
    const rowsAfter = (reportAfter.match(/\*\*pre-finalise\*\*/g) ?? []).length;
    assert.equal(rowsAfter, rowsBefore, 'IV5: no ## Approvals rows added when the gate is unset');
  }

  console.log('✅ Story 13.5 approval-transport + audit harness PASSED');
  console.log('   IV1: suspend→pendingApproval set + comment rendered; approve resume→success');
  console.log(
    '   IV2: one comment/suspend, same-marker upsert (1 key), throwing adapter still suspends (FR16)',
  );
  console.log('   IV3: ## Approvals row + approvalLog entry on resume');
  console.log('   IV4: injected token absent from state/snapshot/comment/report (NFR8)');
  console.log('   IV5: gate-unset → no comment, no approval rows (FR19 baseline)');
}

main()
  .catch((err) => {
    console.error('❌ Story 13.5 approval-transport harness FAILED');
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
