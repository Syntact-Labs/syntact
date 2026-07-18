import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeReviewSkip } from './review-skip-check.ts';

// Injectable readers — no real filesystem (mirrors story-status.spec.ts / artifacts.spec.ts).
const noReport = () => [] as string[];
const withReport = () => ['story.10.2.review.1.review-skip-branch.md'];

const BASE = {
  storyFileAbs: '/clone/story/story.10.2.review-skip-branch.md',
  storyDirAbs: '/clone/story',
  epicId: '10',
  storyId: '2',
};

// Scenario A — Draft + no report → false (run review).
test('computeReviewSkip: Scenario A — Draft, no report → false', () => {
  const result = computeReviewSkip({
    ...BASE,
    readFile: () => '---\nstatus: Draft\n---\n## Status\nDraft\n',
    readDir: noReport,
  });
  assert.equal(result, false);
});

// Scenario B — Title-Case "Ready for Development" + report → true (skip). Exercises canonicalization.
test('computeReviewSkip: Scenario B — Title-Case "Ready for Development" + report → true', () => {
  const result = computeReviewSkip({
    ...BASE,
    readFile: () => '---\nstatus: "Ready for Development"\n---\n## Status\nReady for Development\n',
    readDir: withReport,
  });
  assert.equal(result, true);
});

// Scenario C — Title-Case "In Progress" + report → true (skip). Exercises canonicalization.
test('computeReviewSkip: Scenario C — Title-Case "In Progress" + report → true', () => {
  const result = computeReviewSkip({
    ...BASE,
    readFile: () => '---\nstatus: In Progress\n---\n## Status\nIn Progress\n',
    readDir: withReport,
  });
  assert.equal(result, true);
});

// Scenario D — promoted status but NO report → false (promoted without a completed review).
test('computeReviewSkip: Scenario D — Ready for Development, NO report → false', () => {
  const result = computeReviewSkip({
    ...BASE,
    readFile: () => '---\nstatus: "Ready for Development"\n---\n',
    readDir: noReport,
  });
  assert.equal(result, false);
});

// Scenario E — Planned + no report → false (Planned treated like Draft per FR5).
test('computeReviewSkip: Scenario E — Planned, no report → false', () => {
  const result = computeReviewSkip({
    ...BASE,
    readFile: () => '---\nstatus: Planned\n---\n',
    readDir: noReport,
  });
  assert.equal(result, false);
});
