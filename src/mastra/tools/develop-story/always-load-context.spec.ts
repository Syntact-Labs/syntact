import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAlwaysLoad,
  parseDevLoadAlwaysFiles,
  DEFAULT_ALWAYS_LOAD,
} from './always-load-context.ts';

const cfgText =
  'devLoadAlwaysFiles:\n' +
  '  - docs/architecture/concepts/coding-standards.md\n' +
  '  - docs/architecture/concepts/tech-stack.md\n' +
  '  - docs/architecture/concepts/source-tree.md\n';

test('config list — one missing file is skipped, not thrown (IV1)', () => {
  const present = new Set([
    'r/skills-config.yaml',
    'r/docs/architecture/concepts/coding-standards.md',
    'r/docs/architecture/concepts/source-tree.md',
  ]); // tech-stack.md intentionally absent
  const readFile = (f: string) => {
    if (f.endsWith('skills-config.yaml')) return cfgText;
    if (present.has(f)) return `CONTENTS:${f}`;
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  };
  const r = resolveAlwaysLoad({ cloneRoot: 'r', readFile });
  assert.equal(r.source, 'config');
  assert.deepEqual(
    r.files.map((x) => x.path),
    ['docs/architecture/concepts/coding-standards.md', 'docs/architecture/concepts/source-tree.md'],
  );
  assert.deepEqual(r.skipped, ['docs/architecture/concepts/tech-stack.md']);
});

test('no config — falls back to defaults (IV2)', () => {
  const readFile = (f: string) => {
    if (f.endsWith('skills-config.yaml')) throw new Error('ENOENT');
    return `CONTENTS:${f}`; // all defaults present
  };
  const r = resolveAlwaysLoad({ cloneRoot: 'r', readFile });
  assert.equal(r.source, 'defaults');
  assert.deepEqual(
    r.files.map((x) => x.path),
    [...DEFAULT_ALWAYS_LOAD],
  );
  assert.deepEqual(r.skipped, []);
});

test('defaults all missing — files empty, skipped length 3, no throw (IV2)', () => {
  const readFile = (_f: string) => {
    throw new Error('ENOENT');
  };
  const r = resolveAlwaysLoad({ cloneRoot: 'r', readFile });
  assert.equal(r.source, 'defaults');
  assert.deepEqual(r.files, []);
  assert.equal(r.skipped.length, 3);
});

test('parseDevLoadAlwaysFiles — quotes + trailing comment + dedent stop (AC4)', () => {
  const txt = 'devLoadAlwaysFiles:\n  - "a.md" # keep\n  - b.md\nother: 1\n';
  assert.deepEqual(parseDevLoadAlwaysFiles(txt), ['a.md', 'b.md']);
});

test('parseDevLoadAlwaysFiles — no key → [] (AC4)', () => {
  assert.deepEqual(parseDevLoadAlwaysFiles('prd:\n  prdShardedLocation: docs/prd\n'), []);
});

test('parseDevLoadAlwaysFiles — inline flow form is out of scope → [] (AC4)', () => {
  assert.deepEqual(parseDevLoadAlwaysFiles('devLoadAlwaysFiles: [a, b]\n'), []);
});
