/**
 * Pure, dependency-light aggregation core for the observer-scorer surfacing in `live-report`
 * (task.78 SC3). Kept free of `@libsql/client` so it loads + tests cleanly under
 * `node --experimental-strip-types` (the I/O reader lives in `scorer-store.ts`, mirroring the
 * `gate-consistency.ts` / `gate-consistency-scorer.ts` pure-core-vs-wrapper split).
 *
 * task.78 finding / task.79 fix: historically scorer rows carried NO pipeline-run correlation — their
 * `runId` was the per-agent `.generate()` id and `resourceId`/`threadId` were empty, so {@link
 * aggregateScorers} is deliberately GLOBAL (grouped by scorer + scored agent). task.79 wires the pipeline
 * runId into the scored agents' generate calls as `memory.resource`, which persists as
 * `mastra_scorers.resourceId`. {@link aggregateScorersByModel} uses that to attribute scores per model —
 * while the global aggregate stays unchanged so legacy (uncorrelated) rows are still counted somewhere.
 */

/** One persisted observer-scorer result, projected to the fields the aggregate needs. */
export interface ScorerRow {
  scorerId: string;
  /** Scored entity — for AGENT scorers this is the agent id (e.g. `review-agent`). */
  entityId: string | null;
  /** Origin marker set by the runtime (e.g. `LIVE` for real runs, `TEST` for evals). */
  source: string | null;
  /** Numeric score in [0,1]; rows with a null score are dropped from the aggregate. */
  score: number | null;
  /** task.79 — the pipeline runId (from the scored agent's `memory.resource`), or null/'' for legacy
   * rows written before the wiring. The run-correlated aggregate joins on this; the global aggregate
   * ignores it. */
  resourceId?: string | null;
}

/** Aggregate over one (scorerId, entityId, source) group. */
export interface ScorerAggregate {
  scorerId: string;
  entityId: string | null;
  source: string | null;
  /** Count of rows with a non-null score in this group. */
  n: number;
  mean: number;
  min: number;
  max: number;
  /** True when the mean falls below `lowThreshold` — a candidate quality issue to eyeball. */
  low: boolean;
}

export const DEFAULT_LOW_THRESHOLD = 0.5;

function groupKey(r: ScorerRow): string {
  return `${r.scorerId} ${r.entityId ?? ''} ${r.source ?? ''}`;
}

/** Reduce a non-empty score list to count/mean/min/max + a low-mean flag. Shared by both aggregators. */
function statsFromScores(
  scores: number[],
  lowThreshold: number,
): { n: number; mean: number; min: number; max: number; low: boolean } {
  const n = scores.length;
  const mean = scores.reduce((a, b) => a + b, 0) / n;
  return { n, mean, min: Math.min(...scores), max: Math.max(...scores), low: mean < lowThreshold };
}

/**
 * Group scorer rows by (scorerId, entityId, source) and compute count/mean/min/max + a low-mean flag.
 * Null-score rows are ignored. Groups with no surviving rows are omitted. Output is stably ordered by
 * scorerId, then entityId, then source so the rendered table and `--json` are deterministic.
 */
export function aggregateScorers(
  rows: readonly ScorerRow[],
  lowThreshold: number = DEFAULT_LOW_THRESHOLD,
): ScorerAggregate[] {
  const groups = new Map<string, { row: ScorerRow; scores: number[] }>();
  for (const r of rows) {
    if (r.score === null || r.score === undefined || Number.isNaN(r.score)) continue;
    const key = groupKey(r);
    const g = groups.get(key);
    if (g) g.scores.push(r.score);
    else groups.set(key, { row: r, scores: [r.score] });
  }

  const out: ScorerAggregate[] = [];
  for (const { row, scores } of groups.values()) {
    out.push({
      scorerId: row.scorerId,
      entityId: row.entityId ?? null,
      source: row.source ?? null,
      ...statsFromScores(scores, lowThreshold),
    });
  }

  out.sort(
    (a, b) =>
      a.scorerId.localeCompare(b.scorerId) ||
      (a.entityId ?? '').localeCompare(b.entityId ?? '') ||
      (a.source ?? '').localeCompare(b.source ?? ''),
  );
  return out;
}

/** task.79 — a per-model scorer stat within one model group (keyed by scorer + scored agent). */
export interface ModelScorerStat {
  scorerId: string;
  /** Scored entity — the agent id for AGENT scorers (e.g. `review-agent`). */
  entityId: string | null;
  /** Count of correlated rows with a non-null score in this (model, scorer, entity) group. */
  n: number;
  mean: number;
  min: number;
  max: number;
  /** True when the mean falls below `lowThreshold`. */
  low: boolean;
}

/**
 * task.79 — run-correlated scorer aggregate, computed as a two-hop join done by the caller:
 * `mastra_scorers.resourceId` (= pipeline runId) → `runIdToModel` → an opaque model key (the caller's
 * `live-report` fingerprint). Rows whose `resourceId` is null/empty, or is absent from `runIdToModel`,
 * are DROPPED here — they still appear in {@link aggregateScorers}' global bucket and must never be
 * miscounted into a model group (SC3). Within each model key, scores are grouped by (scorerId, entityId)
 * and reduced to count/mean/min/max + a low-mean flag. Returns a Map keyed by model key; each value is
 * stably ordered by scorerId then entityId. Pure — the caller owns the runId→model mapping and any
 * source filtering. Rows with a null/NaN score are ignored.
 */
export function aggregateScorersByModel(
  rows: readonly ScorerRow[],
  runIdToModel: ReadonlyMap<string, string>,
  lowThreshold: number = DEFAULT_LOW_THRESHOLD,
): Map<string, ModelScorerStat[]> {
  // model key → group key (`scorerId entityId`) → { scorerId, entityId, scores }
  const byModel = new Map<
    string,
    Map<string, { scorerId: string; entityId: string | null; scores: number[] }>
  >();

  for (const r of rows) {
    if (r.score === null || r.score === undefined || Number.isNaN(r.score)) continue;
    const resourceId = r.resourceId ?? '';
    if (resourceId === '') continue; // legacy/uncorrelated row → global bucket only
    const modelKey = runIdToModel.get(resourceId);
    if (modelKey === undefined) continue; // runId not among the loaded runs → not attributable

    let groups = byModel.get(modelKey);
    if (!groups) {
      groups = new Map();
      byModel.set(modelKey, groups);
    }
    const gk = `${r.scorerId} ${r.entityId ?? ''}`;
    const g = groups.get(gk);
    if (g) g.scores.push(r.score);
    else groups.set(gk, { scorerId: r.scorerId, entityId: r.entityId ?? null, scores: [r.score] });
  }

  const out = new Map<string, ModelScorerStat[]>();
  for (const [modelKey, groups] of byModel) {
    const stats: ModelScorerStat[] = [];
    for (const { scorerId, entityId, scores } of groups.values()) {
      stats.push({ scorerId, entityId, ...statsFromScores(scores, lowThreshold) });
    }
    stats.sort(
      (a, b) =>
        a.scorerId.localeCompare(b.scorerId) || (a.entityId ?? '').localeCompare(b.entityId ?? ''),
    );
    out.set(modelKey, stats);
  }
  return out;
}
