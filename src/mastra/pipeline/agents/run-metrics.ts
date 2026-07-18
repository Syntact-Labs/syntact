/**
 * Pure, `@mastra/core`-free in-memory metrics registry + Prometheus text-exposition formatter (task.117,
 * extended by task.125).
 *
 * Serves the four §2 metrics of `docs/deployment/observability-metrics-contract.md` PLUS the task.125
 * operational surface (HTTP request/latency, an in-flight-run gauge, per-stage timing) as Prometheus text so
 * a Prometheus-compatible backend can scrape `GET /metrics`. The registry is an in-process singleton the
 * terminal-emit hook (`factory/metrics-hooks.ts`), the job-intake seam (`job-intake/submit-run.ts`), and the
 * HTTP middleware (`server/http-metrics-middleware.ts`) increment, and the route (`server/metrics-route.ts`)
 * renders. Counters reset on process restart — normal Prometheus semantics that `rate()` handles natively.
 *
 * Deliberately hand-writes the exposition format rather than adding a metrics client: §6 of the contract
 * objected to coupling the framework to a Prometheus *library*, which a hand-written formatter avoids
 * entirely (the text format is a stable wire format — §2 carries a worked example). Zero `@mastra/core`
 * import, mirroring its pure siblings `run-outcome.ts` / `usage-accounting.ts`, so it loads under the
 * `node --experimental-strip-types` test runner. Its relative import therefore carries the explicit `.ts`
 * extension (the `cleanup.ts` pattern). [Source: project memory — test-runner-strip-types-constraints]
 *
 * task.125 stability contract: the four §2 metrics keep their exact names, labels, bucket layout, and render
 * ORDER (they render FIRST, unchanged); the new metrics are appended AFTER them, so an existing scrape parse
 * is byte-compatible for the §2 surface.
 */

import { classifyRunOutcome } from './run-outcome.ts';

/** §2 label vocabulary — copied verbatim from the contract table (a versioned interface). */
export type MetricKind = 'story' | 'task';
export type MetricOutcome = 'accepted' | 'non-accepted' | 'inconclusive';

/**
 * One finished run's observation. All four §2 metrics derive from this single record.
 *
 * The two histogram inputs are nullable: `null` means "no genuine source signal — do NOT observe", never a
 * synthetic `0`. `durationSeconds` is `null` for a terminal reached before `state.startedAt` was stamped;
 * `qaCycles` is `null` when the run halted before QA (`qaCycleCount === 0`/unset). `recordRun` still
 * increments the token + terminal COUNTERS for such a run, but skips the histogram observation — a
 * fabricated `0` would pollute the very `_count` / low-bucket population that §3's `histogram_quantile`
 * alerts and §5's p95 derivation read. An absent observation is honest; a `0` is a lie.
 */
export interface RunObservation {
  kind: MetricKind;
  outcome: MetricOutcome;
  /** The exact `terminalReason` string (§2 `reason` label). */
  reason: string;
  totalTokens: number;
  durationSeconds: number | null;
  qaCycles: number | null;
}

/** task.125 — one served HTTP request, folded into the request counter + latency histogram. */
export interface HttpRequestObservation {
  /** HTTP method (GET/POST/…); already a bounded set. */
  method: string;
  /** Route label — the matched PATTERN, not the concrete URL (see {@link normalizeRouteLabel}). */
  route: string;
  /** Numeric HTTP status; stored as a string label so `status=~"5.."` PromQL selects the error class. */
  status: number;
  /** Wall-clock request duration in seconds; a negative/NaN value skips the histogram observation. */
  durationSeconds: number;
}

/** task.125 — one per-stage wall-clock duration (from `stage-events.ts`'s `stageDurations`), in milliseconds. */
export interface StageDurationObservation {
  stage: string;
  durationMs: number;
}

