// Pure-helper unit tests for the runner terminal-outcome classifier. Imports nothing from
// `@mastra/core`, so it runs under `node --experimental-strip-types --test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyRunOutcome, NON_ACCEPT_TERMINAL_REASONS } from './run-outcome.ts';
// Strip-types-safe: pipeline-state.ts imports only `zod`. Used for the task.58 dual-declaration
// drift guard below. [Source: project memory — test-runner-strip-types-constraints]
import { pipelineStateSchema } from '../state/pipeline-state.ts';

test('success + completed ⇒ accepted, exit 0', () => {
  const o = classifyRunOutcome('success', 'completed');
  assert.equal(o.accepted, true);
  assert.equal(o.exitCode, 0);
  assert.match(o.label, /accepted/);
  assert.match(o.label, /^✔/);
});

test('success + no terminalReason ⇒ accepted (no false demotion of an un-enumerated success path)', () => {
  const o = classifyRunOutcome('success', undefined);
  assert.equal(o.accepted, true);
  assert.equal(o.exitCode, 0);
});

test('success + non-acceptance ⇒ NOT accepted, exit 1, names the QA gate (the dogfood symptom)', () => {
  const o = classifyRunOutcome('success', 'non-acceptance');
  assert.equal(o.accepted, false);
  assert.equal(o.exitCode, 1);
  assert.match(o.label, /NOT accepted/);
  assert.match(o.label, /QA gate/);
  assert.match(o.label, /^⚠/);
});

test('every non-accept terminal reason demotes a Mastra success to exit 1', () => {
  for (const reason of NON_ACCEPT_TERMINAL_REASONS) {
    const o = classifyRunOutcome('success', reason);
    assert.equal(o.accepted, false, `${reason} must not be accepted`);
    assert.equal(o.exitCode, 1, `${reason} must exit 1`);
    assert.match(o.label, /NOT accepted/);
  }
});

test('halt/abort/deny name the raw reason rather than the QA-gate phrasing', () => {
  for (const reason of ['halt', 'abort', 'deny'] as const) {
    const o = classifyRunOutcome('success', reason);
    assert.match(o.label, new RegExp(`terminalReason=${reason}`));
  }
});

test('success + concerns-unfixable ⇒ NOT accepted, exit 1, names the advisory-concerns phrase (task.58)', () => {
  const o = classifyRunOutcome('success', 'concerns-unfixable');
  assert.equal(o.accepted, false);
  assert.equal(o.exitCode, 1);
  assert.match(o.label, /NOT accepted/);
  assert.match(o.label, /advisory concerns it could not auto-resolve/);
  assert.match(o.label, /^⚠/);
  // Distinct from the generic raw-reason phrasing used for halt/abort/deny.
  assert.doesNotMatch(o.label, /terminalReason=concerns-unfixable/);
});

test('terminal-reason declarations stay in sync between run-outcome and pipeline-state (task.58 drift guard)', () => {
  // pipeline-state's terminalReason is `z.enum([...]).optional()`; unwrap to read the enum options.
  const field = pipelineStateSchema.shape.terminalReason;
  const enumValues: readonly string[] = field.unwrap().options;
  // task.96 — `infra-error` and task.105 — `budget-exceeded` are enum-only (NOT in
  // NON_ACCEPT_TERMINAL_REASONS): they are the INCONCLUSIVE classes. Include them here alongside the accept
  // reason `completed` so the reverse-check passes while they stay out of the non-accept set.
  const expected = new Set<string>([
    'completed',
    'infra-error',
    'budget-exceeded',
    ...NON_ACCEPT_TERMINAL_REASONS,
  ]);

  // Forward: every run-outcome reason (plus 'completed', 'infra-error', 'budget-exceeded') is a valid enum member.
  for (const r of expected) {
    assert.equal(
      field.safeParse(r).success,
      true,
      `'${r}' must be a valid terminalReason enum member`,
    );
  }
  // Reverse: the pipeline-state enum carries no member the run-outcome set is unaware of.
  for (const v of enumValues) {
    assert.equal(
      expected.has(v),
      true,
      `pipeline-state terminalReason '${v}' missing from NON_ACCEPT_TERMINAL_REASONS (+ 'completed'/'infra-error'/'budget-exceeded')`,
    );
  }
  // The task.58 addition must be present on BOTH sides (catches a one-sided revert).
  assert.equal(enumValues.includes('concerns-unfixable'), true);
  assert.equal(
    (NON_ACCEPT_TERMINAL_REASONS as readonly string[]).includes('concerns-unfixable'),
    true,
  );
  // task.96 — `infra-error` is in the enum but must NOT be in the non-accept set (inconclusive class).
  assert.equal(enumValues.includes('infra-error'), true);
  assert.equal(
    (NON_ACCEPT_TERMINAL_REASONS as readonly string[]).includes('infra-error'),
    false,
    'infra-error must stay OUT of NON_ACCEPT_TERMINAL_REASONS (it is the inconclusive third class)',
  );
  // task.105 — `budget-exceeded` is in the enum but must NOT be in the non-accept set (inconclusive class).
  assert.equal(enumValues.includes('budget-exceeded'), true);
  assert.equal(
    (NON_ACCEPT_TERMINAL_REASONS as readonly string[]).includes('budget-exceeded'),
    false,
    'budget-exceeded must stay OUT of NON_ACCEPT_TERMINAL_REASONS (it is an inconclusive class)',
  );
});

