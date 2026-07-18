/**
 * Verification harness for Story 13.6 (Task 4, AC2/AC3 — IV2/IV3/IV4 + the re-present slice of NFR8).
 *
 * NOT part of the spine and NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — it imports
 * `@mastra/core`). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipelines/develop-story/resume-represent.harness.ts
 *
 * Proves the resume side of the durability composition: a cold-resumed approval suspend RE-MATERIALIZES
 * the clone (FR12a) and then RE-PRESENTS the pending approval (not skipped), while a durability suspend
 * continues silently (the Epic-11 regression guard), and the resume-detector gate's approval-aware
 * branch routes back to the pending approval instead of advancing to a downstream skip stage.
 *
 *   - IV3 (cold re-present): seed an `origin` whose story branch carries a committed sentinel; suspend
 *     on the approval gate; DELETE the working dir to force the cold path; resume with NO decision via
 *     the production `resumeDevelopStoryRun` → the cold re-clone restores the sentinel (FR12a) AND the
 *     run re-suspends (`status:'suspended'`, `suspendedFor==='approval'`, `pendingApproval` unchanged —
 *     re-presented, not skipped).
 *   - IV4 (durability passthrough): a throwaway gate that suspends with `suspendedFor==='durability'`
 *     resumes and CONTINUES silently — no re-present, no spurious approval pause.
 *   - IV2 (discriminator wiring + gate guard): `classifyResumeSuspend` drives both outcomes; the
 *     resume-detector gate, invoked directly on an `isApprovalSuspend` snapshot, returns
 *     `recommendedStage: 0` (re-present) WITHOUT advancing past the approval and WITHOUT clearing the
 *     pending markers — and does so without ever reaching the (model-backed) resume-detector agent. The
 *     gate-agnostic discriminator also covers an on-halt-style approval suspend (Story 13.4).
 *   - NFR8 (IV5): the fake git token resolved for the cold re-clone never reaches the serialized state,
 *     the snapshot, or the re-presented `pendingApproval` payload.
 *
 * Imports the production `resumeDevelopStoryRun` cross-dir from `../../pipeline/workspace/`, and the
 * real `resumeDetectorGateStep` + `classifyResumeSuspend`/`isApprovalSuspend` from `./steps/`.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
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
import { resumeDetectorGateStep } from '../../pipeline/steps/resume-detector-gate-step';
import {
  classifyResumeSuspend,
  isApprovalSuspend,
} from '../../pipeline/gates/resume-gate-decision';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../../pipeline/workspace/resume-run';

const STORY_BRANCH = 'feature/story.13.6.deny-teardown-and-resume-awareness';
const GATE = 'pre-finalise';
const SENTINEL_NAME = 'sentinel.txt';
const SENTINEL_BODY =
  'committed before the suspend — only origin has it; survives a COLD re-clone (FR12a)';
const CREDENTIALS_REF = 'cred-ref-harness';
// resolveSecret(credentialsRef,'git-token') reads CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN — set so the cold
// path's resolveGitAuth resolves a (fake) credential. For a file:// origin the token is a URL no-op.
const FAKE_SECRET = 'glpat-HARNESS-FAKE-SECRET-do-not-leak-0xDEADBEEF';
process.env.CRED_CRED_REF_HARNESS_GIT_TOKEN = FAKE_SECRET;

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-resume-represent-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

let execLog: string[] = [];
const resetLog = () => {
  execLog = [];
};

const git = (args: string[], cwd: string) => execFileSync('git', args, { cwd });

/**
 * Seed a bare `origin` carrying `develop` (base) and STORY_BRANCH (with the committed sentinel), so a
 * cold re-clone + fetch + checkout restores the sentinel. Returns a `file://` URL (auth is a no-op for
 * the file scheme — the cold path still resolves+forwards the fake credential, exercising NFR8).
 */
function seedColdOrigin(): string {
  const originDir = path.join(tmpRoot, 'origin.git');
  execFileSync('git', ['init', '--bare', '-b', 'develop', originDir]);
  const seedDir = path.join(tmpRoot, 'origin-seed');
  execFileSync('git', ['init', '-b', 'develop', seedDir]);
  git(['config', 'user.email', 't@t.dev'], seedDir);
  git(['config', 'user.name', 'T'], seedDir);
  writeFileSync(path.join(seedDir, 'README.md'), 'base commit on develop');
  git(['add', '-A'], seedDir);
  git(['commit', '-m', 'base on develop'], seedDir);
  git(['remote', 'add', 'origin', originDir], seedDir);
  git(['push', 'origin', 'develop'], seedDir);
  git(['checkout', '-b', STORY_BRANCH], seedDir);
  writeFileSync(path.join(seedDir, SENTINEL_NAME), SENTINEL_BODY);
  git(['add', '-A'], seedDir);
  git(['commit', '-m', 'sentinel committed before suspend'], seedDir);
  git(['push', 'origin', STORY_BRANCH], seedDir);
  return `file://${originDir}`;
}

