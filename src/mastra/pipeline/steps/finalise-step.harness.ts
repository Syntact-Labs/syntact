/**
 * Verification harness for task.111 (SC3) — the finalise step's shared `withStepInfraBoundary` wiring.
 * finalise is a representative NEW seam (one of the five wired this task); this harness proves it degrades
 * a structured-output flake to the graceful `infra-error` inconclusive terminal on BOTH pipelines (a story
 * run and a task run), instead of letting the throw propagate uncaught → `status=failed, terminalReason=null`.
 *
 * NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — `finalise-step.ts` imports
 * `@mastra/core/workflows` + `@mastra/core/agent`, which do not load under `node --experimental-strip-types`).
 * Run it via:
 *
 *     npm run harness         # node --import tsx --test "src/**\/*.harness.ts"
 *     # or directly:
 *     node --import tsx --test src/mastra/pipeline/steps/finalise-step.harness.ts
 *
 * Two scenarios drive the REAL `createFinaliseStep(finaliseAgent).execute` (approvalGates empty ⇒ the
 * pre-finalise gate is skipped, so the FIRST substantive action is the finalise model call → the boundary):
 *   A. EMPTY exhaustion on a STORY run — `.generate()` returns `{ object: undefined }` every attempt, so the
 *      real `generateStructured` exhausts and throws `EmptyStructuredOutputError`. Asserts the shared boundary
 *      catches it, `setState`s `terminalReason='infra-error'`, returns a valid halted `{ ok:false, … }` output,
 *      and `classifyRunOutcome('success','infra-error')` is INCONCLUSIVE (not accepted, not a substantive
 *      non-acceptance).
 *   B. TRANSPORT exhaustion on a TASK run — `.generate()` throws an ETIMEDOUT every attempt, so the outer
 *      `withTransportRetry` exhausts and rethrows the transport error. Same graceful infra-error degrade.
 * Together A+B cover both flake classes AND both pipelines (story + task).
 */

import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Agent } from '@mastra/core/agent';
import { classifyRunOutcome } from '../agents/run-outcome';
import { createFinaliseStep } from './finalise-step';

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-task111-finalise-'));

/** A finaliseAgent stub whose `.generate()` behaviour is caller-supplied (the real retry loop runs over it). */
function finaliseAgentStub(generate: () => Promise<{ object?: unknown; text?: string }>): Agent {
  return { generate: async () => generate() } as unknown as Agent;
}

/** A read/WRITE requestContext — `.get('workingDir')` (repoRoot) + get/set (token accounting on a returned result). */
function stubRequestContext(workingDir: string) {
  const store = new Map<string, unknown>([['workingDir', workingDir]]);
  return {
    get: (key: string) => store.get(key),
    set: (key: string, value: unknown) => {
      store.set(key, value);
    },
  } as unknown as Parameters<ReturnType<typeof createFinaliseStep>['execute']>[0]['requestContext'];
}

/** Drive the REAL finalise execute with the given agent + work-item kind; capture the last setState payload. */
function makeExecuteArgs(finaliseAgent: Agent, kind: 'story' | 'task') {
  const captured: { state?: Record<string, unknown> } = {};
  const docPath = path.join(tmpRoot, `${kind}.finalise.md`);
  writeFileSync(
    docPath,
    '# Doc\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
    'utf8',
  );
  const step = createFinaliseStep(finaliseAgent);
  const run = () =>
    step.execute({
      state: {
        resolvedWorkItemFile: docPath,
        workItemKind: kind,
        approvalGates: [], // pre-finalise gate inactive → straight to the model call
        epicId: kind === 'story' ? '111' : '',
        workItemId: '1',
        storyId: '1',
      },
      setState: async (s: Record<string, unknown>) => {
        captured.state = s;
      },
      requestContext: stubRequestContext(tmpRoot),
      suspend: async () => {
        throw new Error('suspend must NOT be called on the infra-error degrade path');
      },
      bail: () => {
        throw new Error(
          'bail must NOT be called — infra-error is a preserve-RETURN, not a teardown',
        );
      },
      resumeData: undefined,
      runId: 'task111-finalise-harness',
    } as never) as Promise<{ ok: boolean; blockingIssues?: string[] }>;
  return { run, captured };
}

// ───────────── Scenario A — EMPTY exhaustion on a STORY run → graceful infra-error terminal ─────────────
test('task.111 / finalise A — empty-object exhaustion (story) degrades to terminalReason=infra-error + inconclusive', async () => {
  let calls = 0;
  const { run, captured } = makeExecuteArgs(
    finaliseAgentStub(async () => {
      calls++;
      return { object: undefined };
    }),
    'story',
  );

  const result = await run();

  assert.ok(calls >= 1, 'the finalise agent was actually invoked');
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
    'setState persisted terminalReason=infra-error (NOT null / non-acceptance)',
  );
  // The reconciled operator verdict is INCONCLUSIVE — not accepted, not a substantive non-acceptance.
  const outcome = classifyRunOutcome('success', String(captured.state?.terminalReason));
  assert.equal(
    outcome.inconclusive,
    true,
    'classifyRunOutcome treats an infra-error finalise as inconclusive',
  );
  assert.equal(outcome.accepted, false, 'an inconclusive run is never accepted');
});

// ───────────── Scenario B — TRANSPORT exhaustion on a TASK run → graceful infra-error terminal ─────────────
test('task.111 / finalise B — transport exhaustion (task) degrades to terminalReason=infra-error + inconclusive', async () => {
  let calls = 0;
  const { run, captured } = makeExecuteArgs(
    finaliseAgentStub(async () => {
      calls++;
      const err = new Error('read ETIMEDOUT');
      (err as { code?: string }).code = 'ETIMEDOUT';
      throw err;
    }),
    'task',
  );

  const result = await run();

  assert.ok(calls >= 1, 'the finalise agent was actually invoked');
  assert.equal(
    result.ok,
    false,
    'transport exhaustion returns a blocking (halted) outcome, not a throw',
  );
  assert.equal(
    captured.state?.terminalReason,
    'infra-error',
    'the shared boundary persisted terminalReason=infra-error for a transport exhaustion on a task run',
  );
  const outcome = classifyRunOutcome('success', String(captured.state?.terminalReason));
  assert.equal(
    outcome.inconclusive,
    true,
    'classifyRunOutcome treats an infra-error finalise as inconclusive',
  );
});
