import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from './lite-mode.ts';

// Thin smoke test for the lite-mode CLI's pure classifier (task.16 / M3). The deep parser behaviour is
// already covered by task.14's `lite-mode-inputs` / `detect-lite-mode` specs — this only pins that the
// CLI wires them together and emits the right shape + decision for the two canonical cases.

test('lite-mode classify: small low-risk single-module task → lite', () => {
  const doc = [
    '---',
    'risk_level: low',
    '---',
    '# Small task',
    '',
    '## Success Criteria',
    '- [ ] It works',
    '',
    '## Files Summary',
    '- `src/mastra/foo.ts`',
    '',
    '## Progress Tracking',
    '- [ ] Phase 1 — do the thing',
    '',
  ].join('\n');
  const out = classify(doc);
  assert.equal(out.pipeline_mode, 'lite');
  assert.equal(out.phase_count, 1);
  assert.equal(out.single_module, true);
  assert.equal(out.risk_level, 'low');
  assert.equal(out.has_success_criteria_table, true);
  assert.equal(out.ac_count, 1);
});

test('lite-mode classify: multi-phase task → standard (FR3 < 3 phases fails)', () => {
  const doc = [
    '---',
    'risk_level: low',
    '---',
    '# Bigger task',
    '',
    '## Success Criteria',
    '- [ ] A',
    '- [ ] B',
    '',
    '## Files Summary',
    '- `src/mastra/foo.ts`',
    '- `scripts/bar.ts`',
    '',
    '## Progress Tracking',
    '- [ ] Phase 1',
    '- [ ] Phase 2',
    '- [ ] Phase 3',
    '',
  ].join('\n');
  const out = classify(doc);
  assert.equal(out.pipeline_mode, 'standard');
  assert.equal(out.phase_count, 3);
});

test('lite-mode classify: medium risk forces standard even when small', () => {
  const doc = [
    '---',
    'risk_level: medium',
    '---',
    '# Risky but small',
    '',
    '## Progress Tracking',
    '- [ ] Phase 1',
    '',
  ].join('\n');
  const out = classify(doc);
  assert.equal(out.risk_level, 'medium');
  assert.equal(out.pipeline_mode, 'standard');
});
