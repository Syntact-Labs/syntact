import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
// `.ts` extensions REQUIRED: this spec is loaded under `node --experimental-strip-types`, whose
// native ESM resolver does not add extensions.
import {
  type ResolveFsOps,
  classifyStatusGate,
  createRealFsOps,
  escapeRegExp,
  FRONTMATTER_RE,
  globToRegExp,
  makeIsCanonicalFile,
  makeUnresolved,
  matchGlob,
  resolveCommonForm,
  stripTrailingSlash,
  walk,
} from './resolve-work-item-common.ts';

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

// ── glob primitives ─────────────────────────────────────────────────────────────────────────────

test('globToRegExp / matchGlob: * stays within a segment, ** crosses directories', () => {
  assert.equal(matchGlob('story.*.md', 'story.12.2.x.md'), true);
  assert.equal(matchGlob('story.*.md', 'sub/story.12.2.x.md'), false); // * does not cross '/'
  assert.equal(matchGlob('**/task.*.md', 'a/b/task.8.x.md'), true);
  assert.equal(matchGlob('**/task.*.md', 'task.8.x.md'), true); // **/ matches zero leading dirs
  assert.equal(matchGlob('epic.12.*.md', 'epic.12.foundation.md'), true);
  assert.equal(matchGlob('epic.12.*.md', 'epic.13.foundation.md'), false);
  assert.ok(globToRegExp('task.*.md') instanceof RegExp);
});

// ── small structural helpers ──────────────────────────────────────────────────────────────────

test('stripTrailingSlash removes a single trailing slash only', () => {
  assert.equal(stripTrailingSlash('a/b/'), 'a/b');
  assert.equal(stripTrailingSlash('a/b'), 'a/b');
  assert.equal(stripTrailingSlash('a/b//'), 'a/b/'); // single slash only
});

test('escapeRegExp escapes regex metacharacters', () => {
  assert.equal(escapeRegExp('a.b+c'), 'a\\.b\\+c');
  assert.equal(escapeRegExp('PROJ-1'), 'PROJ-1'); // hyphen is not special outside a class
  assert.match('a.b', new RegExp(escapeRegExp('a.b')));
  assert.doesNotMatch('axb', new RegExp(`^${escapeRegExp('a.b')}$`));
});

test('FRONTMATTER_RE captures the YAML block between the leading fences', () => {
  const fm = FRONTMATTER_RE.exec('---\nepic: epic.12.x\nstatus: draft\n---\n\n# Body\n');
  assert.ok(fm);
  assert.match(fm[1], /^epic: epic\.12\.x/m);
  assert.equal(FRONTMATTER_RE.exec('no frontmatter here'), null);
});

test('makeUnresolved embeds the label + ref + optional detail', () => {
  const unresolved = makeUnresolved('resolve-task');
  assert.deepEqual(unresolved('8'), {
    ok: false,
    blockingIssues: [`resolve-task: unresolved ref '8'`],
  });
  assert.deepEqual(unresolved('8', 'no matching task file'), {
    ok: false,
    blockingIssues: [`resolve-task: unresolved ref '8' — no matching task file`],
  });
});

test('makeIsCanonicalFile matches the id pattern and excludes sub-artifacts', () => {
  const isCanonical = makeIsCanonicalFile(
    /^task\.\d+\./,
    /\.(qa|gate|bug|implementation|review|plan|dod)\./,
  );
  assert.equal(isCanonical('/d/task.8.per-role.md'), true);
  assert.equal(isCanonical('/d/task.8.dod.1.x.md'), false);
  assert.equal(isCanonical('/d/task.8.qa.1.x.md'), false);
  assert.equal(isCanonical('/d/story.1.2.x.md'), false);
});

// ── classifyStatusGate ──────────────────────────────────────────────────────────────────────────

test('classifyStatusGate: terminal wins, then unexpected, else proceed', () => {
  const recognized = new Set(['planned', 'in-progress', 'accepted', 'cancelled']);
  const terminal = new Set(['accepted', 'cancelled']);
  assert.equal(classifyStatusGate('accepted', recognized, terminal), 'terminal');
  assert.equal(classifyStatusGate('cancelled', recognized, terminal), 'terminal');
  assert.equal(classifyStatusGate('frobnicated', recognized, terminal), 'unexpected');
  assert.equal(classifyStatusGate('planned', recognized, terminal), 'proceed');
  assert.equal(classifyStatusGate('in-progress', recognized, terminal), 'proceed');
});

