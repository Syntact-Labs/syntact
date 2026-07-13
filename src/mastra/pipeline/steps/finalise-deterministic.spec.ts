import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkNfrValidation } from '../../agents/shared/finalise-output.ts';
import {
  normalizeNfrStatus,
  type QaGate as PersistedQaGate,
  qaGateSchema,
  serializeGateYaml,
} from '../../agents/shared/qa-gate-output.ts';
import {
  buildWorkItemStem,
  deriveDodSlug,
  extractPrNumber,
  extractTitle,
  isStatusAccepted,
  loadFinaliseGate,
  parseGateYaml,
  parseNfrValidation,
  resolveDodArtifact,
} from './finalise-deterministic.ts';

// A complete, all-PASS persisted gate — the input to serializeGateYaml for the round-trip tests below.
// Overrides let a test flip a single NFR domain without restating the whole object.
function buildPersistedGate(nfr?: Partial<PersistedQaGate['nfr_validation']>): PersistedQaGate {
  return {
    schema: 1,
    story: '7.4',
    story_title: 'Example story',
    gate: 'PASS',
    status_reason: 'All checks within thresholds',
    reviewer: 'QA Story Agent',
    updated: '2026-07-09T00:00:00Z',
    top_issues: [],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 100,
    evidence: { tests_reviewed: 1, risks_identified: 0, trace: { ac_covered: [1], ac_gaps: [] } },
    nfr_validation: {
      security: { status: 'PASS', notes: 'no auth/api surface' },
      performance: { status: 'PASS', notes: 'no hot path' },
      reliability: { status: 'PASS', notes: 'deterministic' },
      maintainability: { status: 'PASS', notes: 'lint clean' },
      ...nfr,
    },
  };
}

// ── parseGateYaml ──────────────────────────────────────────────────────────────────────────────
test('parseGateYaml — PASS gate with inactive waiver', () => {
  const yaml = [
    'schema: 1',
    'gate: PASS',
    'waiver: { active: false, reason: null, approved_by: null }',
  ].join('\n');
  const g = parseGateYaml(yaml);
  assert.equal(g?.gate, 'PASS');
  assert.equal(g?.waiver?.active, false);
  assert.equal(g?.waiver?.reason, undefined);
});

test('parseGateYaml — WAIVED gate with an active waiver carries reason + approver', () => {
  const yaml = [
    'gate: WAIVED',
    'waiver: { active: true, reason: "perf debt accepted", approved_by: "po" }',
  ].join('\n');
  const g = parseGateYaml(yaml);
  assert.equal(g?.gate, 'WAIVED');
  assert.equal(g?.waiver?.active, true);
  assert.equal(g?.waiver?.reason, 'perf debt accepted');
  assert.equal(g?.waiver?.approved_by, 'po');
});

test('parseGateYaml — no gate line ⇒ null', () => {
  assert.equal(parseGateYaml('schema: 1\nstory: "x"'), null);
});

// ── loadFinaliseGate ───────────────────────────────────────────────────────────────────────────
test('loadFinaliseGate — picks the highest cycle number across naming schemes', () => {
  const files: Record<string, string> = {
    'task.43.gate.1.qa-story.yml': 'gate: CONCERNS\n',
    'task.43.gate.2.qa-story.yml': 'gate: PASS\n',
    'task.43.qa.2.qa-story.md': '# not a gate',
  };
  const g = loadFinaliseGate('/dir', {
    readDir: () => Object.keys(files),
    readFile: (f) => files[f.split('/').pop() as string],
  });
  assert.equal(g?.gate, 'PASS'); // cycle 2 wins
});

test('loadFinaliseGate — no gate file ⇒ null (caller falls back to lastQaGate)', () => {
  assert.equal(loadFinaliseGate('/dir', { readDir: () => ['task.43.qa.1.x.md'] }), null);
});

