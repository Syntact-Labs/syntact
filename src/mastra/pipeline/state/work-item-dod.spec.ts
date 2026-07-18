// Strip-types-safe imports only (no `@mastra/core`) — runs under `node --import tsx --test`.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
  parseCodeReviewBlockingFrontmatter,
  parseWorkItemDoD,
  readCodeReviewBlockingFrontmatter,
  readQaEarlyAcceptFrontmatter,
  resolveCodeReviewPolicy,
  resolveLintPolicy,
  resolveQaEarlyAcceptPolicy,
  resolveStaticGateConstraints,
  safeParseWorkItemDoD,
  WorkItemDoDSchema,
} from './work-item-dod.ts';

const DOC_WITH_BLOCK = `
## Overview

Some content.

## Success Criteria

\`\`\`dod-json
{
  "deterministicConstraints": {
    "requiredDocSections": ["Implementation Record", "Status"],
    "requiredFiles": ["src/my-module.ts"]
  },
  "semanticProperties": [
    { "property": "Voice", "condition": "Active voice" }
  ]
}
\`\`\`

- [ ] Tests pass
`;

describe('parseWorkItemDoD', () => {
  test('returns null for empty content', () => {
    assert.equal(parseWorkItemDoD(''), null);
  });

  test('returns null when no ## Success Criteria section', () => {
    assert.equal(parseWorkItemDoD('## Overview\n\ncontent'), null);
  });

  test('returns null when section exists but no dod-json block', () => {
    assert.equal(parseWorkItemDoD('## Success Criteria\n\n- [ ] Tests pass\n'), null);
  });

  test('returns parsed WorkItemDoD when dod-json block is valid', () => {
    const result = parseWorkItemDoD(DOC_WITH_BLOCK);
    assert.ok(result !== null);
    WorkItemDoDSchema.parse(result); // schema compliance
    assert.deepEqual(result.deterministicConstraints.requiredDocSections, [
      'Implementation Record',
      'Status',
    ]);
    assert.deepEqual(result.deterministicConstraints.requiredFiles, ['src/my-module.ts']);
    assert.equal(result.semanticProperties[0].property, 'Voice');
  });

  test('returns null for malformed JSON inside dod-json block', () => {
    const doc = '## Success Criteria\n\n```dod-json\n{ invalid json }\n```\n';
    assert.equal(parseWorkItemDoD(doc), null);
  });

  test('returns DoD with sub-field defaults for empty block {}', () => {
    const doc = '## Success Criteria\n\n```dod-json\n{}\n```\n';
    const result = parseWorkItemDoD(doc);
    assert.ok(result !== null);
    assert.deepEqual(result.deterministicConstraints.requiredDocSections, []);
    assert.deepEqual(result.deterministicConstraints.requiredFiles, []);
    assert.deepEqual(result.semanticProperties, []);
  });
});