// ── resolveCommonForm — exercises every shared form with a parameterised noun ───────────────────

const WD = '/clone';
const DOCS = `${WD}/docs/tasks`;
const TASK_ABS = `${DOCS}/task.8.per-role/task.8.per-role.md`;
const isTask = makeIsCanonicalFile(
  /^task\.\d+\./,
  /\.(qa|gate|bug|implementation|review|plan|dod)\./,
);
const unresolvedTask = makeUnresolved('resolve-task');
const fm = (fields: Record<string, string>) =>
  `---\n${Object.entries(fields)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---\n`;
const opts = (fsOps: ResolveFsOps) => ({
  noun: 'task',
  workingDir: WD,
  docsRoot: DOCS,
  isCanonical: isTask,
  fsOps,
  unresolved: unresolvedTask,
});

test('resolveCommonForm: abs-path / dir / bare / gh-issue / jira-key resolve to the same file', () => {
  const fs = makeFs({ [TASK_ABS]: fm({ github_issue: '159', jira_key: 'PROJ-9' }) });
  const cases: [Parameters<typeof resolveCommonForm>[0], string][] = [
    ['abs-path', TASK_ABS],
    ['rel-path', 'docs/tasks/task.8.per-role/task.8.per-role.md'],
    ['dir', 'docs/tasks/task.8.per-role/'],
    ['bare', 'per-role'],
    ['gh-issue', '#159'],
    ['jira-key', 'PROJ-9'],
  ];
  for (const [form, ref] of cases) {
    const r = resolveCommonForm(form, ref, opts(fs));
    assert.equal(r.ok, true, `form ${form} (${ref}) → ${JSON.stringify(r)}`);
    if (r.ok) assert.equal(r.resolvedAbs, TASK_ABS);
  }
});

test('resolveCommonForm: FR21 out-of-clone path is unresolved, noun woven into the message', () => {
  const fs = makeFs({ '/outside/task.8.x.md': fm({}) });
  const r = resolveCommonForm('abs-path', '/outside/task.8.x.md', opts(fs));
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.blockingIssues[0], /outside the clone \(FR21\)/);
});

test('resolveCommonForm: no match / ambiguity carry the parameterised noun', () => {
  const fs = makeFs({
    [TASK_ABS]: fm({}),
    [`${DOCS}/task.8.dup/task.8.dup.md`]: fm({}),
  });
  const none = resolveCommonForm('bare', 'does-not-exist', opts(fs));
  assert.equal(none.ok, false);
  if (!none.ok) assert.match(none.blockingIssues[0], /no matching task file/);
  const ambiguous = resolveCommonForm('bare', 'task', opts(fs));
  assert.equal(ambiguous.ok, false);
  if (!ambiguous.ok)
    assert.match(ambiguous.blockingIssues[0], /ambiguous — multiple task files match/);
});

// ── walk + createRealFsOps against a real temp dir (the node:fs-backed helpers) ─────────────────

test('walk lists files recursively; createRealFsOps glob + grepFrontmatter work on disk', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'resolve-common-'));
  try {
    const taskDir = path.join(root, 'docs', 'tasks', 'task.8.per-role');
    mkdirSync(taskDir, { recursive: true });
    const taskFile = path.join(taskDir, 'task.8.per-role.md');
    writeFileSync(taskFile, fm({ github_issue: '159' }));
    writeFileSync(path.join(taskDir, 'task.8.dod.1.x.md'), fm({ github_issue: '159' })); // sub-artifact
    writeFileSync(path.join(taskDir, 'notes.txt'), 'not markdown');

    const all = walk(root);
    assert.ok(all.includes(taskFile));
    assert.ok(all.some((p) => p.endsWith('notes.txt')));
    assert.deepEqual(walk(path.join(root, 'does-not-exist')), []); // unreadable dir → []

    const fsOps = createRealFsOps(/^task\.\d+\./);
    assert.equal(fsOps.readFile(taskFile), fm({ github_issue: '159' }));
    const globbed = fsOps.glob('**/task.*.md', path.join(root, 'docs', 'tasks'));
    assert.ok(globbed.includes(taskFile));
    // grepFrontmatter pre-filters to the task-doc family (dod sub-artifact still matches /^task\./,
    // so both task.* md files are candidates) and matches the frontmatter needle.
    const hits = fsOps.grepFrontmatter('github_issue: 159', path.join(root, 'docs', 'tasks'));
    assert.ok(hits.includes(taskFile));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