test('loadFinaliseGate — story-shaped gate file is matched too', () => {
  const g = loadFinaliseGate('/dir', {
    readDir: () => ['story.7.4.gate.3.qa-story.yml'],
    readFile: () => 'gate: FAIL\n',
  });
  assert.equal(g?.gate, 'FAIL');
});

// ── task.92 — nfr_validation parsing + story/task NFR parity at finalise ─────────────────────────
test('parseNfrValidation — parses all four domains from a serialized gate block', () => {
  const nfr = parseNfrValidation(serializeGateYaml(buildPersistedGate()));
  assert.equal(nfr?.security?.status, 'PASS');
  assert.equal(nfr?.performance?.status, 'PASS');
  assert.equal(nfr?.reliability?.status, 'PASS');
  assert.equal(nfr?.maintainability?.status, 'PASS');
  assert.equal(nfr?.security?.notes, 'no auth/api surface');
});

test('parseNfrValidation — no nfr_validation block ⇒ undefined (behaviour preserved)', () => {
  assert.equal(parseNfrValidation('gate: PASS\n'), undefined);
});

test('parseGateYaml — now populates nfr_validation, incl. a CONCERNS domain (task.92)', () => {
  const yaml = serializeGateYaml(
    buildPersistedGate({ performance: { status: 'CONCERNS', notes: 'slow cold path' } }),
  );
  const g = parseGateYaml(yaml);
  assert.equal(g?.gate, 'PASS');
  assert.equal(g?.nfr_validation?.performance?.status, 'CONCERNS');
  assert.equal(g?.nfr_validation?.performance?.notes, 'slow cold path');
  assert.equal(g?.nfr_validation?.security?.status, 'PASS');
});

test('task.92 parity — a STORY-named gate round-trips so finalise assesses NFR (not NEEDS_MANUAL_REVIEW)', () => {
  const yaml = serializeGateYaml(buildPersistedGate());
  // The develop-story path: gate co-located under the story dir with a story.* stem.
  const gate = loadFinaliseGate('/clone/story-dir', {
    readDir: () => ['story.7.4.gate.2.qa-story.yml'],
    readFile: () => yaml,
  });
  // Was the bug: nfr_validation undefined ⇒ NEEDS_MANUAL_REVIEW. Now PASS — parity with the task path.
  assert.equal(checkNfrValidation(gate).overall, 'PASS');
});

test('task.92 — a verdict-only gate (no nfr block) still ⇒ NEEDS_MANUAL_REVIEW (no false PASS)', () => {
  const gate = loadFinaliseGate('/dir', {
    readDir: () => ['story.7.4.gate.1.qa-story.yml'],
    readFile: () => 'gate: PASS\n',
  });
  assert.equal(gate?.nfr_validation, undefined);
  assert.equal(checkNfrValidation(gate).overall, 'NEEDS_MANUAL_REVIEW');
});

test('task.92 — a FAIL NFR domain surfaces as FAIL (a real concern is NOT masked)', () => {
  const yaml = serializeGateYaml(
    buildPersistedGate({ security: { status: 'FAIL', notes: 'secret logged' } }),
  );
  const dim = checkNfrValidation(parseGateYaml(yaml));
  assert.equal(dim.overall, 'FAIL');
  assert.ok(dim.gaps.some((g) => g.includes('security')));
});

// ── task.94 — TASK-path NFR parity + serialize/parse round-trip robustness ───────────────────────
test('task.94 parity — a TASK-named gate round-trips so finalise assesses NFR (not NEEDS_MANUAL_REVIEW)', () => {
  const yaml = serializeGateYaml(buildPersistedGate());
  // The develop-task path: gate co-located under the task dir with a task.* stem.
  const gate = loadFinaliseGate('/clone/task-dir', {
    readDir: () => ['task.1.gate.1.qa-task.yml'],
    readFile: () => yaml,
  });
  // task.92's sibling assertion, now for the task naming scheme that was missing a guard.
  assert.equal(checkNfrValidation(gate).overall, 'PASS');
});

