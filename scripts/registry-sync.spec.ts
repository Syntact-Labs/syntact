import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  type StatusBucket,
  checkPlanDrift,
  diffStatusColumn,
  extractPlanRows,
  normaliseEpicStatus,
  normaliseTaskStatus,
  parseFrontmatterStatus,
  reconcileStatusColumn,
  statusBucket,
  statusColumnIndex,
} from './registry-sync.ts';

describe('parseFrontmatterStatus', () => {
  test('unquoted value', () => {
    assert.equal(parseFrontmatterStatus('---\nstatus: accepted\n---\nbody'), 'accepted');
  });

  test('quoted value', () => {
    assert.equal(parseFrontmatterStatus('---\nstatus: "✅ Complete"\n---\n'), '✅ Complete');
  });

  test('strips a trailing inline comment', () => {
    const md =
      '---\ntitle: x\nstatus: Accepted # or Proposed if the team wants a review first\n---\n';
    assert.equal(parseFrontmatterStatus(md), 'Accepted');
  });

  test('no frontmatter → null', () => {
    assert.equal(parseFrontmatterStatus('# just a heading\nstatus: accepted'), null);
  });

  test('frontmatter without a status line → null', () => {
    assert.equal(parseFrontmatterStatus('---\ntitle: x\npriority: Medium\n---\n'), null);
  });
});

describe('normaliseEpicStatus', () => {
  test('✅ Complete round-trips', () => {
    assert.equal(normaliseEpicStatus('✅ Complete'), '✅ Complete');
  });

  test('✅ Done → ✅ Complete (epic.7/epic.8 canonicalisation)', () => {
    assert.equal(normaliseEpicStatus('✅ Done'), '✅ Complete');
  });

  test('🔄 In Progress and 📋 Planned pass through', () => {
    assert.equal(normaliseEpicStatus('🔄 In Progress'), '🔄 In Progress');
    assert.equal(normaliseEpicStatus('📋 Planned'), '📋 Planned');
  });

  test('unknown token throws', () => {
    assert.throws(() => normaliseEpicStatus('nonsense'), /Unmapped epic status/);
  });
});

describe('normaliseTaskStatus', () => {
  test('lifecycle accepted variants → ✅ Completed', () => {
    assert.equal(normaliseTaskStatus('accepted'), '✅ Completed');
    assert.equal(normaliseTaskStatus('"accepted"'), '✅ Completed');
    assert.equal(normaliseTaskStatus('Accepted'), '✅ Completed');
  });

  test('glyph-prefixed ✅ Accepted (task.12) and ✅ Complete (task.5) → ✅ Completed', () => {
    assert.equal(normaliseTaskStatus('✅ Accepted'), '✅ Completed');
    assert.equal(normaliseTaskStatus('✅ Complete'), '✅ Completed');
  });

  test('inline-comment value normalises via parse + normalise', () => {
    const raw = parseFrontmatterStatus('---\nstatus: Accepted # or Proposed\n---\n');
    assert.equal(normaliseTaskStatus(raw as string), '✅ Completed');
  });

  test('planned / proposed → 📋 Planned', () => {
    assert.equal(normaliseTaskStatus('📋 Planned'), '📋 Planned');
    assert.equal(normaliseTaskStatus('proposed'), '📋 Planned');
  });

  test('in progress and ready for review → 🔄 In Progress', () => {
    assert.equal(normaliseTaskStatus('In Progress'), '🔄 In Progress');
    assert.equal(normaliseTaskStatus('Ready for Review'), '🔄 In Progress');
  });

  test('cancelled / canceled → ❌ Cancelled', () => {
    assert.equal(normaliseTaskStatus('cancelled'), '❌ Cancelled');
    assert.equal(normaliseTaskStatus('Canceled'), '❌ Cancelled');
    assert.equal(normaliseTaskStatus('❌ Cancelled'), '❌ Cancelled');
  });

  test('deferred → ⏸️ Deferred', () => {
    assert.equal(normaliseTaskStatus('deferred'), '⏸️ Deferred');
    assert.equal(normaliseTaskStatus('⏸️ Deferred'), '⏸️ Deferred');
  });

  test('unmapped value throws', () => {
    assert.throws(() => normaliseTaskStatus('xyz'), /Unmapped task status/);
  });
});

describe('statusColumnIndex', () => {
  test('derives the epic Status column index (3)', () => {
    const md = '| Epic | Title | Domain | Status | Location |\n| --- | --- | --- | --- | --- |\n';
    assert.equal(statusColumnIndex(md), 3);
  });

  test('derives the task Status column index (4)', () => {
    const md =
      '| ID | Title | Category | Priority | Status | Created | Issue |\n| --- | --- | --- | --- | --- | --- | --- |\n';
    assert.equal(statusColumnIndex(md), 4);
  });

  test('throws when no Status header present', () => {
    assert.throws(() => statusColumnIndex('| A | B |\n| --- | --- |\n'), /Status/);
  });
});

const EPIC_TABLE = [
  '# Epic Registry',
  '',
  '| Epic | Title | Domain | Status | Location |',
  '| --- | --- | --- | --- | --- |',
  '| 1 | Alpha | platform | ✅ Complete | `docs/a/` |',
  '| 7 | Golf | pipeline | 📋 Planned | `docs/g/` |',
  '',
  'trailing prose',
  '',
].join('\n');

