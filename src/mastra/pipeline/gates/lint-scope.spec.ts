// Strip-types-safe imports only (no `@mastra/core`) — runs under `node --experimental-strip-types --test`.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHANGED_TOKEN,
  DEFAULT_CHANGED_FILE_CAP,
  changedLintFiles,
  hasChangedToken,
  stripChangedToken,
  substituteChangedToken,
} from './lint-scope.ts';

describe('changedLintFiles', () => {
  test('empty / whitespace input → empty list', () => {
    assert.deepEqual(changedLintFiles(''), []);
    assert.deepEqual(changedLintFiles('   \n  \n'), []);
  });

  test('single file', () => {
    assert.deepEqual(changedLintFiles('src/a.ts\n'), ['src/a.ts']);
  });

  test('many files, order preserved', () => {
    assert.deepEqual(changedLintFiles('src/a.ts\nsrc/b.ts\nsrc/c.ts'), [
      'src/a.ts',
      'src/b.ts',
      'src/c.ts',
    ]);
  });

  test('trims whitespace around each path and drops blank lines', () => {
    assert.deepEqual(changedLintFiles('  src/a.ts \n\n   \nsrc/b.ts  \n'), [
      'src/a.ts',
      'src/b.ts',
    ]);
  });

  test('dedupes repeated paths, preserving first occurrence', () => {
    assert.deepEqual(changedLintFiles('src/a.ts\nsrc/b.ts\nsrc/a.ts'), ['src/a.ts', 'src/b.ts']);
  });

  test('handles trailing/leading newlines (typical git output)', () => {
    assert.deepEqual(changedLintFiles('\nsrc/a.ts\nsrc/b.ts\n'), ['src/a.ts', 'src/b.ts']);
  });
});

describe('hasChangedToken', () => {
  test('true when the token is an element', () => {
    assert.equal(hasChangedToken(['npx', 'biome', 'lint', CHANGED_TOKEN]), true);
  });

  test('false when absent', () => {
    assert.equal(hasChangedToken(['npm', 'run', 'lint']), false);
  });

  test('false for an empty command', () => {
    assert.equal(hasChangedToken([]), false);
  });

  test('substring of an element does NOT count (exact element match only)', () => {
    assert.equal(hasChangedToken(['lint', 'prefix-{{changed}}-suffix']), false);
  });
});

describe('stripChangedToken', () => {
  test('removes the token element, yielding the unscoped form', () => {
    assert.deepEqual(stripChangedToken(['npm', 'run', 'lint', CHANGED_TOKEN]), [
      'npm',
      'run',
      'lint',
    ]);
  });

  test('removes every occurrence', () => {
    assert.deepEqual(stripChangedToken([CHANGED_TOKEN, 'lint', CHANGED_TOKEN]), ['lint']);
  });

  test('no-op when the token is absent (byte-identical)', () => {
    assert.deepEqual(stripChangedToken(['npm', 'run', 'lint']), ['npm', 'run', 'lint']);
  });
});

describe('substituteChangedToken', () => {
  test('token absent → no-token, command returned verbatim', () => {
    const cmd = ['npm', 'run', 'lint'];
    const out = substituteChangedToken(cmd, ['src/a.ts']);
    assert.equal(out.status, 'no-token');
    assert.deepEqual(out.status === 'no-token' && out.cmd, cmd);
  });

  test('token present, empty file list → empty (caller SKIPs)', () => {
    const out = substituteChangedToken(['npx', 'biome', 'lint', CHANGED_TOKEN], []);
    assert.equal(out.status, 'empty');
  });

  test('token present, non-empty list → substituted, expanded in place', () => {
    const out = substituteChangedToken(
      ['npx', 'biome', 'lint', CHANGED_TOKEN],
      ['src/a.ts', 'src/b.ts'],
    );
    assert.equal(out.status, 'substituted');
    assert.deepEqual(out.status === 'substituted' && out.cmd, [
      'npx',
      'biome',
      'lint',
      'src/a.ts',
      'src/b.ts',
    ]);
    assert.equal(out.status === 'substituted' && out.fileCount, 2);
  });

  test('token in the middle expands in place (args after it are preserved)', () => {
    const out = substituteChangedToken(['lint', CHANGED_TOKEN, '--max-warnings=0'], ['a.ts']);
    assert.deepEqual(out.status === 'substituted' && out.cmd, ['lint', 'a.ts', '--max-warnings=0']);
  });

  test('file count exactly at the cap → substituted (boundary, inclusive)', () => {
    const files = Array.from({ length: 3 }, (_, i) => `f${i}.ts`);
    const out = substituteChangedToken(['lint', CHANGED_TOKEN], files, { cap: 3 });
    assert.equal(out.status, 'substituted');
  });

  test('file count over the cap → over-cap (caller degrades to unscoped)', () => {
    const files = Array.from({ length: 4 }, (_, i) => `f${i}.ts`);
    const out = substituteChangedToken(['lint', CHANGED_TOKEN], files, { cap: 3 });
    assert.equal(out.status, 'over-cap');
    assert.equal(out.status === 'over-cap' && out.fileCount, 4);
  });

  test('default cap is 200', () => {
    const under = Array.from({ length: DEFAULT_CHANGED_FILE_CAP }, (_, i) => `f${i}.ts`);
    assert.equal(substituteChangedToken(['lint', CHANGED_TOKEN], under).status, 'substituted');
    const over = [...under, 'one-more.ts'];
    assert.equal(substituteChangedToken(['lint', CHANGED_TOKEN], over).status, 'over-cap');
  });
});
