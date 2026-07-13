import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyArtifacts, artifactRegex } from './artifacts.ts';

const PRESENT = [
  'story.7.3.review.1.x.md',
  'story.7.3.qa.1.x.md',
  'story.7.3.qa.2.x.md',
  'story.7.3.gate.2.x.yml',
  'story.7.3.dod.1.x.md',
  'story.7.3.gate.1.x.md', // wrong ext for gate — must NOT match
  'story.7.3.bug.1.first.md',
  'story.7.3.bug.2.second.md',
  'unrelated.txt',
];

test('verifyArtifacts: present listing resolves counts + latestNum', () => {
  const r = verifyArtifacts({ storyDirAbs: '/x', epic: '7', story: '3', readDir: () => PRESENT });
  assert.equal(r.qa.count, 2);
  assert.equal(r.qa.latestNum, 2);
  assert.ok(r.review.exists);
  assert.ok(r.gate.exists);
  assert.equal(r.gate.count, 1); // only the .yml, not the stray .md
  assert.equal(r.gate.latestNum, 2);
  assert.ok(r.dod.exists);
});

test('verifyArtifacts: reports bug count/latest/files', () => {
  const r = verifyArtifacts({ storyDirAbs: '/x', epic: '7', story: '3', readDir: () => PRESENT });
  assert.ok(r.bug.exists);
  assert.equal(r.bug.count, 2);
  assert.equal(r.bug.latestNum, 2);
  assert.deepEqual(r.bug.files, ['story.7.3.bug.1.first.md', 'story.7.3.bug.2.second.md']);
});

test('verifyArtifacts: bug absent ⇒ exists:false (pre-work default)', () => {
  const r = verifyArtifacts({
    storyDirAbs: '/x',
    epic: '7',
    story: '3',
    readDir: () => ['story.7.3.qa.1.x.md'],
  });
  assert.equal(r.bug.exists, false);
  assert.equal(r.bug.count, 0);
  assert.equal(r.bug.latestNum, null);
  assert.deepEqual(r.bug.files, []);
});

test('verifyArtifacts: empty listing resolves all-false', () => {
  const r = verifyArtifacts({ storyDirAbs: '/x', epic: '7', story: '3', readDir: () => [] });
  for (const t of ['review', 'qa', 'gate', 'dod', 'bug'] as const) {
    assert.equal(r[t].exists, false);
    assert.equal(r[t].count, 0);
    assert.equal(r[t].latestNum, null);
    assert.deepEqual(r[t].files, []);
  }
});

test('artifactRegex: gate is pinned to .yml', () => {
  assert.ok(artifactRegex('7', '3', 'gate').test('story.7.3.gate.1.x.yml'));
  assert.ok(!artifactRegex('7', '3', 'gate').test('story.7.3.gate.1.x.md'));
});
