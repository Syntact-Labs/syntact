/**
 * Verification harness for Story 15.5 (Task 2) — the DETERMINISTIC, model-free regression artifact for
 * the develop-TASK pipeline. It is the automated half of the dogfood proof; the model-backed run of
 * `task.8` is recorded separately (non-deterministic, not asserted in CI).
 *
 * NOT part of the spine and NOT a `.spec.ts` (it imports `@mastra/core`, which does NOT load under
 * `node --experimental-strip-types`, so `npm test` / `npm run harness` skip it — project memory). Run it
 * via the tsx import form, which IS the documented harness runner:
 *
 *     node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts
 *
 * It builds a THROWAWAY suspendable workflow whose `stateSchema` is the real `developTaskStateSchema`
 * (15.1) and drives the production resume entrypoint `resumeDevelopStoryRun` (work-item-neutral, reused
 * verbatim per 15.4/E4 — its name is legacy; the logic reads `workItemBranch ?? storyBranch`). The
 * snapshot is a SYNTHETIC task-shaped snapshot (`TASK_ID='fixture'`) — independent of the live dogfood
 * subject so AC1 may substitute `task.13`/`task.9` without touching this file. It mirrors the structure of
 * `src/mastra/pipelines/develop-story/resume-represent.harness.ts` (the develop-story sibling).
 *
 *   - WARM (NFR3 re-attach): the per-run working tree is intact and the origin is BOGUS
 *     (`file:///unused`). Resume must re-attach WITHOUT re-cloning — a clone from the bogus origin would
 *     throw, so a clean `success` proves the warm path. `taskId` / `workItemBranch` / `resolvedTaskFile`
 *     survive the round-trip intact, and `storyBranch` is UNSET throughout (exercises the
 *     `workItemBranch ?? storyBranch` read — E4).
 *   - COLD (FR12a re-clone): the working tree is DELETED first and the origin is a real seeded `file://`
 *     bare repo. `reMaterialize` re-clones + checks out `TASK_BRANCH`, restoring the sentinel committed to
 *     origin BEFORE the suspend; `workItemBranch === TASK_BRANCH` survives.
 *   - NFR8 (no-leak): the fake git token resolved for the cold re-clone never appears in the serialized
 *     snapshot or final state.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkflow, createStep } from '@mastra/core/workflows';
import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { z } from 'zod';
import { developTaskStateSchema, type DevelopTaskState } from './state';
import { resumeDevelopStoryRun, type ResumableWorkflow } from '../../pipeline/workspace/resume-run';

// Synthetic fixture identity — decoupled from the live dogfood subject (AC1 may substitute task.13/task.9).
const TASK_ID = 'fixture';
const TASK_BRANCH = `feature/task.${TASK_ID}.resume-harness`;
const SENTINEL_NAME = 'sentinel.txt';
const SENTINEL_BODY =
  'committed before the suspend — only origin has it; survives a COLD re-clone (FR12a)';
const RESOLVED_TASK_FILE = `docs/tasks/task.${TASK_ID}.resume-harness/task.${TASK_ID}.resume-harness.md`;
const TASK_DIR = `docs/tasks/task.${TASK_ID}.resume-harness`;
const CREDENTIALS_REF = 'cred-ref-task-harness';
// resolveSecret(credentialsRef,'git-token') reads CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN — set so the cold
// path's resolveGitAuth resolves a (fake) credential. For a file:// origin the token is a URL no-op.
const FAKE_SECRET = 'glpat-HARNESS-FAKE-SECRET-do-not-leak-0xDEADBEEF';
process.env.CRED_CRED_REF_TASK_HARNESS_GIT_TOKEN = FAKE_SECRET;

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-develop-task-resume-harness-'));
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

const git = (args: string[], cwd: string) => execFileSync('git', args, { cwd });

/**
 * Seed a bare `origin` carrying `develop` (base) and TASK_BRANCH (with the committed sentinel), so a cold
 * re-clone + fetch + checkout restores the sentinel. Returns a `file://` URL (auth is a no-op for the file
 * scheme — the cold path still resolves + forwards the fake credential, exercising NFR8).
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
  git(['checkout', '-b', TASK_BRANCH], seedDir);
  writeFileSync(path.join(seedDir, SENTINEL_NAME), SENTINEL_BODY);
  git(['add', '-A'], seedDir);
  git(['commit', '-m', 'sentinel committed before suspend'], seedDir);
  git(['push', 'origin', TASK_BRANCH], seedDir);
  return `file://${originDir}`;
}

/** A real per-run working tree on TASK_BRANCH (a valid snapshot); deleted later to force the cold path. */
function seedWorkingTree(label: string): string {
  const dir = path.join(tmpRoot, `work-${label}`);
  execFileSync('git', ['init', '-b', TASK_BRANCH, dir]);
  git(['config', 'user.email', 't@t.dev'], dir);
  git(['config', 'user.name', 'T'], dir);
  writeFileSync(path.join(dir, 'wip.txt'), 'pre-suspend working state');
  git(['add', '-A'], dir);
  git(['commit', '-m', 'seed working tree'], dir);
  return dir;
}

