import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bootstrapReport,
  appendStageTransition,
  appendApprovalDecisions,
  finaliseReport,
  assertReportFinalised,
  nextReportNumber,
  ensureReportForStory,
  PENDING,
} from './implementation-report.ts';

/** In-memory filesystem seam so the spec runs under `node --experimental-strip-types --test`. */
function memFs(initial: Record<string, string> = {}) {
  const files = new Map<string, string>(Object.entries(initial));
  return {
    files,
    read: (f: string) => {
      const v = files.get(f);
      if (v === undefined) throw new Error(`memFs: no such file ${f}`);
      return v;
    },
    write: (f: string, c: string) => {
      files.set(f, c);
    },
    exists: (f: string) => files.has(f),
  };
}

// ── bootstrapReport ──────────────────────────────────────────────────────────────────────────

test('bootstrapReport writes the skeleton when the file is absent', () => {
  const fs = memFs();
  const path = bootstrapReport({
    storyDirAbs: '/clone/story.11.4',
    epicId: '11',
    storyId: '4',
    startedAt: '2026-06-11T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
  });
  assert.equal(path, '/clone/story.11.4/story.11.4.implementation.1.md');
  const content = fs.files.get(path)!;
  assert.match(content, /# Implementation Report — story\.11\.4/);
  assert.match(content, /\| Finished \| ⏳ Pending \|/);
  assert.match(content, /\| Final Status \| ⏳ Pending \|/);
  assert.match(content, /\| Token Cost \| ⏳ Pending \|/);
  assert.match(content, /## Pipeline Progress/);
  assert.match(content, /\| create-branch \| ⏳ Pending \| \|/);
  assert.match(content, /## Decisions/);
  assert.match(content, /## Issues/);
  assert.match(content, /## Approvals/);
  assert.match(content, /## QA Cycle History/);
});

test('bootstrapReport is a no-op when the report already exists (resume / re-entry)', () => {
  const existing = '# Implementation Report — story.11.4\nALREADY HERE\n';
  const fs = memFs({ '/clone/story.11.4/story.11.4.implementation.1.md': existing });
  const path = bootstrapReport({
    storyDirAbs: '/clone/story.11.4',
    epicId: '11',
    storyId: '4',
    startedAt: '2026-06-11T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
  });
  assert.equal(fs.files.get(path), existing); // untouched — append-continuity preserved
});

// ── nextReportNumber ─────────────────────────────────────────────────────────────────────────

test('nextReportNumber returns 1 when no report exists, else highest + 1', () => {
  assert.equal(
    nextReportNumber('/d', () => []),
    1,
  );
  assert.equal(
    nextReportNumber('/d', () => ['story.11.4.audit-trail-report.md', 'foo.txt']),
    1,
  );
  assert.equal(
    nextReportNumber('/d', () => [
      'story.11.4.implementation.1.md',
      'story.11.4.implementation.3.md',
    ]),
    4,
  );
});

// ── ensureReportForStory ─────────────────────────────────────────────────────────────────────

test('ensureReportForStory bootstraps a fresh report (no existing path) at the next free number', () => {
  const fs = memFs();
  const path = ensureReportForStory({
    storyFileAbs: '/clone/story.11.4/story.11.4.audit-trail-report.md',
    epicId: '11',
    storyId: '4',
    startedAt: '2026-06-11T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
    list: () => [],
  });
  assert.equal(path, '/clone/story.11.4/story.11.4.implementation.1.md');
  assert.ok(fs.files.has(path));
});

test('ensureReportForStory reuses the {N} from an existing in-state report path (resume continuity)', () => {
  const existing = '/clone/story.11.4/story.11.4.implementation.2.md';
  const fs = memFs({ [existing]: '# Implementation Report — story.11.4\nKEEP\n' });
  const path = ensureReportForStory({
    storyFileAbs: '/clone/story.11.4/story.11.4.audit-trail-report.md',
    epicId: '11',
    storyId: '4',
    startedAt: '2026-06-11T00:00:00Z',
    existingReportPath: existing,
    write: fs.write,
    exists: fs.exists,
    list: () => ['story.11.4.implementation.2.md'],
  });
  assert.equal(path, existing);
  assert.match(fs.files.get(path)!, /KEEP/); // not rewritten
});

// ── reportStem (Story 15.3 / E3 — work-item-agnostic naming) ───────────────────────────────────

test('bootstrapReport with reportStem writes task.{id}.implementation.{N}.md + stem-titled skeleton', () => {
  const fs = memFs();
  const path = bootstrapReport({
    storyDirAbs: '/clone/task.8',
    epicId: '',
    storyId: '',
    reportStem: 'task.8',
    startedAt: '2026-06-17T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
  });
  assert.equal(path, '/clone/task.8/task.8.implementation.1.md');
  const content = fs.files.get(path)!;
  assert.match(content, /# Implementation Report — task\.8/);
  assert.match(content, /## Pipeline Progress/);
});

test('ensureReportForStory with reportStem bootstraps task.{id}.implementation.1.md (fresh run)', () => {
  const fs = memFs();
  const path = ensureReportForStory({
    storyFileAbs: '/clone/task.8/task.8.some-task.md',
    epicId: '',
    storyId: '',
    reportStem: 'task.8',
    startedAt: '2026-06-17T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
    list: () => [],
  });
  assert.equal(path, '/clone/task.8/task.8.implementation.1.md');
  assert.ok(fs.files.has(path));
});

test('ensureReportForStory with reportStem increments {N} past a prior task report (fresh run)', () => {
  const fs = memFs();
  const path = ensureReportForStory({
    storyFileAbs: '/clone/task.8/task.8.some-task.md',
    epicId: '',
    storyId: '',
    reportStem: 'task.8',
    startedAt: '2026-06-17T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
    list: () => ['task.8.implementation.1.md'],
  });
  assert.equal(path, '/clone/task.8/task.8.implementation.2.md');
});

test('ensureReportForStory with reportStem reuses an existing task report path (resume continuity)', () => {
  const existing = '/clone/task.8/task.8.implementation.1.md';
  const fs = memFs({ [existing]: '# Implementation Report — task.8\nKEEP\n' });
  const path = ensureReportForStory({
    storyFileAbs: '/clone/task.8/task.8.some-task.md',
    epicId: '',
    storyId: '',
    reportStem: 'task.8',
    startedAt: '2026-06-17T00:00:00Z',
    existingReportPath: existing,
    write: fs.write,
    exists: fs.exists,
    list: () => ['task.8.implementation.1.md'],
  });
  assert.equal(path, existing);
  assert.match(fs.files.get(path)!, /KEEP/); // not rewritten
});

test('bootstrapReport is byte-identical to the story path when reportStem is absent', () => {
  const withoutStem = memFs();
  const a = bootstrapReport({
    storyDirAbs: '/clone/story.11.4',
    epicId: '11',
    storyId: '4',
    startedAt: '2026-06-11T00:00:00Z',
    write: withoutStem.write,
    exists: withoutStem.exists,
  });
  const withUndefinedStem = memFs();
  const b = bootstrapReport({
    storyDirAbs: '/clone/story.11.4',
    epicId: '11',
    storyId: '4',
    reportStem: undefined,
    startedAt: '2026-06-11T00:00:00Z',
    write: withUndefinedStem.write,
    exists: withUndefinedStem.exists,
  });
  assert.equal(a, b);
  assert.equal(a, '/clone/story.11.4/story.11.4.implementation.1.md');
  assert.equal(withoutStem.files.get(a), withUndefinedStem.files.get(b));
});

// ── appendStageTransition ────────────────────────────────────────────────────────────────────

function freshReport(fs: ReturnType<typeof memFs>): string {
  return bootstrapReport({
    storyDirAbs: '/d',
    epicId: '11',
    storyId: '4',
    startedAt: '2026-06-11T00:00:00Z',
    write: fs.write,
    exists: fs.exists,
  });
}

test('appendStageTransition flips the stage row and appends decisions/issues/history', () => {
  const fs = memFs();
  const reportPath = freshReport(fs);
  appendStageTransition({
    reportPath,
    stage: 'create-branch',
    decisions: ['branch cut from epic'],
    read: fs.read,
    write: fs.write,
  });
  appendStageTransition({
    reportPath,
    stage: 'qa',
    issues: ['cycle 1 CONCERNS'],
    historyRow: 'Cycle 1 — Gate: CONCERNS — Issues: 2 — fix applied',
    read: fs.read,
    write: fs.write,
  });
  const content = fs.files.get(reportPath)!;
  assert.match(content, /\| create-branch \| ✅ \| \|/);
  assert.match(content, /\| qa \| ✅ \| \|/);
  assert.match(content, /- \*\*create-branch\*\*: branch cut from epic/);
  assert.match(content, /- \*\*qa\*\*: cycle 1 CONCERNS/);
  assert.match(content, /- Cycle 1 — Gate: CONCERNS — Issues: 2 — fix applied/);
});

test('appendStageTransition row flip is idempotent on re-entry (single ✅, no duplicate flip)', () => {
  const fs = memFs();
  const reportPath = freshReport(fs);
  appendStageTransition({ reportPath, stage: 'develop', read: fs.read, write: fs.write });
  appendStageTransition({ reportPath, stage: 'develop', read: fs.read, write: fs.write });
  const content = fs.files.get(reportPath)!;
  const developRows = content.split('\n').filter((l) => /^\| develop \|/.test(l));
  assert.equal(developRows.length, 1);
  assert.equal(developRows[0], '| develop | ✅ | |');
  assert.doesNotMatch(content, /\| develop \| ⏳ Pending \|/);
});

// ── finaliseReport ───────────────────────────────────────────────────────────────────────────

test('finaliseReport stamps Finished + Final Status and clears pending pipeline rows', () => {
  const fs = memFs();
  const reportPath = freshReport(fs);
  finaliseReport({
    reportPath,
    finalStatus: 'Completed',
    finishedAt: '2026-06-11T01:00:00Z',
    read: fs.read,
    write: fs.write,
  });
  const content = fs.files.get(reportPath)!;
  assert.match(content, /\| Finished \| 2026-06-11T01:00:00Z \|/);
  assert.match(content, /\| Final Status \| Completed \|/);
  // Token Cost arg omitted → resolves to `unavailable` (never left as the ⏳ Pending placeholder).
  assert.match(content, /\| Token Cost \| unavailable \|/);
  assert.doesNotMatch(content, /⏳ Pending/);
  assert.deepEqual(assertReportFinalised(content), []);
});

test('finaliseReport stamps a provided Token Cost into the seeded row', () => {
  const fs = memFs();
  const reportPath = freshReport(fs);
  finaliseReport({
    reportPath,
    finalStatus: 'Completed',
    finishedAt: '2026-06-11T01:00:00Z',
    tokenCost: '15,400 total (12,000 in + 3,400 out) across 6 agent call(s)',
    read: fs.read,
    write: fs.write,
  });
  const content = fs.files.get(reportPath)!;
  assert.match(
    content,
    /\| Token Cost \| 15,400 total \(12,000 in \+ 3,400 out\) across 6 agent call\(s\) \|/,
  );
  assert.doesNotMatch(content, /⏳ Pending/);
  // Stamping the cost does not disturb the success-completion gate.
  assert.deepEqual(assertReportFinalised(content), []);
});

test('finaliseReport is idempotent — a second call does not double-stamp or re-flip', () => {
  const fs = memFs();
  const reportPath = freshReport(fs);
  finaliseReport({
    reportPath,
    finalStatus: 'Completed',
    finishedAt: '2026-06-11T01:00:00Z',
    read: fs.read,
    write: fs.write,
  });
  const afterFirst = fs.files.get(reportPath)!;
  finaliseReport({
    reportPath,
    finalStatus: 'Completed',
    finishedAt: '2026-06-11T09:99:99Z',
    read: fs.read,
    write: fs.write,
  });
  const afterSecond = fs.files.get(reportPath)!;
  assert.equal(afterSecond, afterFirst); // unchanged — first timestamp preserved
  const finishedRows = afterSecond.split('\n').filter((l) => /^\| Finished \|/.test(l));
  assert.equal(finishedRows.length, 1);
});

// ── assertReportFinalised ────────────────────────────────────────────────────────────────────

test('assertReportFinalised flags a placeholder Finished timestamp', () => {
  const fs = memFs();
  const reportPath = freshReport(fs);
  const issues = assertReportFinalised(fs.files.get(reportPath)!);
  assert.ok(issues.some((i) => /Finished timestamp is a placeholder/.test(i)));
});

test('assertReportFinalised flags a non-terminal Final Status', () => {
  const text = [
    '| Finished | 2026-06-11T01:00:00Z |',
    '| Final Status | Failed |',
    '## Pipeline Progress',
    '| Stage | Status | Notes |',
    '|-------|--------|-------|',
    '| commit | ✅ | |',
    '## Decisions',
  ].join('\n');
  const issues = assertReportFinalised(text);
  assert.ok(issues.some((i) => /Final Status is not terminal/.test(i)));
});

test('assertReportFinalised flags remaining pending pipeline-progress rows (with count)', () => {
  const text = [
    '| Finished | 2026-06-11T01:00:00Z |',
    '| Final Status | Completed |',
    '## Pipeline Progress',
    '| Stage | Status | Notes |',
    '|-------|--------|-------|',
    `| develop | ${PENDING} | |`,
    `| commit | ${PENDING} | |`,
    '## Decisions',
  ].join('\n');
  const issues = assertReportFinalised(text);
  assert.ok(issues.some((i) => /has 2 pending pipeline-progress rows/.test(i)));
});

test('assertReportFinalised returns [] for a fully finalised report', () => {
  const text = [
    '| Started | 2026-06-11T00:00:00Z |',
    '| Finished | 2026-06-11T01:00:00Z |',
    '| Final Status | Completed |',
    '## Pipeline Progress',
    '| Stage | Status | Notes |',
    '|-------|--------|-------|',
    '| develop | ✅ | |',
    '| commit | ✅ | |',
    '## Decisions',
  ].join('\n');
  assert.deepEqual(assertReportFinalised(text), []);
});

// ── appendApprovalDecisions (Story 13.5) ──────────────────────────────────────────────────────

test('appendApprovalDecisions writes pre-rendered rows under ## Approvals (AC3)', () => {
  const reportPath = '/clone/story.13.5/story.13.5.implementation.1.md';
  const fs = memFs();
  bootstrapReport({
    storyDirAbs: '/clone/story.13.5',
    epicId: '13',
    storyId: '5',
    startedAt: 's',
    write: fs.write,
    exists: fs.exists,
  });
  appendApprovalDecisions({
    reportPath,
    rows: ['- **pre-finalise** · approve · 2026-06-12T10:05:00.000Z'],
    read: fs.read,
    write: fs.write,
  });
  const content = fs.files.get(reportPath)!;
  // row lands inside the Approvals section, before QA Cycle History
  const approvalsIdx = content.indexOf('## Approvals');
  const qaIdx = content.indexOf('## QA Cycle History');
  const rowIdx = content.indexOf('- **pre-finalise** · approve');
  assert.ok(rowIdx > approvalsIdx && rowIdx < qaIdx, 'approval row should sit under ## Approvals');
});

test('appendApprovalDecisions is a no-op for an empty rows array', () => {
  const reportPath = '/clone/story.13.5/story.13.5.implementation.1.md';
  const fs = memFs();
  bootstrapReport({
    storyDirAbs: '/clone/story.13.5',
    epicId: '13',
    storyId: '5',
    startedAt: 's',
    write: fs.write,
    exists: fs.exists,
  });
  const before = fs.files.get(reportPath)!;
  appendApprovalDecisions({ reportPath, rows: [], read: fs.read, write: fs.write });
  assert.equal(fs.files.get(reportPath)!, before, 'empty rows must not rewrite the report');
});

test('appendApprovalDecisions leaves a report missing the ## Approvals section unchanged (no throw)', () => {
  const reportPath = '/clone/old/report.md';
  const legacy = '# Implementation Report — story.9.9\n\n## Decisions\n\n## Issues\n';
  const fs = memFs({ [reportPath]: legacy });
  appendApprovalDecisions({
    reportPath,
    rows: ['- **on-halt** · continue · 2026-06-12T11:00:00.000Z'],
    read: fs.read,
    write: fs.write,
  });
  assert.equal(fs.files.get(reportPath)!, legacy, 'missing section → append is a safe no-op');
});