describe('reconcileStatusColumn', () => {
  test('rewrites only the drifted Status cell; other rows byte-identical', () => {
    const desired = new Map([
      ['1', '✅ Complete'], // unchanged
      ['7', '✅ Complete'], // 📋 Planned → ✅ Complete
    ]);
    const { content, diffs } = reconcileStatusColumn(EPIC_TABLE, 0, 3, desired);

    assert.equal(diffs.length, 1);
    assert.deepEqual(diffs[0], { key: '7', from: '📋 Planned', to: '✅ Complete' });

    // Row 1 (unchanged) and all non-Status content stay byte-identical.
    assert.ok(content.includes('| 1 | Alpha | platform | ✅ Complete | `docs/a/` |'));
    assert.ok(content.includes('| 7 | Golf | pipeline | ✅ Complete | `docs/g/` |'));
    assert.ok(content.includes('trailing prose'));
    // Non-Status columns of the mutated row preserved.
    assert.ok(content.includes('| 7 | Golf | pipeline |'));
    assert.ok(content.includes('| `docs/g/` |'));
  });

  test('is idempotent', () => {
    const desired = new Map([['7', '✅ Complete']]);
    const once = reconcileStatusColumn(EPIC_TABLE, 0, 3, desired).content;
    const twice = reconcileStatusColumn(once, 0, 3, desired);
    assert.equal(twice.diffs.length, 0);
    assert.equal(twice.content, once);
  });

  test('rows whose key is absent from the map are untouched', () => {
    const { content, diffs } = reconcileStatusColumn(EPIC_TABLE, 0, 3, new Map());
    assert.equal(diffs.length, 0);
    assert.equal(content, EPIC_TABLE);
  });
});

describe('diffStatusColumn', () => {
  test('returns the {key, from, to} set of changed cells', () => {
    const desired = new Map([['7', '✅ Complete']]);
    const after = reconcileStatusColumn(EPIC_TABLE, 0, 3, desired).content;
    const diffs = diffStatusColumn(EPIC_TABLE, after, 0, 3);
    assert.deepEqual(diffs, [{ key: '7', from: '📋 Planned', to: '✅ Complete' }]);
  });
});

describe('statusBucket', () => {
  test('done-ish tokens collapse with glyph-stripping', () => {
    const done: StatusBucket = 'done';
    for (const t of ['✅ Done', '✅ Approved', 'accepted', 'Accepted', '✅ Complete', 'Resolved']) {
      assert.equal(statusBucket(t), done, t);
    }
  });

  test('in-progress / planned / blocked', () => {
    assert.equal(statusBucket('🔄 In Progress'), 'in-progress');
    assert.equal(statusBucket('Ready for Review'), 'in-progress');
    assert.equal(statusBucket('📋 Draft'), 'planned');
    assert.equal(statusBucket('Draft'), 'planned');
    assert.equal(statusBucket('proposed'), 'planned');
    assert.equal(statusBucket('⛔ Blocked'), 'blocked');
  });

  test('unknown token throws', () => {
    assert.throws(() => statusBucket('whatever'), /Unmapped status bucket/);
  });
});

const PLAN_FIXTURE = [
  '## Active backlog',
  '',
  '| Seq | Item | Title | Type | Priority | Status | Issue | Notes |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  '| 1 | epic.14 | Pipeline framework | epic | **High** | ✅ Done | [#163](x) ✅ | merged |',
  '| 1a | story.14.3.1 | Sub-story | story | High | 📋 Draft | [#168](x) ⭕ | leaf |',
  '| 6 | task.10 | Registry automation | task | Medium | 📋 Planned | [#161](x) ⭕ | this task |',
  '| 7 | task.7 | ADR porting map | task | Medium | ✅ Done (authored `adr.0002`; PR #184 merged) | [#158](x) ✅ | prose status |',
  '| n | (no key) | prose row | — | — | ✅ Done | — | skipped |',
  '',
  '## PRD parents',
  '',
  '| Key | Title | Status | Notes |',
  '| --- | --- | --- | --- |',
  '| prd.A | PRD: pipeline framework | ✅ Approved | epic.14 |',
  '',
  '## Completed (no Status column — should be skipped)',
  '',
  '| Item | Title | Type | Issue | Notes |',
  '| --- | --- | --- | --- | --- |',
  '| task.1 | Seed scorer | task | [#40](x) ✅ | done |',
  '',
].join('\n');

describe('extractPlanRows', () => {
  test('pulls keyed rows from Status-bearing tables; skips unkeyed + no-Status tables', () => {
    const rows = extractPlanRows(PLAN_FIXTURE);
    assert.deepEqual(rows, [
      { key: 'epic.14', bucket: 'done' },
      { key: 'story.14.3.1', bucket: 'planned' },
      { key: 'task.10', bucket: 'planned' },
      { key: 'task.7', bucket: 'done' }, // status cell carries trailing prose
      { key: 'prd.A', bucket: 'done' },
    ]);
  });
});

describe('checkPlanDrift', () => {
  test('flags rows whose plan bucket disagrees with frontmatter; ignores unresolved keys', () => {
    const statusByKey = new Map<string, StatusBucket>([
      ['epic.14', 'done'], // agrees
      ['story.14.3.1', 'done'], // plan says planned → DRIFT
      ['task.10', 'in-progress'], // plan says planned → DRIFT
      // prd.A intentionally absent → unresolved, must be ignored
    ]);
    const drift = checkPlanDrift(PLAN_FIXTURE, statusByKey);
    assert.deepEqual(drift, [
      { key: 'story.14.3.1', planBucket: 'planned', actualBucket: 'done' },
      { key: 'task.10', planBucket: 'planned', actualBucket: 'in-progress' },
    ]);
  });

  test('no drift when every resolved bucket matches', () => {
    const statusByKey = new Map<string, StatusBucket>([
      ['epic.14', 'done'],
      ['story.14.3.1', 'planned'],
      ['task.10', 'planned'],
      ['prd.A', 'done'],
    ]);
    assert.deepEqual(checkPlanDrift(PLAN_FIXTURE, statusByKey), []);
  });
});
