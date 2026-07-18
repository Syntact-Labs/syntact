import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeAcDimension } from './finalise-ac.ts';

// ── Story fixtures ─────────────────────────────────────────────────────────
const STORY_PASS = `# Story 1.2

## Acceptance Criteria

1. The user can log in.
2. The session persists.

## Tasks

- [x] Task 1 (AC: 1) build login
- [x] Task 2 (AC: 2) persist session

## Dev Agent Record

Implemented both ACs.
`;

const STORY_UNCHECKED = STORY_PASS.replace('- [x] Task 2', '- [ ] Task 2');

const STORY_NO_DEV_RECORD = `# Story 1.2

## Acceptance Criteria

1. The user can log in.

## Tasks

- [x] Task 1 (AC: 1) build login
`;

const STORY_AC_UNMAPPED = `# Story 1.2

## Acceptance Criteria

1. The user can log in.
2. The session persists.

## Tasks

- [x] Task 1 (AC: 1) build login

## Dev Agent Record

Done.
`;

// ── Task fixtures ──────────────────────────────────────────────────────────
const TASK_PASS = `# Task 57

## Success Criteria

- [x] Repair util added
- [x] Tests pass

## Progress Tracking

- [x] Phase 1 — Central tool-call repair
- [x] Phase 2 — Deterministic finalise AC
`;

const TASK_UNCHECKED = TASK_PASS.replace('- [x] Phase 2', '- [ ] Phase 2');

const TASK_NO_SUCCESS_SECTION = `# Task 57

## Progress Tracking

- [x] Phase 1
`;

const TASK_NO_PROGRESS = `# Task 57

## Success Criteria

- [x] Repair util added
`;

test('story: all checkboxes checked, ACs mapped, Dev Agent Record present → PASS', () => {
  const r = computeAcDimension(STORY_PASS, 'story');
  assert.equal(r.overall, 'PASS');
  assert.deepEqual(r.gaps, []);
});

test('story: an unchecked task checkbox → FAIL with a checkbox gap', () => {
  const r = computeAcDimension(STORY_UNCHECKED, 'story');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /unchecked checkbox/.test(g)));
});

test('story: missing Dev Agent Record → FAIL', () => {
  const r = computeAcDimension(STORY_NO_DEV_RECORD, 'story');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /Dev Agent Record/.test(g)));
});

test('story: an AC with no task reference → FAIL with an AC-mapping gap', () => {
  const r = computeAcDimension(STORY_AC_UNMAPPED, 'story');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /AC 2 has no corresponding task reference/.test(g)));
});

test('task: all checkboxes checked, Success Criteria + Progress Tracking present → PASS', () => {
  const r = computeAcDimension(TASK_PASS, 'task');
  assert.equal(r.overall, 'PASS');
  assert.deepEqual(r.gaps, []);
});

test('task: does NOT require a Dev Agent Record (story-only) or AC→task refs', () => {
  // TASK_PASS has neither a Dev Agent Record nor (AC: N) refs, yet passes — proving the task variant
  // does not import story-only checks (the regression that would false-FAIL every dogfood task run).
  const r = computeAcDimension(TASK_PASS, 'task');
  assert.equal(r.overall, 'PASS');
});

test('task: an unchecked phase checkbox → FAIL', () => {
  const r = computeAcDimension(TASK_UNCHECKED, 'task');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /unchecked checkbox/.test(g)));
});

test('task: missing Success Criteria section → FAIL', () => {
  const r = computeAcDimension(TASK_NO_SUCCESS_SECTION, 'task');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /Success Criteria section not found/.test(g)));
});

test('task: missing Progress Tracking section → FAIL', () => {
  const r = computeAcDimension(TASK_NO_PROGRESS, 'task');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /Progress Tracking section absent/.test(g)));
});

// ── task.61 F2 — the create-task template emits NUMBERED section headings (`## 9. Success Criteria`).
// The un-numbered `##[ \t]+Success Criteria` anchor never matched them, so `ac` FAILed
// "Success Criteria section not found" on every real task doc even when it was correctly completed. ─────
const TASK_NUMBERED_HEADINGS = `# Task 61

## 1. Overview

Do the thing.

## 9. Success Criteria

- [x] All tests pass
- [x] No regressions

## Progress Tracking

- [x] Phase 1 — implement
- [x] Phase 2 — test
`;

test('task: numbered `## 9. Success Criteria` heading (create-task template) resolves → PASS (F2)', () => {
  const r = computeAcDimension(TASK_NUMBERED_HEADINGS, 'task');
  assert.equal(r.overall, 'PASS');
  assert.deepEqual(r.gaps, []);
});

test('task: numbered Success Criteria heading is NOT reported as "section not found" (F2)', () => {
  const r = computeAcDimension(TASK_NUMBERED_HEADINGS, 'task');
  assert.ok(!r.gaps.some((g) => /Success Criteria section not found/.test(g)));
});

