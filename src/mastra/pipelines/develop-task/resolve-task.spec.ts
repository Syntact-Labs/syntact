import { test } from 'node:test';
import assert from 'node:assert/strict';
// `.ts` extensions REQUIRED: this spec is loaded under `node --experimental-strip-types`, whose
// native ESM resolver does not add extensions.
import { matchGlob, type ResolveFsOps } from '../../pipeline/steps/resolve-work-item-common.ts';
import {
  resolveTaskRef,
  classifyTaskRef,
  deriveTaskBranch,
  normalizeTaskStatus,
  parseTaskRegistry,
  readTrackerIssueRef,
  type ResolveTaskResult,
} from './resolve-task.ts';

// ── In-memory ResolveFsOps over a { absPath: contents } map — fully hermetic, no real files ──────
const makeFs = (files: Record<string, string>): ResolveFsOps => ({
  readFile: (abs) => {
    if (!(abs in files)) throw new Error(`ENOENT ${abs}`);
    return files[abs];
  },
  glob: (pattern, cwd) => {
    const root = cwd.endsWith('/') ? cwd : `${cwd}/`;
    return Object.keys(files).filter(
      (p) => p.startsWith(root) && matchGlob(pattern, p.slice(root.length)),
    );
  },
  grepFrontmatter: (needle, docsRoot) => {
    const root = docsRoot.endsWith('/') ? docsRoot : `${docsRoot}/`;
    return Object.keys(files).filter((p) => p.startsWith(root) && files[p].includes(needle));
  },
});

const WD = '/clone';
const TASKS_ROOT = `${WD}/docs/tasks`;
const TASK_DIR = `${TASKS_ROOT}/task.8.per-role-model-config`;
const TASK_ABS = `${TASK_DIR}/task.8.per-role-model-config.md`;
const TASK_BRANCH = 'feature/task.8.per-role-model-config';

const frontmatter = (fields: Record<string, string>) =>
  `---\n${Object.entries(fields)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---\n\n# Task\n`;

/** Build a standard fixture: one task doc with overridable frontmatter. Tasks are standalone (no epic). */
const baseFiles = (
  taskFm: Record<string, string> = {},
  extra: Record<string, string> = {},
): Record<string, string> => ({
  [TASK_ABS]: frontmatter({ status: 'planned', github_issue: '159', ...taskFm }),
  ...extra,
});

const ok = (r: ResolveTaskResult): Extract<ResolveTaskResult, { ok: true }> => {
  assert.equal(r.ok, true, `expected ok, got: ${JSON.stringify(r)}`);
  return r as Extract<ResolveTaskResult, { ok: true }>;
};
const halt = (r: ResolveTaskResult): string => {
  assert.equal(r.ok, false, `expected halt, got: ${JSON.stringify(r)}`);
  return (r as Extract<ResolveTaskResult, { ok: false }>).blockingIssues.join(' | ');
};

// ── classify + derive unit coverage ─────────────────────────────────────────────────────────────

test('classifyTaskRef recognizes every supported form (bare-id BEFORE gh-issue)', () => {
  assert.equal(classifyTaskRef('/abs/task.8.x.md'), 'abs-path');
  assert.equal(classifyTaskRef('docs/tasks/task.8.x/task.8.x.md'), 'rel-path');
  assert.equal(classifyTaskRef('docs/tasks/task.8.per-role-model-config/'), 'dir');
  assert.equal(classifyTaskRef('task.8.per-role-model-config'), 'dir'); // bare task dir name
  assert.equal(classifyTaskRef('per-role-model-config'), 'bare');
  assert.equal(classifyTaskRef('8'), 'bare-id'); // a plain number is a TASK ID, never a GH issue
  assert.equal(classifyTaskRef('#159'), 'gh-issue');
  assert.equal(classifyTaskRef('https://github.com/o/r/issues/159'), 'gh-issue');
  assert.equal(classifyTaskRef('PROJ-456'), 'jira-key');
});