describe('safeParseWorkItemDoD', () => {
  test('returns null for non-existent file path (no throw)', () => {
    assert.equal(safeParseWorkItemDoD('/nonexistent/path/doc.md'), null);
  });

  test('returns parsed DoD for a real file with a dod-json block', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dod-test-'));
    const docPath = join(tmp, 'task.md');
    writeFileSync(docPath, DOC_WITH_BLOCK);
    try {
      const result = safeParseWorkItemDoD(docPath);
      assert.ok(result !== null);
      assert.deepEqual(result.deterministicConstraints.requiredDocSections, [
        'Implementation Record',
        'Status',
      ]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('resolveStaticGateConstraints', () => {
  const workingDir = '/clone/root';
  const fallback = { requiredDocSections: ['Success Criteria', 'Status'] };

  test('returns the fallback verbatim when workItemDod is undefined', () => {
    const result = resolveStaticGateConstraints(undefined, fallback, workingDir);
    assert.equal(result, fallback); // same reference — byte-identical to pre-task.27 behaviour
  });

  test('resolves a relative requiredFiles entry clone-rooted against workingDir', () => {
    const dod = WorkItemDoDSchema.parse({
      deterministicConstraints: {
        requiredDocSections: ['Implementation Record'],
        requiredFiles: ['src/foo.ts'],
      },
    });
    const result = resolveStaticGateConstraints(dod, fallback, workingDir);
    assert.deepEqual(result.requiredDocSections, ['Implementation Record']);
    assert.deepEqual(result.requiredFiles, ['/clone/root/src/foo.ts']);
  });

  test('passes an absolute requiredFiles entry through unchanged', () => {
    const dod = WorkItemDoDSchema.parse({
      deterministicConstraints: { requiredFiles: ['/abs/path/bar.ts'] },
    });
    const result = resolveStaticGateConstraints(dod, fallback, workingDir);
    assert.deepEqual(result.requiredFiles, ['/abs/path/bar.ts']);
  });

  test('empty deterministicConstraints yields empty constraint arrays (no throw)', () => {
    const dod = WorkItemDoDSchema.parse({}); // deterministicConstraints defaulted
    const result = resolveStaticGateConstraints(dod, fallback, workingDir);
    assert.deepEqual(result.requiredDocSections, []);
    assert.deepEqual(result.requiredFiles, []);
  });
});

describe('resolveLintPolicy', () => {
  test('returns the fallback when workItemDod is undefined (advisory default)', () => {
    const result = resolveLintPolicy(undefined, { failOnLint: false });
    assert.equal(result.failOnLint, false);
    assert.equal(result.lintCommandOverride, undefined);
  });

  test('returns the fallback when the doc declares no lint fields', () => {
    const dod = WorkItemDoDSchema.parse({}); // deterministicConstraints defaulted, no lint fields
    const result = resolveLintPolicy(dod, { failOnLint: false });
    assert.equal(result.failOnLint, false);
    assert.equal(result.lintCommandOverride, undefined);
  });

  test('a per-doc failOnLint:true overrides the advisory fallback (opt into blocking)', () => {
    const dod = WorkItemDoDSchema.parse({ deterministicConstraints: { failOnLint: true } });
    const result = resolveLintPolicy(dod, { failOnLint: false });
    assert.equal(result.failOnLint, true);
  });

  test('a per-doc failOnLint:false overrides a blocking fallback', () => {
    const dod = WorkItemDoDSchema.parse({ deterministicConstraints: { failOnLint: false } });
    const result = resolveLintPolicy(dod, { failOnLint: true });
    assert.equal(result.failOnLint, false);
  });

  test('surfaces a lintCommandOverride verbatim (no path-rooting — it is a command)', () => {
    const dod = WorkItemDoDSchema.parse({
      deterministicConstraints: { lintCommandOverride: ['npm', 'run', 'lint:ci'] },
    });
    const result = resolveLintPolicy(dod, { failOnLint: false });
    assert.deepEqual(result.lintCommandOverride, ['npm', 'run', 'lint:ci']);
  });
});

describe('resolveCodeReviewPolicy (task.50 — agent-skills v0.17.1 parity matrix)', () => {
  // ── run-level default TRUE (the pipeline default) ──
  test('runLevelDefault:true + per-doc absent ⇒ blocking', () => {
    const dod = WorkItemDoDSchema.parse({}); // deterministicConstraints defaulted, no CR field
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: true, frontmatter: undefined });
    assert.equal(result.codeReviewBlocking, true);
  });

  test('runLevelDefault:true + workItemDod undefined ⇒ blocking', () => {
    const result = resolveCodeReviewPolicy(undefined, {
      runLevelDefault: true,
      frontmatter: undefined,
    });
    assert.equal(result.codeReviewBlocking, true);
  });

  test('runLevelDefault:true + frontmatter true ⇒ blocking', () => {
    const dod = WorkItemDoDSchema.parse({});
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: true, frontmatter: true });
    assert.equal(result.codeReviewBlocking, true);
  });

  test('runLevelDefault:true + frontmatter false ⇒ advisory (escape hatch always wins)', () => {
    const dod = WorkItemDoDSchema.parse({});
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: true, frontmatter: false });
    assert.equal(result.codeReviewBlocking, false);
  });

  test('runLevelDefault:true + dod-json codeReviewBlocking:false ⇒ advisory (dod-json escape hatch)', () => {
    const dod = WorkItemDoDSchema.parse({
      deterministicConstraints: { codeReviewBlocking: false },
    });
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: true, frontmatter: undefined });
    assert.equal(result.codeReviewBlocking, false);
  });

  // ── run-level default FALSE ──
  test('runLevelDefault:false + per-doc absent ⇒ advisory', () => {
    const dod = WorkItemDoDSchema.parse({});
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: false, frontmatter: undefined });
    assert.equal(result.codeReviewBlocking, false);
  });

  test('runLevelDefault:false + frontmatter true ⇒ blocking (per-doc opt-in)', () => {
    const dod = WorkItemDoDSchema.parse({});
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: false, frontmatter: true });
    assert.equal(result.codeReviewBlocking, true);
  });

  test('runLevelDefault:false + frontmatter false ⇒ advisory', () => {
    const dod = WorkItemDoDSchema.parse({});
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: false, frontmatter: false });
    assert.equal(result.codeReviewBlocking, false);
  });

  // ── precedence: dod-json beats frontmatter when both present ──
  test('dod-json codeReviewBlocking:false beats a frontmatter true (dod-json wins)', () => {
    const dod = WorkItemDoDSchema.parse({
      deterministicConstraints: { codeReviewBlocking: false },
    });
    const fm = readCodeReviewBlockingFrontmatter('---\ncode_review_blocking: true\n---\n');
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: false, frontmatter: fm });
    assert.equal(result.codeReviewBlocking, false);
  });

  test('dod-json codeReviewBlocking:true beats a frontmatter false (dod-json wins ⇒ blocking)', () => {
    const dod = WorkItemDoDSchema.parse({ deterministicConstraints: { codeReviewBlocking: true } });
    const fm = readCodeReviewBlockingFrontmatter('---\ncode_review_blocking: false\n---\n');
    const result = resolveCodeReviewPolicy(dod, { runLevelDefault: false, frontmatter: fm });
    assert.equal(result.codeReviewBlocking, true);
  });
});

