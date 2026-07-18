import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRunSandbox, runRepoCommand } from './sandbox.ts';
import type { WorkspaceSandbox, CommandResult } from '@mastra/core/workspace';

const tmps: string[] = [];
async function ws(): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), 'syntact-sandbox-'));
  tmps.push(d);
  return d;
}
after(async () => {
  for (const d of tmps) await rm(d, { recursive: true, force: true });
});

test('IV1 — local sandbox runs a fixture command bound to workingDir', async () => {
  const sandbox = createRunSandbox({ workingDir: await ws() });
  await sandbox.start?.();
  const r = await runRepoCommand(sandbox, 'node', ['-e', 'process.stdout.write("sandbox-ok")']);
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /sandbox-ok/);
  assert.equal(sandbox.provider, 'local');
  assert.ok(sandbox.id.length > 0); // IV3 — non-empty sandboxId
  await sandbox.destroy?.();
});

test('IV2 — remote-stub provider routes the same command through the same interface', async () => {
  const sandbox = createRunSandbox({ workingDir: await ws(), provider: 'remote-stub' });
  await sandbox.start?.();
  const r = await runRepoCommand(sandbox, 'node', ['-e', 'process.stdout.write("sandbox-ok")']);
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /sandbox-ok/);
  assert.equal(sandbox.provider, 'remote-stub');
  assert.ok(sandbox.id.length > 0);
  await sandbox.destroy?.();
});

test('IV3 — runRepoCommand routes only through executeCommand (spy)', async () => {
  const calls: Array<[string, string[] | undefined]> = [];
  const spy = {
    id: 'spy-1',
    name: 'Spy',
    provider: 'spy',
    executeCommand: async (c: string, a?: string[]): Promise<CommandResult> => {
      calls.push([c, a]);
      return { success: true, exitCode: 0, stdout: '', stderr: '', executionTimeMs: 0 };
    },
  } as unknown as WorkspaceSandbox;
  await runRepoCommand(spy, 'npm', ['test']);
  assert.deepEqual(calls, [['npm', ['test']]]);
});

test('runRepoCommand throws when the provider lacks executeCommand', async () => {
  const noExec = { id: 'x', name: 'NoExec', provider: 'noexec' } as unknown as WorkspaceSandbox;
  await assert.rejects(
    () => runRepoCommand(noExec, 'node', ['-e', '0']),
    /does not support executeCommand/,
  );
});

test('createRunSandbox throws on an unknown provider key', () => {
  assert.throws(
    () => createRunSandbox({ workingDir: '/tmp', provider: 'nope' as never }),
    /Unknown sandbox provider/,
  );
});
