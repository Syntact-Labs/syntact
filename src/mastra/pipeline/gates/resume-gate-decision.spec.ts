import { test } from 'node:test';
import assert from 'node:assert/strict';
// `.ts` extensions REQUIRED: this spec is loaded under `node --experimental-strip-types`, whose
// native ESM resolver does not add extensions (same constraint as develop-loop-check.spec.ts).
import {
  verifyStages,
  earlierStageBlockers,
  resumedQaCycle,
  statusAtLeast,
  isFreshRun,
  resolveResumeChoice,
  classifyResumeSuspend,
  isApprovalSuspend,
} from './resume-gate-decision.ts';
import type { ArtifactReport, ArtifactSignal } from '../../tools/develop-story/artifacts.ts';

/** Build an ArtifactSignal fixture: present with a given latestNum, or absent. */
const sig = (latestNum: number | null): ArtifactSignal =>
  latestNum === null
    ? { exists: false, count: 0, latestNum: null, files: [] }
    : { exists: true, count: 1, latestNum, files: [`f.${latestNum}`] };

/** Build an ArtifactReport from per-type latestNum (null ⇒ absent). */
const report = (
  r: number | null,
  q: number | null,
  g: number | null,
  d: number | null,
): ArtifactReport => ({
  review: sig(r),
  qa: sig(q),
  gate: sig(g),
  dod: sig(d),
  bug: sig(null), // Task 3: bug arm additive; absent by default — does not affect these review/qa/gate/dod fixtures
});

// ── statusAtLeast (lifecycle ordering) ──────────────────────────────────────────────────────

test('statusAtLeast respects the canonical lifecycle ordering', () => {
  assert.equal(statusAtLeast('ready-for-development', 'ready-for-development'), true);
  assert.equal(statusAtLeast('ready-for-review', 'ready-for-development'), true);
  assert.equal(statusAtLeast('accepted', 'ready-for-review'), true);
  assert.equal(statusAtLeast('in-progress', 'ready-for-review'), false);
  assert.equal(statusAtLeast('draft', 'ready-for-development'), false);
  assert.equal(statusAtLeast(null, 'draft'), false); // unknown/null never satisfies a proof
});

// ── verifyStages: present proof → verified (skip) ───────────────────────────────────────────

test('verifyStages marks a stage verified only when its proof artifact is present', () => {
  // Fully-finalised run: branch + review + accepted + PR + qa/gate + dod + pushed.
  const verdicts = verifyStages({
    canonicalStatus: 'accepted',
    artifacts: report(1, 2, 2, 1),
    branchExists: true,
    prOpenOrMerged: true,
    committedAndPushed: true,
  });
  for (const v of verdicts) assert.equal(v.verified, true, `stage ${v.stage} should be verified`);
});

test('verifyStages: stage 2 needs BOTH a review report AND status ≥ ready-for-development', () => {
  // status promoted but no review report on disk → stage 2 NOT verified (re-run review).
  const noReview = verifyStages({
    canonicalStatus: 'ready-for-development',
    artifacts: report(null, null, null, null),
    branchExists: true,
    prOpenOrMerged: false,
    committedAndPushed: false,
  });
  assert.equal(noReview.find((v) => v.stage === 2)?.verified, false);

  // review report present + status promoted → stage 2 verified.
  const withReview = verifyStages({
    canonicalStatus: 'ready-for-development',
    artifacts: report(1, null, null, null),
    branchExists: true,
    prOpenOrMerged: false,
    committedAndPushed: false,
  });
  assert.equal(withReview.find((v) => v.stage === 2)?.verified, true);
});

test('verifyStages: a missing qa OR gate artifact leaves the qa stage unverified', () => {
  const qaOnly = verifyStages({
    canonicalStatus: 'ready-for-review',
    artifacts: report(1, 1, null, null), // qa present, gate absent
    branchExists: true,
    prOpenOrMerged: true,
    committedAndPushed: false,
  });
  assert.equal(qaOnly.find((v) => v.stage === 5)?.verified, false);
});

// ── earlierStageBlockers (R3-16) ────────────────────────────────────────────────────────────

test('earlierStageBlockers: a failed proof for a stage EARLIER than recommendedStage is a blocker', () => {
  // recommendedStage = 5 (resume at qa), but stage 2 (review) proof failed → blocking HALT.
  const verdicts = verifyStages({
    canonicalStatus: 'ready-for-review',
    artifacts: report(null, 1, 1, null), // review report deleted (stage 2 fails)
    branchExists: true,
    prOpenOrMerged: true,
    committedAndPushed: false,
  });
  const blockers = earlierStageBlockers(verdicts, 5);
  assert.deepEqual(blockers, [2]);
});

