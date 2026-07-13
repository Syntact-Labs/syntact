import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStoryEdits,
  replaceSection,
  applyPromotion,
  applyFrontmatterFields,
  StoryEditError,
} from './story-edit.ts';

const DRAFT_FIXTURE = `---
epic: epic.9.functional-agents
status: "Draft"
priority: "High"
---

# Story 9.1

## Status

Draft

## Acceptance Criteria

1. Old criterion text.

## Dev Notes

Original notes.
`;

// --- replaceSection ---

test('replaceSection: replaces section body, preserves following heading', () => {
  const r = replaceSection(DRAFT_FIXTURE, 'Acceptance Criteria', '1. New criterion text.');
  assert.equal(r.ok, true);
  assert.match(r.content, /## Acceptance Criteria\n\n1\. New criterion text\./);
  assert.match(r.content, /## Dev Notes\n\nOriginal notes\./); // following section untouched
});

test('replaceSection: absent section ⇒ ok false, content unchanged', () => {
  const r = replaceSection(DRAFT_FIXTURE, 'Nonexistent Section', 'x');
  assert.equal(r.ok, false);
  assert.equal(r.content, DRAFT_FIXTURE);
});

test('replaceSection: replacing last section runs to end of file', () => {
  const r = replaceSection(DRAFT_FIXTURE, 'Dev Notes', 'Revised notes.');
  assert.equal(r.ok, true);
  assert.match(r.content, /## Dev Notes\n\nRevised notes\./);
  assert.doesNotMatch(r.content, /Original notes\./);
});

// --- applyPromotion ---

test('applyPromotion: rewrites both frontmatter status and body Status', () => {
  const r = applyPromotion(DRAFT_FIXTURE, {
    frontmatter: 'ready-for-development',
    body: 'Ready for Development',
  });
  assert.equal(r.promoted, true);
  assert.match(r.content, /^status: ready-for-development$/m);
  assert.match(r.content, /## Status\n\nReady for Development/);
  assert.doesNotMatch(r.content, /^status: "Draft"$/m);
});

test('applyPromotion: body Status promotion does not clobber following content', () => {
  const withTrailing = `## Status\n\nDraft\n**Review**: pending\n\n## Next\n`;
  const r = applyPromotion(withTrailing, {
    frontmatter: 'ready-for-development',
    body: 'Ready for Development',
  });
  assert.match(r.content, /## Status\n\nReady for Development/);
  assert.match(r.content, /\*\*Review\*\*: pending/);
});

// --- applyStoryEdits (integration over injected IO) ---

test('applyStoryEdits: applies edits + promotion, writes once, reports counts', () => {
  let written = '';
  const res = applyStoryEdits({
    storyFileAbs: '/x',
    edits: [
      { section: 'Acceptance Criteria', replacement: '1. Fixed.' },
      { section: 'Missing', replacement: 'ignored' },
    ],
    promoteTo: { frontmatter: 'ready-for-development', body: 'Ready for Development' },
    readFile: () => DRAFT_FIXTURE,
    writeFile: (_f, content) => {
      written = content;
    },
  });
  assert.equal(res.applied, 1); // only the matching section counted
  assert.equal(res.promoted, true);
  assert.match(written, /1\. Fixed\./);
  assert.match(written, /^status: ready-for-development$/m);
  assert.equal(written, res.content);
});

test('applyStoryEdits: no promoteTo ⇒ promoted false, status untouched', () => {
  let written = '';
  const res = applyStoryEdits({
    storyFileAbs: '/x',
    edits: [{ section: 'Dev Notes', replacement: 'Updated.' }],
    readFile: () => DRAFT_FIXTURE,
    writeFile: (_f, content) => {
      written = content;
    },
  });
  assert.equal(res.applied, 1);
  assert.equal(res.promoted, false);
  assert.match(written, /^status: "Draft"$/m); // unchanged
});

test('applyStoryEdits: unreadable file throws StoryEditError', () => {
  assert.throws(
    () =>
      applyStoryEdits({
        storyFileAbs: '/nope',
        readFile: () => {
          throw new Error('ENOENT');
        },
        writeFile: () => {},
      }),
    StoryEditError,
  );
});

// --- applyFrontmatterFields ---

test('applyFrontmatterFields: adds a new key to existing frontmatter', () => {
  const result = applyFrontmatterFields(DRAFT_FIXTURE, { completed_date: '2026-06-09' });
  assert.match(result, /^completed_date: 2026-06-09$/m);
  assert.match(result, /^status: "Draft"$/m); // existing key untouched
});

test('applyFrontmatterFields: overwrites an existing key', () => {
  const result = applyFrontmatterFields(DRAFT_FIXTURE, { status: 'accepted' });
  assert.match(result, /^status: accepted$/m);
  assert.doesNotMatch(result, /^status: "Draft"$/m);
});

test('applyFrontmatterFields: writes multiple fields', () => {
  const result = applyFrontmatterFields(DRAFT_FIXTURE, {
    completed_date: '2026-06-09',
    updated: '2026-06-09',
    pr_number: '42',
  });
  assert.match(result, /^completed_date: 2026-06-09$/m);
  assert.match(result, /^updated: 2026-06-09$/m);
  assert.match(result, /^pr_number: 42$/m);
});

test('applyFrontmatterFields: empty dict is a no-op', () => {
  const result = applyFrontmatterFields(DRAFT_FIXTURE, {});
  assert.equal(result, DRAFT_FIXTURE);
});

test('applyFrontmatterFields: no-op when frontmatter block absent', () => {
  const noFm = '# Story\n\n## Status\n\nDraft\n';
  const result = applyFrontmatterFields(noFm, { completed_date: '2026-06-09' });
  assert.equal(result, noFm);
});

test('applyStoryEdits: frontmatterFields applied after promoteTo', () => {
  let written = '';
  const res = applyStoryEdits({
    storyFileAbs: '/x',
    promoteTo: { frontmatter: 'accepted', body: 'Accepted' },
    frontmatterFields: { completed_date: '2026-06-09', pr_number: '7' },
    readFile: () => DRAFT_FIXTURE,
    writeFile: (_f, content) => {
      written = content;
    },
  });
  assert.equal(res.promoted, true);
  assert.match(written, /^status: accepted$/m);
  assert.match(written, /^completed_date: 2026-06-09$/m);
  assert.match(written, /^pr_number: 7$/m);
});

test('applyStoryEdits: frontmatterFields alone (no promoteTo) upserts fields', () => {
  let written = '';
  applyStoryEdits({
    storyFileAbs: '/x',
    frontmatterFields: { updated: '2026-06-09' },
    readFile: () => DRAFT_FIXTURE,
    writeFile: (_f, content) => {
      written = content;
    },
  });
  assert.match(written, /^updated: 2026-06-09$/m);
  assert.match(written, /^status: "Draft"$/m); // promoteTo absent — status untouched
});
