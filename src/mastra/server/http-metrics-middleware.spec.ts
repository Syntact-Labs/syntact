// task.125 — unit tests for the HTTP request metrics middleware. Imports nothing from `@mastra/core` (a
// structural HttpMetricContext view), so it runs under `node --experimental-strip-types --test`; the relative
// imports carry the explicit `.ts` extension for that runner. [test-runner-strip-types-constraints]
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createHttpMetricsMiddleware,
  httpRequestObservationFrom,
  type HttpMetricContext,
} from './http-metrics-middleware.ts';
import { createRunMetricsRegistry } from '../pipeline/agents/run-metrics.ts';

function ctx(
  over: Partial<{ method: string; path: string; routePath?: string; status: number }> = {},
): HttpMetricContext {
  return {
    req: { method: over.method ?? 'GET', path: over.path ?? '/metrics', routePath: over.routePath },
    res: { status: over.status ?? 200 },
  };
}

test('httpRequestObservationFrom prefers the matched route PATTERN over the concrete path', () => {
  const o = httpRequestObservationFrom(
    ctx({ method: 'GET', path: '/runs/abc-123', routePath: '/runs/:id', status: 200 }),
    0.1,
  );
  assert.equal(o.route, '/runs/:id'); // never the concrete /runs/abc-123 — cardinality guard
  assert.equal(o.method, 'GET');
  assert.equal(o.status, 200);
  assert.equal(o.durationSeconds, 0.1);
});

test('httpRequestObservationFrom falls back to the normalised concrete path when routePath is absent', () => {
  assert.equal(
    httpRequestObservationFrom(ctx({ path: '/metrics', routePath: undefined }), 0).route,
    '/metrics',
  );
  // An unmatched catch-all pattern collapses to the single `unmatched` bucket.
  assert.equal(
    httpRequestObservationFrom(ctx({ path: '/whatever', routePath: '/*' }), 0).route,
    'unmatched',
  );
});

test('a missing res.status records as status 0 (never throws)', () => {
  const o = httpRequestObservationFrom({ req: { method: 'GET', path: '/metrics' } }, 0.01);
  assert.equal(o.status, 0);
});

test('the middleware times next() and records exactly one request into the registry', async () => {
  const registry = createRunMetricsRegistry();
  let clock = 1000;
  const mw = createHttpMetricsMiddleware({ registry, now: () => clock });
  const c = ctx({ method: 'POST', path: '/runs', routePath: '/runs', status: 202 });
  await mw(c, async () => {
    clock += 250; // 250ms elapsed inside next()
  });
  const text = registry.render();
  assert.match(
    text,
    /^syntact_http_requests_total\{service="syntact",method="POST",route="\/runs",status="202"\} 1$/m,
  );
  assert.match(
    text,
    /^syntact_http_request_duration_seconds_sum\{service="syntact",method="POST",route="\/runs"\} 0.25$/m,
  );
});

test('an uncaught downstream throw is booked as status="500" (NOT the pre-onError c.res=200) then re-thrown', async () => {
  const registry = createRunMetricsRegistry();
  const mw = createHttpMetricsMiddleware({ registry, now: () => 0 });
  // Real error-path shape: Hono's onError has NOT run yet when our finally records, so c.res is still the
  // lazily-defaulted 200. The middleware must attribute the throw to the 5xx class itself — otherwise the
  // error-rate metric silently misses thrown server errors. (Regression guard for TASK-125-1.)
  const c = ctx({ method: 'GET', path: '/boom', routePath: '/boom', status: 200 });
  await assert.rejects(
    () =>
      mw(c, async () => {
        throw new Error('downstream');
      }),
    /downstream/,
  );
  assert.match(
    registry.render(),
    /^syntact_http_requests_total\{service="syntact",method="GET",route="\/boom",status="500"\} 1$/m,
  );
  // And it is NOT booked as 200 (the bug this guards against).
  assert.doesNotMatch(
    registry.render(),
    /^syntact_http_requests_total\{service="syntact",method="GET",route="\/boom",status="200"\}/m,
  );
});

test('httpRequestObservationFrom honours an explicit statusOverride over c.res.status', () => {
  assert.equal(httpRequestObservationFrom(ctx({ status: 200 }), 0.5, 500).status, 500);
});
