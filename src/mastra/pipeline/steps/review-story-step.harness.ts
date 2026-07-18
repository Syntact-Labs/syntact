/**
 * Verification harness for task.110 (SC3) — the review-story step's new empty-structured-output catch
 * boundary that degrades a transient EMPTY-object exhaustion to the graceful `infra-error` terminal
 * (instead of an uncaught throw → `status=failed, terminalReason=null`, the 2026-07-12 cross-family eval
 * crash at `step.review-story`).
 *
 * NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — `review-story-step.ts` imports
 * `@mastra/core/workflows` + `@mastra/core/agent`, which do not load under `node --experimental-strip-types`).
 * Run it via:
 *
 *     npm run harness         # node --import tsx --test "src/**\/*.harness.ts"
 *     # or directly:
 *     node --import tsx --test src/mastra/pipeline/steps/review-story-step.harness.ts
 *
 * Two scenarios drive the REAL `createReviewStep(reviewAgent).execute`:
 *   A. Empty exhaustion → the reviewAgent's `.generate()` returns `{ object: undefined }` every attempt, so
 *      the real `generateStructured` exhausts and throws the classified `EmptyStructuredOutputError`. Asserts
 *      the new boundary catches it, `setState`s `terminalReason='infra-error'`, and returns a valid halted
 *      output `{ ok: false, blockingIssues:[…] }` — NOT a propagated throw (terminalReason=null).
 *   B. Schema-invalid exhaustion (a genuine bad-shape bug) at the SAME seam still FAILS FAST — the
 *      `.generate()` throws a ZodError every attempt, so `generateStructured` exhausts with the ordinary
 *      "structured-output validation failed" error, which the boundary must RETHROW unchanged (never mask
 *      a real defect as a transient flake). Asserts `execute` rejects.
 *   C. task.111 (SC2 WIDENING) — a TRANSPORT exhaustion at the SAME seam now ALSO degrades to infra-error.
 *      task.110's inline boundary caught EMPTY only and rethrew transport; the shared `withStepInfraBoundary`
 *      helper catches BOTH, so a transport blackout past the bounded transport-retry now degrades gracefully
 *      here too. `.generate()` throws an ETIMEDOUT every attempt → `withTransportRetry` exhausts (this drives
 *      the production call site, which injects no transport clock, so it sleeps the real ~3.5s bounded
 *      backoff — the documented slow-path harness per task.111 SC6c; left as-is rather than threading a
 *      test clock through the production step). Asserts terminalReason=infra-error, not a propagated throw.
 */

import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Agent } from '@mastra/core/agent';
import { createReviewStep } from './review-story-step';

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-task110-harness-'));

/**
 * A reviewAgent stub whose `.generate()` behaviour is caller-supplied. The real
 * `generateStructuredResilient` → `generateStructured` retry loop runs over it, so returning an empty
 * object N times genuinely exercises the exhaustion path that throws `EmptyStructuredOutputError`.
 */
function reviewAgentStub(generate: () => Promise<{ object?: unknown; text?: string }>): Agent {
  return { generate: async () => generate() } as unknown as Agent;
}

/** Minimal requestContext stub — needs `get('workingDir')` (repoRoot) + get/set (token accounting). */
function stubRequestContext(workingDir: string) {
  const store = new Map<string, unknown>([['workingDir', workingDir]]);
  return {
    get: (key: string) => store.get(key),
    set: (key: string, value: unknown) => {
      store.set(key, value);
    },
  } as unknown as Parameters<ReturnType<typeof createReviewStep>['execute']>[0]['requestContext'];
}

/** Build the execute() arg bag, capturing the last setState payload. */
function makeExecuteArgs(reviewAgent: Agent) {
  const captured: { state?: Record<string, unknown> } = {};
  const step = createReviewStep(reviewAgent, 'story');
  const run = () =>
    step.execute({
      state: {
        resolvedWorkItemFile: path.join(tmpRoot, 'story.1.1.example.md'),
        approvalGates: [], // gate inactive → no suspend
        epicId: '1',
        workItemId: '1.1',
      },
      setState: async (s: Record<string, unknown>) => {
        captured.state = s;
      },
      requestContext: stubRequestContext(tmpRoot),
      suspend: async () => {
        throw new Error('suspend must NOT be called on the infra-error / fail-fast paths');
      },
      resumeData: undefined,
      runId: 'task110-harness-run',
    } as never) as Promise<{ ok: boolean; blockingIssues?: string[] }>;
  return { run, captured };
}