const passthrough = z.object({}).passthrough();

// ── Throwaway resume gate — suspends on first entry (no decision); CONTINUES on any resume. ──
// stateSchema is the REAL developTaskStateSchema so the task-identity fields round-trip through the
// engine's suspend/resume snapshot exactly as a real task run would.
const resumeGateStep = createStep({
  id: 'hx-task-resume-gate',
  description:
    'Throwaway suspendable gate — suspends once, continues on resume (drives the resume entrypoint).',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developTaskStateSchema,
  suspendSchema: passthrough,
  resumeSchema: passthrough.optional(),
  execute: async ({ resumeData, suspend }) => {
    if (resumeData === undefined) return await suspend({}); // first entry → suspend (snapshot taken here)
    return {}; // resume → continue → run reaches success
  },
});

const tailStep = createStep({
  id: 'hx-task-resume-tail',
  description: 'Throwaway continuation — proves the resume advanced past the suspend to success.',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developTaskStateSchema,
  execute: async () => ({}),
});

const taskResumeWorkflow = createWorkflow({
  id: 'hx-task-resume',
  inputSchema: passthrough,
  outputSchema: passthrough,
  stateSchema: developTaskStateSchema,
})
  .then(resumeGateStep)
  .then(tailStep)
  .commit();

/** Build a valid TASK-shaped snapshot. `storyBranch` is intentionally UNSET (E4 — workItemBranch ?? storyBranch). */
function buildTaskState(opts: { workingDir: string; repoUrl: string }): DevelopTaskState {
  return developTaskStateSchema.parse({
    repoUrl: opts.repoUrl,
    repoHost: 'github',
    repoOwner: 'acme',
    repoName: 'repo',
    baseBranch: 'develop',
    credentialsRef: CREDENTIALS_REF,
    workingDir: opts.workingDir,
    workItemBranch: TASK_BRANCH, // generic durable branch (NO storyBranch — proves the task read path)
    taskId: TASK_ID,
    resolvedTaskFile: RESOLVED_TASK_FILE,
    taskBranch: TASK_BRANCH,
    taskDir: TASK_DIR,
    provisioned: true,
    currentStage: 'develop',
    reportPath: path.join(tmpRoot, 'report.md'),
  });
}

let mastra: Mastra;
let coldOriginUrl: string;

before(() => {
  coldOriginUrl = seedColdOrigin();
  mastra = new Mastra({
    workflows: { taskResumeWorkflow },
    storage: new LibSQLStore({
      id: 'task-resume-harness-storage',
      url: `file:${path.join(tmpRoot, 'harness.db')}`,
    }),
  });
});

after(() => {
  for (const fn of cleanup) {
    try {
      fn();
    } catch {
      /* best-effort */
    }
  }
});

/**
 * Suspend the throwaway workflow on the resume gate and return the runId + snapshot state. Mirrors the
 * develop-story sibling: `run.start` with `outputOptions.includeState` surfaces the snapshot the resume
 * entrypoint re-hydrates from.
 */
