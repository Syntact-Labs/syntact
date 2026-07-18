import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * task.60 — cross-task token-cost ledger writer for the Mastra develop pipeline.
 *
 * The per-run token total is already captured vendor-neutrally by `usage-accounting.ts` (task.46) and
 * stamped into each run's implementation report by task.59. This module rolls those per-run totals up into
 * one cross-task file (`docs/development/token-cost-ledger.md`) — one visible row per work item, tokens
 * summed across all its runs — so you can scan what each task/story cost in tokens to completeness.
 *
 * Why a hidden data block rather than plain-append (cf. `appendGitLedgerRow`): this ledger must UPSERT and
 * SUM across runs, and must be IDEMPOTENT when the commit stage re-enters on a resume (it would otherwise
 * double-count). Plain-append cannot do that. So the authoritative state is a set of per-run records
 * (keyed by a unique `runId` = the report file stem, e.g. `task.60.implementation.2`) kept in a hidden
 * HTML-comment block; the visible markdown table is a deterministic render of those records. Re-applying
 * the same `runId` overwrites its record (idempotent); a genuinely new run adds one (sum grows, runs++).
 *
 * Relative-import-free on purpose (node:test caveat — project memory: test-runner-strip-types-constraints):
 * only `node:` builtins are imported and all I/O is INJECTABLE, so this module and its co-located spec run
 * directly under `node --experimental-strip-types --test`. Mirrors `implementation-report.ts:1-7`.
 */

export type FileReader = (file: string) => string;
export type FileWriter = (file: string, content: string) => void;
export type ExistsChecker = (path: string) => boolean;

export const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');
// Ensures the parent dir exists first — the cross-task ledger lives at `docs/development/` which a fresh
// target repo may not have yet (unlike per-run reports, which sit in the always-present work-item dir).
export const defaultFileWriter: FileWriter = (file, content) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, 'utf8');
};
export const defaultExists: ExistsChecker = (path) => existsSync(path);

/**
 * Minimal structural view of the captured usage this ledger needs — `RunTokenUsage` from
 * `usage-accounting.ts` satisfies it, so call sites pass `readRunTokenUsage(requestContext)` directly
 * without this module importing it (keeps the module relative-import-free).
 */
export interface LedgerUsage {
  totalTokens: number;
}

/** One stage's token attribution for the per-stage detail (task.113). */
export interface LedgerStageToken {
  stage: string;
  tokens: number;
}

/** One authoritative per-run record (the source of truth; the visible table is rendered from these). */
export interface LedgerRecord {
  runId: string;
  workItemId: string;
  title: string;
  tokens: number;
  date: string;
  /**
   * task.113 — the ordered per-stage token deltas for this run (from task.73 `stageEvents` via
   * `perStageTokenDeltas`). Absent on a v1 row (per-stage was not captured) — the tolerant parser fills it
   * with `[]`, and the render degrades to the per-work-item table only, so old files stay valid.
   */
  perStage?: LedgerStageToken[];
}

// task.113 — the data block bumped v1 → v2 to carry an appended per-stage field. `parseLedger` locates the
// block by the version-AGNOSTIC prefix so a committed v1 file still parses (its `v1` line is a 0-pipe
// fragment that the row loop skips); `renderLedger` always WRITES v2. Backward-compatible in both directions.
const DATA_OPEN_PREFIX = '<!-- token-cost-ledger:data:';
const DATA_OPEN_V2 = `${DATA_OPEN_PREFIX}v2`;
const DATA_CLOSE = '-->';
const HEADER = '# Token Cost Ledger';