// ─────────────────── Scenario A — empty exhaustion → graceful infra-error terminal ───────────────────
test('task.110 / A — review-story empty-object exhaustion degrades to terminalReason=infra-error (not null)', async () => {
  // `.generate()` returns an empty structured output on every attempt → the real generateStructured
  // exhausts its retries and throws EmptyStructuredOutputError, which the step boundary must catch.
  let calls = 0;
  const { run, captured } = makeExecuteArgs(
    reviewAgentStub(async () => {
      calls++;
      return { object: undefined };
    }),
  );

  const result = await run();

  assert.ok(calls >= 1, 'the review agent was actually invoked');
  assert.equal(
    result.ok,
    false,
    'empty exhaustion returns a blocking (halted) outcome, not a throw',
  );
  assert.ok(
    (result.blockingIssues?.[0] ?? '').includes('infra-error'),
    'blockingIssues explains the inconclusive infra-error degrade',
  );
  assert.equal(
    captured.state?.terminalReason,
    'infra-error',
    'setState persisted terminalReason=infra-error (the inconclusive third class), NOT null',
  );
});

// ─────────────────── Scenario B — schema-invalid exhaustion still fails fast ───────────────────
test('task.110 / B — a schema-invalid exhaustion at the same seam FAILS FAST (boundary does not swallow it)', async () => {
  // `.generate()` throws a ZodError every attempt → generateStructured exhausts with the ordinary
  // "structured-output validation failed" error (NOT EmptyStructuredOutputError). The boundary catches
  // only the empty class, so this must rethrow — a genuine bad-shape bug is never masked as a flake.
  let calls = 0;
  const { run, captured } = makeExecuteArgs(
    reviewAgentStub(async () => {
      calls++;
      const err = new Error('expected object, received undefined');
      (err as { name: string }).name = 'ZodError';
      throw err;
    }),
  );

  await assert.rejects(run, /structured-output validation failed/);
  assert.ok(calls >= 1, 'the review agent was actually invoked');
  assert.notEqual(
    captured.state?.terminalReason,
    'infra-error',
    'a schema-invalid failure must NOT be degraded to infra-error',
  );
});

// ── Scenario C — task.111 (SC2 widening) — transport exhaustion now ALSO degrades to infra-error ──
test('task.111 / C — review-story transport exhaustion degrades to terminalReason=infra-error (widening; was rethrown under task.110)', async () => {
  // `.generate()` throws a transport error (ETIMEDOUT) every attempt → the outer withTransportRetry
  // exhausts its bounded retries and rethrows the last transport error. Under task.110 the empty-only
  // boundary rethrew that (uncaught → terminalReason=null); the shared both-catching helper now degrades
  // it to the graceful infra-error terminal, unifying this seam with qa-loop-body. [task.111 SC2]
  let calls = 0;
  const { run, captured } = makeExecuteArgs(
    reviewAgentStub(async () => {
      calls++;
      const err = new Error('read ETIMEDOUT');
      (err as { code?: string }).code = 'ETIMEDOUT';
      throw err;
    }),
  );

  const result = await run();

  assert.ok(calls >= 1, 'the review agent was actually invoked');
  assert.equal(
    result.ok,
    false,
    'transport exhaustion returns a blocking (halted) outcome, not a throw',
  );
  assert.ok(
    (result.blockingIssues?.[0] ?? '').includes('infra-error'),
    'blockingIssues explains the inconclusive infra-error degrade',
  );
  assert.equal(
    captured.state?.terminalReason,
    'infra-error',
    'the widened boundary persisted terminalReason=infra-error for a transport exhaustion too',
  );
});
