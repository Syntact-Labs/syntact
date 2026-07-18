/**
 * Task 82 — specs for the shared approval-gate resolver. Strip-types-safe: imports only the pure
 * `resolve-approval-gates.ts` (→ `approval-gates.ts`, zod-only), NO `@mastra/core`, so it runs under
 * `node --experimental-strip-types`. [project memory — test-runner-strip-types-constraints]
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveApprovalGates } from './resolve-approval-gates.ts';

describe('resolveApprovalGates', () => {
  it('returns [] when neither explicit nor env is set (autonomous baseline)', () => {
    assert.deepEqual(resolveApprovalGates(undefined, undefined), []);
  });

  it('returns [] for an empty / whitespace-only explicit value', () => {
    assert.deepEqual(resolveApprovalGates('', undefined), []);
    assert.deepEqual(resolveApprovalGates('   ', undefined), []);
  });

  it('parses a single gate', () => {
    assert.deepEqual(resolveApprovalGates('pre-finalise', undefined), ['pre-finalise']);
  });

  it('parses a comma list of multiple gates', () => {
    assert.deepEqual(resolveApprovalGates('review-clarifications,qa-clarifications', undefined), [
      'review-clarifications',
      'qa-clarifications',
    ]);
  });

  it('trims surrounding and inter-token whitespace', () => {
    assert.deepEqual(resolveApprovalGates('  pre-finalise ,  on-halt  ', undefined), [
      'pre-finalise',
      'on-halt',
    ]);
  });

  it('drops empty tokens from trailing / doubled commas', () => {
    assert.deepEqual(resolveApprovalGates('pre-finalise,,', undefined), ['pre-finalise']);
  });

  it('de-dupes repeated gates (first-seen order preserved)', () => {
    assert.deepEqual(resolveApprovalGates('pre-finalise,on-halt,pre-finalise', undefined), [
      'pre-finalise',
      'on-halt',
    ]);
  });

  it('falls back to env when explicit is undefined', () => {
    assert.deepEqual(resolveApprovalGates(undefined, 'pre-finalise'), ['pre-finalise']);
  });

  it('prefers explicit over env when both are set', () => {
    assert.deepEqual(resolveApprovalGates('on-halt', 'pre-finalise'), ['on-halt']);
  });

  it('treats an empty explicit string as "not supplied" and does NOT fall through to env', () => {
    // '' is falsy after trim ⇒ returns [] rather than reading env. This matches the CLI intent: an
    // explicitly-empty --gates value means "no gates", not "inherit the env default".
    assert.deepEqual(resolveApprovalGates('', 'pre-finalise'), []);
  });

  it('accepts all four canonical gate names', () => {
    assert.deepEqual(
      resolveApprovalGates(
        'review-clarifications,qa-clarifications,pre-finalise,on-halt',
        undefined,
      ),
      ['review-clarifications', 'qa-clarifications', 'pre-finalise', 'on-halt'],
    );
  });

  it('throws on an unknown gate name (fail-loud on misconfig)', () => {
    assert.throws(
      () => resolveApprovalGates('not-a-gate', undefined),
      /Unknown approval gate "not-a-gate"/,
    );
  });

  it('throws when one gate in a valid list is unknown', () => {
    assert.throws(
      () => resolveApprovalGates('pre-finalise,bogus', undefined),
      /Unknown approval gate "bogus"/,
    );
  });
});