test('success + budget-exceeded ⇒ inconclusive (NOT accepted, NOT a substantive non-acceptance) — task.105', () => {
  const o = classifyRunOutcome('success', 'budget-exceeded');
  assert.equal(o.accepted, false);
  assert.equal(o.inconclusive, true);
  assert.equal(o.exitCode, 1);
  assert.match(o.label, /INCONCLUSIVELY/);
  assert.match(o.label, /budget-exceeded/);
  assert.match(o.label, /^⚠/);
});

test('budget-exceeded is NOT demoted through the non-accept path (no "QA gate" / "advisory concerns" phrasing) — task.105', () => {
  const o = classifyRunOutcome('success', 'budget-exceeded');
  assert.doesNotMatch(o.label, /QA gate was not PASS/);
  assert.doesNotMatch(o.label, /advisory concerns/);
  // Distinct cause from infra-error (names the ceiling, not a transport error).
  assert.match(o.label, /ceiling/);
  assert.doesNotMatch(o.label, /transport\/infra error/);
});

test('failed + budget-exceeded ⇒ still inconclusive (the terminal reason drives it, not status) — task.105', () => {
  const o = classifyRunOutcome('failed', 'budget-exceeded');
  assert.equal(o.inconclusive, true);
  assert.equal(o.accepted, false);
  assert.equal(o.exitCode, 1);
});

test('success + infra-error ⇒ inconclusive (NOT accepted, NOT a substantive non-acceptance) — task.96', () => {
  const o = classifyRunOutcome('success', 'infra-error');
  assert.equal(o.accepted, false);
  assert.equal(o.inconclusive, true);
  assert.equal(o.exitCode, 1);
  assert.match(o.label, /INCONCLUSIVELY/);
  assert.match(o.label, /infra-error/);
  assert.match(o.label, /^⚠/);
});

test('infra-error is NOT demoted through the non-accept path (no "QA gate" / "advisory concerns" phrasing) — task.96', () => {
  const o = classifyRunOutcome('success', 'infra-error');
  // It must not be mistaken for a substantive non-acceptance.
  assert.doesNotMatch(o.label, /QA gate was not PASS/);
  assert.doesNotMatch(o.label, /advisory concerns/);
  // And a genuine non-accept reason still is NOT flagged inconclusive.
  assert.notEqual(classifyRunOutcome('success', 'non-acceptance').inconclusive, true);
  assert.notEqual(classifyRunOutcome('success', 'completed').inconclusive, true);
});

test('failed + infra-error ⇒ still inconclusive (the terminal reason drives it, not status) — task.96', () => {
  const o = classifyRunOutcome('failed', 'infra-error');
  assert.equal(o.inconclusive, true);
  assert.equal(o.accepted, false);
  assert.equal(o.exitCode, 1);
});

test('non-success Mastra status ⇒ exit 1 regardless of terminalReason', () => {
  const failed = classifyRunOutcome('failed', undefined);
  assert.equal(failed.accepted, false);
  assert.equal(failed.exitCode, 1);
  assert.match(failed.label, /^✖/);

  const failedWithReason = classifyRunOutcome('failed', 'halt');
  assert.equal(failedWithReason.exitCode, 1);
  assert.match(failedWithReason.label, /terminalReason=halt/);
});