test('task.94 parity — task-named and story-named gates yield the IDENTICAL NFR dimension', () => {
  const yaml = serializeGateYaml(
    buildPersistedGate({ performance: { status: 'CONCERNS', notes: 'slow cold path' } }),
  );
  const taskGate = loadFinaliseGate('/d', {
    readDir: () => ['task.1.gate.1.qa-task.yml'],
    readFile: () => yaml,
  });
  const storyGate = loadFinaliseGate('/d', {
    readDir: () => ['story.7.4.gate.1.qa-story.yml'],
    readFile: () => yaml,
  });
  // The core parity claim: identical gate content ⇒ identical NFR assessment regardless of naming scheme.
  assert.deepEqual(checkNfrValidation(taskGate), checkNfrValidation(storyGate));
  assert.notEqual(checkNfrValidation(taskGate).overall, 'NEEDS_MANUAL_REVIEW');
});

test('task.94 — a RAW NEWLINE in notes round-trips EXACTLY (parser is newline-tolerant; nfr:PASS)', () => {
  // Empirically the parser was ALREADY newline-tolerant (`[^"\\]` matches newlines); this guards that the
  // task.94 escape change keeps the round-trip byte-exact rather than regressing it. [task.94 SC2/SC3]
  const notes = 'line one\nline two';
  const yaml = serializeGateYaml(buildPersistedGate({ security: { status: 'PASS', notes } }));
  const gate = parseGateYaml(yaml);
  assert.equal(gate?.nfr_validation?.security?.notes, notes);
  assert.equal(checkNfrValidation(gate).overall, 'PASS');
});

test('task.94 — control chars (CR/tab/newline) escape to one physical YAML line and round-trip exact', () => {
  const notes = 'col1\tcol2\r\nnext';
  const yaml = serializeGateYaml(buildPersistedGate({ security: { status: 'PASS', notes } }));
  assert.equal(parseGateYaml(yaml)?.nfr_validation?.security?.notes, notes);
  // The nfr_validation block must still be exactly four single-line domain entries — a raw newline leaking
  // through would split `security` across lines and desync the next domain's `^\s{2}…` anchor.
  const nfrBlock = yaml.slice(yaml.indexOf('nfr_validation:'));
  const domainLines = nfrBlock
    .split('\n')
    .filter((l) => /^\s{2}(security|performance|reliability|maintainability):/.test(l));
  assert.equal(domainLines.length, 4);
  const secLine = domainLines.find((l) => l.includes('security:'));
  assert.ok(secLine?.includes('\\t') && secLine?.includes('\\r') && secLine?.includes('\\n'));
});

test('task.94 — a literal backslash-n in notes does NOT decode to a newline (no double-decode)', () => {
  const notes = 'a\\nb'; // four literal chars: a, backslash, n, b — NOT a line break
  const yaml = serializeGateYaml(buildPersistedGate({ security: { status: 'PASS', notes } }));
  const rt = parseGateYaml(yaml)?.nfr_validation?.security?.notes;
  assert.equal(rt, notes);
  assert.ok(!rt?.includes('\n'));
});

test('task.94 — serializeGateYaml tolerates a nullish notes (no crash) and round-trips', () => {
  const gate = buildPersistedGate();
  // Force a schema-invalid absent notes (a loosened schema / unvalidated call site) — must NOT throw:
  // esc(undefined) → "" ; the gate write cannot abort and starve finalise of a gate to load. [task.94 SC3]
  (gate.nfr_validation.security as { status: string; notes?: string }).notes = undefined;
  const yaml = serializeGateYaml(gate);
  const rt = parseGateYaml(yaml);
  assert.equal(rt?.nfr_validation?.security?.status, 'PASS');
  assert.equal(rt?.nfr_validation?.security?.notes, '');
  assert.equal(checkNfrValidation(rt).overall, 'PASS');
});

