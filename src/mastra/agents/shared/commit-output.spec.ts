import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commitOutputSchema, validateConventionalCommit } from './commit-output.ts';

// ---------------------------------------------------------------------------
// commitOutputSchema — parse accept
// ---------------------------------------------------------------------------

test('commitOutputSchema: parses valid object with feat type and null body', () => {
  const r = commitOutputSchema.safeParse({
    commitMessage: 'feat(develop-story): add commitAgent for Conventional-Commit messages',
    type: 'feat',
    scope: 'develop-story',
    description: 'add commitAgent for Conventional-Commit messages',
    body: null,
  });
  assert.equal(r.success, true);
});

test('commitOutputSchema: parses valid object with non-null body', () => {
  const r = commitOutputSchema.safeParse({
    commitMessage:
      'docs(story.9.6): add commitAgent story and plan\n\nAdds story.9.6.commit-agent.md and story.9.6.plan.commit-agent.md.',
    type: 'docs',
    scope: 'story.9.6',
    description: 'add commitAgent story and plan',
    body: 'Adds story.9.6.commit-agent.md and story.9.6.plan.commit-agent.md.',
  });
  assert.equal(r.success, true);
});

test('commitOutputSchema: accepts all allowed type enum values', () => {
  const types = [
    'feat',
    'fix',
    'docs',
    'style',
    'refactor',
    'perf',
    'test',
    'chore',
    'ci',
    'build',
  ] as const;
  for (const type of types) {
    const r = commitOutputSchema.safeParse({
      commitMessage: `${type}(scope): short description`,
      type,
      scope: 'scope',
      description: 'short description',
      body: null,
    });
    assert.equal(r.success, true, `type '${type}' should be valid`);
  }
});

test('commitOutputSchema: accepts description of exactly 72 characters', () => {
  const desc = 'a'.repeat(72);
  const r = commitOutputSchema.safeParse({
    commitMessage: `feat(scope): ${desc}`,
    type: 'feat',
    scope: 'scope',
    description: desc,
    body: null,
  });
  assert.equal(r.success, true);
});

// ---------------------------------------------------------------------------
// commitOutputSchema — parse reject
// ---------------------------------------------------------------------------

test('commitOutputSchema: rejects invalid type string', () => {
  const r = commitOutputSchema.safeParse({
    commitMessage: 'build-system(scope): description',
    type: 'build-system',
    scope: 'scope',
    description: 'description',
    body: null,
  });
  assert.equal(r.success, false);
});

test('commitOutputSchema: rejects description longer than 72 characters', () => {
  const r = commitOutputSchema.safeParse({
    commitMessage: 'feat(scope): ' + 'x'.repeat(73),
    type: 'feat',
    scope: 'scope',
    description: 'x'.repeat(73),
    body: null,
  });
  assert.equal(r.success, false);
});

// ---------------------------------------------------------------------------
// validateConventionalCommit — accept
// ---------------------------------------------------------------------------

test('validateConventionalCommit: accepts well-formed feat subject', () => {
  assert.equal(validateConventionalCommit('feat(develop-story): add commitAgent (#92)'), true);
});

test('validateConventionalCommit: accepts subject with multi-word scope', () => {
  assert.equal(
    validateConventionalCommit('refactor(qa-story-agent): extract shared output helpers'),
    true,
  );
});

test('validateConventionalCommit: accepts message with body (uses only first line)', () => {
  const msg = 'docs(story.9.6): add commit agent story doc\n\nAdds the full story file and plan.';
  assert.equal(validateConventionalCommit(msg), true);
});

// ---------------------------------------------------------------------------
// validateConventionalCommit — reject
// ---------------------------------------------------------------------------

test('validateConventionalCommit: rejects raw description with no type prefix', () => {
  assert.equal(
    validateConventionalCommit('add commitAgent for Conventional-Commit messages'),
    false,
  );
});

test('validateConventionalCommit: rejects missing scope parentheses', () => {
  assert.equal(validateConventionalCommit('feat: description without scope'), false);
});

test('validateConventionalCommit: rejects description longer than 72 characters', () => {
  const longDesc = 'x'.repeat(73);
  assert.equal(validateConventionalCommit(`feat(scope): ${longDesc}`), false);
});

test('validateConventionalCommit: rejects missing colon-space separator', () => {
  assert.equal(validateConventionalCommit('feat(scope)description without separator'), false);
});
