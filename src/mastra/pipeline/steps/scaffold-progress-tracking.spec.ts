import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasSection,
  scaffoldDevAgentRecord,
  scaffoldProgressTracking,
} from './scaffold-progress-tracking.ts';
import { computeAcDimension } from './finalise-ac.ts';
import { checkAcTraceability } from '../../agents/shared/finalise-output.ts';

const LABEL = 'Progress Tracking';

// task.93 — the verbatim gap string both presence checks emit when `## Dev Agent Record` is absent.
const DEV_RECORD_ABSENT = /Dev Agent Record section absent/;

// A story doc that would PASS `computeAcDimension(_, 'story')` in every respect EXCEPT the absent
// `## Dev Agent Record` — so seeding the heading is the ONLY variable that toggles the ac dimension.
const STORY_NO_DEV_RECORD = `# Story 42

## Acceptance Criteria

1. The gadget initialises
2. The gadget shuts down cleanly

## Tasks

- [x] Build the gadget (AC: 1)
- [x] Add shutdown hook (AC: 2)
`;

// ── hasSection ──────────────────────────────────────────────────────────────
test('hasSection: detects a plain `## Progress Tracking` heading', () => {
  assert.equal(hasSection('# T\n\n## Progress Tracking\n\n- [x] done\n', LABEL), true);
});

test('hasSection: detects a numbered `## 6. Progress Tracking` heading (create-task template)', () => {
  assert.equal(hasSection('# T\n\n## 6. Progress Tracking\n', LABEL), true);
});

test('hasSection: a level-3 `### Progress Tracking` is NOT the section', () => {
  assert.equal(hasSection('# T\n\n### Progress Tracking\n', LABEL), false);
});

test('hasSection: absent → false', () => {
  assert.equal(hasSection('# T\n\n## Success Criteria\n\n- [x] ok\n', LABEL), false);
});

// ── scaffoldProgressTracking — no-op when present ─────────────────────────────
test('present section → no-op (scaffolded=false, doc unchanged)', () => {
  const doc = '# Task 81\n\n## Progress Tracking\n\n- [x] Phase 1\n';
  const r = scaffoldProgressTracking({ doc, sectionLabel: LABEL, filesModified: ['a.ts'] });
  assert.equal(r.scaffolded, false);
  assert.equal(r.doc, doc);
});

test('present numbered section → no-op', () => {
  const doc = '# Task 81\n\n## 6. Progress Tracking\n\n- [x] Phase 1\n';
  const r = scaffoldProgressTracking({ doc, sectionLabel: LABEL });
  assert.equal(r.scaffolded, false);
  assert.equal(r.doc, doc);
});

// ── scaffoldProgressTracking — appends when absent ────────────────────────────
test('absent section → appends `## Progress Tracking` (scaffolded=true)', () => {
  const doc = '# Task 81\n\n## Success Criteria\n\n- [x] done\n';
  const r = scaffoldProgressTracking({
    doc,
    sectionLabel: LABEL,
    filesModified: ['src/a.ts', 'src/b.ts'],
    devAgentRecord: { completionNotes: 'Implemented the thing.', fileList: ['src/b.ts'] },
  });
  assert.equal(r.scaffolded, true);
  assert.ok(hasSection(r.doc, LABEL));
  assert.ok(r.doc.includes('Implemented the thing.'));
  // Files unioned + de-duplicated (b.ts appears in both inputs, once in output).
  assert.equal((r.doc.match(/src\/b\.ts/g) ?? []).length, 1);
  assert.ok(r.doc.includes('src/a.ts'));
  // The scaffolded progress box is CHECKED so it never reintroduces an `ac` unchecked gap.
  assert.ok(r.doc.includes('- [x] Implementation completed'));
  assert.ok(!/- \[ \]/.test(r.doc));
});

test('absent section, no files/record → still appends a valid section with a checked box', () => {
  const doc = '# Task 81\n\n## Success Criteria\n\n- [x] done\n';
  const r = scaffoldProgressTracking({ doc, sectionLabel: LABEL });
  assert.equal(r.scaffolded, true);
  assert.ok(hasSection(r.doc, LABEL));
  assert.ok(r.doc.includes('- [x] Implementation completed'));
  assert.ok(!r.doc.includes('### Files Modified'));
});

test('empty doc → appends without a leading blank line', () => {
  const r = scaffoldProgressTracking({ doc: '', sectionLabel: LABEL });
  assert.equal(r.scaffolded, true);
  assert.ok(r.doc.startsWith('## Progress Tracking'));
});

