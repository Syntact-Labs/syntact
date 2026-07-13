/**
 * Verification harness for Task 2 — workspace file-edit tools (fixes F1).
 *
 * NOT a `.spec.ts` (it imports `@mastra/core/workspace`, outside the strip-types-safe set, and
 * drives a REAL `LocalFilesystem` against a temp clone). Run it directly:
 *
 *     node_modules/.bin/tsx src/mastra/pipeline/workspace/file-edit-tools.harness.ts
 *
 * It exercises the PRODUCTION per-run workspace seam (`createRunWorkspace`) + the PRODUCTION
 * file-edit ops (`writeRepoFile` / `readRepoFile` / `editRepoFile`) + the deterministic write-log
 * reconciliation, end-to-end and OFFLINE:
 *   - IV1: writeRepoFile creates a REAL file on disk inside the clone, and the write-log records it.
 *   - IV2: readRepoFile round-trips; editRepoFile applies a surgical old→new replacement on disk.
 *   - IV3: FR6 — writing the story/task document path is rejected (guard) and never hits the fs.
 *   - IV4: NFR9/containment — LocalFilesystem({ contained: true }) rejects a path-traversal escape
 *          even when the FR6 guard is bypassed (native defence).
 *   - IV5: reconcileFilesModified prefers the recorded write-set over a self-report that omits a file.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRunSandbox } from './sandbox';
import { createRunWorkspace } from './workspace';
import { writeRepoFile, readRepoFile, editRepoFile } from '../tools/file-edit-ops';
import {
  readWriteLog,
  reconcileFilesModified,
  type WriteLogStore,
} from '../tools/file-edit-tracking';

function makeStore(): WriteLogStore {
  const map = new Map<string, unknown>();
  return { get: (k) => map.get(k), set: (k, v) => void map.set(k, v) };
}

async function main() {
  const workingDir = mkdtempSync(path.join(os.tmpdir(), 'task2-fileedit-'));
  // Seed a file so editRepoFile has something to read.
  writeFileSync(path.join(workingDir, 'seed.ts'), 'const a = 1;\nconst b = 2;\n');

  const sandbox = createRunSandbox({ workingDir });
  await sandbox.start?.();
  const workspace = createRunWorkspace({ workingDir, sandbox });
  await workspace.init();

  // The filesystem is a concrete LocalFilesystem instance, so resolveFilesystem ignores the ctx.
  const fakeCtx = { get: () => undefined, set: () => {} } as any;
  const fs = await workspace.resolveFilesystem({ requestContext: fakeCtx });
  assert.ok(fs, 'IV0: workspace resolves a filesystem provider');

  const store = makeStore();

  // ── IV1: write creates a real file on disk + records it ──
  const w = await writeRepoFile(fs!, store, 'src/new-module.ts', 'export const hello = "world";\n');
  assert.equal(w.path, 'src/new-module.ts');
  assert.ok(existsSync(path.join(workingDir, 'src/new-module.ts')), 'IV1: file exists on disk');
  assert.equal(
    readFileSync(path.join(workingDir, 'src/new-module.ts'), 'utf8'),
    'export const hello = "world";\n',
    'IV1: file content matches',
  );
  assert.deepEqual(readWriteLog(store), ['src/new-module.ts'], 'IV1: write recorded');

  // ── IV2: read round-trips; edit applies on disk ──
  const r = await readRepoFile(fs!, 'seed.ts');
  assert.equal(r.exists, true);
  assert.match(r.content, /const a = 1;/, 'IV2: read returns seed content');
  const e = await editRepoFile(fs!, store, 'seed.ts', 'const a = 1;', 'const a = 42;');
  assert.equal(e.replacements, 1);
  assert.match(
    readFileSync(path.join(workingDir, 'seed.ts'), 'utf8'),
    /const a = 42;/,
    'IV2: edit applied on disk',
  );
  assert.deepEqual(
    readWriteLog(store).sort(),
    ['seed.ts', 'src/new-module.ts'].sort(),
    'IV2: edit also recorded',
  );

  // ── IV3: FR6 — story/task document path rejected, never reaches the fs ──
  await assert.rejects(
    () => writeRepoFile(fs!, store, 'docs/tasks/task.2.x/task.2.x.md', 'should not write'),
    /story\/task document is owned/,
    'IV3: FR6 guard rejects the task document',
  );
  assert.ok(
    !existsSync(path.join(workingDir, 'docs/tasks/task.2.x/task.2.x.md')),
    'IV3: no file written',
  );

  // ── IV4: containment — native LocalFilesystem rejects traversal even past the guard ──
  let containmentEnforced = false;
  try {
    await fs!.writeFile('../escaped.ts', 'escape', { overwrite: true, recursive: true });
  } catch {
    containmentEnforced = true;
  }
  assert.ok(containmentEnforced, 'IV4: LocalFilesystem(contained) blocks path-traversal escape');
  assert.ok(
    !existsSync(path.join(path.dirname(workingDir), 'escaped.ts')),
    'IV4: no escaped file outside the clone',
  );

  // ── IV5: reconciliation prefers the recorded write-set ──
  const recon = reconcileFilesModified(readWriteLog(store), ['seed.ts']); // agent under-reports
  assert.equal(recon.filesModified.length, 2, 'IV5: recorded set (2) wins over self-report (1)');
  assert.ok(recon.unreportedWrites.includes('src/new-module.ts'), 'IV5: discrepancy surfaced');
  assert.equal(recon.discrepancy, true);

  await workspace.destroy?.();
  await sandbox.stop?.();
  rmSync(workingDir, { recursive: true, force: true });
  console.log('✅ Task 2 file-edit-tools harness: IV1–IV5 passed (real fs, offline)');
}

main().catch((err) => {
  console.error('❌ Task 2 file-edit-tools harness FAILED:', err);
  process.exitCode = 1;
});
