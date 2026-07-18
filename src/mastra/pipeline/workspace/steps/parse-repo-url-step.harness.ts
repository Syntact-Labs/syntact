/**
 * Verification harness for task.117 Phase 2 — `parse-repo-url-step` stamps the durable `state.startedAt`
 * anchor at run start and PRESERVES an existing value on re-entry (the write-once regression guard).
 *
 * NOT a `.spec.ts`: `parse-repo-url-step.ts` imports `createStep` from `@mastra/core/workflows`, which does
 * not load under `node --experimental-strip-types` (the repo's documented test-runner constraint — no step
 * has a `.spec.ts`). Run via:
 *
 *     npm run harness
 *     # or: node --import tsx --test src/mastra/pipeline/workspace/steps/parse-repo-url-step.harness.ts
 *
 * Drives the REAL `parseRepoUrlStep.execute` with stub `getInitData`/`state`/`setState`, capturing the
 * setState payload. The preserve leg is the one that actually matters: without the `??` guard a top-of-spine
 * cold re-entry (replay) would re-stamp `startedAt`, shortening both the duration metric and the
 * PIPELINE_MAX_DURATION_MS bound.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRepoUrlStep } from './parse-repo-url-step';

type ExecuteArgs = Parameters<typeof parseRepoUrlStep.execute>[0];

/** Drive execute with a given inbound `state`; return the captured setState payload (or null if not called). */
async function runStep(state: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  let captured: Record<string, unknown> | null = null;
  const args = {
    getInitData: () => ({ repoUrl: 'https://github.com/acme/widget', repoHost: 'github' }),
    state,
    setState: async (next: Record<string, unknown>) => {
      captured = next;
    },
  } as unknown as ExecuteArgs;
  const result = await parseRepoUrlStep.execute(args);
  assert.equal((result as { ok: boolean }).ok, true, 'parse should succeed for a valid github URL');
  return captured;
}

test('fresh run: state.startedAt is stamped with a parseable ISO timestamp', async () => {
  const captured = await runStep({});
  assert.ok(captured, 'setState was called');
  const startedAt = captured?.startedAt as string | undefined;
  assert.equal(typeof startedAt, 'string');
  assert.ok(Number.isFinite(Date.parse(startedAt as string)), 'startedAt is a valid ISO timestamp');
});

test('re-entry (replay): an existing state.startedAt is preserved unchanged — the write-once guard', async () => {
  const existing = '2026-07-16T10:00:00.000Z';
  const captured = await runStep({ startedAt: existing });
  assert.equal(captured?.startedAt, existing, 'startedAt must NOT be re-stamped on replay');
});
