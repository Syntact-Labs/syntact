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

/** One authoritative per-run record (the source of truth; the visible table is rendered from these). */
export interface LedgerRecord {
  runId: string;
  workItemId: string;
  title: string;
  tokens: number;
  date: string;
}

const DATA_OPEN = '<!-- token-cost-ledger:data:v1';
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

/**
 * Parse the authoritative per-run records out of the hidden data block. Tolerant of a missing/malformed
 * file or block (returns `[]` — the ledger then re-bootstraps from the records supplied this write).
 */
export function parseLedger(content: string): LedgerRecord[] {
  const open = content.indexOf(DATA_OPEN);
  if (open === -1) return [];
  const start = open + DATA_OPEN.length;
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
    });
  }
  return records;
}

/** Render the full ledger document (intro + aggregated table + hidden data block) from the records. */
export function renderLedger(records: LedgerRecord[]): string {
  // Aggregate by work item, preserving first-seen order. runId is unique, so a work item's run count is
  // simply its record count; total is the token sum; title/date take the most recently written record.
  const order: string[] = [];
  const agg = new Map<string, { title: string; total: number; runs: number; lastRun: string }>();
  for (const r of records) {
    let row = agg.get(r.workItemId);
    if (!row) {
      row = { title: r.title, total: 0, runs: 0, lastRun: '' };
      agg.set(r.workItemId, row);
      order.push(r.workItemId);
    }
    row.total += r.tokens;
    row.runs += 1;
    if (r.title) row.title = r.title; // latest non-empty title wins
    if (r.date > row.lastRun) row.lastRun = r.date; // ISO dates sort lexically
  }

  const tableRows = order.map((id) => {
    const row = agg.get(id)!;
    return `| ${id} | ${row.title || '—'} | ${fmtInt(row.total)} | ${row.runs} | ${row.lastRun || '—'} |`;
  });

  const dataLines = records.map(
    (r) => `${r.runId}|${r.workItemId}|${sanitizeCell(r.title)}|${r.tokens}|${r.date}`,
  );

  return [
    HEADER,
    '',
    '> Auto-maintained by the Mastra develop pipeline at finalisation (task.60). One row per work item;',
    '> `Total tokens` is summed across every run of that item (vendor-neutral — counts all LLM providers',
    '> the pipeline drives). Do not hand-edit the hidden data block below.',
    '',
    '| Work item | Title | Total tokens | Runs | Last run |',
    '|-----------|-------|-------------:|-----:|----------|',
    ...(tableRows.length ? tableRows : ['| — | — | 0 | 0 | — |']),
    '',
    DATA_OPEN,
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
  };
  const idx = records.findIndex((r) => r.runId === runId);
  if (idx === -1) records.push(record);
  else records[idx] = record; // idempotent re-apply (resume) — overwrite, do not add

  write(ledgerPath, renderLedger(records));
}
