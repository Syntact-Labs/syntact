import { test } from 'node:test';
import assert from 'node:assert/strict';
// `.ts` extensions REQUIRED: this spec is loaded under `node --experimental-strip-types`, whose
// native ESM resolver does not add extensions (same constraint as resume-gate-decision.spec.ts).
import { matchGlob, type ResolveFsOps } from '../../pipeline/steps/resolve-work-item-common.ts';
import {
  resolveStoryRef,
  classifyRef,
  deriveStoryBranch,
  type ResolveStoryResult,
} from './resolve-story.ts';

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
const STORY_DIR = `${WD}/docs/prd/dev/feat/epics/epic.12.foundation/stories/story.12.2.phase-0-resolve-tools`;
const STORY_ABS = `${STORY_DIR}/story.12.2.phase-0-resolve-tools.md`;
const EPIC_ABS = `${WD}/docs/prd/dev/feat/epics/epic.12.foundation/epic.12.foundation.md`;

const frontmatter = (fields: Record<string, string>) =>
  `---\n${Object.entries(fields)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---\n\n# Story\n`;

/** Build a standard fixture: one story + its parent epic file, with overridable story frontmatter. */
const baseFiles = (
  storyFm: Record<string, string>,
  extra: Record<string, string> = {},
): Record<string, string> => ({
  [STORY_ABS]: frontmatter({
    epic: 'epic.12.foundation',
    status: 'ready-for-development',
    github_issue: '125',
    ...storyFm,
  }),
  [EPIC_ABS]: frontmatter({ status: 'in-progress' }),
  ...extra,
});

const ok = (r: ResolveStoryResult): Extract<ResolveStoryResult, { ok: true }> => {
  assert.equal(r.ok, true, `expected ok, got: ${JSON.stringify(r)}`);
  return r as Extract<ResolveStoryResult, { ok: true }>;
};
const halt = (r: ResolveStoryResult): string => {
  assert.equal(r.ok, false, `expected halt, got: ${JSON.stringify(r)}`);
  return (r as Extract<ResolveStoryResult, { ok: false }>).blockingIssues.join(' | ');
};

// ── glob + classify unit coverage ────────────────────────────────────────────────────────────

test('matchGlob: * stays within a segment, ** crosses directories', () => {
  assert.equal(matchGlob('story.*.md', 'story.12.2.x.md'), true);
  assert.equal(matchGlob('story.*.md', 'sub/story.12.2.x.md'), false); // * does not cross '/'
  assert.equal(matchGlob('**/story.*.md', 'a/b/story.12.2.x.md'), true);
  assert.equal(matchGlob('**/story.*.md', 'story.12.2.x.md'), true); // **/ matches zero leading dirs
  assert.equal(matchGlob('epic.12.*.md', 'epic.12.foundation.md'), true);
  assert.equal(matchGlob('epic.12.*.md', 'epic.13.foundation.md'), false);
});

test('classifyRef recognizes every supported form', () => {
  assert.equal(classifyRef('/abs/story.12.2.x.md'), 'abs-path');
  assert.equal(classifyRef('docs/story.12.2.x.md'), 'rel-path');
  assert.equal(classifyRef('docs/.../story.12.2.phase-0-resolve-tools/'), 'dir');
  assert.equal(classifyRef('story.12.2.phase-0-resolve-tools'), 'dir'); // bare story dir name
  assert.equal(classifyRef('phase-0-resolve-tools'), 'bare');
  assert.equal(classifyRef('#125'), 'gh-issue');
  assert.equal(classifyRef('125'), 'gh-issue');
  assert.equal(classifyRef('https://github.com/o/r/issues/125'), 'gh-issue');
  assert.equal(classifyRef('PROJ-123'), 'jira-key');
});

test('deriveStoryBranch derives feature/story.{e}.{s}.{name}', () => {
  assert.equal(deriveStoryBranch(STORY_ABS), 'feature/story.12.2.phase-0-resolve-tools');
  assert.equal(deriveStoryBranch('/x/not-a-story.md'), null);
});

// ── AC1: every ref form resolves to the SAME absolute file + identical identifiers ──────────────

test('AC1: abs-path / rel-path / dir / bare / gh-issue resolve to the same file & IDs', () => {
  const fs = makeFs(baseFiles({}));
  const forms = [
    STORY_ABS, // abs-path
    'docs/prd/dev/feat/epics/epic.12.foundation/stories/story.12.2.phase-0-resolve-tools/story.12.2.phase-0-resolve-tools.md', // rel-path
    'docs/prd/dev/feat/epics/epic.12.foundation/stories/story.12.2.phase-0-resolve-tools/', // dir
    'phase-0-resolve-tools', // bare
    '125', // gh-issue
  ];
  for (const ref of forms) {
    const r = ok(resolveStoryRef(ref, WD, fs));
    assert.equal(r.storyFile, STORY_ABS, `ref '${ref}' resolved to ${r.storyFile}`);
    assert.equal(r.epicId, '12');
    assert.equal(r.storyId, '2');
    assert.equal(r.storyDir, STORY_DIR);
    assert.equal(r.epicBranch, 'feature/epic.12.foundation');
  }
});