const fmtInt = (n: number): string => Math.max(0, Math.round(n)).toLocaleString('en-US');
const parseInt10 = (s: string): number => {
  const n = Number(String(s).replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Strip characters that would break a one-line pipe-delimited record / markdown table cell. */
function sanitizeCell(s: string): string {
  return (s ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
}

/** Strip the delimiters used inside the per-stage segment (`,` between pairs, `:` inside a pair, `|`). */
function sanitizeStage(s: string): string {
  return (s ?? '')
    .replace(/[|,:\r\n]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Encode a per-stage series as a single pipe-field segment: `stage:tokens,stage:tokens`. Empty ⇒ ''. */
function encodePerStage(perStage: LedgerStageToken[] | undefined): string {
  if (!perStage || perStage.length === 0) return '';
  return perStage
    .map((s) => `${sanitizeStage(s.stage)}:${Math.max(0, Math.round(s.tokens))}`)
    .filter((pair) => !pair.startsWith(':'))
    .join(',');
}

/** Decode the per-stage segment back to a series. Tolerant: malformed pairs are skipped. Empty ⇒ []. */
function decodePerStage(field: string | undefined): LedgerStageToken[] {
  if (!field) return [];
  const out: LedgerStageToken[] = [];
  for (const pair of field.split(',')) {
    const t = pair.trim();
    if (!t) continue;
    const ci = t.indexOf(':');
    if (ci === -1) continue;
    const stage = t.slice(0, ci).trim();
    if (!stage) continue;
    out.push({ stage, tokens: parseInt10(t.slice(ci + 1)) });
  }
  return out;
}

/**
 * Parse the authoritative per-run records out of the hidden data block. Tolerant of a missing/malformed
 * file or block (returns `[]` — the ledger then re-bootstraps from the records supplied this write). Reads
 * BOTH v1 (5 pipe-fields, `perStage: []`) and v2 (6th per-stage field) rows.
 */
export function parseLedger(content: string): LedgerRecord[] {
  const open = content.indexOf(DATA_OPEN_PREFIX);
  if (open === -1) return [];
  const start = open + DATA_OPEN_PREFIX.length;
  const end = content.indexOf(DATA_CLOSE, start);
  if (end === -1) return [];
  const records: LedgerRecord[] = [];
  for (const raw of content.slice(start, end).split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split('|');
    if (parts.length < 5) continue;
    const [runId, workItemId, title, tokens, date] = parts;
    if (!runId || !workItemId) continue;
    records.push({
      runId: runId.trim(),
      workItemId: workItemId.trim(),
      title: title.trim(),
      tokens: parseInt10(tokens),
      date: date.trim(),
      perStage: parts.length >= 6 ? decodePerStage(parts[5]) : [],
    });
  }
  return records;
}

/** Render the full ledger document (intro + aggregated table + per-stage detail + data block). */
export function renderLedger(records: LedgerRecord[]): string {
  // Aggregate by work item, preserving first-seen order. runId is unique, so a work item's run count is
  // simply its record count; total is the token sum; title/date take the most recently written record.
  const order: string[] = [];
  const agg = new Map<
    string,
    {
      title: string;
      total: number;
      runs: number;
      lastRun: string;
      lastPerStage: LedgerStageToken[];
    }
  >();
  for (const r of records) {
    let row = agg.get(r.workItemId);
    if (!row) {
      row = { title: r.title, total: 0, runs: 0, lastRun: '', lastPerStage: [] };
      agg.set(r.workItemId, row);
      order.push(r.workItemId);
    }
    row.total += r.tokens;
    row.runs += 1;
    if (r.title) row.title = r.title; // latest non-empty title wins
    if (r.date > row.lastRun) row.lastRun = r.date; // ISO dates sort lexically
    // task.113 — keep the most recent run's per-stage series (records append chronologically, so the last
    // non-empty one seen is the latest). Rendered as a per-work-item detail sub-table below.
    if (r.perStage && r.perStage.length > 0) row.lastPerStage = r.perStage;
  }

  const tableRows = order.map((id) => {
    const row = agg.get(id)!;
    return `| ${id} | ${row.title || '—'} | ${fmtInt(row.total)} | ${row.runs} | ${row.lastRun || '—'} |`;
  });

  // task.113 — per-stage detail (latest run per work item), collapsed so it does not dominate PR diffs.
  const perStageWorkItems = order.filter((id) => agg.get(id)!.lastPerStage.length > 0);
  const perStageBlock: string[] = [];
  if (perStageWorkItems.length > 0) {
    perStageBlock.push(
      '',
      '<details>',
      '<summary>Per-stage token breakdown (latest run per work item)</summary>',
      '',
      '| Work item | Stage | Tokens |',
      '|-----------|-------|-------:|',
    );
    for (const id of perStageWorkItems) {
      for (const s of agg.get(id)!.lastPerStage) {
        perStageBlock.push(`| ${id} | ${sanitizeCell(s.stage)} | ${fmtInt(s.tokens)} |`);
      }
    }
    perStageBlock.push('', '</details>');
  }

  // Always write v2 data lines (6 fields; the 6th per-stage segment is empty for a run with no per-stage).
  const dataLines = records.map(
    (r) =>
      `${r.runId}|${r.workItemId}|${sanitizeCell(r.title)}|${r.tokens}|${r.date}|${encodePerStage(r.perStage)}`,
  );

  return [
    HEADER,
    '',
    '> Auto-maintained by the Mastra develop pipeline at finalisation (task.60, per-stage detail task.113).',
    '> One row per work item; `Total tokens` is summed across every run of that item (vendor-neutral —',
    '> counts all LLM providers the pipeline drives). Do not hand-edit the hidden data block below.',
    '',
    '| Work item | Title | Total tokens | Runs | Last run |',
    '|-----------|-------|-------------:|-----:|----------|',
    ...(tableRows.length ? tableRows : ['| — | — | 0 | 0 | — |']),
    ...perStageBlock,
    '',
    DATA_OPEN_V2,
    ...dataLines,
    DATA_CLOSE,
    '',
  ].join('\n');
}

/**
 * Upsert one run's token cost into the cross-task ledger at `ledgerPath`, keyed by `runId` (the report
 * file stem, unique per run and stable across resume). Bootstraps the file on first write. Idempotent:
 * re-applying the same `runId` overwrites that run's record rather than double-counting (so a resumed
 * commit stage is safe); a new `runId` for the same `workItemId` adds a run and grows the summed total.
 * Never throws on a malformed/absent file — it re-bootstraps from what it can parse, because finalisation
 * must not crash on a ledger hiccup.
 */
export function upsertTokenCostLedger(args: {
  ledgerPath: string;
  runId: string;
  workItemId: string;
  title: string;
  usage: LedgerUsage | undefined;
  lastRun: string;
  /** task.113 — the run's per-stage token deltas (from `perStageTokenDeltas(state.stageEvents)`). */
  perStage?: LedgerStageToken[];
  read?: FileReader;
  write?: FileWriter;
  exists?: ExistsChecker;
}): void {
  const {
    ledgerPath,
    runId,
    workItemId,
    title,
    usage,
    lastRun,
    perStage,
    read = defaultFileReader,
    write = defaultFileWriter,
    exists = defaultExists,
  } = args;
  if (!workItemId || !runId) return; // nothing to key on — skip silently

  let records: LedgerRecord[] = [];
  if (exists(ledgerPath)) {
    try {
      records = parseLedger(read(ledgerPath));
    } catch {
      records = []; // unreadable/corrupt — re-bootstrap from this write
    }
  }

  const record: LedgerRecord = {
    runId,
    workItemId,
    title: sanitizeCell(title),
    tokens: Math.max(0, Math.round(usage?.totalTokens ?? 0)),
    date: sanitizeCell(lastRun),
    perStage: perStage ?? [],
  };
  const idx = records.findIndex((r) => r.runId === runId);
  if (idx === -1) records.push(record);
  else records[idx] = record; // idempotent re-apply (resume) — overwrite, do not add

  write(ledgerPath, renderLedger(records));
}