test('deriveTaskBranch derives feature/task.{id}.{name}; null for a non-task basename', () => {
  assert.equal(deriveTaskBranch(TASK_ABS), TASK_BRANCH);
  assert.equal(deriveTaskBranch('/x/story.12.2.not-a-task.md'), null);
  assert.equal(deriveTaskBranch('/x/not-a-task.md'), null);
});

test('normalizeTaskStatus strips a leading emoji, dequotes, and canonicalizes', () => {
  assert.equal(normalizeTaskStatus('📋 Planned'), 'planned');
  assert.equal(normalizeTaskStatus('🔄 In Progress'), 'in-progress');
  assert.equal(normalizeTaskStatus('✅ Accepted'), 'accepted');
  assert.equal(normalizeTaskStatus('✅ Completed'), 'completed');
  assert.equal(normalizeTaskStatus('"Ready for Development"'), 'ready-for-development');
  assert.equal(normalizeTaskStatus('Done'), 'completed');
  assert.equal(normalizeTaskStatus('Cancelled'), 'cancelled');
});

// ── AC1: every ref form resolves to the SAME absolute file + identical identifiers ──────────────

test('AC1: abs-path / rel-path / dir / bare-id / gh-issue resolve to the same file & ids', () => {
  const fs = makeFs(baseFiles());
  const forms = [
    TASK_ABS, // abs-path
    'docs/tasks/task.8.per-role-model-config/task.8.per-role-model-config.md', // rel-path
    'docs/tasks/task.8.per-role-model-config/', // dir
    '8', // bare-id
    '#159', // gh-issue
  ];
  for (const ref of forms) {
    const r = ok(resolveTaskRef(ref, WD, fs));
    assert.equal(r.taskFile, TASK_ABS, `ref '${ref}' resolved to ${r.taskFile}`);
    assert.equal(r.taskId, '8');
    assert.equal(r.taskDir, TASK_DIR);
    assert.equal(r.taskBranch, TASK_BRANCH);
  }
});

test('AC1: a bare name resolves recursively under per-task subdirs', () => {
  const fs = makeFs(baseFiles());
  const r = ok(resolveTaskRef('per-role-model-config', WD, fs));
  assert.equal(r.taskFile, TASK_ABS);
});

test('AC1: jira-key resolves via jira_key frontmatter', () => {
  const fs = makeFs(baseFiles({ jira_key: 'PROJ-456' }));
  const r = ok(resolveTaskRef('PROJ-456', WD, fs));
  assert.equal(r.taskFile, TASK_ABS);
  assert.equal(r.taskId, '8');
});

// ── unresolved + ambiguous ──────────────────────────────────────────────────────────────────────

test('an unmatched ref HALTs unresolved', () => {
  const fs = makeFs(baseFiles());
  assert.match(halt(resolveTaskRef('does-not-exist', WD, fs)), /unresolved/);
  assert.match(halt(resolveTaskRef('999', WD, fs)), /unresolved/);
});

test('ambiguous bare-id (two task.8.* dirs, no registry) HALTs', () => {
  const fs = makeFs({
    [TASK_ABS]: frontmatter({ status: 'planned' }),
    [`${TASKS_ROOT}/task.8.duplicate/task.8.duplicate.md`]: frontmatter({ status: 'planned' }),
  });
  assert.match(halt(resolveTaskRef('8', WD, fs)), /ambiguous|unresolved/);
});

// ── FR21 re-rooting — a path outside the clone resolves as unresolved ───────────────────────────

test('FR21: a path outside workingDir HALTs unresolved', () => {
  const outside = '/framework/docs/tasks/task.8.per-role-model-config.md';
  const fs = makeFs({ [outside]: frontmatter({ status: 'planned' }) });
  assert.match(halt(resolveTaskRef(outside, WD, fs)), /outside the clone|unresolved/);
});