describe('readCodeReviewBlockingFrontmatter (task.50 — tri-state)', () => {
  test('true when the frontmatter key is set to true', () => {
    assert.equal(
      readCodeReviewBlockingFrontmatter('---\nstatus: x\ncode_review_blocking: true\n---\n# T'),
      true,
    );
  });

  test('false when the frontmatter key is set to false', () => {
    assert.equal(
      readCodeReviewBlockingFrontmatter('---\nstatus: x\ncode_review_blocking: false\n---\n# T'),
      false,
    );
  });

  test('undefined when the key is absent', () => {
    assert.equal(readCodeReviewBlockingFrontmatter('---\nstatus: x\n---\n# T'), undefined);
  });

  test('tolerates tabs/spaces after the colon for both true and false', () => {
    assert.equal(readCodeReviewBlockingFrontmatter('code_review_blocking:\ttrue'), true);
    assert.equal(readCodeReviewBlockingFrontmatter('code_review_blocking:   true   '), true);
    assert.equal(readCodeReviewBlockingFrontmatter('code_review_blocking:\tfalse'), false);
    assert.equal(readCodeReviewBlockingFrontmatter('code_review_blocking:   false   '), false);
  });

  test('undefined for a non-anchored / substring occurrence', () => {
    assert.equal(readCodeReviewBlockingFrontmatter('x_code_review_blocking: true'), undefined);
    assert.equal(
      readCodeReviewBlockingFrontmatter('  code_review_blocking: true (indented)'),
      undefined,
    );
  });

  test('undefined for a non-boolean value', () => {
    assert.equal(readCodeReviewBlockingFrontmatter('code_review_blocking: yes'), undefined);
  });
});

describe('parseCodeReviewBlockingFrontmatter (boolean back-compat — delegates to tri-state)', () => {
  test('true when the frontmatter key is set to true', () => {
    assert.equal(
      parseCodeReviewBlockingFrontmatter('---\nstatus: x\ncode_review_blocking: true\n---\n# T'),
      true,
    );
  });

  test('tolerates tabs/spaces after the colon (mirrors the skill grep)', () => {
    assert.equal(parseCodeReviewBlockingFrontmatter('code_review_blocking:\ttrue'), true);
    assert.equal(parseCodeReviewBlockingFrontmatter('code_review_blocking:   true   '), true);
  });

  test('false when absent, false, or a non-true value', () => {
    assert.equal(parseCodeReviewBlockingFrontmatter('---\nstatus: x\n---\n# T'), false);
    assert.equal(parseCodeReviewBlockingFrontmatter('code_review_blocking: false'), false);
    assert.equal(parseCodeReviewBlockingFrontmatter('code_review_blocking: yes'), false);
  });

  test('does not match a non-anchored / substring occurrence', () => {
    assert.equal(parseCodeReviewBlockingFrontmatter('x_code_review_blocking: true'), false);
    assert.equal(
      parseCodeReviewBlockingFrontmatter('  code_review_blocking: true (indented)'),
      false,
    );
  });
});