test('AC1: jira-key resolves via jira_key frontmatter', () => {
  const fs = makeFs(baseFiles({ jira_key: 'PROJ-7' }));
  const r = ok(resolveStoryRef('PROJ-7', WD, fs));
  assert.equal(r.storyFile, STORY_ABS);
  assert.equal(r.epicId, '12');
});

// ── AC2: unresolved + parent-epic-not-found ────────────────────────────────────────────────────

test('AC2: an unmatched ref HALTs unresolved', () => {
  const fs = makeFs(baseFiles({}));
  assert.match(halt(resolveStoryRef('does-not-exist', WD, fs)), /unresolved/);
  assert.match(halt(resolveStoryRef('999', WD, fs)), /unresolved/);
});

test('AC2: a story whose parent epic file is absent HALTs parent-epic-not-found', () => {
  const fs = makeFs({ [STORY_ABS]: frontmatter({ epic: 'epic.12.foundation', status: 'draft' }) }); // no epic file
  assert.match(halt(resolveStoryRef(STORY_ABS, WD, fs)), /parent epic file not found/);
});

// ── IV2: re-rooting — a path outside the clone resolves as unresolved (no framework-docs read) ──

test('IV2: a path outside workingDir HALTs unresolved (FR21 re-rooting)', () => {
  const outside = '/framework/docs/story.12.2.phase-0-resolve-tools.md';
  const fs = makeFs({ [outside]: frontmatter({ epic: 'epic.12.foundation', status: 'draft' }) });
  assert.match(halt(resolveStoryRef(outside, WD, fs)), /outside the clone|unresolved/);
});

// ── AC4: missing `epic:` — ordered BEFORE epic-file-not-found (highest-risk ordering case) ──────

test('AC4: a story missing `epic:` HALTs with the epic-missing message, not epic-not-found', () => {
  // Note: NO epic file present either — proves ordering: epic-missing must win.
  const fs = makeFs({ [STORY_ABS]: frontmatter({ status: 'draft' }) });
  const msg = halt(resolveStoryRef(STORY_ABS, WD, fs));
  assert.match(msg, /missing the required 'epic:' frontmatter field \(R3-9\)/);
  assert.doesNotMatch(msg, /parent epic file not found/);
});

// ── AC3: terminal statuses HALT before any side-effect ─────────────────────────────────────────

for (const status of ['accepted', 'cancelled', 'ready-for-review']) {
  test(`AC3: terminal status '${status}' HALTs`, () => {
    const fs = makeFs(baseFiles({ status }));
    assert.match(halt(resolveStoryRef(STORY_ABS, WD, fs)), /terminal status/);
  });
}

test('AC3: deprecated synonym (Ready for QA → ready-for-review) is normalized BEFORE gating', () => {
  const fs = makeFs(baseFiles({ status: 'Ready for QA' }));
  assert.match(halt(resolveStoryRef(STORY_ABS, WD, fs)), /terminal status 'ready-for-review'/);
});

// ── AC4: unexpected status HALT (R3-2) ─────────────────────────────────────────────────────────

test('AC4: an unrecognized status HALTs as unexpected (R3-2)', () => {
  const fs = makeFs(baseFiles({ status: 'Frobnicated' }));
  assert.match(halt(resolveStoryRef(STORY_ABS, WD, fs)), /unexpected status 'frobnicated'.*R3-2/);
});

// ── AC5: Planned routed like Draft; draft / in-progress also proceed ───────────────────────────

for (const status of ['Planned', 'Draft', 'In Progress', 'Ready for Development']) {
  test(`AC5/proceed: status '${status}' proceeds (no halt)`, () => {
    const fs = makeFs(baseFiles({ status }));
    const r = ok(resolveStoryRef(STORY_ABS, WD, fs));
    assert.equal(r.storyFile, STORY_ABS);
  });
}

test('proceed: an absent status line is treated as draft (proceeds)', () => {
  // No `status:` field at all → readStoryStatus returns null → treated as draft → proceeds.
  const fs = makeFs({
    [STORY_ABS]: frontmatter({ epic: 'epic.12.foundation', github_issue: '125' }),
    [EPIC_ABS]: frontmatter({ status: 'in-progress' }),
  });
  const r = resolveStoryRef(STORY_ABS, WD, fs);
  assert.equal(r.ok, true, `expected proceed, got: ${JSON.stringify(r)}`);
});