test('task: a numbered `## 6. Progress Tracking` heading is still recognised (defensive F2)', () => {
  const numberedProgress = TASK_NUMBERED_HEADINGS.replace(
    '## Progress Tracking',
    '## 12. Progress Tracking',
  );
  const r = computeAcDimension(numberedProgress, 'task');
  assert.ok(!r.gaps.some((g) => /Progress Tracking section absent/.test(g)));
});

test('task: a `- [ ]` inside a fenced code block is NOT counted as unchecked (no false FAIL)', () => {
  const doc = `# Task 9

## Success Criteria

- [x] Real criterion

\`\`\`md
Example template:
- [ ] placeholder inside a code fence (must be ignored)
\`\`\`

## Progress Tracking

- [x] Phase 1
`;
  const r = computeAcDimension(doc, 'task');
  assert.equal(r.overall, 'PASS', `expected PASS, got gaps: ${r.gaps.join(' | ')}`);
});

test('checkbox counting accepts `*` and `+` list markers, not only `-`', () => {
  // The unchecked marker lives in Progress Tracking (a gating section), NOT Success Criteria — since
  // task.81 the read-only Success Criteria section is stripped before counting, so a box there never
  // gates. This test's intent is MARKER recognition (`*`/`+`), preserved by placing it where it gates.
  const doc = `# Task 9

## Success Criteria

- [x] Real criterion

## Progress Tracking

* [ ] star-marker unchecked
`;
  const r = computeAcDimension(doc, 'task');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /unchecked checkbox/.test(g)));
});

// ── task.81 (Phase 1) — Success-Criteria checkboxes are the read-only AC-equivalent and MUST NOT gate.
// The develop agent's FR6 write surface only authorizes ticking Progress Tracking (instruction-templates),
// so a `- [ ]` in Success Criteria is structurally orphaned: nothing may tick it, yet the old unchecked
// count FAILed `ac` forever on a satisfied-but-unticked criterion (the task.80/task.81 root cause). ─────
const TASK_UNCHECKED_SC = `# Task 81

## Success Criteria

- [ ] A criterion the agent cannot tick (read-only surface)
- [x] Another criterion

## Progress Tracking

- [x] Phase 1 — implement
- [x] Phase 2 — test
`;

test('task: an unchecked Success-Criteria checkbox does NOT gate → PASS (task.81 Phase 1)', () => {
  const r = computeAcDimension(TASK_UNCHECKED_SC, 'task');
  assert.equal(r.overall, 'PASS', `expected PASS, got gaps: ${r.gaps.join(' | ')}`);
  assert.deepEqual(r.gaps, []);
});

test('task: an unchecked Progress-Tracking checkbox STILL gates → FAIL (task.81 Phase 1)', () => {
  const doc = TASK_UNCHECKED_SC.replace('- [x] Phase 2 — test', '- [ ] Phase 2 — test');
  const r = computeAcDimension(doc, 'task');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /unchecked checkbox/.test(g)));
});

test('task: an unchecked checkbox OUTSIDE Success Criteria (Implementation Plan) STILL gates → FAIL', () => {
  const doc = `# Task 81

## Success Criteria

- [ ] read-only criterion

## Implementation Plan

- [ ] Phase 1 — not done yet

## Progress Tracking

- [x] Phase 1
`;
  const r = computeAcDimension(doc, 'task');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /unchecked checkbox/.test(g)));
});

test('task: numbered `## 9. Success Criteria` with an unchecked box still does NOT gate (task.81 + F2)', () => {
  const doc = TASK_UNCHECKED_SC.replace('## Success Criteria', '## 9. Success Criteria');
  const r = computeAcDimension(doc, 'task');
  assert.equal(r.overall, 'PASS', `expected PASS, got gaps: ${r.gaps.join(' | ')}`);
});

test('story parity: an unchecked Acceptance-Criteria checkbox does NOT gate (task.81 Phase 1)', () => {
  const doc = `# Story 1.3

## Acceptance Criteria

- [ ] AC expressed as a checkbox (read-only)
1. The user can log in.

## Tasks

- [x] Task 1 (AC: 1) build login

## Dev Agent Record

Done.
`;
  const r = computeAcDimension(doc, 'story');
  assert.ok(
    !r.gaps.some((g) => /unchecked checkbox/.test(g)),
    `unexpected checkbox gap: ${r.gaps.join(' | ')}`,
  );
  assert.equal(r.overall, 'PASS', `expected PASS, got gaps: ${r.gaps.join(' | ')}`);
});

test('a level-3 `### Acceptance Criteria` heading is NOT treated as the section (story mode)', () => {
  const doc = `# Story 1.1

### Acceptance Criteria

1. nested-looking heading, not a real section

## Tasks

- [x] Task 1 (AC: 1) done

## Dev Agent Record

x
`;
  const r = computeAcDimension(doc, 'story');
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /Acceptance Criteria section not found/.test(g)));
});

test('undefined kind defaults to the story checks (Acceptance Criteria heading)', () => {
  const r = computeAcDimension(TASK_PASS, undefined);
  // TASK_PASS has no "## Acceptance Criteria" → story-mode flags the missing section.
  assert.equal(r.overall, 'FAIL');
  assert.ok(r.gaps.some((g) => /Acceptance Criteria section not found/.test(g)));
});