// ── Integration: scaffolding satisfies the finalise `ac` Progress-Tracking requirement ───────────────
test('scaffolded doc no longer reports the finalise `ac` absent-Progress-Tracking gap', () => {
  const doc = `# Task 81

## Success Criteria

- [x] Criterion met
`;
  // Before scaffolding: finalise ac flags the absent Progress Tracking section.
  const before = computeAcDimension(doc, 'task');
  assert.ok(before.gaps.some((g) => /Progress Tracking section absent/.test(g)));

  // After scaffolding: the gap is gone and (with all boxes checked) the dimension PASSes.
  const { doc: scaffolded } = scaffoldProgressTracking({
    doc,
    sectionLabel: LABEL,
    filesModified: ['src/x.ts'],
    devAgentRecord: { completionNotes: 'Done.' },
  });
  const after = computeAcDimension(scaffolded, 'task');
  assert.ok(!after.gaps.some((g) => /Progress Tracking section absent/.test(g)));
  assert.equal(after.overall, 'PASS', `expected PASS, got gaps: ${after.gaps.join(' | ')}`);
});

// ── task.93: scaffoldDevAgentRecord — seed an EMPTY `## Dev Agent Record` heading (STORY path) ─────────

test('scaffoldDevAgentRecord: absent → inserts a bare `## Dev Agent Record` heading (scaffolded=true)', () => {
  const doc = '# Story 42\n\n## Acceptance Criteria\n\n1. It works\n';
  const r = scaffoldDevAgentRecord(doc);
  assert.equal(r.scaffolded, true);
  assert.ok(hasSection(r.doc, 'Dev Agent Record'));
  // Seed is EMPTY — heading only, no synthesized body (contrast scaffoldProgressTracking's checked box).
  assert.ok(!r.doc.includes('- [x]'));
  assert.ok(!r.doc.includes('Implementation completed'));
});

test('scaffoldDevAgentRecord: present → no-op (scaffolded=false, doc byte-for-byte unchanged)', () => {
  const doc = '# Story 42\n\n## Dev Agent Record\n\n### Implementation Summary\n\nBuilt it.\n';
  const r = scaffoldDevAgentRecord(doc);
  assert.equal(r.scaffolded, false);
  assert.equal(r.doc, doc); // MUST NOT clobber agent-authored content.
});

test('scaffoldDevAgentRecord: present numbered `## 6. Dev Agent Record` → no-op', () => {
  const doc = '# Story 42\n\n## 6. Dev Agent Record\n\nBuilt it.\n';
  const r = scaffoldDevAgentRecord(doc);
  assert.equal(r.scaffolded, false);
  assert.equal(r.doc, doc);
});

test('scaffoldDevAgentRecord: idempotent — a second seed on an already-seeded doc is a no-op (no double-insert)', () => {
  const once = scaffoldDevAgentRecord(STORY_NO_DEV_RECORD);
  assert.equal(once.scaffolded, true);
  const twice = scaffoldDevAgentRecord(once.doc);
  assert.equal(twice.scaffolded, false);
  assert.equal(twice.doc, once.doc);
  // Exactly one `## Dev Agent Record` heading exists after two passes.
  assert.equal((once.doc.match(/^## Dev Agent Record$/gm) ?? []).length, 1);
});

test('scaffoldDevAgentRecord: empty doc → emits the heading with no leading blank line', () => {
  const r = scaffoldDevAgentRecord('');
  assert.equal(r.scaffolded, true);
  assert.ok(r.doc.startsWith('## Dev Agent Record'));
});

// ── task.93 Integration: the seed clears the finalise `ac` absent-Dev-Agent-Record gap on BOTH readers ──
// review Q2: BOTH presence regexes must recognise the seeded heading — the strict one in
// `computeAcDimension` (finalise-ac.ts) AND the looser legacy one in `checkAcTraceability`
// (finalise-output.ts). Assert via the real functions (not re-declared regexes) so this test fails if
// either reader diverges from `## Dev Agent Record`.
test('task.93: seeded `## Dev Agent Record` clears the absent-section gap in computeAcDimension (strict)', () => {
  const before = computeAcDimension(STORY_NO_DEV_RECORD, 'story');
  assert.ok(
    before.gaps.some((g) => DEV_RECORD_ABSENT.test(g)),
    'fixture should FAIL on the absent Dev Agent Record before seeding',
  );

  const { doc: seeded, scaffolded } = scaffoldDevAgentRecord(STORY_NO_DEV_RECORD);
  assert.equal(scaffolded, true);

  const after = computeAcDimension(seeded, 'story');
  assert.ok(!after.gaps.some((g) => DEV_RECORD_ABSENT.test(g)));
  // With every other story-ac check already satisfied, the seed makes the dimension PASS.
  assert.equal(after.overall, 'PASS', `expected PASS, got gaps: ${after.gaps.join(' | ')}`);
});

test('task.93: seeded `## Dev Agent Record` clears the absent-section gap in checkAcTraceability (legacy)', () => {
  const before = checkAcTraceability(STORY_NO_DEV_RECORD);
  assert.ok(
    before.gaps.some((g) => DEV_RECORD_ABSENT.test(g)),
    'legacy reader should FAIL on the absent Dev Agent Record before seeding',
  );

  const { doc: seeded } = scaffoldDevAgentRecord(STORY_NO_DEV_RECORD);
  const after = checkAcTraceability(seeded);
  assert.ok(!after.gaps.some((g) => DEV_RECORD_ABSENT.test(g)));
});
