/**
 * task.125 — server-wide HTTP request metrics middleware.
 *
 * Times every request the Mastra server handles and folds it into the metrics registry
 * (`syntact_http_requests_total` + `syntact_http_request_duration_seconds`), so an operator gets request
 * rate, latency, and error-rate (the `status=~"5.."` share of the counter) for the whole `:4111` surface —
 * `/metrics`, `/api/*` (runs, agents), and Studio alike. Wired as `server.middleware` in `src/mastra/index.ts`.
 *
 * Kept `@mastra/core`-free (a STRUCTURAL {@link HttpMetricContext} view of the Hono context, not the concrete
 * `Context` type) so it — and its `.spec.ts` — load under `node --experimental-strip-types`, the same
 * constraint `run-metrics.ts`/`auth-backend.ts` honour. A Hono `Context` is a structural supertype-compatible
 * argument for the middleware (contravariant param), so this still slots into `server.middleware` untouched.
 *
 * Cardinality: the `route` label is the matched ROUTE PATTERN (`c.req.routePath`, e.g. `/runs/:id`), never the
 * concrete URL — see {@link normalizeRouteLabel}. An unmatched path (404 with no registered route, reported as
 * the `/*` catch-all) collapses to a single `unmatched` bucket, so a path-scanning flood cannot explode the
 * time-series database.
 */

import {
  normalizeRouteLabel,
  runMetrics,
  type HttpRequestObservation,
  type RunMetricsRegistry,
} from '../pipeline/agents/run-metrics.ts';

/** The minimal slice of a Hono request/response context this middleware reads. */
export interface HttpMetricContext {
  req: { method: string; path: string; routePath?: string };
  res?: { status?: number };
}

/**
 * Build the request observation from a (settled) context + measured duration. Pure — the unit-testable core.
 * The label uses the matched route PATTERN (`routePath`) whenever Hono reports one — including the `/*`
 * catch-all for an unmatched request, which {@link normalizeRouteLabel} collapses to a single `unmatched`
 * bucket (so a path-scanning flood can't explode cardinality). Only when `routePath` is genuinely absent
 * (a non-Hono/synthetic context) does it fall back to the normalised concrete path.
 *
 * `statusOverride` is REQUIRED for the error path: on an uncaught downstream throw the middleware records
 * during promise-rejection unwinding — BEFORE Hono's top-level `app.onError` assigns the 5xx — so `c.res` is
 * still the lazily-defaulted 200. Reading it there would book a thrown server error as `status="200"` and
 * silently undercount the error-rate metric. The caller passes `500` on the throw path; otherwise the settled
 * `c.res.status` is authoritative (a missing status records as `0`).
 */
export function httpRequestObservationFrom(
  c: HttpMetricContext,
  durationSeconds: number,
  statusOverride?: number,
): HttpRequestObservation {
  return {
    method: c.req.method,
    route: normalizeRouteLabel(c.req.routePath ?? c.req.path),
    status: statusOverride ?? c.res?.status ?? 0,
    durationSeconds,
  };
}

/**
 * Create the timing middleware. `registry`/`now` are injectable for tests; production uses the process-wide
 * `runMetrics` singleton and `Date.now`. The record runs in a `finally`, so a downstream throw still books the
 * request (it just propagates afterwards) — the metric never swallows an error, and never leaks an unrecorded
 * request.
 */
export function createHttpMetricsMiddleware(opts?: {
  registry?: RunMetricsRegistry;
  now?: () => number;
}) {
  const registry = opts?.registry ?? runMetrics;
  const now = opts?.now ?? Date.now;
  return async (c: HttpMetricContext, next: () => Promise<void>): Promise<void> => {
    const start = now();
    let threw = false;
    try {
      await next();
    } catch (err) {
      threw = true;
      throw err; // re-throw after booking below — Hono's onError still owns the response
    } finally {
      const durationSeconds = Math.max(0, (now() - start) / 1000);
      // On an uncaught throw, `c.res` is not yet the error response (onError runs after this unwinds), so
      // attribute it to the 5xx class explicitly; otherwise the settled status is authoritative. Coarse by
      // design: a handler that THROWS a 4xx HTTPException is booked as 500 too (we cannot see the eventual
      // onError status here) — an accepted trade-off, since uncaught throws are overwhelmingly server errors
      // and 4xx are returned as explicit `c.json(body, 4xx)` responses (captured correctly via the else path).
      registry.recordHttpRequest(
        httpRequestObservationFrom(c, durationSeconds, threw ? 500 : undefined),
      );
    }
  };
}

/** The process-wide middleware instance wired into `server.middleware`. */
export const httpMetricsMiddleware = createHttpMetricsMiddleware();
