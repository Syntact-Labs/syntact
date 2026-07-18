import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createSandboxRoutedFs, shellQuote } from './remote-filesystem-routing.ts';
import { writeRepoFile, readRepoFile, editRepoFile } from '../tools/file-edit-ops.ts';
import { readWriteLog, type WriteLogStore } from '../tools/file-edit-tracking.ts';
import type { WorkspaceSandbox, WorkspaceFilesystem, CommandResult } from '@mastra/core/workspace';

/**
 * Proves the task.11 NFR9 seam: under the remote-stub provider the task.2 file-edit ops route every
 * read through `sandbox.executeCommand` and every write through `sandbox.processes.spawn` (content via
 * stdin, never argv) with ZERO host-fs writes. The routing logic is `createSandboxRoutedFs` (the
 * type-strip-safe core of `StubRemoteFilesystem`); the class itself is a thin MastraFilesystem wrapper
 * verified by `tsc --noEmit` (its concrete `@mastra/core` import does not load under the test runner).
 */

function result(exitCode: number, stdout = '', stderr = ''): CommandResult {
  return { success: exitCode === 0, exitCode, stdout, stderr, executionTimeMs: 0 } as CommandResult;
}

/** Reverse `shellQuote` for the spy's command parsing (handles the `'\''` escape). */
function unquote(quoted: string): string {
  if (quoted.startsWith("'") && quoted.endsWith("'")) {
    return quoted.slice(1, -1).replace(/'\\''/g, "'");
  }
  return quoted;
}

interface SandboxSpy {
  sandbox: WorkspaceSandbox;
  exec: Array<{ cmd: string; args: string[] }>;
  spawned: string[];
  stdin: string[];
  files: Map<string, string>;
}

/**
 * A `WorkspaceSandbox` spy whose `executeCommand` (cat/test/mkdir/rm/…) and `processes.spawn` (tee)
 * are backed by an in-memory file map — no host fs. Records every command, every spawn, and every
 * byte written to a spawned process's stdin so the spec can assert the routing contract.
 */
function makeSandboxSpy(): SandboxSpy {
  const exec: Array<{ cmd: string; args: string[] }> = [];
  const spawned: string[] = [];
  const stdin: string[] = [];
  const files = new Map<string, string>();

  const sandbox = {
    id: 'spy-sandbox',
    name: 'SandboxSpy',
    provider: 'remote-stub',
    executeCommand: async (cmd: string, args: string[] = []): Promise<CommandResult> => {
      exec.push({ cmd, args });
      switch (cmd) {
        case 'test':
          return result(files.has(args[args.length - 1]) ? 0 : 1);
        case 'cat': {
          const p = args[0];
          return files.has(p) ? result(0, files.get(p)!) : result(1, '', `cat: ${p}: No such file`);
        }
        case 'mkdir':
          return result(0);
        case 'rm': {
          const p = args[args.length - 1];
          files.delete(p);
          return result(0);
        }
        default:
          return result(0);
      }
    },
    processes: {
      spawn: async (command: string) => {
        spawned.push(command);
        const append = command.startsWith('tee -a ');
        const rest = command.slice(append ? 'tee -a '.length : 'tee '.length);
        const path = unquote(rest);
        let buffer = '';
        const commit = () => {
          stdin.push(buffer);
          files.set(path, append ? (files.get(path) ?? '') + buffer : buffer);
        };
        const writer = {
          write: (chunk: string | Buffer) => {
            buffer += chunk.toString();
            return true;
          },
          end: (chunk?: string | Buffer) => {
            if (chunk != null) buffer += chunk.toString();
            commit();
          },
        };
        return {
          writer,
          sendStdin: async (data: string) => {
            buffer += data;
          },
          wait: async () => result(0),
        };
      },
    },
  } as unknown as WorkspaceSandbox;

  return { sandbox, exec, spawned, stdin, files };
}

/** A fresh in-memory WriteLogStore for reconciliation assertions. */
function makeStore(): WriteLogStore {
  const m = new Map<string, unknown>();
  return { get: (k) => m.get(k), set: (k, v) => void m.set(k, v) };
}

/**
 * Wrap the routed core with the metadata fields so it satisfies `WorkspaceFilesystem` — exactly the
 * surface `StubRemoteFilesystem` exposes — for driving the real `file-edit-ops` functions.
 */
function asWorkspaceFs(sandbox: WorkspaceSandbox): WorkspaceFilesystem {
  return {
    id: 'spy-fs',
    name: 'StubRemoteFilesystem',
    provider: 'remote-stub',
    status: 'ready',
    ...createSandboxRoutedFs(sandbox),
  } as WorkspaceFilesystem;
}

test('IV1 — reads route through executeCommand (test + cat), never host fs', async () => {
  const spy = makeSandboxSpy();
  spy.files.set('src/seed.ts', 'export const x = 1;\n');
  const fs = asWorkspaceFs(spy.sandbox);

  const r = await readRepoFile(fs, 'src/seed.ts');

  assert.equal(r.exists, true);
  assert.equal(r.content, 'export const x = 1;\n');
  // exists() → test -e ; readFile() → cat
  assert.ok(spy.exec.some((c) => c.cmd === 'test' && c.args.includes('src/seed.ts')));
  assert.ok(spy.exec.some((c) => c.cmd === 'cat' && c.args[0] === 'src/seed.ts'));
  // No spawn for a pure read.
  assert.equal(spy.spawned.length, 0);
});

test('IV2 — writes route through processes.spawn (tee) with content via stdin, never argv', async () => {
  const spy = makeSandboxSpy();
  const store = makeStore();
  const fs = asWorkspaceFs(spy.sandbox);
  const content = 'const greet = () => "hi";\n';

  const res = await writeRepoFile(fs, store, 'src/app.ts', content);

  assert.equal(res.path, 'src/app.ts');
  // Write went through a spawned `tee 'path'`, not executeCommand argv.
  assert.ok(spy.spawned.some((c) => c === `tee ${shellQuote('src/app.ts')}`));
  // Content was delivered through stdin…
  assert.ok(spy.stdin.includes(content));
  // …and NEVER as an executeCommand argument (the quoting-hazard guarantee).
  for (const c of spy.exec) {
    assert.ok(!c.args.includes(content), `content leaked into argv of ${c.cmd}`);
  }
  // The file landed in the in-memory sandbox, and the write was recorded for reconciliation.
  assert.equal(spy.files.get('src/app.ts'), content);
  assert.deepEqual(readWriteLog(store), ['src/app.ts']);
});

test('IV3 — byte-exact round trip including multi-line + special characters', async () => {
  const spy = makeSandboxSpy();
  const store = makeStore();
  const fs = asWorkspaceFs(spy.sandbox);
  // Characters that would be mangled by argv interpolation: quotes, $, backticks, backslash, newlines.
  const content = `line1\nline2 'single' "double" $VAR \`tick\` \\backslash\n\ttabbed\n`;

  await writeRepoFile(fs, store, 'src/tricky.ts', content);
  const r = await readRepoFile(fs, 'src/tricky.ts');

  assert.equal(r.content, content);
});

test('IV4 — zero host-fs writes (the NFR9 guarantee)', async () => {
  const spy = makeSandboxSpy();
  const store = makeStore();
  const fs = asWorkspaceFs(spy.sandbox);
  const probeDir = await mkdtemp(join(tmpdir(), 'syntact-remotefs-'));
  try {
    const rel = 'src/should-not-touch-host.ts';
    await writeRepoFile(fs, store, rel, 'never on host\n');

    // The clone-relative path must not have been created anywhere on the host fs.
    assert.equal(existsSync(resolve(process.cwd(), rel)), false);
    assert.equal(existsSync(resolve(probeDir, rel)), false);
    // The content exists only inside the sandbox's in-memory map.
    assert.equal(spy.files.get(rel), 'never on host\n');
  } finally {
    await rm(probeDir, { recursive: true, force: true });
  }
});

test('IV5 — FR6 guard still rejects task/story docs before any sandbox call', async () => {
  const spy = makeSandboxSpy();
  const store = makeStore();
  const fs = asWorkspaceFs(spy.sandbox);

  await assert.rejects(
    () => writeRepoFile(fs, store, 'docs/tasks/task.99.demo.md', 'nope'),
    /file-edit rejected/,
  );
  // Guard runs above the filesystem — nothing reached the sandbox.
  assert.equal(spy.exec.length, 0);
  assert.equal(spy.spawned.length, 0);
  assert.deepEqual(readWriteLog(store), []);
});

test('IV6 — editRepoFile reads via cat then writes via tee, content updated + recorded', async () => {
  const spy = makeSandboxSpy();
  const store = makeStore();
  spy.files.set('src/edit-me.ts', 'const v = "old";\n');
  const fs = asWorkspaceFs(spy.sandbox);

  const res = await editRepoFile(fs, store, 'src/edit-me.ts', 'old', 'new');

  assert.equal(res.replacements, 1);
  assert.equal(spy.files.get('src/edit-me.ts'), 'const v = "new";\n');
  assert.ok(spy.exec.some((c) => c.cmd === 'cat' && c.args[0] === 'src/edit-me.ts'));
  assert.ok(spy.spawned.some((c) => c === `tee ${shellQuote('src/edit-me.ts')}`));
  assert.deepEqual(readWriteLog(store), ['src/edit-me.ts']);
});

test('IV7 — appendFile routes through tee -a (stdin), preserving existing content', async () => {
  const spy = makeSandboxSpy();
  const fs = asWorkspaceFs(spy.sandbox);
  spy.files.set('src/log.txt', 'first\n');

  await fs.appendFile('src/log.txt', 'second\n');

  assert.ok(spy.spawned.some((c) => c === `tee -a ${shellQuote('src/log.txt')}`));
  assert.equal(spy.files.get('src/log.txt'), 'first\nsecond\n');
});

test('IV8 — deferred members (stat/readdir) throw a clear NotSupported-style error', async () => {
  const spy = makeSandboxSpy();
  const fs = asWorkspaceFs(spy.sandbox);

  await assert.rejects(() => fs.stat('src/app.ts'), /not supported by the offline remote stub/);
  await assert.rejects(() => fs.readdir('src'), /not supported by the offline remote stub/);
});

test('IV9 — writeFile throws when the sandbox lacks a process manager (no spawn path)', async () => {
  const noProc = {
    id: 'no-proc',
    provider: 'remote-stub',
    executeCommand: async (): Promise<CommandResult> => result(0),
  } as unknown as WorkspaceSandbox;
  const fs = createSandboxRoutedFs(noProc);

  await assert.rejects(() => fs.writeFile('src/x.ts', 'data'), /has no processes\/spawn/);
});

test('shellQuote escapes embedded single quotes safely', () => {
  assert.equal(shellQuote('src/plain.ts'), `'src/plain.ts'`);
  assert.equal(shellQuote("a'b.ts"), `'a'\\''b.ts'`);
});
