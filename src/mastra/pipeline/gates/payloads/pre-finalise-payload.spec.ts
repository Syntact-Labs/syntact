import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildPreFinalisePayload } from './pre-finalise-payload.ts';
import type { DevelopStoryState } from '../../../pipelines/develop-story/state.ts';

/**
 * Story 13.3 — co-located unit spec for the pure `pre-finalise` payload builder.
 *
 * Strip-types-safe: `buildPreFinalisePayload` imports `./state` type-only (no `@mastra/core`), so this
 * runs under `node --experimental-strip-types`. Import WITH the `.ts` extension for the runner.
 * [Source: approval-decision.spec.ts:1-10 import-extension pattern]
 */

/** A minimal State stub — only the fields the builder reads matter; cast covers the rest. */
function stateWith(partial: Partial<DevelopStoryState>): DevelopStoryState {
  return partial as DevelopStoryState;
}

const SECRET_SHAPED = ['token', 'credential', 'secret', 'password'];

describe('buildPreFinalisePayload — Story 13.3', () => {
  test('echoes gate, prUrl and qaGate from State, with a non-empty dodSummary (AC1)', () => {
    const payload = buildPreFinalisePayload(
      stateWith({
        epicId: '13',
        storyId: '3',
        prUrl: 'https://github.com/acme/repo/pull/42',
        lastQaGate: 'PASS',
      }),
    );
    assert.equal(payload.gate, 'pre-finalise');
    assert.equal(payload.prUrl, 'https://github.com/acme/repo/pull/42');
    assert.equal(payload.qaGate, 'PASS');
    assert.equal(typeof payload.dodSummary, 'string');
    assert.ok((payload.dodSummary as string).length > 0, 'dodSummary should be non-empty');
    assert.match(
      payload.dodSummary as string,
      /PASS/,
      'dodSummary should mention the gate verdict',
    );
    assert.match(payload.dodSummary as string, /13\.3/, 'dodSummary should reference the story id');
  });

  test('tolerates absent prUrl/lastQaGate without throwing — qaGate falls back to NONE (AC1)', () => {
    const payload = buildPreFinalisePayload(stateWith({}));
    assert.equal(payload.gate, 'pre-finalise');
    assert.equal(payload.qaGate, 'NONE');
    assert.equal(payload.prUrl, undefined);
    assert.equal(typeof payload.dodSummary, 'string');
    assert.match(
      payload.dodSummary as string,
      /NONE/,
      'dodSummary should reflect the NONE fallback',
    );
    // storyRef collapses to the literal 'story' when both ids are absent.
    assert.match(payload.dodSummary as string, /Story story —/);
  });

  test('carries no secret-shaped key — structural NFR8 guard', () => {
    const payload = buildPreFinalisePayload(
      stateWith({
        epicId: '13',
        storyId: '3',
        prUrl: 'https://x.test/pr/1',
        lastQaGate: 'CONCERNS',
      }),
    );
    const keys = Object.keys(payload).map((k) => k.toLowerCase());
    for (const banned of SECRET_SHAPED) {
      assert.ok(!keys.includes(banned), `payload must not carry a '${banned}' key (NFR8)`);
    }
  });
});