// ── task.95 — a REFORMATTED (multi-line) nfr_validation block still parses (branch-3 fix) ─────────
//
// The live dogfood branch-3 divergence, pinned from the committed task.1 gate bytes: `serializeGateYaml`
// writes each domain on ONE physical line (`  security: { status: PASS, notes: "…" }`), but the persisted
// gate was reformatted by a YAML pretty-printer — the long flow mappings expanded to a multi-line block
// and notes were re-quoted single. `NFR_DOMAIN_RE` is anchored to one physical line, so it matched ZERO
// domains and the WHOLE block was dropped ⇒ finalise reported "NFR unassessed … (parse mismatch)" even
// though every status was a clean `PASS`. task.94's round-trip coverage never caught this because
// `buildPersistedGate()` is only ever fed straight through the single-line serializer.
//
// `NFR_REFORMATTED_GATE` below is a faithful reduction of the captured shape (multi-line flow, single-
// quoted notes with embedded commas + an em-dash, trailing commas). [task.95 SC1/SC3]

// biome-ignore format: mirror the exact reformatted YAML layout the parser must tolerate.
const NFR_REFORMATTED_GATE = [
  'schema: 1',
  "story: 'task.1'",
  'gate: PASS',
  'waiver: { active: false, reason: null, approved_by: null }',
  'nfr_validation:',
  '  security:',
  '    {',
  '      status: PASS,',
  "      notes: 'Dev-only tooling — no runtime code, no secrets, no auth surface.',",
  '    }',
  '  performance:',
  '    {',
  '      status: PASS,',
  "      notes: 'Dev-time only; zero impact on build size or runtime.',",
  '    }',
  '  reliability:',
  '    {',
  '      status: PASS,',
  "      notes: 'All five verification commands exit 0 consistently.',",
  '    }',
  '  maintainability:',
  '    {',
  '      status: CONCERNS,',
  "      notes: 'Test coverage at 65%, target is 80%.',",
  '    }',
  '',
].join('\n');

test('task.95 — a REFORMATTED multi-line nfr_validation block parses all four domains (branch-3 root cause)', () => {
  const nfr = parseNfrValidation(NFR_REFORMATTED_GATE);
  assert.equal(nfr?.security?.status, 'PASS');
  assert.equal(nfr?.performance?.status, 'PASS');
  assert.equal(nfr?.reliability?.status, 'PASS');
  assert.equal(nfr?.maintainability?.status, 'CONCERNS'); // a non-PASS domain survives too
  // Single-quoted notes with an embedded comma + em-dash must not truncate or drop.
  assert.equal(
    nfr?.security?.notes,
    'Dev-only tooling — no runtime code, no secrets, no auth surface.',
  );
});

test('task.95 — a reformatted TASK gate loads at finalise as PASS/assessed, NOT NEEDS_MANUAL_REVIEW', () => {
  const loaded = loadFinaliseGate('/clone/task-dir', {
    readDir: () => ['task.1.gate.1.qa-task.yml'],
    readFile: () => NFR_REFORMATTED_GATE,
  });
  // The exact live divergence: gate loaded (PASS) but NFR collapsed to NEEDS_MANUAL_REVIEW. Now assessed.
  assert.equal(loaded?.gate, 'PASS');
  assert.notEqual(checkNfrValidation(loaded).overall, 'NEEDS_MANUAL_REVIEW');
});

test('task.95 — reformatted and single-line gates yield the IDENTICAL NFR dimension (parser-shape agnostic)', () => {
  const singleLine = serializeGateYaml(
    buildPersistedGate({
      maintainability: { status: 'CONCERNS', notes: 'Test coverage at 65%, target is 80%.' },
    }),
  );
  assert.deepEqual(
    checkNfrValidation(parseGateYaml(NFR_REFORMATTED_GATE)),
    checkNfrValidation(parseGateYaml(singleLine)),
  );
});