test('earlierStageBlockers: a missing proof AT/AFTER recommendedStage is NOT a blocker (it re-runs)', () => {
  // recommendedStage = 3 (resume at develop); stage 3 unverified is the resume point, not a blocker.
  const verdicts = verifyStages({
    canonicalStatus: 'ready-for-development',
    artifacts: report(1, null, null, null),
    branchExists: true,
    prOpenOrMerged: false,
    committedAndPushed: false,
  });
  assert.deepEqual(earlierStageBlockers(verdicts, 3), []);
});

// ── resumedQaCycle (CR6 reconstruction) ─────────────────────────────────────────────────────

test('resumedQaCycle returns the highest {num} across .qa / .gate, never a stored counter', () => {
  assert.equal(resumedQaCycle(report(1, 3, 2, null)), 3); // qa.3 > gate.2
  assert.equal(resumedQaCycle(report(1, 2, 4, null)), 4); // gate.4 > qa.2
  assert.equal(resumedQaCycle(report(null, null, null, null)), 0); // no QA artifacts yet
});

// ── isFreshRun (Task 2 short-circuit) ───────────────────────────────────────────────────────

test('isFreshRun: a brand-new run (no work artifacts, status ≤ ready-for-development) is fresh', () => {
  assert.equal(
    isFreshRun({
      canonicalStatus: 'ready-for-development',
      artifacts: report(1, null, null, null), // a pre-existing review report does NOT imply work
      prOpenOrMerged: false,
    }),
    true,
  );
});

// ── resolveResumeChoice (Task 4 preserved-halt offer) ──────────────────────────────────────

test('resolveResumeChoice: a halt snapshot defaults to from-halt; an operator choice is honoured', () => {
  assert.equal(resolveResumeChoice('halt', undefined), 'from-halt'); // preserved-halt → default offer
  assert.equal(resolveResumeChoice('halt', 'fresh'), 'fresh'); // operator chose start-fresh
  assert.equal(resolveResumeChoice('halt', 'from-halt'), 'from-halt');
});

test('resolveResumeChoice: a non-halt terminalReason makes no offer (passes choice through)', () => {
  assert.equal(resolveResumeChoice(undefined, undefined), undefined);
  assert.equal(resolveResumeChoice('completed', undefined), undefined);
  assert.equal(resolveResumeChoice('abort', 'from-halt'), 'from-halt');
});

test('isFreshRun: a run with develop/QA progress or an open PR is NOT fresh (agent must run)', () => {
  // status advanced to ready-for-review → develop landed → resume.
  assert.equal(
    isFreshRun({
      canonicalStatus: 'ready-for-review',
      artifacts: report(1, null, null, null),
      prOpenOrMerged: false,
    }),
    false,
  );
  // qa/gate artifacts exist → resume.
  assert.equal(
    isFreshRun({
      canonicalStatus: 'ready-for-development',
      artifacts: report(1, 1, 1, null),
      prOpenOrMerged: false,
    }),
    false,
  );
  // PR open → resume.
  assert.equal(
    isFreshRun({
      canonicalStatus: 'ready-for-development',
      artifacts: report(1, null, null, null),
      prOpenOrMerged: true,
    }),
    false,
  );
});

// ── classifyResumeSuspend (Story 13.6 Task 1 — resume-suspend discriminator) ─────────────────

test('classifyResumeSuspend: an approval suspend re-presents; durability and absent continue', () => {
  assert.equal(classifyResumeSuspend('approval'), 're-present'); // AC2 — re-present the pending approval
  assert.equal(classifyResumeSuspend('durability'), 'continue'); // Epic-11 durability suspend — silent
  assert.equal(classifyResumeSuspend(undefined), 'continue'); // no approval pause in flight (FR19 baseline)
});

test('classifyResumeSuspend: any unknown marker continues (never a spurious re-present)', () => {
  // Defensive: only the exact 'approval' marker re-presents — a future/garbage value must not pause.
  assert.equal(classifyResumeSuspend('something-else'), 'continue');
  assert.equal(classifyResumeSuspend(''), 'continue');
});

// ── isApprovalSuspend (Story 13.6 Task 1 — the precise re-present condition) ──────────────────

test('isApprovalSuspend: true only when suspendedFor is approval AND a pendingApproval is present', () => {
  // both present → re-present condition holds.
  assert.equal(
    isApprovalSuspend({
      suspendedFor: 'approval',
      pendingApproval: { gate: 'pre-finalise', payload: {}, requestedAt: 't' },
    }),
    true,
  );
  // approval marker but NO pendingApproval → not a re-presentable request.
  assert.equal(isApprovalSuspend({ suspendedFor: 'approval' }), false);
  assert.equal(isApprovalSuspend({ suspendedFor: 'approval', pendingApproval: undefined }), false);
  // a durability suspend never re-presents, even with a (stale) pendingApproval present.
  assert.equal(
    isApprovalSuspend({ suspendedFor: 'durability', pendingApproval: { gate: 'x' } }),
    false,
  );
  // nothing set → autonomous baseline, never re-presents.
  assert.equal(isApprovalSuspend({}), false);
});
