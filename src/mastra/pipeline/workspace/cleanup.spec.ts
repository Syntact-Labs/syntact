import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  rm,
  mkdir,
  writeFile,
  readFile,
  utimes,
  type readdir as fsReaddir,
  type stat as fsStat,
} from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  classifyCleanup,
  shouldCleanup,
  cleanupRun,
  sweepOrphans,
  createCleanupHooks,
  createReportFinalisationHooks,
  type TerminalReason,
} from './cleanup.ts';
import {
  bootstrapReport,
  assertReportFinalised,
} from '../../tools/develop-story/implementation-report.ts';
import type { WorkflowRunStatus } from '@mastra/core/workflows';

const tmps: string[] = [];
async function tmp(prefix = 'syntact-cleanup-'): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), prefix));
  tmps.push(d);
  return d;
}
afterEach(async () => {
  while (tmps.length) {
    const d = tmps.pop();
    if (d) await rm(d, { recursive: true, force: true });
  }
});

// ── AC1 / IV2–IV4: classify table (no I/O) ──
test('classifyCleanup — D2 disposition table', () => {
  const cases: ReadonlyArray<
    [WorkflowRunStatus, TerminalReason | undefined, 'cleanup' | 'preserve']
  > = [
    ['success', undefined, 'cleanup'], // clean completion
    ['bailed', 'deny', 'cleanup'], // gate deny
    ['bailed', 'abort', 'cleanup'], // gate abort
    ['bailed', 'halt', 'preserve'], // HALT (D2)
    ['bailed', undefined, 'preserve'], // ambiguous bail → preserve
    ['bailed', 'completed', 'preserve'], // bail w/ non-deny/abort reason → preserve
    ['suspended', undefined, 'preserve'], // durability/approval suspend
    ['paused', undefined, 'preserve'],
    ['waiting', undefined, 'preserve'],
    ['failed', undefined, 'preserve'], // conservative
    ['tripwire', undefined, 'preserve'],
    ['canceled', undefined, 'preserve'],
    ['running', undefined, 'preserve'],
  ];
  for (const [status, terminalReason, expected] of cases) {
    assert.equal(
      classifyCleanup({ status, terminalReason }),
      expected,
      `(${status}, ${terminalReason ?? 'absent'}) → ${expected}`,
    );
    assert.equal(shouldCleanup({ status, terminalReason }), expected === 'cleanup');
  }
});

// ── AC2 / IV1: cleanupRun happy path ──
test('cleanupRun — destroys sandbox once and removes working dir', async () => {
  const dir = await tmp();
  let destroyCalls = 0;
  const sandbox = {
    destroy: async () => {
      destroyCalls++;
    },
  };
  await cleanupRun({ workingDir: dir, sandbox });
  assert.equal(destroyCalls, 1);
  assert.equal(existsSync(dir), false);
});

test('cleanupRun — no sandbox handle still removes working dir', async () => {
  const dir = await tmp();
  await cleanupRun({ workingDir: dir });
  assert.equal(existsSync(dir), false);
});

// ── AC2 best-effort: failures warn (secret-free) and never throw ──
test('cleanupRun — swallows destroy() and rm failures, logs warnings, never throws', async () => {
  const warnings: string[] = [];
  const logger = { warn: (m: string) => warnings.push(m) };
  const sandbox = {
    destroy: async () => {
      throw new Error('destroy boom');
    },
  };
  const throwingRm = (async () => {
    throw new Error('rm boom');
  }) as unknown as typeof rm;

  await assert.doesNotReject(
    cleanupRun({ workingDir: '/nonexistent/path', sandbox, rm: throwingRm, logger }),
  );
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /sandbox\.destroy\(\) failed/);
  assert.match(warnings[1], /rm\(workingDir\) failed/);
  // secret-free: warnings carry only the error message, no token-looking material
  for (const w of warnings) assert.doesNotMatch(w, /ghp_|token=|password|secret/i);
});

