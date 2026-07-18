import assert from 'node:assert/strict';
import { test } from 'node:test';
import { developTaskInputSchema } from './input-schema.ts';

test('developTaskInputSchema parses a taskRef payload and defaults baseBranch to develop', () => {
  const parsed = developTaskInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    taskRef: '8',
    credentialsRef: 'cred:abc',
  });
  assert.equal(parsed.taskRef, '8');
  assert.equal(parsed.baseBranch, 'develop');
  assert.deepEqual(parsed.approvalGates, []);
});

test('developTaskInputSchema defaults codeReviewBlocking to true (task.50)', () => {
  const parsed = developTaskInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    taskRef: '8',
    credentialsRef: 'cred:abc',
  });
  assert.equal(parsed.codeReviewBlocking, true);
});

test('developTaskInputSchema round-trips an explicit codeReviewBlocking:false (task.50)', () => {
  const parsed = developTaskInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    taskRef: '8',
    credentialsRef: 'cred:abc',
    codeReviewBlocking: false,
  });
  assert.equal(parsed.codeReviewBlocking, false);
});

test('developTaskInputSchema has a taskRef field and no storyRef field', () => {
  const shape = developTaskInputSchema.shape;
  assert.ok('taskRef' in shape);
  assert.equal('storyRef' in shape, false);
});

test('developTaskInputSchema rejects a payload missing taskRef', () => {
  const result = developTaskInputSchema.safeParse({
    repoUrl: 'https://github.com/org/name.git',
    credentialsRef: 'cred:abc',
  });
  assert.equal(result.success, false);
});

test('developTaskInputSchema defaults skillTrust to untrusted (task.77 fail-closed)', () => {
  const parsed = developTaskInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    taskRef: '8',
    credentialsRef: 'cred:abc',
  });
  assert.equal(parsed.skillTrust, 'untrusted');
});

test('developTaskInputSchema round-trips an explicit skillTrust:trusted (task.77)', () => {
  const parsed = developTaskInputSchema.parse({
    repoUrl: 'https://github.com/org/name.git',
    taskRef: '8',
    credentialsRef: 'cred:abc',
    skillTrust: 'trusted',
  });
  assert.equal(parsed.skillTrust, 'trusted');
});

test('developTaskInputSchema rejects an out-of-enum skillTrust value (task.77)', () => {
  const result = developTaskInputSchema.safeParse({
    repoUrl: 'https://github.com/org/name.git',
    taskRef: '8',
    credentialsRef: 'cred:abc',
    skillTrust: 'sorta',
  });
  assert.equal(result.success, false);
});
