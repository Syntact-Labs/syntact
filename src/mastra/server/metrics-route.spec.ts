// task.125 — HTTP-layer contract test for `GET /metrics`. `@mastra/core/server`'s `registerApiRoute` loads
// under `node --experimental-strip-types` (it is a plain route-descriptor factory), and metrics-route.ts now
// carries the explicit `.ts` extension on its registry import, so this spec runs in the CI `npm test` glob.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { metricsRoute } from './metrics-route.ts';

/** Capture a Hono-style `c.text(body, status, headers)` call. */
function captureContext() {
  const calls: Array<{ body: string; status: number; headers?: Record<string, string> }> = [];
  return {
    calls,
    c: {
      text(body: string, status: number, headers?: Record<string, string>) {
        calls.push({ body, status, headers });
        return { body, status, headers };
      },
    },
  };
}

test('metricsRoute is GET /metrics with requiresAuth:false (the deliberate scrape-exemption posture)', () => {
  const r = metricsRoute as unknown as { path: string; method: string; requiresAuth?: boolean };
  assert.equal(r.path, '/metrics');
  assert.equal(r.method, 'GET');
  // task.117/task.125 contract: /metrics is the ONE route that opts OUT of the global task.119 auth provider
  // (Prometheus scrape clients can't do interactive/SSO auth). Asserting `=== false` guards against a silent
  // regression to the framework default (requiresAuth defaults to TRUE), which would break scraping.
  assert.equal(r.requiresAuth, false);
});

test('the handler serves Prometheus text exposition (v0.0.4 content-type, 200) including the §2 + task.125 metrics', () => {
  const { c, calls } = captureContext();
  const handler = (metricsRoute as unknown as { handler: (c: unknown) => unknown }).handler;
  handler(c);
  assert.equal(calls.length, 1);
  const { body, status, headers } = calls[0];
  assert.equal(status, 200);
  assert.equal(headers?.['Content-Type'], 'text/plain; version=0.0.4; charset=utf-8');
  // The exposition always carries the four §2 metric declarations …
  assert.match(body, /^# TYPE syntact_pipeline_run_tokens_total counter$/m);
  assert.match(body, /^# TYPE syntact_pipeline_run_terminal_total counter$/m);
  // … and the task.125 operational surface.
  assert.match(body, /^# TYPE syntact_pipeline_runs_in_flight gauge$/m);
  assert.match(body, /^# TYPE syntact_http_requests_total counter$/m);
  assert.match(body, /^# TYPE syntact_http_request_duration_seconds histogram$/m);
  assert.match(body, /^# TYPE syntact_pipeline_stage_duration_seconds histogram$/m);
});