// ── AC3 / IV3 / IV4: hook preserve no-op ──
test('createCleanupHooks — preserve dispositions do not call cleanupRun (dir intact, rm unused)', async () => {
  const dir = await tmp();
  let rmCalls = 0;
  const spyRm = (async () => {
    rmCalls++;
  }) as unknown as typeof rm;
  const { onFinish, onError } = createCleanupHooks({ rm: spyRm });

  // IV3 — suspended preserves
  await onFinish({
    status: 'suspended',
    state: { workingDir: dir },
    requestContext: { get: () => undefined },
  } as any);

  // IV4 — bailed + halt preserves
  await onFinish({
    status: 'bailed',
    state: { workingDir: dir, terminalReason: 'halt' },
    requestContext: { get: () => undefined },
  } as any);

  // onError (failed/tripwire) preserves
  await onError({
    status: 'failed',
    state: { workingDir: dir },
    requestContext: { get: () => undefined },
  } as any);

  assert.equal(rmCalls, 0);
  assert.equal(existsSync(dir), true);
});

// ── AC2: hook cleanup path tears down sandbox + removes dir ──
test('createCleanupHooks — success disposition tears down sandbox and removes working dir', async () => {
  const dir = await tmp();
  let destroyCalls = 0;
  const spySandbox = {
    destroy: async () => {
      destroyCalls++;
    },
  };
  const { onFinish } = createCleanupHooks();
  await onFinish({
    status: 'success',
    state: { workingDir: dir },
    requestContext: { get: (k: string) => (k === 'sandbox' ? spySandbox : undefined) },
  } as any);
  assert.equal(destroyCalls, 1);
  assert.equal(existsSync(dir), false);
});

test('createCleanupHooks — cleanup disposition with no workingDir is a no-op', async () => {
  let rmCalls = 0;
  const spyRm = (async () => {
    rmCalls++;
  }) as unknown as typeof rm;
  const { onFinish } = createCleanupHooks({ rm: spyRm });
  await onFinish({
    status: 'success',
    state: {},
    requestContext: { get: () => undefined },
  } as any);
  assert.equal(rmCalls, 0);
});

// ── Story 11.4 / IV1: report-finalisation hooks — failure path finalises, success path no-ops ──

/** Bootstrap a pending skeleton report in a temp dir; returns its absolute path. */
async function pendingReport(): Promise<string> {
  const dir = await tmp('syntact-report-');
  return bootstrapReport({
    storyDirAbs: dir,
    epicId: '11',
    storyId: '4',
    startedAt: '2026-06-11T00:00:00Z',
  });
}

test('createReportFinalisationHooks — onError(failed/halt) finalises the report in-place (IV1)', async () => {
  const reportPath = await pendingReport();
  // pre-condition: a fresh report is NOT finalised
  assert.ok(assertReportFinalised(await readFile(reportPath, 'utf8')).length > 0);

  const { onError } = createReportFinalisationHooks({ now: () => '2026-06-11T01:00:00Z' });
  await onError({
    status: 'failed',
    state: {
      reportPath,
      terminalReason: 'halt',
      // task.59: the non-success terminal threads its accumulated usage into the Token Cost cell.
      tokenUsage: {
        inputTokens: 800,
        outputTokens: 200,
        totalTokens: 1000,
        calls: 3,
        callsWithoutUsage: 0,
      },
    },
  } as any);

  const finalised = await readFile(reportPath, 'utf8');
  // IV1 "finalised" = real Finished timestamp + terminal Final Status (Halted) + no ⏳ Pending rows.
  // Note: assertReportFinalised is the SUCCESS gate — it intentionally rejects 'Halted' as
  // non-terminal-for-completion, so it is NOT the right check for the failure path.
  assert.match(finalised, /\| Final Status \| Halted \|/);
  assert.match(finalised, /\| Finished \| 2026-06-11T01:00:00Z \|/);
  // task.59: cost stamped on the failure terminal (where the runner stdout may be lost).
  assert.match(
    finalised,
    /\| Token Cost \| 1,000 total \(800 in \+ 200 out\) across 3 agent call\(s\) \|/,
  );
  assert.doesNotMatch(finalised, /⏳ Pending/); // every placeholder + pending progress row resolved
});