// ── status gating: terminal HALT, unexpected HALT, recognized proceed ───────────────────────────

for (const status of ['✅ Accepted', '✅ Completed', 'Cancelled', 'Ready for Review']) {
  test(`terminal status '${status}' HALTs`, () => {
    const fs = makeFs(baseFiles({ status }));
    assert.match(halt(resolveTaskRef(TASK_ABS, WD, fs)), /terminal status/);
  });
}

test('an unrecognized status HALTs as unexpected (R3-2)', () => {
  const fs = makeFs(baseFiles({ status: 'Frobnicated' }));
  assert.match(halt(resolveTaskRef(TASK_ABS, WD, fs)), /unexpected status 'frobnicated'.*R3-2/);
});

for (const status of ['📋 Planned', 'Ready for Development', '🔄 In Progress', 'planned']) {
  test(`proceed: status '${status}' proceeds (no halt)`, () => {
    const fs = makeFs(baseFiles({ status }));
    const r = ok(resolveTaskRef(TASK_ABS, WD, fs));
    assert.equal(r.taskFile, TASK_ABS);
  });
}

test('proceed: an absent status line is treated as planned (proceeds)', () => {
  const fs = makeFs({ [TASK_ABS]: frontmatter({ github_issue: '159' }) });
  const r = resolveTaskRef(TASK_ABS, WD, fs);
  assert.equal(r.ok, true, `expected proceed, got: ${JSON.stringify(r)}`);
});

// ── readTrackerIssueRef ─────────────────────────────────────────────────────────────────────────

test('readTrackerIssueRef: returns github_issue as a string', () => {
  const fs = makeFs({ [TASK_ABS]: frontmatter({ status: 'planned', github_issue: '40' }) });
  assert.equal(readTrackerIssueRef(TASK_ABS, fs), '40');
});

test('readTrackerIssueRef: returns jira_key when github_issue is absent', () => {
  const fs = makeFs({ [TASK_ABS]: frontmatter({ status: 'planned', jira_key: 'PROJ-123' }) });
  assert.equal(readTrackerIssueRef(TASK_ABS, fs), 'PROJ-123');
});

test('readTrackerIssueRef: github_issue takes priority over jira_key', () => {
  const fs = makeFs({
    [TASK_ABS]: frontmatter({ status: 'planned', github_issue: '77', jira_key: 'PROJ-99' }),
  });
  assert.equal(readTrackerIssueRef(TASK_ABS, fs), '77');
});

test('readTrackerIssueRef: returns null when neither field is present', () => {
  const fs = makeFs({ [TASK_ABS]: frontmatter({ status: 'planned' }) });
  assert.equal(readTrackerIssueRef(TASK_ABS, fs), null);
});

test('readTrackerIssueRef: returns null for an unreadable file', () => {
  const fs = makeFs({});
  assert.equal(readTrackerIssueRef(TASK_ABS, fs), null);
});

// ── parseTaskRegistry shape parse ───────────────────────────────────────────────────────────────

test('parseTaskRegistry parses the next-available counter + ID/title/status rows', () => {
  const content = [
    '# Task Registry',
    '',
    '**Next Available Task Number**: 14',
    '',
    '| ID | Title | Category | Priority | Status | Created | Issue |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| 8 | Per-role model config | infrastructure | Medium | 📋 Planned | 2026-06-13 | #159 |',
    '| 12 | Agent tooling hardening | tooling | Medium | ✅ Accepted | 2026-06-14 | #171 |',
    '',
  ].join('\n');
  const reg = parseTaskRegistry(content);
  assert.equal(reg.nextAvailable, 14);
  assert.equal(reg.rows.length, 2);
  assert.deepEqual(reg.rows[0], { id: '8', title: 'Per-role model config', status: '📋 Planned' });
  assert.equal(reg.rows[1].id, '12');
  assert.equal(reg.rows[1].status, '✅ Accepted');
});