/** §3's alerts reference `le="4"`/`le="5"`; the `6` bucket covers the observed `{4,5,6}` tail (§3). */
const QA_CYCLE_BUCKETS = [1, 2, 3, 4, 5, 6] as const;
/** Runs are minutes-scale; spread across the observed band with headroom past the 45min mark. */
const DURATION_BUCKETS = [30, 60, 120, 300, 600, 1200, 1800, 2700, 3600] as const;
/** task.125 — HTTP request latency (seconds): sub-ms scrape to multi-second run-submit, standard spread. */
const HTTP_DURATION_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] as const;
/** task.125 — per-stage wall-clock (seconds): pipeline stages run seconds-to-minutes, headroom past 20min. */
const STAGE_DURATION_BUCKETS = [1, 5, 15, 30, 60, 120, 300, 600, 1200] as const;

/** The constant resource label present on every series (matches `serviceName: 'syntact'` in index.ts). */
const SERVICE_LABEL: readonly [string, string] = ['service', 'syntact'];

interface HistogramState {
  /** Cumulative counts aligned to the bucket array: `counts[i]` = observations with value ≤ `buckets[i]`. */
  counts: number[];
  sum: number;
  count: number;
}

interface CounterEntry<L> {
  labels: L;
  value: number;
}
interface HistogramEntry<L> {
  labels: L;
  hist: HistogramState;
}

type OutcomeLabels = { kind: MetricKind; outcome: MetricOutcome };
type ReasonLabels = { kind: MetricKind; reason: string };
type KindLabels = { kind: MetricKind };
type HttpLabels = { method: string; route: string; status: string };
type HttpDurationLabels = { method: string; route: string };
type StageLabels = { kind: MetricKind; stage: string };

export interface RunMetricsRegistry {
  recordRun(obs: RunObservation): void;
  /** task.125 — in-flight-run gauge: increment when a server-hosted run is dispatched. */
  recordRunStart(): void;
  /** task.125 — in-flight-run gauge: decrement when that run settles (clamped at 0; leak-free). */
  recordRunEnd(): void;
  /** task.125 — fold one served HTTP request into the request counter + latency histogram. */
  recordHttpRequest(obs: HttpRequestObservation): void;
  /** task.125 — fold a finished run's per-stage durations into the stage-timing histogram. */
  recordStageDurations(kind: MetricKind, durations: readonly StageDurationObservation[]): void;
  render(): string;
  /** Tests only — never called by production code. */
  reset(): void;
}

/**
 * Prometheus requires `\`, `"` and newline escaped in label *values*. `reason` is enum-derived today so
 * nothing currently needs escaping, but this is defensive: it stops a future non-enum label from silently
 * emitting a corrupt scrape. (task.125: the HTTP `route` label is normalised to a bounded pattern, so it too
 * never carries a raw value that needs escaping — but the defence applies uniformly.)
 */