test('createReportFinalisationHooks — Token Cost resolves to unavailable when state has no tokenUsage (task.59)', async () => {
  const reportPath = await pendingReport();
  const { onError } = createReportFinalisationHooks({ now: () => '2026-06-11T01:30:00Z' });
  await onError({
    status: 'failed',
    state: { reportPath, terminalReason: 'halt' }, // no tokenUsage recorded (hard HALT before any terminal wrote it)
  } as any);

  const finalised = await readFile(reportPath, 'utf8');
  assert.match(finalised, /\| Token Cost \| unavailable \(no agent calls recorded\) \|/);
  assert.doesNotMatch(finalised, /⏳ Pending/);
});

test('createReportFinalisationHooks — task.60: a hard error reads the LIVE requestContext counter (state never copied it)', async () => {
  const reportPath = await pendingReport();
  const { onError } = createReportFinalisationHooks({ now: () => '2026-06-11T02:30:00Z' });
  // The hard-error terminal: state.tokenUsage was NEVER written (no commit/finalise terminal ran), but the
  // per-run counter is live on requestContext under 'pipelineTokenUsage'. The hook must read it directly so
  // the cost is captured rather than degrading to `unavailable`.
  await onError({
    status: 'failed',
    state: { reportPath, terminalReason: 'halt' }, // deliberately no tokenUsage
    requestContext: {
      get: (k: string) =>
        k === 'pipelineTokenUsage'
          ? {
              inputTokens: 1200,
              outputTokens: 300,
              totalTokens: 1500,
              calls: 4,
              callsWithoutUsage: 0,
            }
          : undefined,
    },
  } as any);

  const finalised = await readFile(reportPath, 'utf8');
  assert.match(
    finalised,
    /\| Token Cost \| 1,500 total \(1,200 in \+ 300 out\) across 4 agent call\(s\) \|/,
  );
  assert.doesNotMatch(finalised, /⏳ Pending/);
});

test('createReportFinalisationHooks — onError(deny/abort) maps to Aborted', async () => {
  const reportPath = await pendingReport();
  const { onError } = createReportFinalisationHooks({ now: () => '2026-06-11T02:00:00Z' });
  await onError({ status: 'bailed', state: { reportPath, terminalReason: 'abort' } } as any);
  assert.match(await readFile(reportPath, 'utf8'), /\| Final Status \| Aborted \|/);
});

test('createReportFinalisationHooks — onFinish(success) is a no-op (success path owns finalisation)', async () => {
  const reportPath = await pendingReport();
  const before = await readFile(reportPath, 'utf8');
  const { onFinish } = createReportFinalisationHooks({ now: () => '2026-06-11T03:00:00Z' });
  await onFinish({ status: 'success', state: { reportPath } } as any);
  assert.equal(await readFile(reportPath, 'utf8'), before); // untouched — still pending
  assert.ok(assertReportFinalised(before).length > 0);
});

test('createReportFinalisationHooks — best-effort: missing report / finalise throw never crashes teardown (NFR8)', async () => {
  const warnings: string[] = [];
  const { onError } = createReportFinalisationHooks({
    now: () => '2026-06-11T04:00:00Z',
    logger: { warn: (m) => warnings.push(m) },
  });
  // reportPath points at a non-existent file → finaliseReport's read throws → caught + warned, never rejects
  await assert.doesNotReject(
    onError({
      status: 'failed',
      state: { reportPath: '/nonexistent/story.11.4.implementation.1.md', terminalReason: 'halt' },
    } as any),
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /finaliseReport failed/);
});

test('createReportFinalisationHooks — no reportPath in state is a silent no-op', async () => {
  const warnings: string[] = [];
  const { onError } = createReportFinalisationHooks({ logger: { warn: (m) => warnings.push(m) } });
  await assert.doesNotReject(onError({ status: 'failed', state: {} } as any));
  assert.equal(warnings.length, 0); // no report bootstrapped (e.g. HALT before first append) → nothing to do
});

