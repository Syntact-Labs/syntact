import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWritableRepoPath } from './workspace-path-guard.ts';

test('allows a normal source file', () => {
  assert.equal(isWritableRepoPath('src/foo.ts').ok, true);
  assert.equal(isWritableRepoPath('src/mastra/tools/x.ts').ok, true);
  assert.equal(isWritableRepoPath('README.md').ok, true);
  assert.equal(isWritableRepoPath('package.json').ok, true);
});

test('rejects an empty path', () => {
  assert.equal(isWritableRepoPath('').ok, false);
  assert.equal(isWritableRepoPath('   ').ok, false);
});

test('rejects absolute paths and parent-traversal escapes (FR21/NFR9)', () => {
  assert.equal(isWritableRepoPath('/etc/passwd').ok, false);
  assert.equal(isWritableRepoPath('../outside.ts').ok, false);
  assert.equal(isWritableRepoPath('../../etc/passwd').ok, false);
  assert.equal(isWritableRepoPath('a/../../b.ts').ok, false); // normalizes to ../b.ts
});

test('rejects the story document and its co-located artifacts (FR6)', () => {
  assert.equal(
    isWritableRepoPath(
      'docs/stories/story.10.3.bounded-develop-loop/story.10.3.bounded-develop-loop.md',
    ).ok,
    false,
  );
  assert.equal(isWritableRepoPath('story.9.2.gate.1.develop-agent.yml').ok, false);
  assert.equal(isWritableRepoPath('dir/story.9.2.qa.1.review.md').ok, false);
  assert.equal(isWritableRepoPath('story.9.2.bug.1.broken.md').ok, false);
});

test('rejects the task document and its co-located artifacts (FR6)', () => {
  assert.equal(
    isWritableRepoPath(
      'docs/tasks/task.2.workspace-file-edit-tools/task.2.workspace-file-edit-tools.md',
    ).ok,
    false,
  );
  assert.equal(isWritableRepoPath('task.2.gate.1.x.yml').ok, false);
  assert.equal(isWritableRepoPath('task.2.implementation.1.run.md').ok, false);
  assert.equal(isWritableRepoPath('task.2.review.1.x.md').ok, false);
});

test('rejection carries a reason', () => {
  const r = isWritableRepoPath('../escape.ts');
  assert.equal(r.ok, false);
  assert.match(r.reason ?? '', /escapes the clone root/);
});
