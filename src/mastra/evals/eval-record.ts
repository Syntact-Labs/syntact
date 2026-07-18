/**
 * Captured-artifact **eval record** (task.109 Phase 2) — the generated diff a scorecard grades.
 *
 * The `RunReport` captures no source; there is nothing to grade after a run. This record is the missing
 * piece: the `git diff <base>...<head> -- <product paths>` captured INSIDE the live runner
 * (`run-e2e-live.ts`) BEFORE its `finally`/`teardownDogfood` deletes the pushed branch and resets the
 * clone's `docs/`. Post-teardown the clone is swept and the branch gone, so capture cannot happen later;
 * the parent `dogfood-cycle.ts archiveAndAnalyse` only RELOCATES this pre-written record beside the
 * archived report (it has no clone of its own).
 *
 * Additive & opt-in: written only when `E2E_EVAL_CAPTURE` is set, to a SIBLING file — never into
 * `RunReport.stable`/`volatile` — so `diffRunReport` and the `live-trend.jsonl` history stay byte-compatible.
 *
 * `@mastra/core`-free (zod + node:fs only) so it and its `.spec.ts` load under `node --experimental-strip-types`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

/** Current on-disk eval-record schema version. */
export const EVAL_RECORD_SCHEMA_VERSION = 1;

export const evalRecordSchema = z
  .object({
    schema: z.number().int().describe('EVAL_RECORD_SCHEMA_VERSION'),
    runId: z.string().nullable().describe('Mastra run id (links the record to its RunReport / scorecard)'),
    scenario: z.string().describe('Scenario id, e.g. "dogfood-story1" / "dogfood-task1"'),
    baseRef: z.string().describe('The diff base ref (e.g. "develop" or a base SHA)'),
    headRef: z.string().describe('The diff head ref (the pushed feature branch or HEAD)'),
    productPaths: z.array(z.string()).describe('The pathspec the diff was scoped to (product code, not docs/e2e)'),
    diff: z.string().describe('The captured `git diff <base>...<head> -- <productPaths>` text (may be empty)'),
    capturedAt: z.string().describe('ISO timestamp of capture'),
  })
  .describe('A captured generated artifact (diff) for offline re-scoring (task.109)');
export type EvalRecord = z.infer<typeof evalRecordSchema>;

/** Build a validated eval record. Pure. */
export function buildEvalRecord(input: {
  runId: string | null;
  scenario: string;
  baseRef: string;
  headRef: string;
  productPaths: string[];
  diff: string;
  capturedAt: string;
}): EvalRecord {
  return evalRecordSchema.parse({ schema: EVAL_RECORD_SCHEMA_VERSION, ...input });
}

/** Serialize to canonical pretty JSON (2-space, trailing newline). */
export function serializeEvalRecord(record: EvalRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`;
}

/** Parse + validate from JSON text. Throws on schema mismatch. */
export function parseEvalRecord(json: string): EvalRecord {
  return evalRecordSchema.parse(JSON.parse(json));
}

/** Write a record to disk (pretty JSON). */
export function writeEvalRecord(path: string, record: EvalRecord): void {
  writeFileSync(path, serializeEvalRecord(record));
}

/** Read + validate a record from disk; null when the file is absent. */
export function readEvalRecord(path: string): EvalRecord | null {
  if (!existsSync(path)) return null;
  return parseEvalRecord(readFileSync(path, 'utf8'));
}

/** The eval-record filename for a scenario (written under `.e2e/eval/`, relocated to the archive dir). */
export function evalRecordFilename(scenario: string): string {
  return `${scenario}.record.json`;
}