test('task.95 — a serializer-written single-line gate is byte-unchanged by the tolerant fallback', () => {
  // The strict single-line matcher takes precedence per domain, so the story-path round-trip is untouched.
  const yaml = serializeGateYaml(buildPersistedGate());
  const nfr = parseNfrValidation(yaml);
  assert.equal(nfr?.security?.notes, 'no auth/api surface');
  assert.equal(nfr?.performance?.status, 'PASS');
  assert.equal(Object.keys(nfr ?? {}).length, 4);
});

// Secondary, defence-in-depth: the write side normalizes a non-canonical status token that an unvalidated
// agent-output path (`require-agent-object.ts` trusts Mastra's native `result.object` without a local
// safeParse) could otherwise leak into a serializer-written gate. Not the observed dogfood cause (statuses
// were clean), but a real latent risk in the same parse/serialize path. [task.95 SC2]
test('normalizeNfrStatus — recovers casing / whitespace / decoration; passes through the unmappable', () => {
  assert.equal(normalizeNfrStatus('pass'), 'PASS');
  assert.equal(normalizeNfrStatus('PASS '), 'PASS');
  assert.equal(normalizeNfrStatus('  concerns'), 'CONCERNS');
  assert.equal(normalizeNfrStatus('PASS (see notes)'), 'PASS');
  assert.equal(normalizeNfrStatus('FAIL, secret logged'), 'FAIL');
  assert.equal(normalizeNfrStatus('PASS'), 'PASS'); // canonical unchanged
  // Genuinely unmappable ⇒ returned unchanged so the parser still degrades to NEEDS_MANUAL_REVIEW
  // (no over-broadening — we never invent an enum value that was not there).
  assert.equal(normalizeNfrStatus('NEEDS_MANUAL_REVIEW'), 'NEEDS_MANUAL_REVIEW');
  assert.equal(normalizeNfrStatus(undefined), '');
});

test('task.95 — base gate is a REAL task-shaped gate (satisfies qaGateSchema)', () => {
  // Guards that the fixture below is the actual agent-output gate shape, not an ad-hoc literal — so the
  // round-trip exercised is the one the live pipeline runs, closing task.94 SC2's hand-built-only gap.
  assert.equal(qaGateSchema.safeParse(buildPersistedGate()).success, true);
});

test('task.95 — an off-enum status leaked into a TASK gate STILL round-trips (all four domains survive)', () => {
  const gate = buildPersistedGate();
  // Simulate the unvalidated agent-output leak the type system cannot express: a lowercase token and a
  // decorated one, spread across two domains, exactly as DeepSeek's warn-fallback could emit them.
  (gate.nfr_validation.security as { status: string; notes: string }).status = 'pass';
  (gate.nfr_validation.performance as { status: string; notes: string }).status =
    'PASS (see notes)';
  const yaml = serializeGateYaml(gate);

  // Pre-fix: NFR_DOMAIN_RE matched zero lines ⇒ block dropped ⇒ undefined. Post-fix: normalized on write.
  const nfr = parseNfrValidation(yaml);
  assert.equal(nfr?.security?.status, 'PASS');
  assert.equal(nfr?.performance?.status, 'PASS');
  assert.equal(nfr?.reliability?.status, 'PASS');
  assert.equal(nfr?.maintainability?.status, 'PASS');
});

test('task.95 — a leaked TASK gate loads at finalise as PASS, not NEEDS_MANUAL_REVIEW (branch-3 gone)', () => {
  const gate = buildPersistedGate();
  (gate.nfr_validation.maintainability as { status: string; notes: string }).status = 'PASS ';
  const yaml = serializeGateYaml(gate);
  const loaded = loadFinaliseGate('/clone/task-dir', {
    readDir: () => ['task.1.gate.1.qa-task.yml'],
    readFile: () => yaml,
  });
  // The exact live divergence: gate loads (PASS) but NFR must NOT collapse to NEEDS_MANUAL_REVIEW.
  assert.equal(loaded?.gate, 'PASS');
  assert.equal(checkNfrValidation(loaded).overall, 'PASS');
});

