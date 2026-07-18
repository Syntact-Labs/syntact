/**
 * task.124 (roadmap P1-7) — the supported trace-query path: resolve a single run's observability traces
 * by `runId`. The pure filter core lives here; the `scripts/trace-by-run.ts` CLI wires it to the runtime
 * composite store's `observability` domain (the DuckDB `local` store, or the Postgres backend). Together
 * they give an operator a headless, first-class way to pull a run's spans by id — the trace leg of the
 * log→trace→metric pivot.
 *
 * Read-only (ADR 0001). Pure + `@mastra/*`-free (the tolerant `TraceLike`/reader surface mirrors
 * `report.ts`: the precise `@mastra/core` span types are deeply re-exported and version-fragile) so its
 * co-located spec runs directly under `--experimental-strip-types`.
 */

/** Tolerant structural view of a listed root span — only the fields the query needs. */
export interface TraceLike {
  traceId?: string;
  name?: string;
  /** First-class span field in the observability schema (see @mastra/core observability tracing types). */
  runId?: string | null;
  spanType?: string;
  attributes?: Record<string, unknown> | null;
}

/**
 * Tolerant view of the observability reader — `listTraces` accepts a first-class `runId` filter and
 * returns its root-span array under `spans` (Mastra `ListTracesResponse`; verified against `@mastra/duckdb`,
 * which returns `{ pagination, spans }`). `perPage` must be a finite positive integer: the store coerces it
 * into a SQL `LIMIT` (`Number(false) === 0` → `LIMIT 0`; its zod schema rejects non-positive values), so
 * `false`/`0` return nothing — always pass a real page size.
 */
export interface ObservabilityTraceReader {
  listTraces(args: {
    filters?: { runId?: string | null };
    pagination: { page: number; perPage: number };
  }): Promise<{ spans?: TraceLike[] }>;
}

/**
 * Root-span page size. The observability store caps `perPage` at 100 (its zod schema rejects larger
 * values), so this is the max single-page size. A single run has very few root spans — typically one
 * workflow-run trace — and the `runId` filter is applied server-side, so one page of 100 returns a run's
 * full trace set with ample headroom (a run does not produce 100 separate traces).
 */
const RUN_TRACE_PAGE_SIZE = 100;

export interface RunTraceSummary {
  runId: string;
  traceCount: number;
  traces: { traceId?: string; name?: string; spanType?: string }[];
  /** Present only when the result is empty, unverifiable, or the query threw. */
  note?: string;
}

/**
 * Return the observability traces for `runId`. Queries the reader with the server-side `runId` filter,
 * then defensively narrows in-memory: when any returned trace carries a `runId`, keep only exact matches
 * (guards an adapter that ignores the filter); when NONE do (a degraded adapter that dropped the column),
 * trust the server-side filter and flag the result unverified. Never throws — a reader error becomes a
 * zero-count summary with a `note`.
 */
export async function queryRunTraces(
  reader: ObservabilityTraceReader,
  runId: string,
): Promise<RunTraceSummary> {
  if (!runId || runId.trim() === '') {
    return { runId, traceCount: 0, traces: [], note: 'no runId provided' };
  }
  try {
    const res = await reader.listTraces({
      filters: { runId },
      pagination: { page: 0, perPage: RUN_TRACE_PAGE_SIZE },
    });
    const all = res.spans ?? [];
    if (all.length === 0) {
      return { runId, traceCount: 0, traces: [], note: 'no traces found for this runId' };
    }
    const anyHasRunId = all.some((t) => typeof t.runId === 'string' && t.runId.length > 0);
    const traces = anyHasRunId ? all.filter((t) => t.runId === runId) : all;
    return {
      runId,
      traceCount: traces.length,
      traces: traces.map((t) => ({ traceId: t.traceId, name: t.name, spanType: t.spanType })),
      ...(anyHasRunId
        ? {}
        : { note: 'traces carry no runId field — returning server-filtered result unverified' }),
    };
  } catch (err) {
    return {
      runId,
      traceCount: 0,
      traces: [],
      note: `trace query failed: ${(err as Error).message}`,
    };
  }
}
