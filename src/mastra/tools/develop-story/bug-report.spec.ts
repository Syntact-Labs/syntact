import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bugCycleCount,
  renderBugReport,
  upsertBugReports,
  openBugReports,
  type FileWriter,
  type FileReader,
} from './bug-report.ts';
import type { QaGate } from '../../agents/shared/qa-gate-output.ts';

type Issue = QaGate['top_issues'][number];

const issue = (over: Partial<Issue> & Pick<Issue, 'id' | 'severity'>): Issue => ({
  finding: 'something is wrong',
  suggested_action: 'fix the thing',
  suggested_owner: 'dev',
  ...over,
});

const FIXED_NOW = () => new Date('2026-06-13T00:00:00Z');

/** Capture the file path + contents the writer was called with, without touching disk. */
function captureWriter() {
  const calls: { file: string; contents: string }[] = [];
  const writer: FileWriter = (file, contents) => calls.push({ file, contents });
  return { calls, writer };
}

// ── bugCycleCount ──────────────────────────────────────────────────────────

test('bugCycleCount: empty dir → 0', () => {
  assert.equal(bugCycleCount({ storyDirAbs: '/d', epic: '9', story: '4', readDir: () => [] }), 0);
});

test('bugCycleCount: populated dir → max existing number', () => {
  const n = bugCycleCount({
    storyDirAbs: '/d',
    epic: '9',
    story: '4',
    readDir: () => ['story.9.4.bug.1.x.md', 'story.9.4.bug.3.y.md', 'story.9.4.qa.2.z.md'],
  });
  assert.equal(n, 3);
});

test('bugCycleCount: ignores other stories and wrong types', () => {
  const n = bugCycleCount({
    storyDirAbs: '/d',
    epic: '9',
    story: '4',
    readDir: () => ['story.9.2.bug.7.x.md', 'story.10.4.bug.9.y.md', 'story.9.4.gate.5.z.yml'],
  });
  assert.equal(n, 0);
});

// ── renderBugReport ─────────────────────────────────────────────────────────

test('renderBugReport: marker present + parseable; required fields; mapping', () => {
  const { fileName, contents } = renderBugReport({
    epic: '9',
    story: '4',
    num: 2,
    issue: issue({ id: 'SEC-1', severity: 'high', finding: 'JWT not verified' }),
    now: FIXED_NOW,
  });
  assert.ok(/^story\.9\.4\.bug\.2\..+\.md$/.test(fileName));
  assert.match(contents, /<!-- qa-issue-id: SEC-1 -->/);
  assert.match(contents, /\*\*Status\*\*: 🆕 New/);
  assert.match(contents, /\*\*Priority\*\*: High/); // high → High/Major
  assert.match(contents, /\*\*Severity\*\*: Major/);
  assert.match(contents, /\*\*Created\*\*: 2026-06-13/);
  assert.match(contents, /Gate issue id: `SEC-1`/);
});

test('renderBugReport: medium maps to Medium/Minor; slug ≤ 50 chars', () => {
  const { fileName, contents } = renderBugReport({
    epic: '9',
    story: '4',
    num: 1,
    issue: issue({
      id: 'PERF-2',
      severity: 'medium',
      finding:
        'A very long finding description that should be truncated by the slugifier to fifty characters max',
    }),
    now: FIXED_NOW,
  });
  assert.match(contents, /\*\*Priority\*\*: Medium/);
  assert.match(contents, /\*\*Severity\*\*: Minor/);
  const slug = fileName.replace(/^story\.9\.4\.bug\.1\./, '').replace(/\.md$/, '');
  assert.ok(slug.length <= 50, `slug too long: ${slug.length}`);
});

// ── upsertBugReports ─────────────────────────────────────────────────────────

test('upsertBugReports: high+medium created, low skipped', () => {
  const { calls, writer } = captureWriter();
  const r = upsertBugReports({
    storyDirAbs: '/d',
    epic: '9',
    story: '4',
    issues: [
      issue({ id: 'SEC-1', severity: 'high' }),
      issue({ id: 'PERF-2', severity: 'medium' }),
      issue({ id: 'DOC-3', severity: 'low' }),
    ],
    readDir: () => [],
    writer,
    readFile: () => '',
    now: FIXED_NOW,
  });
  assert.equal(r.created.length, 2);
  assert.equal(r.updated.length, 0);
  assert.equal(calls.length, 2);
  assert.ok(r.created.every((f) => /^story\.9\.4\.bug\.\d+\..+\.md$/.test(f)));
  // Sequential numbering from empty dir: 1 then 2.
  assert.ok(r.created[0].startsWith('story.9.4.bug.1.'));
  assert.ok(r.created[1].startsWith('story.9.4.bug.2.'));
});

test('upsertBugReports: empty issues writes nothing', () => {
  const { calls, writer } = captureWriter();
  const r = upsertBugReports({
    storyDirAbs: '/d',
    epic: '9',
    story: '4',
    issues: [],
    readDir: () => [],
    writer,
  });
  assert.equal(calls.length, 0);
  assert.deepEqual(r, { created: [], updated: [] });
});

test('upsertBugReports: re-surfaced id updates in place (no new number)', () => {
  const existingName = 'story.9.4.bug.1.sec-1-jwt.md';
  const existingContents = renderBugReport({
    epic: '9',
    story: '4',
    num: 1,
    issue: issue({ id: 'SEC-1', severity: 'high' }),
    now: FIXED_NOW,
  }).contents;
  const { calls, writer } = captureWriter();
  const readFile: FileReader = (f) => (f.endsWith(existingName) ? existingContents : '');
  const r = upsertBugReports({
    storyDirAbs: '/d',
    epic: '9',
    story: '4',
    issues: [issue({ id: 'SEC-1', severity: 'high', finding: 'updated finding' })],
    readDir: () => [existingName],
    writer,
    readFile,
    now: FIXED_NOW,
  });
  assert.deepEqual(r.created, []);
  assert.deepEqual(r.updated, [existingName]);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].file.endsWith(existingName)); // same file overwritten — number unchanged
  assert.match(calls[0].contents, /updated finding/);
});