test('task.95 — a genuinely-unmappable status degrades to NEEDS_MANUAL_REVIEW (safe default preserved)', () => {
  const gate = buildPersistedGate();
  // An alien token with no leading enum — normalization leaves it, the parser drops that one line, and
  // the dimension degrades exactly as before. The OTHER three domains still parse (block not lost whole).
  (gate.nfr_validation.security as { status: string; notes: string }).status =
    'NEEDS_MANUAL_REVIEW';
  const yaml = serializeGateYaml(gate);
  const nfr = parseNfrValidation(yaml);
  assert.equal(nfr?.security, undefined); // the alien line is dropped …
  assert.equal(nfr?.performance?.status, 'PASS'); // … but the rest of the block survives
  assert.equal(nfr?.reliability?.status, 'PASS');
  assert.equal(nfr?.maintainability?.status, 'PASS');
});

// ── buildWorkItemStem ──────────────────────────────────────────────────────────────────────────
test('buildWorkItemStem — task and story shapes', () => {
  assert.equal(buildWorkItemStem({ kind: 'task', workItemId: '43' }), 'task.43');
  assert.equal(buildWorkItemStem({ kind: 'story', epicId: '7', storyId: '4' }), 'story.7.4');
  // kind absent ⇒ inferred from epicId presence
  assert.equal(buildWorkItemStem({ workItemId: '9' }), 'task.9');
  assert.equal(buildWorkItemStem({ epicId: '1', storyId: '2' }), 'story.1.2');
});

// ── deriveDodSlug ──────────────────────────────────────────────────────────────────────────────
test('deriveDodSlug — strips the stem prefix; falls back to "finalise"', () => {
  assert.equal(
    deriveDodSlug('task.43.finalise-accept-and-dod-fix', 'task.43'),
    'finalise-accept-and-dod-fix',
  );
  assert.equal(deriveDodSlug('story.7.4.cool-feature', 'story.7.4'), 'cool-feature');
  assert.equal(deriveDodSlug('task.43', 'task.43'), 'finalise');
});

// ── resolveDodArtifact ─────────────────────────────────────────────────────────────────────────
test('resolveDodArtifact — fresh dir ⇒ dod.1', () => {
  const r = resolveDodArtifact({ dirAbs: '/d', stem: 'task.43', slug: 'fix', readDir: () => [] });
  assert.equal(r.fileName, 'task.43.dod.1.fix.md');
  assert.equal(r.isReuse, false);
});

test('resolveDodArtifact — existing dod is REUSED (idempotent re-entry, no duplicate)', () => {
  const r = resolveDodArtifact({
    dirAbs: '/d',
    stem: 'task.43',
    slug: 'fix',
    readDir: () => ['task.43.dod.1.fix.md'],
  });
  assert.equal(r.fileName, 'task.43.dod.1.fix.md');
  assert.equal(r.isReuse, true);
});

// ── extractTitle / extractPrNumber / isStatusAccepted ────────────────────────────────────────────
test('extractTitle — quoted + unquoted frontmatter; fallback', () => {
  assert.equal(extractTitle('---\ntitle: "Finalise fix"\n---\n', 'fb'), 'Finalise fix');
  assert.equal(extractTitle('---\ntitle: Bare title\n---\n', 'fb'), 'Bare title');
  assert.equal(extractTitle('no frontmatter', 'fb'), 'fb');
});

test('extractPrNumber — pull/pulls URLs; null on empty/unparseable', () => {
  assert.equal(extractPrNumber('https://github.com/o/r/pull/258'), 258);
  assert.equal(extractPrNumber('https://bitbucket.org/o/r/pull-requests/12'), null);
  assert.equal(extractPrNumber(''), null);
  assert.equal(extractPrNumber(null), null);
});

test('isStatusAccepted — only exact frontmatter status: accepted', () => {
  assert.equal(isStatusAccepted('---\nstatus: accepted\n---\n'), true);
  assert.equal(isStatusAccepted('---\nstatus: ready-for-review\n---\n'), false);
});