describe('resolveQaEarlyAcceptPolicy (task.98 — full code_review_blocking mirror, polarity inverted)', () => {
  // ── run-level default TRUE (the pipeline default — early-accept ON) ──
  test('runLevelDefault:true + per-doc absent ⇒ enabled', () => {
    const dod = WorkItemDoDSchema.parse({});
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: true, frontmatter: undefined }).enabled,
      true,
    );
  });

  test('runLevelDefault:true + workItemDod undefined ⇒ enabled', () => {
    assert.equal(
      resolveQaEarlyAcceptPolicy(undefined, { runLevelDefault: true, frontmatter: undefined })
        .enabled,
      true,
    );
  });

  test('runLevelDefault:true + frontmatter true ⇒ enabled', () => {
    const dod = WorkItemDoDSchema.parse({});
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: true, frontmatter: true }).enabled,
      true,
    );
  });

  test('runLevelDefault:true + frontmatter false ⇒ disabled (escape hatch always wins)', () => {
    const dod = WorkItemDoDSchema.parse({});
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: true, frontmatter: false }).enabled,
      false,
    );
  });

  test('runLevelDefault:true + dod-json qaEarlyAccept:false ⇒ disabled (dod-json escape hatch)', () => {
    const dod = WorkItemDoDSchema.parse({ deterministicConstraints: { qaEarlyAccept: false } });
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: true, frontmatter: undefined }).enabled,
      false,
    );
  });

  // ── run-level default FALSE ──
  test('runLevelDefault:false + per-doc absent ⇒ disabled', () => {
    const dod = WorkItemDoDSchema.parse({});
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: false, frontmatter: undefined }).enabled,
      false,
    );
  });

  test('runLevelDefault:false + frontmatter true ⇒ enabled (per-doc opt-in)', () => {
    const dod = WorkItemDoDSchema.parse({});
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: false, frontmatter: true }).enabled,
      true,
    );
  });

  test('runLevelDefault:false + frontmatter false ⇒ disabled', () => {
    const dod = WorkItemDoDSchema.parse({});
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: false, frontmatter: false }).enabled,
      false,
    );
  });

  // ── precedence: dod-json beats frontmatter when both present ──
  test('dod-json qaEarlyAccept:false beats a frontmatter true (dod-json wins ⇒ disabled)', () => {
    const dod = WorkItemDoDSchema.parse({ deterministicConstraints: { qaEarlyAccept: false } });
    const fm = readQaEarlyAcceptFrontmatter('---\nqa_early_accept: true\n---\n');
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: false, frontmatter: fm }).enabled,
      false,
    );
  });

  test('dod-json qaEarlyAccept:true beats a frontmatter false (dod-json wins ⇒ enabled)', () => {
    const dod = WorkItemDoDSchema.parse({ deterministicConstraints: { qaEarlyAccept: true } });
    const fm = readQaEarlyAcceptFrontmatter('---\nqa_early_accept: false\n---\n');
    assert.equal(
      resolveQaEarlyAcceptPolicy(dod, { runLevelDefault: false, frontmatter: fm }).enabled,
      true,
    );
  });
});

describe('readQaEarlyAcceptFrontmatter (task.98 — tri-state)', () => {
  test('true when the frontmatter key is set to true', () => {
    assert.equal(
      readQaEarlyAcceptFrontmatter('---\nstatus: x\nqa_early_accept: true\n---\n# T'),
      true,
    );
  });

  test('false when the frontmatter key is set to false', () => {
    assert.equal(
      readQaEarlyAcceptFrontmatter('---\nstatus: x\nqa_early_accept: false\n---\n# T'),
      false,
    );
  });

  test('undefined when the key is absent', () => {
    assert.equal(readQaEarlyAcceptFrontmatter('---\nstatus: x\n---\n# T'), undefined);
  });

  test('tolerates tabs/spaces after the colon for both true and false', () => {
    assert.equal(readQaEarlyAcceptFrontmatter('qa_early_accept:\ttrue'), true);
    assert.equal(readQaEarlyAcceptFrontmatter('qa_early_accept:   true   '), true);
    assert.equal(readQaEarlyAcceptFrontmatter('qa_early_accept:\tfalse'), false);
    assert.equal(readQaEarlyAcceptFrontmatter('qa_early_accept:   false   '), false);
  });

  test('undefined for a non-anchored / substring occurrence', () => {
    assert.equal(readQaEarlyAcceptFrontmatter('x_qa_early_accept: true'), undefined);
    assert.equal(readQaEarlyAcceptFrontmatter('  qa_early_accept: true (indented)'), undefined);
  });

  test('undefined for a non-boolean value', () => {
    assert.equal(readQaEarlyAcceptFrontmatter('qa_early_accept: yes'), undefined);
  });
});
