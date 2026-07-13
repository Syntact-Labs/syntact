import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  recordWrite,
  readWriteLog,
  reconcileFilesModified,
  FILE_EDIT_WRITE_LOG_KEY,
  type WriteLogStore,
} from './file-edit-tracking.ts';

/** Tiny in-memory WriteLogStore for tests (mirrors requestContext get/set). */
function makeStore(): WriteLogStore & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>();
  return { map, get: (k) => map.get(k), set: (k, v) => void map.set(k, v) };
}

test('recordWrite accumulates and dedupes, insertion-ordered', () => {
  const store = makeStore();
  recordWrite(store, 'src/a.ts');
  recordWrite(store, 'src/b.ts');
  recordWrite(store, 'src/a.ts'); // duplicate — ignored
  assert.deepEqual(store.map.get(FILE_EDIT_WRITE_LOG_KEY), ['src/a.ts', 'src/b.ts']);
});

test('readWriteLog returns a copy, empty when absent', () => {
  assert.deepEqual(readWriteLog(undefined), []);
  assert.deepEqual(readWriteLog(null), []);
  const store = makeStore();
  assert.deepEqual(readWriteLog(store), []);
  recordWrite(store, 'src/a.ts');
  const log = readWriteLog(store);
  assert.deepEqual(log, ['src/a.ts']);
  log.push('mutate'); // mutating the returned copy must not affect the store
  assert.deepEqual(readWriteLog(store), ['src/a.ts']);
});

test('reconcile prefers the recorded set when non-empty (ADR 0001)', () => {
  const r = reconcileFilesModified(['src/a.ts', 'src/b.ts'], ['src/a.ts']);
  assert.deepEqual(r.filesModified, ['src/a.ts', 'src/b.ts']);
  assert.deepEqual(r.unreportedWrites, ['src/b.ts']);
  assert.deepEqual(r.unrecordedClaims, []);
  assert.equal(r.discrepancy, true);
});

test('reconcile falls back to self-report when nothing recorded', () => {
  const r = reconcileFilesModified([], ['src/x.ts']);
  assert.deepEqual(r.filesModified, ['src/x.ts']);
  assert.equal(r.discrepancy, true); // x was claimed but never recorded
  assert.deepEqual(r.unrecordedClaims, ['src/x.ts']);
});

test('reconcile reports no discrepancy when sets match', () => {
  const r = reconcileFilesModified(['src/a.ts'], ['src/a.ts']);
  assert.deepEqual(r.filesModified, ['src/a.ts']);
  assert.equal(r.discrepancy, false);
  assert.deepEqual(r.unrecordedClaims, []);
  assert.deepEqual(r.unreportedWrites, []);
});

test('reconcile dedupes inputs', () => {
  const r = reconcileFilesModified(['src/a.ts', 'src/a.ts'], ['src/a.ts', 'src/a.ts']);
  assert.deepEqual(r.filesModified, ['src/a.ts']);
  assert.equal(r.discrepancy, false);
});