// ── AC4 / IV5: sweepOrphans removes only aged orphans; live + fresh + outside-root survive ──
test('sweepOrphans — sweeps aged orphan only; fresh, live, and out-of-root paths survive', async () => {
  const root = await tmp('syntact-ws-');
  const now = 1_000_000_000_000; // injected clock
  const ttlMs = 60_000;

  const mkRunDir = async (name: string, mtimeMs: number) => {
    const full = join(root, name);
    await mkdir(full);
    await writeFile(join(full, 'marker'), 'x');
    const secs = mtimeMs / 1000;
    await utimes(full, secs, secs);
  };

  await mkRunDir('run-old', now - ttlMs - 10_000); // aged → swept
  await mkRunDir('run-new', now - 1_000); // fresh → kept
  await mkRunDir('run-live', now - ttlMs - 10_000); // aged but active → kept

  // sentinel OUTSIDE the workspace root proves the sweep cannot escape
  const sentinel = await tmp('syntact-snapshot-');
  await writeFile(join(sentinel, 'snapshot.db'), 'snapshot');

  const swept = await sweepOrphans({
    workspaceRoot: root,
    ttlMs,
    now,
    isActive: (n) => n === 'run-live',
  });

  assert.deepEqual(swept, ['run-old']);
  assert.equal(existsSync(join(root, 'run-old')), false);
  assert.equal(existsSync(join(root, 'run-new')), true);
  assert.equal(existsSync(join(root, 'run-live')), true);
  assert.equal(existsSync(join(sentinel, 'snapshot.db')), true);
});

test('sweepOrphans — honours an async isActive predicate', async () => {
  const root = await tmp('syntact-ws-');
  const now = 2_000_000_000_000;
  const ttlMs = 1_000;
  const full = join(root, 'run-active');
  await mkdir(full);
  const secs = (now - ttlMs - 5_000) / 1000;
  await utimes(full, secs, secs);

  const swept = await sweepOrphans({
    workspaceRoot: root,
    ttlMs,
    now,
    isActive: async (n) => n === 'run-active',
  });
  assert.deepEqual(swept, []);
  assert.equal(existsSync(full), true);
});

// ── AC4 scope guard: malicious child names are never removed outside the root ──
test('sweepOrphans — scope guard rejects path-escaping entry names', async () => {
  const now = 3_000_000_000_000;
  const rmTargets: string[] = [];
  const spyRm = (async (p: string) => {
    rmTargets.push(p);
  }) as unknown as typeof rm;

  // stub readdir returning hostile dirents; stub stat returns an aged mtime so age check passes
  const stubReaddir = (async () => [
    { name: '..', isDirectory: () => true },
    { name: '../escape', isDirectory: () => true },
    { name: 'nested/child', isDirectory: () => true },
  ]) as unknown as typeof fsReaddir;
  const stubStat = (async () => ({ mtimeMs: 0 })) as unknown as typeof fsStat;

  const swept = await sweepOrphans({
    workspaceRoot: '/ws',
    ttlMs: 1,
    now,
    readdir: stubReaddir,
    stat: stubStat,
    rm: spyRm,
  });

  assert.deepEqual(swept, []);
  assert.equal(rmTargets.length, 0);
});

// ── AC4: non-directory entries are skipped ──
test('sweepOrphans — skips non-directory entries', async () => {
  const root = await tmp('syntact-ws-');
  const now = 4_000_000_000_000;
  await writeFile(join(root, 'stray-file'), 'x');
  const secs = (now - 100_000) / 1000;
  await utimes(join(root, 'stray-file'), secs, secs);

  const swept = await sweepOrphans({ workspaceRoot: root, ttlMs: 1_000, now });
  assert.deepEqual(swept, []);
  assert.equal(existsSync(join(root, 'stray-file')), true);
});
