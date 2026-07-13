/**
 * Pure write-tracking + reconciliation helpers for the Task 2 workspace file-edit tools.
 *
 * `@mastra/core`-free (no framework imports) so the `.spec.ts` runs under the strip-types test
 * runner (`node --experimental-strip-types --test "src/**\/*.spec.ts"`).
 * [Source: project memory — test-runner-strip-types-constraints]
 *
 * The guarded write/edit tools record every clone-relative path they touch into a
 * requestContext-scoped log; the develop loop then RECONCILES the agent's self-reported
 * `filesModified` against that deterministic record (ADR 0001 — the workspace tools cannot
 * mis-report, so the recorded set is authoritative when present).
 */

/** Minimal structural view of `requestContext` (avoids importing `@mastra/core`). */
export interface WriteLogStore {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
}

export const FILE_EDIT_WRITE_LOG_KEY = 'fileEditWriteLog';

/** Append a clone-relative path to the per-run write log (deduped, insertion-ordered). */
export function recordWrite(store: WriteLogStore, relPath: string): void {
  const existing = (store.get(FILE_EDIT_WRITE_LOG_KEY) as string[] | undefined) ?? [];
  if (!existing.includes(relPath)) {
    existing.push(relPath);
    store.set(FILE_EDIT_WRITE_LOG_KEY, existing);
  }
}

/** Read the per-run write log (empty array when nothing recorded or the store is absent). */
export function readWriteLog(store: WriteLogStore | undefined | null): string[] {
  const log = store?.get?.(FILE_EDIT_WRITE_LOG_KEY) as string[] | undefined;
  return Array.isArray(log) ? [...log] : [];
}

export interface FilesModifiedReconciliation {
  /** The authoritative list — the recorded set when non-empty, else the agent's self-report. */
  filesModified: string[];
  /** Paths the agent claimed but never actually wrote (reported − recorded). */
  unrecordedClaims: string[];
  /** Paths actually written but not self-reported (recorded − reported). */
  unreportedWrites: string[];
  /** True when the two sets diverge. */
  discrepancy: boolean;
}

/**
 * Reconcile the agent's self-reported `filesModified` against the deterministic write record.
 *
 * Prefers the RECORDED set when it has entries (ADR 0001 — the workspace tools cannot lie);
 * falls back to the self-reported set only when nothing was recorded (e.g. edits applied via
 * `runCommandTool`, which is not instrumented).
 */
export function reconcileFilesModified(
  recorded: string[],
  reported: string[],
): FilesModifiedReconciliation {
  const rec = [...new Set(recorded)];
  const rep = [...new Set(reported)];
  const recSet = new Set(rec);
  const repSet = new Set(rep);
  const unrecordedClaims = rep.filter((p) => !recSet.has(p));
  const unreportedWrites = rec.filter((p) => !repSet.has(p));
  return {
    filesModified: rec.length > 0 ? rec : rep,
    unrecordedClaims,
    unreportedWrites,
    discrepancy: unrecordedClaims.length > 0 || unreportedWrites.length > 0,
  };
}
