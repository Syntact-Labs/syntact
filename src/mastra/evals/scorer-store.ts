/**
 * Thin, tolerant reader for persisted observer-scorer results (task.78 SC3). Isolated from the pure
 * `scorer-aggregate.ts` core so the aggregation logic stays `@libsql/client`-free and strip-types-safe.
 *
 * The scores live in the same LibSQL store the production `mastra` instance writes to
 * (`file:./mastra.db`, table `mastra_scorers`). This reader opens it read-only-ish (SELECT only) and
 * NEVER throws on a missing DB/table — `live-report` must degrade to "no scorer data" rather than fail,
 * exactly as it already tolerates trend-only rows without a full archive.
 */
import { createClient } from '@libsql/client';
import type { ScorerRow } from './scorer-aggregate.ts';

/** Default location of the composite store's LibSQL default DB (see `src/mastra/index.ts`). */
export const DEFAULT_SCORER_DB_URL = 'file:./mastra.db';

/**
 * Read scorer rows from the LibSQL `mastra_scorers` table. Returns `[]` (never throws) when the DB file
 * or table is absent, or on any read error — callers treat an empty result as "no sampled scores yet".
 */
export async function readScorerRows(dbUrl: string = DEFAULT_SCORER_DB_URL): Promise<ScorerRow[]> {
  try {
    const client = createClient({ url: dbUrl });
    // task.79 — also read `resourceId` (= the pipeline runId, when the scored agent's generate call
    // passed `memory: { resource: runId }`). Legacy rows (pre-task.79) carry an empty/NULL resourceId and
    // fall back to the global bucket; the run-correlated aggregate drops them (never miscounts per model).
    const res = await client.execute(
      'SELECT scorerId, entityId, source, score, resourceId FROM mastra_scorers WHERE score IS NOT NULL',
    );
    return res.rows.map((r) => ({
      scorerId: String(r.scorerId),
      entityId: r.entityId == null ? null : String(r.entityId),
      source: r.source == null ? null : String(r.source),
      score: r.score == null ? null : Number(r.score),
      resourceId: r.resourceId == null ? null : String(r.resourceId),
    }));
  } catch {
    // Missing DB / missing table / locked file — degrade silently to "no scorer data".
    return [];
  }
}
