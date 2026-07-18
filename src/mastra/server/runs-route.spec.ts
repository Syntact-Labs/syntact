// task.125 — HTTP-layer contract test for the task.122 job-intake routes, covering (1) the AUTH BOUNDARY
// posture — the runs routes inherit the global task.119 auth provider (they do NOT opt out) while /metrics
// does — and (2) the `POST /runs` envelope validation (400s). runs-route.ts now carries explicit `.ts`
// extensions on its local imports, so it loads under `node --experimental-strip-types` (its deps are all
// `@mastra/core`-free / zod-only). [test-runner-strip-types-constraints]
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { submitRunRoute, runStatusRoute } from './runs-route.ts';
import { metricsRoute } from './metrics-route.ts';

type RouteView = {
  path: string;
  method: string;
  requiresAuth?: boolean;
  handler: (c: unknown) => unknown;
};
const view = (r: unknown) => r as unknown as RouteView;

test('AUTH BOUNDARY: /metrics opts out (requiresAuth:false) but /api/* runs routes do NOT — they inherit global auth', () => {
  // The whole point of the task.119 seam: EVERYTHING under /api/* fail-closes under static-token auth, and
  // /metrics is the single documented exception. A run costs tokens + uses server CRED_*; it must never be
  // unauthenticated when auth is on. Asserting the runs routes never set `requiresAuth:false` guards that.
  assert.equal(view(metricsRoute).requiresAuth, false, '/metrics is the scrape-exemption');
  // The runs routes deliberately leave `requiresAuth` UNSET so they inherit the global task.119 provider —
  // asserting `=== undefined` (not merely `!== false`) pins that exact inherit posture, not just "didn't opt out".
  assert.equal(view(submitRunRoute).requiresAuth, undefined, 'POST /runs must inherit global auth');
  assert.equal(
    view(runStatusRoute).requiresAuth,
    undefined,
    'GET /runs/:id must inherit global auth',
  );
});

test('the runs routes are registered at the expected method + path', () => {
  assert.equal(view(submitRunRoute).path, '/runs');
  assert.equal(view(submitRunRoute).method, 'POST');
  assert.equal(view(runStatusRoute).path, '/runs/:id');
  assert.equal(view(runStatusRoute).method, 'GET');
});

/** Minimal Hono-context fake: a mastra stub (logger only), an injectable JSON body, and a captured c.json(). */
function submitContext(jsonImpl: () => Promise<unknown>) {
  const calls: Array<{ body: unknown; status: number }> = [];
  const logger = { error: () => {}, info: () => {} };
  return {
    calls,
    c: {
      get: (k: string) => (k === 'mastra' ? { getLogger: () => logger } : undefined),
      req: { json: jsonImpl },
      json: (body: unknown, status: number) => {
        calls.push({ body, status });
        return { body, status };
      },
    },
  };
}

test('POST /runs → 400 when the body is not valid JSON', async () => {
  const { c, calls } = submitContext(() => Promise.reject(new Error('not json')));
  await view(submitRunRoute).handler(c);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].status, 400);
});

test('POST /runs → 400 when the submission envelope is invalid (missing kind)', async () => {
  const { c, calls } = submitContext(() => Promise.resolve({ input: {} })); // no `kind`
  await view(submitRunRoute).handler(c);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].status, 400);
  assert.match(JSON.stringify(calls[0].body), /envelope/i);
});
