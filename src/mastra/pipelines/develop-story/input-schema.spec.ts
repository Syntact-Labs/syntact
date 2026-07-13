import assert from 'node:assert/strict';
import { test } from 'node:test';
import { developStoryInputSchema } from './input-schema.ts';

test('developStoryInputSchema parses a storyRef payload and defaults baseBranch to develop', () => {
  const parsed = developStoryInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    storyRef: 'story.8.2.example',
    credentialsRef: 'cred:abc',
  });
  assert.equal(parsed.storyRef, 'story.8.2.example');
  assert.equal(parsed.baseBranch, 'develop');
  assert.deepEqual(parsed.approvalGates, []);
});

test('developStoryInputSchema has a storyRef field and no taskRef field', () => {
  const shape = developStoryInputSchema.shape;
  assert.ok('storyRef' in shape);
  assert.equal('taskRef' in shape, false);
});

test('developStoryInputSchema rejects a payload missing storyRef', () => {
  const result = developStoryInputSchema.safeParse({
    repoUrl: 'https://github.com/org/name.git',
    credentialsRef: 'cred:abc',
  });
  assert.equal(result.success, false);
});

test('developStoryInputSchema defaults codeReviewBlocking to true (task.50)', () => {
  const parsed = developStoryInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    storyRef: 'story.8.2.example',
    credentialsRef: 'cred:abc',
  });
  assert.equal(parsed.codeReviewBlocking, true);
});

test('developStoryInputSchema round-trips an explicit codeReviewBlocking:false (task.50)', () => {
  const parsed = developStoryInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    storyRef: 'story.8.2.example',
    credentialsRef: 'cred:abc',
    codeReviewBlocking: false,
  });
  assert.equal(parsed.codeReviewBlocking, false);
});

test('developStoryInputSchema defaults skillTrust to untrusted (task.77 fail-closed)', () => {
  const parsed = developStoryInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    storyRef: 'story.8.2.example',
    credentialsRef: 'cred:abc',
  });
  assert.equal(parsed.skillTrust, 'untrusted');
});

test('developStoryInputSchema round-trips an explicit skillTrust:trusted (task.77)', () => {
  const parsed = developStoryInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    storyRef: 'story.8.2.example',
    credentialsRef: 'cred:abc',
    skillTrust: 'trusted',
  });
  assert.equal(parsed.skillTrust, 'trusted');
});