export function escapeLabelValue(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

/**
 * task.125 — bound the HTTP `route` label's cardinality: prefer Hono's matched route PATTERN (`/runs/:id`),
 * NEVER the concrete URL (`/runs/abc-123…`), which would mint a fresh series per run id and blow up the
 * time-series database. An absent/blank/wildcard pattern (a 404 to no registered route, or the catch-all)
 * collapses to a single `fallback` bucket so an unmatched-path flood can't explode cardinality either.
 */
export function normalizeRouteLabel(routePath: string | undefined, fallback = 'unmatched'): string {
  const r = routePath?.trim();
  if (!r || r === '/*' || r === '*') return fallback;
  return r; // a concrete pattern (incl. the root '/') passes through unchanged
}

/** Render an ordered label list to `{k="v",...}`; `le`, where present, is passed LAST by the caller. */
function renderLabels(labels: ReadonlyArray<readonly [string, string]>): string {
  return `{${labels.map(([k, v]) => `${k}="${escapeLabelValue(v)}"`).join(',')}}`;
}

function newHistogram(bucketCount: number): HistogramState {
  return { counts: new Array(bucketCount).fill(0), sum: 0, count: 0 };
}

/** Fold one observation into a cumulative-bucket histogram. Buckets are ascending, so counts stay monotonic. */
function observe(hist: HistogramState, buckets: readonly number[], value: number): void {
  hist.count += 1;
  hist.sum += value;
  for (let i = 0; i < buckets.length; i += 1) {
    if (value <= buckets[i]) hist.counts[i] += 1;
  }
}

/**
 * Map the reconciled run outcome to the coarse §2 `outcome` label. Checks `inconclusive` FIRST:
 * `classifyRunOutcome` returns `accepted:false` AND `inconclusive:true` for `infra-error`/`budget-exceeded`,
 * so testing `accepted` first would mislabel them `non-accepted` — the exact accept-rate pollution task.96
 * and task.105 each went out of their way to prevent.
 */
export function toMetricOutcome(status: string, terminalReason: string | undefined): MetricOutcome {
  const o = classifyRunOutcome(status, terminalReason);
  if (o.inconclusive) return 'inconclusive';
  return o.accepted ? 'accepted' : 'non-accepted';
}

/** Generic counter renderer: `# HELP`/`# TYPE` then one line per label-set (sorted for deterministic output). */
function renderCounter<L>(
  name: string,
  help: string,
  entries: Map<string, CounterEntry<L>>,
  labelPairs: (l: L) => ReadonlyArray<readonly [string, string]>,
): string {
  let out = `# HELP ${name} ${help}\n# TYPE ${name} counter\n`;
  for (const key of [...entries.keys()].sort()) {
    const e = entries.get(key)!;
    out += `${name}${renderLabels([SERVICE_LABEL, ...labelPairs(e.labels)])} ${e.value}\n`;
  }
  return out;
}

/** Generic histogram renderer: `_bucket` (cumulative + `+Inf`), `_sum`, `_count`; `le` is always the last label. */
function renderHistogram<L>(
  name: string,
  help: string,
  entries: Map<string, HistogramEntry<L>>,
  buckets: readonly number[],
  labelPairs: (l: L) => ReadonlyArray<readonly [string, string]>,
): string {
  let out = `# HELP ${name} ${help}\n# TYPE ${name} histogram\n`;
  for (const key of [...entries.keys()].sort()) {
    const { labels, hist } = entries.get(key)!;
    const base = [SERVICE_LABEL, ...labelPairs(labels)];
    for (let i = 0; i < buckets.length; i += 1) {
      out += `${name}_bucket${renderLabels([...base, ['le', String(buckets[i])]])} ${hist.counts[i]}\n`;
    }
    out += `${name}_bucket${renderLabels([...base, ['le', '+Inf']])} ${hist.count}\n`;
    out += `${name}_sum${renderLabels(base)} ${hist.sum}\n`;
    out += `${name}_count${renderLabels(base)} ${hist.count}\n`;
  }
  return out;
}

/**
 * Gauge renderer. Emits `# HELP`/`# TYPE` ALWAYS, but the value series ONLY once the gauge has been touched.
 * A never-touched gauge stays series-less so the empty-registry render carries no data lines (mirrors the
 * counters/histograms, which emit no series when their maps are empty) — a currently-0-but-used gauge still
 * reports `0`, which is the honest, leak-detectable value.
 */
function renderGauge(name: string, help: string, touched: boolean, value: number): string {
  let out = `# HELP ${name} ${help}\n# TYPE ${name} gauge\n`;
  if (touched) out += `${name}${renderLabels([SERVICE_LABEL])} ${value}\n`;
  return out;
}

export function createRunMetricsRegistry(): RunMetricsRegistry {
  const tokens = new Map<string, CounterEntry<OutcomeLabels>>();
  const terminals = new Map<string, CounterEntry<ReasonLabels>>();
  const duration = new Map<string, HistogramEntry<OutcomeLabels>>();
  const qaCycles = new Map<string, HistogramEntry<KindLabels>>();
  // task.125 additions.
  const httpRequests = new Map<string, CounterEntry<HttpLabels>>();
  const httpDuration = new Map<string, HistogramEntry<HttpDurationLabels>>();
  const stageDuration = new Map<string, HistogramEntry<StageLabels>>();
  let inFlight = 0;
  let inFlightTouched = false;

  const recordRun = (obs: RunObservation): void => {
    // Counters — always increment (a null histogram signal does NOT withhold these).
    const tokKey = `${obs.kind}|${obs.outcome}`;
    const tok = tokens.get(tokKey) ?? {
      labels: { kind: obs.kind, outcome: obs.outcome },
      value: 0,
    };
    tok.value += obs.totalTokens;
    tokens.set(tokKey, tok);

    const termKey = `${obs.kind}|${obs.reason}`;
    const term = terminals.get(termKey) ?? {
      labels: { kind: obs.kind, reason: obs.reason },
      value: 0,
    };
    term.value += 1;
    terminals.set(termKey, term);

    // Histograms — observe ONLY when the source signal is genuinely present (null ⇒ skip, never a synthetic 0).
    if (obs.durationSeconds !== null) {
      const durKey = `${obs.kind}|${obs.outcome}`;
      const dur =
        duration.get(durKey) ??
        ({
          labels: { kind: obs.kind, outcome: obs.outcome },
          hist: newHistogram(DURATION_BUCKETS.length),
        } as HistogramEntry<OutcomeLabels>);
      observe(dur.hist, DURATION_BUCKETS, obs.durationSeconds);
      duration.set(durKey, dur);
    }
    if (obs.qaCycles !== null) {
      const qaKey = `${obs.kind}`;
      const qa =
        qaCycles.get(qaKey) ??
        ({
          labels: { kind: obs.kind },
          hist: newHistogram(QA_CYCLE_BUCKETS.length),
        } as HistogramEntry<KindLabels>);
      observe(qa.hist, QA_CYCLE_BUCKETS, obs.qaCycles);
      qaCycles.set(qaKey, qa);
    }
  };

  // task.125 — in-flight gauge. `recordRunStart`/`recordRunEnd` are called SYMMETRICALLY around a
  // server-hosted background run (`job-intake/submit-run.ts` increments before `run.start()`, decrements in a
  // `.finally()`), so the gauge is leak-free by construction. The clamp is defence-in-depth: a decrement with
  // no matching increment (e.g. a Studio `start-async` run that never went through the intake seam) can never
  // drive the gauge negative — it saturates at 0.
  const recordRunStart = (): void => {
    inFlight += 1;
    inFlightTouched = true;
  };
  const recordRunEnd = (): void => {
    inFlight = Math.max(0, inFlight - 1);
    inFlightTouched = true;
  };

  const recordHttpRequest = (o: HttpRequestObservation): void => {
    const status = String(o.status);
    const cKey = `${o.method}|${o.route}|${status}`;
    const c = httpRequests.get(cKey) ?? {
      labels: { method: o.method, route: o.route, status },
      value: 0,
    };
    c.value += 1;
    httpRequests.set(cKey, c);
    // Latency is keyed WITHOUT status (the histogram measures how long, not the outcome class); a NaN/negative
    // duration (unclocked request) skips the observation rather than fabricating a 0-second bucket entry.
    if (Number.isFinite(o.durationSeconds) && o.durationSeconds >= 0) {
      const hKey = `${o.method}|${o.route}`;
      const h =
        httpDuration.get(hKey) ??
        ({
          labels: { method: o.method, route: o.route },
          hist: newHistogram(HTTP_DURATION_BUCKETS.length),
        } as HistogramEntry<HttpDurationLabels>);
      observe(h.hist, HTTP_DURATION_BUCKETS, o.durationSeconds);
      httpDuration.set(hKey, h);
    }
  };

  const recordStageDurations = (
    kind: MetricKind,
    durations: readonly StageDurationObservation[],
  ): void => {
    for (const d of durations) {
      if (!Number.isFinite(d.durationMs) || d.durationMs < 0) continue; // skip un-anchored/negative gaps
      const key = `${kind}|${d.stage}`;
      const h =
        stageDuration.get(key) ??
        ({
          labels: { kind, stage: d.stage },
          hist: newHistogram(STAGE_DURATION_BUCKETS.length),
        } as HistogramEntry<StageLabels>);
      observe(h.hist, STAGE_DURATION_BUCKETS, d.durationMs / 1000);
      stageDuration.set(key, h);
    }
  };

  const render = (): string => {
    const outcomePairs = (l: OutcomeLabels): ReadonlyArray<readonly [string, string]> => [
      ['kind', l.kind],
      ['outcome', l.outcome],
    ];
    const reasonPairs = (l: ReasonLabels): ReadonlyArray<readonly [string, string]> => [
      ['kind', l.kind],
      ['reason', l.reason],
    ];
    const kindPairs = (l: KindLabels): ReadonlyArray<readonly [string, string]> => [
      ['kind', l.kind],
    ];
    const httpPairs = (l: HttpLabels): ReadonlyArray<readonly [string, string]> => [
      ['method', l.method],
      ['route', l.route],
      ['status', l.status],
    ];
    const httpDurationPairs = (l: HttpDurationLabels): ReadonlyArray<readonly [string, string]> => [
      ['method', l.method],
      ['route', l.route],
    ];
    const stagePairs = (l: StageLabels): ReadonlyArray<readonly [string, string]> => [
      ['kind', l.kind],
      ['stage', l.stage],
    ];

    return (
      // ── The four §2 metrics — UNCHANGED names/labels/order (render FIRST for scrape byte-compatibility). ──
      renderCounter(
        'syntact_pipeline_run_tokens_total',
        'Cumulative model tokens spent by finished pipeline runs.',
        tokens,
        outcomePairs,
      ) +
      renderHistogram(
        'syntact_pipeline_run_duration_seconds',
        'Wall-clock duration of finished pipeline runs, in seconds.',
        duration,
        DURATION_BUCKETS,
        outcomePairs,
      ) +
      renderHistogram(
        'syntact_pipeline_qa_cycles',
        'QA-loop cycles per finished run (bounded by MAX_QA_CYCLES=5).',
        qaCycles,
        QA_CYCLE_BUCKETS,
        kindPairs,
      ) +
      renderCounter(
        'syntact_pipeline_run_terminal_total',
        'Finished runs by terminal reason.',
        terminals,
        reasonPairs,
      ) +
      // ── task.125 operational metrics — APPENDED after the §2 surface. ──
      renderGauge(
        'syntact_pipeline_runs_in_flight',
        'Pipeline runs currently executing in this server process. Server-hosted runs only (CLI runs execute ' +
          'out-of-process with no /metrics surface — see observability-metrics-contract.md §6).',
        inFlightTouched,
        inFlight,
      ) +
      renderCounter(
        'syntact_http_requests_total',
        'HTTP requests served by the Mastra server, by method/route/status (error-rate = the status=~"5.." share).',
        httpRequests,
        httpPairs,
      ) +
      renderHistogram(
        'syntact_http_request_duration_seconds',
        'HTTP request latency in seconds, by method/route.',
        httpDuration,
        HTTP_DURATION_BUCKETS,
        httpDurationPairs,
      ) +
      renderHistogram(
        'syntact_pipeline_stage_duration_seconds',
        'Per-stage wall-clock duration of finished pipeline runs, in seconds (from state.stageEvents).',
        stageDuration,
        STAGE_DURATION_BUCKETS,
        stagePairs,
      )
    );
  };

  const reset = (): void => {
    tokens.clear();
    terminals.clear();
    duration.clear();
    qaCycles.clear();
    httpRequests.clear();
    httpDuration.clear();
    stageDuration.clear();
    inFlight = 0;
    inFlightTouched = false;
  };

  return {
    recordRun,
    recordRunStart,
    recordRunEnd,
    recordHttpRequest,
    recordStageDurations,
    render,
    reset,
  };
}

/** Process-wide singleton the hook increments and the `/metrics` route renders. */
export const runMetrics: RunMetricsRegistry = createRunMetricsRegistry();
