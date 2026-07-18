import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateResumeSnapshot,
  validateColdReclone,
  type ResumableSnapshot,
} from './resume-readiness.ts';

// A fully-populated snapshot fixture (durability-critical fields present). Individual tests omit
// fields to drive the blocking variants.
const FULL: ResumableSnapshot = {
  workingDir: '/work/run-123',
  storyBranch: 'feature/story.11.2.suspend-resume-round-trip',
  repoUrl: 'https://github.com/acme/repo.git',
  baseBranch: 'develop',
  repoHost: 'github',
  credentialsRef: 'cred-ref-abc',
};

test('validateResumeSnapshot: ok when workingDir + storyBranch present', () => {
  assert.deepEqual(validateResumeSnapshot(FULL), { ok: true });
  // Cold-only fields are irrelevant to the universal check.
  assert.deepEqual(validateResumeSnapshot({ workingDir: '/w', storyBranch: 'b' }), { ok: true });
});

test('validateResumeSnapshot: blocks on missing workingDir', () => {
  const r = validateResumeSnapshot({ storyBranch: 'b' });
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.blockingIssues[0].includes('workingDir'));
  assert.ok(!r.ok && r.blockingIssues[0].includes('cannot re-materialize'));
});

test('validateResumeSnapshot: blocks on missing branch (no story or work-item branch)', () => {
  const r = validateResumeSnapshot({ workingDir: '/w' });
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.blockingIssues[0].includes('storyBranch'));
});

test('validateResumeSnapshot: names both missing fields', () => {
  const r = validateResumeSnapshot({});
  assert.equal(r.ok, false);
  // E4 (Story 15.4) — the branch field is now named work-item-agnostically.
  assert.ok(!r.ok && r.blockingIssues[0].includes('workingDir/workItemBranch/storyBranch'));
});

// E4 (Story 15.4) — a task snapshot populates `workItemBranch` and never `storyBranch`; resume must
// accept it. A story snapshot (storyBranch present) stays ok — byte-equivalent.
test('validateResumeSnapshot: ok when workItemBranch present without storyBranch (task)', () => {
  assert.deepEqual(
    validateResumeSnapshot({ workingDir: '/w', workItemBranch: 'feature/task.8.x' }),
    { ok: true },
  );
});

test('validateResumeSnapshot: blocks on undefined state', () => {
  const r = validateResumeSnapshot(undefined);
  assert.equal(r.ok, false);
});

test('validateResumeSnapshot: blocking message is secret-free (no field values)', () => {
  const r = validateResumeSnapshot({ storyBranch: 'b' });
  assert.ok(!r.ok && !r.blockingIssues[0].includes('cred-ref'));
});

test('validateColdReclone: ok when all repo coordinates + credentialsRef present', () => {
  assert.deepEqual(validateColdReclone(FULL), { ok: true });
});

test('validateColdReclone: blocks on missing repoUrl', () => {
  const { repoUrl: _omit, ...rest } = FULL;
  const r = validateColdReclone(rest);
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.blockingIssues[0].includes('repoUrl'));
  assert.ok(!r.ok && r.blockingIssues[0].includes('cannot re-clone'));
});

test('validateColdReclone: blocks on missing credentialsRef', () => {
  const { credentialsRef: _omit, ...rest } = FULL;
  const r = validateColdReclone(rest);
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.blockingIssues[0].includes('credentialsRef'));
});

test('validateColdReclone: names every missing cold field', () => {
  const r = validateColdReclone({ workingDir: '/w', storyBranch: 'b' });
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.blockingIssues[0].includes('repoUrl'));
  assert.ok(!r.ok && r.blockingIssues[0].includes('baseBranch'));
  assert.ok(!r.ok && r.blockingIssues[0].includes('repoHost'));
  assert.ok(!r.ok && r.blockingIssues[0].includes('credentialsRef'));
});

test('validateColdReclone: credentialsRef value never leaks into the message', () => {
  const { repoUrl: _omit, ...rest } = FULL;
  const r = validateColdReclone(rest);
  assert.ok(!r.ok && !r.blockingIssues[0].includes('cred-ref-abc'));
});
