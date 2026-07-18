import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeRepoFile, readRepoFile, editRepoFile } from './file-edit-ops.ts';
import { readWriteLog, type WriteLogStore } from './file-edit-tracking.ts';

/** Minimal in-memory filesystem implementing the subset the ops use. */
function makeFakeFs() {
  const files = new Map<string, string>();
  return {
    files,
    async writeFile(p: string, content: string, _opts?: unknown) {
      files.set(p, content);
    },
    async readFile(p: string, _opts?: unknown) {
      if (!files.has(p)) throw new Error(`ENOENT ${p}`);
      return files.get(p)!;
    },
    async exists(p: string) {
      return files.has(p);
    },
  };
}

function makeStore(): WriteLogStore & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>();
  return { map, get: (k) => map.get(k), set: (k, v) => void map.set(k, v) };
}

test('writeRepoFile creates a file and records the write', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  const res = await writeRepoFile(fs as any, store, 'src/new.ts', 'export const x = 1;\n');
  assert.equal(res.path, 'src/new.ts');
  assert.equal(res.bytes, Buffer.byteLength('export const x = 1;\n', 'utf8'));
  assert.equal(fs.files.get('src/new.ts'), 'export const x = 1;\n');
  assert.deepEqual(readWriteLog(store), ['src/new.ts']);
});

test('writeRepoFile rejects the story/task document surface (FR6)', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await assert.rejects(
    () => writeRepoFile(fs as any, store, 'docs/stories/story.9.2.x/story.9.2.x.md', 'nope'),
    /story\/task document is owned/,
  );
  assert.equal(fs.files.size, 0);
  assert.deepEqual(readWriteLog(store), []);
});

test('writeRepoFile rejects path escapes (FR21/NFR9)', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await assert.rejects(
    () => writeRepoFile(fs as any, store, '../escape.ts', 'x'),
    /escapes the clone root/,
  );
});

test('readRepoFile round-trips and reports absence', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await writeRepoFile(fs as any, store, 'src/a.ts', 'hello');
  assert.deepEqual(await readRepoFile(fs as any, 'src/a.ts'), {
    path: 'src/a.ts',
    content: 'hello',
    exists: true,
  });
  assert.deepEqual(await readRepoFile(fs as any, 'src/missing.ts'), {
    path: 'src/missing.ts',
    content: '',
    exists: false,
  });
});

test('editRepoFile applies a first-occurrence replacement', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await writeRepoFile(fs as any, store, 'src/a.ts', 'foo bar foo');
  const res = await editRepoFile(fs as any, store, 'src/a.ts', 'foo', 'baz');
  assert.equal(res.replacements, 1);
  assert.equal(fs.files.get('src/a.ts'), 'baz bar foo');
});

test('editRepoFile replaceAll replaces every occurrence', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await writeRepoFile(fs as any, store, 'src/a.ts', 'foo bar foo');
  const res = await editRepoFile(fs as any, store, 'src/a.ts', 'foo', 'baz', true);
  assert.equal(res.replacements, 2);
  assert.equal(fs.files.get('src/a.ts'), 'baz bar baz');
});

test('editRepoFile throws when the file does not exist (requireReadBeforeWrite)', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await assert.rejects(
    () => editRepoFile(fs as any, store, 'src/missing.ts', 'a', 'b'),
    /does not exist/,
  );
});

test('editRepoFile throws when oldText is absent (no silent no-op)', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await writeRepoFile(fs as any, store, 'src/a.ts', 'hello');
  await assert.rejects(
    () => editRepoFile(fs as any, store, 'src/a.ts', 'NOPE', 'x'),
    /oldText not found/,
  );
});

test('editRepoFile rejects the document surface before touching the fs (FR6)', async () => {
  const fs = makeFakeFs();
  const store = makeStore();
  await assert.rejects(
    () => editRepoFile(fs as any, store, 'task.2.workspace.md', 'a', 'b'),
    /story\/task document is owned/,
  );
});