test('upsertBugReports: new id after existing allocates next number', () => {
  const existingName = 'story.9.4.bug.1.sec-1-x.md';
  const existingContents = `<!-- qa-issue-id: SEC-1 -->\n**Status**: 🆕 New\n`;
  const { calls, writer } = captureWriter();
  const readFile: FileReader = (f) => (f.endsWith(existingName) ? existingContents : '');
  const r = upsertBugReports({
    storyDirAbs: '/d',
    epic: '9',
    story: '4',
    issues: [issue({ id: 'SEC-1', severity: 'high' }), issue({ id: 'PERF-2', severity: 'high' })],
    readDir: () => [existingName],
    writer,
    readFile,
    now: FIXED_NOW,
  });
  assert.deepEqual(r.updated, [existingName]); // SEC-1 in place
  assert.equal(r.created.length, 1);
  assert.ok(r.created[0].startsWith('story.9.4.bug.2.')); // PERF-2 → next number
});

// ── openBugReports ───────────────────────────────────────────────────────────

test('openBugReports: includes New/Reopened, excludes Closed', () => {
  const files: Record<string, string> = {
    'story.9.4.bug.1.a.md':
      '<!-- qa-issue-id: SEC-1 -->\n**Status**: 🆕 New\n## Bug Description\nopen one',
    'story.9.4.bug.2.b.md':
      '<!-- qa-issue-id: PERF-2 -->\n**Status**: ✅ Closed\n## Bug Description\nclosed one',
    'story.9.4.bug.3.c.md':
      '<!-- qa-issue-id: REL-3 -->\n**Status**: ♻️ Reopened\n## Bug Description\nreopened one',
  };
  const open = openBugReports({
    storyDirAbs: '/d',
    epic: '9',
    story: '4',
    readDir: () => Object.keys(files),
    readFile: (f) => files[f.replace('/d/', '')] ?? '',
  });
  assert.equal(open.length, 2);
  assert.ok(open.some((c) => c.includes('open one')));
  assert.ok(open.some((c) => c.includes('reopened one')));
  assert.ok(!open.some((c) => c.includes('closed one')));
});

// ── task.44 — work-item-kind-aware bug naming (task path) ─────────────────────

test('renderBugReport: task kind yields task.{id}.bug.* name + Bug ID + Related Task', () => {
  const { fileName, contents } = renderBugReport({
    kind: 'task',
    epic: '', // a standalone task has no epic
    story: '44', // workItemId carried in the `story` field by the QA loop
    num: 1,
    issue: issue({ id: 'SEC-1', severity: 'high', finding: 'JWT not verified' }),
    now: FIXED_NOW,
  });
  assert.ok(/^task\.44\.bug\.1\..+\.md$/.test(fileName), `unexpected name: ${fileName}`);
  // No story-flavoured bleed: never `story..44` / double-dot / `story.` prefix.
  assert.ok(!fileName.includes('story.'));
  assert.match(contents, /\*\*Bug ID\*\*: task\.44\.bug\.1\./);
  assert.match(contents, /\*\*Related Task\*\*: task\.44/);
  assert.ok(!contents.includes('**Related Story**'));
});

test('bugCycleCount: task kind scans task.{id}.bug.* and ignores story.* files', () => {
  const n = bugCycleCount({
    storyDirAbs: '/d',
    kind: 'task',
    epic: '',
    story: '44',
    readDir: () => [
      'task.44.bug.1.a.md',
      'task.44.bug.2.b.md',
      'story.9.4.bug.7.c.md', // different work item — must NOT be counted
      'task.44.gate.1.qa-task.yml', // not a bug file
    ],
  });
  assert.equal(n, 2);
});

test('upsertBugReports: task kind writes task.{id}.bug.* (high+medium, low skipped)', () => {
  const { calls, writer } = captureWriter();
  const r = upsertBugReports({
    storyDirAbs: '/d',
    kind: 'task',
    epic: '',
    story: '44',
    issues: [
      issue({ id: 'SEC-1', severity: 'high' }),
      issue({ id: 'PERF-2', severity: 'medium' }),
      issue({ id: 'DOC-3', severity: 'low' }),
    ],
    readDir: () => [],
    readFile: () => '',
    writer,
    now: FIXED_NOW,
  });
  assert.equal(r.created.length, 2);
  assert.ok(
    r.created.every((f) => /^task\.44\.bug\.\d+\..+\.md$/.test(f)),
    r.created.join(','),
  );
  assert.ok(!r.created.some((f) => f.includes('story.')));
  assert.equal(calls.length, 2);
});

// develop-story regression guard: a story run (no kind / epic present) keeps the story bug shape.
test('renderBugReport: story path unchanged (no-kind fallback stays story-flavoured)', () => {
  const { fileName, contents } = renderBugReport({
    epic: '9',
    story: '4',
    num: 2,
    issue: issue({ id: 'SEC-1', severity: 'high' }),
    now: FIXED_NOW,
  });
  assert.ok(/^story\.9\.4\.bug\.2\..+\.md$/.test(fileName));
  assert.match(contents, /\*\*Related Story\*\*: story\.9\.4/);
});
