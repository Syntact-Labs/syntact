import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readStoryStatus, normalizeStatus, ArtifactToolError } from './story-status.ts';

test('readStoryStatus: frontmatter status (quoted)', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '---\nstatus: "Done"\n---\n# x',
  });
  assert.equal(r.status, 'Done');
  assert.equal(r.source, 'frontmatter');
});

test('readStoryStatus: frontmatter status (unquoted) de-quotes identically', () => {
  const r = readStoryStatus({ storyFileAbs: '/x', readFile: () => '---\nstatus: Draft\n---\n# x' });
  assert.equal(r.status, 'Draft');
  assert.equal(r.source, 'frontmatter');
});

test('readStoryStatus: body fallback', () => {
  const r = readStoryStatus({ storyFileAbs: '/x', readFile: () => '# x\n\n## Status\n\nDraft\n' });
  assert.equal(r.status, 'Draft');
  assert.equal(r.source, 'body');
});

test('readStoryStatus: neither frontmatter nor body ⇒ none', () => {
  const r = readStoryStatus({ storyFileAbs: '/x', readFile: () => '# x\n\nsome prose\n' });
  assert.equal(r.status, null);
  assert.equal(r.source, 'none');
});

test('readStoryStatus: missing file throws ArtifactToolError', () => {
  assert.throws(
    () =>
      readStoryStatus({
        storyFileAbs: '/nope',
        readFile: () => {
          throw new Error('ENOENT');
        },
      }),
    ArtifactToolError,
  );
});

// ── Story 10.2 (Task 2a): canonicalStatus — synonym map + lowercase + space→hyphen ──

test('canonicalStatus: Title-Case frontmatter "Ready for Development" → ready-for-development', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '---\nstatus: "Ready for Development"\n---\n# x',
  });
  assert.equal(r.status, 'Ready for Development'); // raw unchanged
  assert.equal(r.canonicalStatus, 'ready-for-development');
});

test('canonicalStatus: Title-Case frontmatter "In Progress" → in-progress', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '---\nstatus: In Progress\n---\n# x',
  });
  assert.equal(r.status, 'In Progress');
  assert.equal(r.canonicalStatus, 'in-progress');
});

test('canonicalStatus: deprecated synonym "ready-for-dev" → ready-for-development', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '---\nstatus: ready-for-dev\n---\n# x',
  });
  assert.equal(r.status, 'ready-for-dev');
  assert.equal(r.canonicalStatus, 'ready-for-development');
});

test('canonicalStatus: deprecated synonym "Ready for QA" → ready-for-review', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '---\nstatus: "Ready for QA"\n---\n# x',
  });
  assert.equal(r.status, 'Ready for QA');
  assert.equal(r.canonicalStatus, 'ready-for-review');
});

test('canonicalStatus: deprecated synonym "Completed" → accepted', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '---\nstatus: Completed\n---\n# x',
  });
  assert.equal(r.status, 'Completed');
  assert.equal(r.canonicalStatus, 'accepted');
});

test('canonicalStatus: "Draft" → draft', () => {
  const r = readStoryStatus({ storyFileAbs: '/x', readFile: () => '---\nstatus: Draft\n---\n# x' });
  assert.equal(r.canonicalStatus, 'draft');
});

test('canonicalStatus: "Planned" → planned', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '---\nstatus: Planned\n---\n# x',
  });
  assert.equal(r.canonicalStatus, 'planned');
});

test('canonicalStatus: body source canonicalizes too ("Ready for Development")', () => {
  const r = readStoryStatus({
    storyFileAbs: '/x',
    readFile: () => '# x\n\n## Status\n\nReady for Development\n',
  });
  assert.equal(r.source, 'body');
  assert.equal(r.status, 'Ready for Development');
  assert.equal(r.canonicalStatus, 'ready-for-development');
});

test('canonicalStatus: none source ⇒ canonicalStatus null', () => {
  const r = readStoryStatus({ storyFileAbs: '/x', readFile: () => '# x\n\nsome prose\n' });
  assert.equal(r.status, null);
  assert.equal(r.canonicalStatus, null);
});

// ── task.16 (L1): pin normalizeStatus over the FULL skill ↔ workflow status vocabulary ──
// The `/develop-task` & `/develop-story` skills write Title-Case statuses (`Planned`,
// `Ready for Development`, `In Progress`, `Ready for Review`, `Accepted`); the workflow lifecycle is
// kebab (`in-progress`/`ready-for-review`/`accepted`) and `reviewTaskAgent` promotes to
// `ready-for-development`. Everything reconciles through `normalizeStatus`, but until task.16 no spec
// pinned the property for the TASK vocabulary — it was incidental, not guaranteed. These cases lock it
// (and the deprecated synonyms) against drift. Note: `descriptor.statusLifecycle`
// (`pipeline/descriptor/work-item-descriptor.ts`) intentionally omits `ready-for-development` — it is
// the review-promotion target, NOT a develop-loop audit state, so it is absent from the R3-1 set the
// loop transitions through. A failure here signals a real reconciliation gap — escalate, don't delete.

for (const [raw, expected] of [
  // canonical skill Title-Case vocabulary
  ['Planned', 'planned'],
  ['Ready for Development', 'ready-for-development'],
  ['In Progress', 'in-progress'],
  ['Ready for Review', 'ready-for-review'],
  ['Accepted', 'accepted'],
  // deprecated synonyms — existing behaviour, locked
  ['Completed', 'accepted'],
  ['Ready for QA', 'ready-for-review'],
  ['ready-for-dev', 'ready-for-development'],
] as Array<[string, string]>) {
  test(`normalizeStatus: "${raw}" → "${expected}"`, () => {
    assert.equal(normalizeStatus(raw), expected);
  });
}