/** A real per-run working tree on STORY_BRANCH (a valid snapshot); deleted later to force the cold path. */
function seedWorkingTree(label: string): string {
  const dir = path.join(tmpRoot, `work-${label}`);
  execFileSync('git', ['init', '-b', STORY_BRANCH, dir]);
  git(['config', 'user.email', 't@t.dev'], dir);
  git(['config', 'user.name', 'T'], dir);
  writeFileSync(path.join(dir, 'wip.txt'), 'pre-suspend working state');
  git(['add', '-A'], dir);
  git(['commit', '-m', 'seed working tree'], dir);
  return dir;
}

const passthrough = z.object({}).passthrough();
const gateOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

// ── Approval gate (Story 13.2 primitive) — re-suspends on a no-decision resume (the inherent re-present). ──
const approvalGateStep = createStep({
  id: 'hx-approval-gate',
  description:
    'Throwaway approval gate — delegates to suspendForApproval (re-suspends on no decision).',
  inputSchema: passthrough,
  outputSchema: gateOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: z
    .object({ decision: z.string(), note: z.string().optional() })
    .passthrough()
    .optional(),
  execute: async ({ state, setState, resumeData, suspend, bail }) => {
    const r = await suspendForApproval(
      { state: state as DevelopStoryState, setState, resumeData, suspend },
      {
        gate: GATE,
        buildPayload: () => ({ gate: GATE, summary: 'DoD ok', prUrl: 'https://example.test/pr/1' }),
        resumeLabel: 'Approve finalise?',
      },
    );
    if (resumeData === undefined) return r as never; // no decision → re-suspend (re-present)
    const outcome = r as ApprovalOutcome;
    if (outcome.kind === 'teardown') {
      execLog.push(`teardown:${outcome.decision}`);
      return bail({ ok: false as const, blockingIssues: [`${GATE} ${outcome.decision}`] });
    }
    execLog.push(`proceed:${outcome.decision}`);
    return { ok: true as const };
  },
});