async function suspendOnGate(workingDir: string, repoUrl: string) {
  const workflow = mastra.getWorkflow('taskResumeWorkflow');
  const initialState = buildTaskState({ workingDir, repoUrl });
  const run = await workflow.createRun();
  const startResult = await run.start({
    inputData: {},
    initialState,
    outputOptions: { includeState: true },
  });
  assert.equal(
    startResult.status,
    'suspended',
    `expected suspended on gate, got ${startResult.status}`,
  );
  const snapshotState = startResult.state as DevelopTaskState;
  // The snapshot is genuinely task-shaped: workItemBranch set, storyBranch absent (E4 read path).
  assert.equal(snapshotState.workItemBranch, TASK_BRANCH, 'snapshot lost workItemBranch');
  assert.equal(snapshotState.storyBranch, undefined, 'snapshot unexpectedly set storyBranch');
  assert.equal(snapshotState.taskId, TASK_ID, 'snapshot lost taskId');
  return { workflow, runId: run.runId, snapshotState };
}

test('WARM resume — tree intact + bogus origin → re-attach (no re-clone); task identity survives (NFR3, E4)', async () => {
  const workingDir = seedWorkingTree('warm');
  // Bogus origin: if resume wrongly took the COLD path it would clone file:///unused and throw here.
  const { workflow, runId, snapshotState } = await suspendOnGate(workingDir, 'file:///unused');

  const resumeResult = (await resumeDevelopStoryRun({
    workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
    runId,
    snapshotState,
    resumeData: { ack: true },
    outputOptions: { includeState: true },
  })) as { status: string; state?: unknown };

  assert.equal(
    resumeResult.status,
    'success',
    `warm: expected success (re-attached), got ${resumeResult.status}`,
  );
  const finalState = resumeResult.state as DevelopTaskState;
  // Durability-critical task identity survives the warm round-trip intact.
  assert.equal(finalState.taskId, TASK_ID, 'warm: taskId did not survive');
  assert.equal(finalState.workItemBranch, TASK_BRANCH, 'warm: workItemBranch did not survive');
  assert.equal(
    finalState.resolvedTaskFile,
    RESOLVED_TASK_FILE,
    'warm: resolvedTaskFile did not survive',
  );
  assert.equal(
    finalState.storyBranch,
    undefined,
    'warm: storyBranch must remain unset (E4 read path)',
  );
  // The intact working tree was re-attached, not re-cloned (the wip sentinel is untouched).
  assert.ok(existsSync(path.join(workingDir, 'wip.txt')), 'warm: working tree was not re-attached');
});

test('COLD resume — tree deleted + real origin → re-clone restores sentinel; workItemBranch survives (FR12a, NFR8)', async () => {
  const workingDir = seedWorkingTree('cold');
  const { workflow, runId, snapshotState } = await suspendOnGate(workingDir, coldOriginUrl);

  // Force the COLD path: delete the working tree so isWorkingTreeReady → false.
  rmSync(workingDir, { recursive: true, force: true });
  assert.equal(
    existsSync(workingDir),
    false,
    'cold: working dir not deleted (cold path not forced)',
  );

  const resumeResult = (await resumeDevelopStoryRun({
    workflow: workflow as unknown as ResumableWorkflow<{ status: string; state?: unknown }>,
    runId,
    snapshotState,
    resumeData: { ack: true },
    outputOptions: { includeState: true },
  })) as { status: string; state?: unknown };

  assert.equal(
    resumeResult.status,
    'success',
    `cold: expected success (re-clone + continue), got ${resumeResult.status}`,
  );
  // FR12a — the cold re-clone restored the sentinel committed to origin before the suspend.
  assert.ok(
    existsSync(path.join(workingDir, SENTINEL_NAME)),
    'cold: sentinel NOT restored by the re-clone (FR12a)',
  );
  const finalState = resumeResult.state as DevelopTaskState;
  assert.equal(
    finalState.workItemBranch,
    TASK_BRANCH,
    'cold: workItemBranch did not survive the cold round-trip',
  );
  // NFR8 — the resolved git token never reaches the serialized snapshot or final state.
  assert.ok(
    !JSON.stringify(snapshotState).includes('glpat'),
    'cold: snapshot leaked the git token',
  );
  assert.ok(
    !JSON.stringify(finalState).includes('glpat'),
    'cold: final state leaked the git token',
  );
});
