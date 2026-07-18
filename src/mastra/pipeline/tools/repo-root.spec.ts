import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repoRoot, workingDirFor } from './repo-root.ts';

test('workingDirFor: distinct runIds → distinct dirs (FR22)', () => {
  assert.notEqual(workingDirFor('run-a', '/ws'), workingDirFor('run-b', '/ws'));
  assert.equal(workingDirFor('run-a', '/ws'), '/ws/run-a');
  assert.equal(workingDirFor('run-b', '/ws'), '/ws/run-b');
});

test('workingDirFor: throws when runId is empty', () => {
  assert.throws(() => workingDirFor('', '/ws'), /runId is required/);
});

test('repoRoot: throws when workingDir unset', () => {
  const ctx = { get: () => undefined } as any;
  assert.throws(() => repoRoot(ctx), /workingDir not set/);
});

test('repoRoot: returns the path when set on requestContext', () => {
  const ctx = { get: (k: string) => (k === 'workingDir' ? '/ws/run-a' : undefined) } as any;
  assert.equal(repoRoot(ctx), '/ws/run-a');
});