const approvalWorkflow = createWorkflow({
  id: 'hx-approval-represent',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  .then(approvalGateStep)
  .commit();

// ── Durability gate — sets suspendedFor='durability' then suspends; CONTINUES on resume (no re-present). ──
const durabilityGateStep = createStep({
  id: 'hx-durability-gate',
  description: 'Throwaway durability suspend — the Epic-11 path; continues silently on resume.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  suspendSchema: passthrough,
  resumeSchema: passthrough.optional(),
  execute: async ({ state, setState, resumeData, suspend }) => {
    if (resumeData === undefined) {
      execLog.push('durability:suspend');
      await setState({ ...state, suspendedFor: 'durability' });
      return await suspend({});
    }
    execLog.push('durability:resumed');
    await setState({ ...state, suspendedFor: undefined });
    return {};
  },
});

const durabilityContinueStep = createStep({
  id: 'hx-durability-continue',
  description: 'Throwaway continuation — proves a durability resume advances past the suspend.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
  execute: async () => {
    execLog.push('continue');
    return {};
  },
});

const durabilityWorkflow = createWorkflow({
  id: 'hx-durability-passthrough',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developStoryStateSchema,
})
  .then(durabilityGateStep)
  .then(durabilityContinueStep)
  .commit();

function buildInitialState(opts: { workingDir: string; repoUrl: string }): DevelopStoryState {
  return developStoryStateSchema.parse({
    repoUrl: opts.repoUrl,
    repoHost: 'github',
    repoOwner: 'acme',
    repoName: 'repo',
    baseBranch: 'develop',
    credentialsRef: CREDENTIALS_REF,
    workingDir: opts.workingDir,
    storyBranch: STORY_BRANCH,
    provisioned: true,
    currentStage: 'finalise',
    reportPath: path.join(tmpRoot, 'report.md'),
  });
}

/** Scenario 1 — COLD re-present (IV3 + the NFR8 re-present slice). */
async function coldRePresent(mastra: Mastra, originUrl: string): Promise<void> {
  resetLog();
  const workflow = mastra.getWorkflow('approvalWorkflow');
  const workingDir = seedWorkingTree('cold');
  const initialState = buildInitialState({ workingDir, repoUrl: originUrl });

  // Suspend on the approval gate.
  const run = await workflow.createRun();
  const startResult = await run.start({
    inputData: {},
    initialState,
    outputOptions: { includeState: true },
  });
  assert.equal(
    startResult.status,
    'suspended',
    `cold: expected suspended, got ${startResult.status}`,
  );
  const snapshotState = startResult.state as DevelopStoryState;
  assert.equal(
    snapshotState.suspendedFor,
    'approval',
    'cold: suspendedFor not approval on suspend',
  );
  assert.ok(snapshotState.pendingApproval, 'cold: pendingApproval not set on suspend');

  // Force the COLD path: delete the working tree so isWorkingTreeReady → false.
  rmSync(workingDir, { recursive: true, force: true });
  assert.equal(
    existsSync(workingDir),
    false,
    'cold: working dir not deleted (cold path not forced)',
  );

  // Resume with NO decision → re-materialize (FR12a) THEN re-present (re-suspend), not skip.
  const resumeResult = await resumeDevelopStoryRun({
    workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
    runId: run.runId,
    snapshotState,
    resumeData: undefined,
    outputOptions: { includeState: true },
  });

  // FR12a — the cold re-clone restored the sentinel committed before the suspend.
  assert.ok(
    existsSync(path.join(workingDir, SENTINEL_NAME)),
    'cold: sentinel NOT restored by the cold re-clone (FR12a)',
  );
  assert.equal(
    readFileSync(path.join(workingDir, SENTINEL_NAME), 'utf8'),
    SENTINEL_BODY,
    'cold: sentinel content mismatch',
  );

  // Re-presented, not skipped: re-suspended with the SAME pending approval intact.
  assert.equal(
    resumeResult.status,
    'suspended',
    `cold: expected re-suspended, got ${resumeResult.status}`,
  );
  const finalState = resumeResult.state as DevelopStoryState;
  assert.equal(
    finalState.suspendedFor,
    'approval',
    'cold: suspendedFor not preserved on re-present',
  );
  assert.ok(
    finalState.pendingApproval,
    'cold: pendingApproval dropped (request was skipped — AC3 violated)',
  );
  assert.equal(finalState.pendingApproval?.gate, GATE, 'cold: re-presented a DIFFERENT gate');
  assert.ok(!execLog.includes('proceed:'), 'cold: gate proceeded (should have re-presented)');
  // IV2 — the discriminator agrees with the observed outcome.
  assert.equal(
    classifyResumeSuspend(finalState.suspendedFor),
    're-present',
    'cold: discriminator disagrees with re-present',
  );

  // NFR8 — the resolved git token never reaches state / snapshot / the re-presented payload.
  assert.ok(
    !JSON.stringify(snapshotState).includes(FAKE_SECRET),
    'cold: snapshot leaked the secret',
  );
  assert.ok(
    !JSON.stringify(finalState).includes(FAKE_SECRET),
    'cold: final state leaked the secret',
  );
  assert.ok(
    !JSON.stringify(finalState.pendingApproval).includes(FAKE_SECRET),
    'cold: re-presented payload leaked the secret',
  );
}

/** Scenario 2 — durability passthrough (IV4): a durability suspend continues silently on resume. */
async function durabilityPassthrough(mastra: Mastra): Promise<void> {
  resetLog();
  const workflow = mastra.getWorkflow('durabilityWorkflow');
  const workingDir = seedWorkingTree('durability');
  const initialState = buildInitialState({ workingDir, repoUrl: 'file:///unused' });

  const run = await workflow.createRun();
  const startResult = await run.start({
    inputData: {},
    initialState,
    outputOptions: { includeState: true },
  });
  assert.equal(
    startResult.status,
    'suspended',
    `durability: expected suspended, got ${startResult.status}`,
  );
  const snapshotState = startResult.state as DevelopStoryState;
  assert.equal(
    snapshotState.suspendedFor,
    'durability',
    'durability: suspendedFor not durability on suspend',
  );
  // IV2 — a durability suspend is classified 'continue' and is NOT an approval re-present.
  assert.equal(
    classifyResumeSuspend(snapshotState.suspendedFor),
    'continue',
    'durability: discriminator should continue',
  );
  assert.equal(
    isApprovalSuspend(snapshotState),
    false,
    'durability: must not be treated as an approval suspend',
  );

  // Resume (warm) → continue silently, no re-present, no spurious approval pause.
  const resumeResult = await resumeDevelopStoryRun({
    workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
    runId: run.runId,
    snapshotState,
    resumeData: { ack: true },
    outputOptions: { includeState: true },
  });
  assert.equal(
    resumeResult.status,
    'success',
    `durability: expected success (continued), got ${resumeResult.status}`,
  );
  assert.ok(execLog.includes('durability:resumed'), 'durability: suspend step did not resume');
  assert.ok(
    execLog.includes('continue'),
    'durability: run did not advance past the suspend (spurious pause?)',
  );
  const finalState = resumeResult.state as DevelopStoryState;
  assert.equal(
    finalState.suspendedFor,
    undefined,
    'durability: suspendedFor not cleared on continue',
  );
}

/**
 * Scenario 3 — resume-detector gate approval short-circuit (IV2 gate-level, Task 2). Invokes the real
 * gate step directly on an approval snapshot and asserts it RE-PRESENTS (recommendedStage 0, markers
 * intact, report note) WITHOUT advancing to a downstream skip stage and WITHOUT reaching the agent.
 * If the branch were missing, execute would fall through to `resumeDetectorAgent.generate` (a real
 * model call) and throw here — so a clean recommendedStage:0 return is itself proof of the guard.
 */
async function resumeDetectorApprovalGuard(): Promise<void> {
  const reportPath = path.join(tmpRoot, 'gate-report.md');
  writeFileSync(reportPath, '# implementation report\n');
  const rc = new RequestContext();
  rc.set('workingDir', tmpRoot); // repoRoot + verifyArtifacts read this (no matching artifacts → all absent)

  const runGuard = async (suspendedFor: 'approval', gateLabel: string) => {
    const snapshot = developStoryStateSchema.parse({
      ...buildInitialState({ workingDir: tmpRoot, repoUrl: 'file:///unused' }),
      suspendedFor,
      pendingApproval: {
        gate: gateLabel,
        payload: { gate: gateLabel, summary: 'ctx only' },
        requestedAt: '2026-06-12T00:00:00Z',
      },
      reportPath,
    });
    let capturedState: DevelopStoryState | undefined;
    let bailed = false;
    const result = (await resumeDetectorGateStep.execute({
      state: snapshot,
      setState: async (s: DevelopStoryState) => {
        capturedState = s;
      },
      requestContext: rc,
      getStepResult: () => undefined,
      bail: (x: unknown) => {
        bailed = true;
        return x;
      },
    } as unknown as Parameters<typeof resumeDetectorGateStep.execute>[0])) as {
      ok: boolean;
      recommendedStage?: number;
    };

    assert.equal(
      bailed,
      false,
      `${gateLabel}: gate bailed/HALTed on an approval snapshot (should re-present)`,
    );
    assert.equal(result.ok, true, `${gateLabel}: gate did not return ok`);
    assert.equal(
      result.recommendedStage,
      0,
      `${gateLabel}: gate advanced past the approval (should be stage 0 re-present)`,
    );
    assert.equal(
      capturedState?.suspendedFor,
      'approval',
      `${gateLabel}: gate changed suspendedFor (markers must stay intact)`,
    );
    assert.ok(
      capturedState?.pendingApproval,
      `${gateLabel}: gate cleared pendingApproval (only a real decision may)`,
    );
    assert.equal(
      capturedState?.pendingApproval?.gate,
      gateLabel,
      `${gateLabel}: gate mutated the pending gate`,
    );
  };

  // The Story 13.2 approval gate AND the Story 13.4 on-halt gate both set suspendedFor='approval' —
  // the discriminator is gate-agnostic, so BOTH must re-present (optional on-halt coverage). Gate
  // labels are the `pendingApproval.gate` enum values ('pre-finalise' = approval gate, 'on-halt' = 13.4).
  await runGuard('approval', GATE);
  await runGuard('approval', 'on-halt');

  const reportAfter = readFileSync(reportPath, 'utf8');
  assert.ok(
    reportAfter.includes('Resume re-present'),
    'gate did not append a re-present note to the report (NFR8 — gate label only)',
  );
  assert.ok(!reportAfter.includes(FAKE_SECRET), 'gate report leaked the secret');
}

async function main(): Promise<void> {
  const originUrl = seedColdOrigin();
  const mastra = new Mastra({
    workflows: { approvalWorkflow, durabilityWorkflow },
    storage: new LibSQLStore({
      id: 'harness-storage',
      url: `file:${path.join(tmpRoot, 'harness.db')}`,
    }),
  });

  await coldRePresent(mastra, originUrl);
  await durabilityPassthrough(mastra);
  await resumeDetectorApprovalGuard();

  console.log('✅ Story 13.6 resume re-present + durability-passthrough harness PASSED');
  console.log(
    '   cold:        re-clone restored sentinel (FR12a) → re-suspended, pendingApproval intact (IV3)',
  );
  console.log(
    '   durability:  suspend → resume continued silently, no spurious approval pause (IV4)',
  );
  console.log(
    '   gate guard:  approval (+ on-halt) snapshot → recommendedStage 0 re-present, markers intact, no agent (IV2)',
  );
  console.log(
    '   nfr8:        resolved git token absent from state / snapshot / re-presented payload / report (IV5)',
  );
}

main()
  .catch((err) => {
    console.error('❌ Story 13.6 resume-represent harness FAILED');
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
