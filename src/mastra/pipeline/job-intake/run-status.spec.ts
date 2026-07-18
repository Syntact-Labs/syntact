import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractRunFields, mapRunStatus, TERMINAL_RUN_STATUSES } from './run-status.ts';

const TOKENS = {
  inputTokens: 10,
  outputTokens: 20,
  totalTokens: 30,
  calls: 3,
  callsWithoutUsage: 0,
};

/** The REAL persisted-snapshot shape Mastra storage returns: status + context.__state (setState store). */
const snapshot = (
  status: string,
  state?: { terminalReason?: string; tokenUsage?: unknown },
): Record<string, unknown> => ({
  status,
  context: { input: { repoUrl: 'x' }, ...(state ? { __state: state } : {}) },
});

test('extractRunFields returns null for a missing run', () => {
  assert.equal(extractRunFields(null), null);
  assert.equal(extractRunFields(undefined), null);
});

test('extractRunFields reads status off the top level, defaulting to "unknown"', () => {
  assert.equal(extractRunFields(snapshot('running'))?.status, 'running');
  assert.equal(extractRunFields({})?.status, 'unknown');
});

test('extractRunFields reads terminalReason + tokenUsage from the canonical context.__state', () => {
  const f = extractRunFields(snapshot('success', { terminalReason: 'completed', tokenUsage: TOKENS }));
  assert.equal(f?.terminalReason, 'completed');
  assert.deepEqual(f?.tokenUsage, TOKENS);
});

test('extractRunFields ignores the input echo in context and returns null fields when __state is absent', () => {
  // A run with no persisted __state yet (e.g. just created) → no terminalReason/tokenUsage.
  const f = extractRunFields(snapshot('running'));
  assert.equal(f?.status, 'running');
  assert.equal(f?.terminalReason, null);
  assert.equal(f?.tokenUsage, null);
});

test('extractRunFields falls back to defensive containers for varied snapshot shapes', () => {
  // No context.__state, but a top-level state carries the fields (defensive fallback).
  const raw = { status: 'success', state: { terminalReason: 'halt', tokenUsage: TOKENS } };
  const f = extractRunFields(raw);
  assert.equal(f?.terminalReason, 'halt');
  assert.deepEqual(f?.tokenUsage, TOKENS);
});

test('extractRunFields: context.__state wins over defensive fallback containers', () => {
  const raw = {
    status: 'success',
    context: { __state: { terminalReason: 'completed' } },
    result: { terminalReason: 'non-acceptance' },
  };
  assert.equal(extractRunFields(raw)?.terminalReason, 'completed');
});

test('extractRunFields rejects a malformed tokenUsage (missing numeric fields → null)', () => {
  const raw = snapshot('success', { tokenUsage: { inputTokens: 1 } });
  assert.equal(extractRunFields(raw)?.tokenUsage, null);
});

test('CR-1 regression: a bail()ed non-acceptance snapshot maps to accepted:false', () => {
  // status='success' + terminalReason='non-acceptance' in context.__state — the exact shape a real
  // bail()ed run persists. Must NOT be reported as accepted (the false-success this endpoint prevents).
  const raw = snapshot('success', { terminalReason: 'non-acceptance' });
  const fields = extractRunFields(raw);
  assert.equal(fields?.terminalReason, 'non-acceptance');
  const res = mapRunStatus('r-bail', fields!);
  assert.equal(res.phase, 'terminal');
  assert.equal(res.accepted, false);
  assert.equal(res.inconclusive, false);
});

test('mapRunStatus reports an in-flight run as phase running, not accepted', () => {
  const res = mapRunStatus('r1', { status: 'running', terminalReason: null, tokenUsage: null });
  assert.equal(res.phase, 'running');
  assert.equal(res.accepted, false);
  assert.equal(res.inconclusive, false);
  assert.match(res.outcomeLabel, /in progress/i);
});

test('mapRunStatus: success + completed ⇒ terminal + accepted', () => {
  const res = mapRunStatus('r2', {
    status: 'success',
    terminalReason: 'completed',
    tokenUsage: TOKENS,
  });
  assert.equal(res.phase, 'terminal');
  assert.equal(res.accepted, true);
  assert.equal(res.terminalReason, 'completed');
  assert.deepEqual(res.tokenUsage, TOKENS);
});

test('mapRunStatus: success + non-acceptance ⇒ terminal, NOT accepted', () => {
  const res = mapRunStatus('r3', {
    status: 'success',
    terminalReason: 'non-acceptance',
    tokenUsage: null,
  });
  assert.equal(res.phase, 'terminal');
  assert.equal(res.accepted, false);
  assert.equal(res.inconclusive, false);
});

test('mapRunStatus: infra-error ⇒ terminal, inconclusive, not accepted', () => {
  const res = mapRunStatus('r4', {
    status: 'success',
    terminalReason: 'infra-error',
    tokenUsage: null,
  });
  assert.equal(res.accepted, false);
  assert.equal(res.inconclusive, true);
});

test('mapRunStatus: failed status with no reason ⇒ terminal, not accepted', () => {
  const res = mapRunStatus('r5', { status: 'failed', terminalReason: null, tokenUsage: null });
  assert.equal(res.phase, 'terminal');
  assert.equal(res.accepted, false);
});

test('TERMINAL_RUN_STATUSES covers the bail()-based success terminal', () => {
  assert.ok((TERMINAL_RUN_STATUSES as readonly string[]).includes('success'));
  assert.ok(!(TERMINAL_RUN_STATUSES as readonly string[]).includes('suspended'));
});
