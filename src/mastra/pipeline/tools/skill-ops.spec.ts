import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  listSkills,
  getSkill,
  readSkillFile,
  type SkillProvider,
  type SkillSummary,
  type LoadedSkill,
} from './skill-ops.ts';

/**
 * Build an in-memory provider over a fixture map. Each fixture is a skill name → { summary, body,
 * files } record; `source` labels which provider the entry came from so precedence is observable.
 */
function makeProvider(
  source: string,
  fixtures: Record<string, { description?: string; body: string; files?: Record<string, string> }>,
): SkillProvider {
  return {
    async list(): Promise<SkillSummary[]> {
      return Object.entries(fixtures).map(([name, f]) => ({
        name,
        description: f.description,
        path: `.agents/skills/${name}`,
        source,
      }));
    },
    async get(name: string): Promise<LoadedSkill | null> {
      const f = fixtures[name];
      return f ? { name, content: f.body } : null;
    },
    async has(name: string): Promise<boolean> {
      return name in fixtures;
    },
    async readFile(skill: string, relPath: string): Promise<string | null> {
      return fixtures[skill]?.files?.[relPath] ?? null;
    },
  };
}

const single = makeProvider('repo', {
  'build-conventions': {
    description: 'Build + test commands',
    body: '# Build conventions\nRun `npm test`.\n',
    files: { 'references/notes.md': '# Notes\nUse the workspace fs.\n' },
  },
  'codemod-recipes': {
    description: 'Codemod recipes',
    body: '# Codemods\n',
  },
});

test('listSkills returns every skill from a single provider', async () => {
  const skills = await listSkills([single]);
  assert.equal(skills.length, 2);
  const names = skills.map((s) => s.name).sort();
  assert.deepEqual(names, ['build-conventions', 'codemod-recipes']);
  const build = skills.find((s) => s.name === 'build-conventions');
  assert.equal(build?.description, 'Build + test commands');
  assert.equal(build?.source, 'repo');
});

test('getSkill loads a named skill body', async () => {
  const skill = await getSkill([single], 'build-conventions');
  assert.ok(skill);
  assert.equal(skill.name, 'build-conventions');
  assert.match(skill.content, /Run `npm test`/);
});

test('getSkill returns null for a missing skill', async () => {
  const skill = await getSkill([single], 'does-not-exist');
  assert.equal(skill, null);
});

test('readSkillFile reads a reference file from the owning provider', async () => {
  const text = await readSkillFile([single], 'build-conventions', 'references/notes.md');
  assert.ok(text);
  assert.match(text, /Use the workspace fs/);
});

test('readSkillFile returns null for a missing file on an existing skill', async () => {
  const text = await readSkillFile([single], 'build-conventions', 'references/absent.md');
  assert.equal(text, null);
});

test('readSkillFile returns null for a missing skill', async () => {
  const text = await readSkillFile([single], 'no-such-skill', 'references/notes.md');
  assert.equal(text, null);
});

test('an empty provider yields no skills and null lookups', async () => {
  const empty = makeProvider('repo', {});
  assert.deepEqual(await listSkills([empty]), []);
  assert.equal(await getSkill([empty], 'anything'), null);
  assert.equal(await readSkillFile([empty], 'anything', 'references/x.md'), null);
});

test('an empty provider list (no skills configured) yields empty results', async () => {
  assert.deepEqual(await listSkills([]), []);
  assert.equal(await getSkill([], 'anything'), null);
  assert.equal(await readSkillFile([], 'anything', 'references/x.md'), null);
});

// --- Ordered-provider precedence (Task 28 ships one provider; these lock in the Task 29 contract) ---

test('listSkills de-dupes by name with the first provider winning', async () => {
  const repo = makeProvider('repo', {
    shared: { description: 'repo version', body: '# repo\n' },
    'repo-only': { body: '# repo only\n' },
  });
  const baseline = makeProvider('baseline', {
    shared: { description: 'baseline version', body: '# baseline\n' },
    'baseline-only': { body: '# baseline only\n' },
  });
  const skills = await listSkills([repo, baseline]);
  assert.equal(skills.length, 3);
  const shared = skills.find((s) => s.name === 'shared');
  assert.equal(shared?.source, 'repo', 'first provider (repo) wins for a shared name');
  assert.equal(shared?.description, 'repo version');
  // A baseline-only skill keeps its own 'baseline' source label (provenance is observable post-merge).
  const baselineOnly = skills.find((s) => s.name === 'baseline-only');
  assert.equal(baselineOnly?.source, 'baseline', 'baseline-only skill retains its baseline source');
  // The repo-only skill keeps 'repo'.
  assert.equal(skills.find((s) => s.name === 'repo-only')?.source, 'repo');
});

test('baseline fallback: with no repo provider, baseline skills resolve as the only source', async () => {
  // Models Task 29 resolveRunSkills when the clone has no .agents/skills/: providers == [baseline].
  const baseline = makeProvider('baseline', {
    'repo-conventions': { description: 'baseline default', body: '# baseline\n' },
  });
  const skills = await listSkills([baseline]);
  assert.equal(skills.length, 1);
  assert.equal(skills[0].name, 'repo-conventions');
  assert.equal(
    skills[0].source,
    'baseline',
    'baseline is the sole source when no repo provider is present',
  );
  const loaded = await getSkill([baseline], 'repo-conventions');
  assert.match(loaded!.content, /baseline/);
});

test('getSkill resolves from the first provider that has the skill', async () => {
  const repo = makeProvider('repo', { shared: { body: '# repo body\n' } });
  const baseline = makeProvider('baseline', { shared: { body: '# baseline body\n' } });
  const skill = await getSkill([repo, baseline], 'shared');
  assert.match(skill!.content, /repo body/);
});

test('readSkillFile reads from the owning (first-matching) provider only', async () => {
  const repo = makeProvider('repo', {
    shared: { body: '# repo\n', files: { 'references/a.md': 'repo ref\n' } },
  });
  const baseline = makeProvider('baseline', {
    shared: { body: '# baseline\n', files: { 'references/a.md': 'baseline ref\n' } },
  });
  const text = await readSkillFile([repo, baseline], 'shared', 'references/a.md');
  assert.match(text!, /repo ref/, 'owning provider (repo) supplies the file, not baseline');
});
