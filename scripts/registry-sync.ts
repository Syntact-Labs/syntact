// Registry-sync PURE helpers.
//
// Side-effect-free and type-strip-safe: NO top-level `node:fs`, NO `@mastra/*`
// import, no side effects at import time. This is the only way the co-located
// spec can be loaded by `node --experimental-strip-types --test`. All filesystem
// I/O lives in the thin CLI (`sync-registry.ts`); this module only parses,
// normalises, reconciles, and diffs strings.
//
// The two registries are asymmetric:
//   - epic-registry: frontmatter is *nearly* the registry vocabulary but carries
//     `✅ Done` (epic.7/epic.8) → a small canonicalisation map, not a passthrough.
//   - task-registry: frontmatter uses lifecycle words (`accepted`, `📋 Planned`,
//     `✅ Accepted`, …) → a fuller lifecycle→label map, glyph-stripped and
//     tolerant of quote/case variance.
// A separate coarse `statusBucket` collapses every token for the (check-only)
// remediation-plan drift scan.

export type RegistryKind = 'epic' | 'task';

export type StatusBucket = 'done' | 'in-progress' | 'planned' | 'blocked';

export interface CellDiff {
  key: string;
  from: string;
  to: string;
}

export interface PlanRow {
  key: string;
  bucket: StatusBucket;
}

export interface PlanDrift {
  key: string;
  planBucket: StatusBucket;
  actualBucket: StatusBucket;
}

/** Drop a leading status glyph (`✅ ` / `🔄 ` / `📋 ` / `⛔ `) plus an optional
 *  variation selector, so glyph-prefixed and bare tokens compare equal. */
const stripGlyph = (s: string): string => s.replace(/^[✅🔄📋⛔❌⏸]️?\s*/u, '').trim();

/** Strip surrounding single/double quotes. */
const stripQuotes = (s: string): string => s.replace(/^["']|["']$/g, '').trim();

/**
 * Pull the `status:` value out of a leading YAML frontmatter block.
 * Strips surrounding quotes, whitespace, AND a trailing `# …` inline comment
 * (one task-related file carries `status: Accepted # or Proposed …`).
 * Returns null when there is no frontmatter block or no `status:` line.
 */
export function parseFrontmatterStatus(md: string): string | null {
  const fm = md.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return null;
  const line = fm[1].split('\n').find((l) => /^status:/.test(l.trim()));
  if (!line) return null;
  let value = line.replace(/^\s*status:\s*/, '');
  value = value.replace(/\s+#.*$/, ''); // strip a trailing inline comment
  value = stripQuotes(value);
  return value.length ? value : null;
}

/**
 * Epic side — small canonicalisation map (NOT a pure passthrough).
 * Live frontmatter carries `✅ Done` (epic.7/epic.8) which must render as `✅ Complete`.
 * Throws on a truly unknown token (fail loud — never silently mislabel).
 */
export function normaliseEpicStatus(raw: string): string {
  const v = stripGlyph(stripQuotes(raw)).toLowerCase();
  if (v === 'complete' || v === 'completed' || v === 'done' || v === 'accepted')
    return '✅ Complete';
  if (v === 'in progress' || v === 'in-progress') return '🔄 In Progress';
  if (v === 'planned') return '📋 Planned';
  throw new Error(`Unmapped epic status: ${JSON.stringify(raw)}`);
}

/**
 * Task frontmatter lifecycle word → task-registry display label.
 * Glyph-stripped so `✅ Accepted` (task.12) and `✅ Complete` (task.5) match the
 * bare words; quote/case-insensitive. Throws on an unmapped value.
 *
 * `ready for review` maps to `🔄 In Progress`: a task under review is still
 * in-flight from the registry's coarse view (and the develop-task pipeline
 * parks a task there between PR-open and finalise). This is the kind of
 * one-line lifecycle extension the task's Risk #2 anticipates.
 */
export function normaliseTaskStatus(raw: string): string {
  const v = stripGlyph(stripQuotes(raw)).toLowerCase();
  if (v === 'planned' || v === 'proposed' || v === 'draft') return '📋 Planned';
  if (v === 'accepted' || v === 'done' || v === 'completed' || v === 'complete')
    return '✅ Completed';
  if (v === 'in progress' || v === 'in-progress' || v === 'developing' || v === 'ready for review')
    return '🔄 In Progress';
  if (v === 'cancelled' || v === 'canceled') return '❌ Cancelled';
  if (v === 'deferred') return '⏸️ Deferred';
  throw new Error(`Unmapped task status: ${JSON.stringify(raw)}`);
}

/** True when a markdown table line is the `| --- | :-: | … |` separator row. */
const isSeparatorRow = (trimmed: string): boolean =>
  /^[|\s:-]+$/.test(trimmed) && trimmed.includes('-');

/** Inner cells of a pipe-table row, trimmed (drops the empty cells either side
 *  of the outer pipes). */
const innerCells = (line: string): string[] =>
  line
    .split('|')
    .slice(1, -1)
    .map((c) => c.trim());

/**
 * Find the 0-based column index of the `Status` header among the real columns.
 * Resilient to a column being added/removed later — derive, don't hardcode.
 * Throws when no pipe-table header containing a `Status` cell is present.
 */
export function statusColumnIndex(fileMd: string): number {
  for (const line of fileMd.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const idx = innerCells(line).indexOf('Status');
    if (idx >= 0) return idx;
  }
  throw new Error("No markdown table header with a 'Status' column found");
}

/**
 * Rewrite ONLY the Status cell of each table data row, keyed by the row's
 * `keyColIndex` column value. Every other column, the row order, the separator,
 * and surrounding prose are left byte-identical. Returns the new content plus
 * the list of changed cells. Idempotent: reconciling its own output yields no
 * diffs (cells are compared by trimmed value).
 *
 *  - keyColIndex / statusColIndex are 0-based indices among the real columns
 *    (epic: key=0, status=3; task: key=0, status=4 — derive status via
 *    `statusColumnIndex`).
 *  - statusByKey: desired display label per row key (the trimmed key cell).
 */
export function reconcileStatusColumn(
  fileMd: string,
  keyColIndex: number,
  statusColIndex: number,
  statusByKey: Map<string, string>,
): { content: string; diffs: CellDiff[] } {
  const lines = fileMd.split('\n');
  const diffs: CellDiff[] = [];
  let inTable = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const isPipeRow = trimmed.startsWith('|');

    if (!inTable) {
      if (isPipeRow && innerCells(line).includes('Status')) inTable = true;
      continue;
    }
    if (!isPipeRow) {
      inTable = false;
      continue;
    }
    if (isSeparatorRow(trimmed)) continue;

    // Raw split keeps the leading empty cell, so real column c is at raw index c+1.
    const cells = line.split('|');
    const keyCell = cells[keyColIndex + 1];
    const statusCell = cells[statusColIndex + 1];
    if (keyCell === undefined || statusCell === undefined) continue;

    const key = keyCell.trim();
    const desired = statusByKey.get(key);
    if (desired === undefined) continue;

    const current = statusCell.trim();
    if (current !== desired) {
      diffs.push({ key, from: current, to: desired });
      cells[statusColIndex + 1] = ` ${desired} `;
      lines[i] = cells.join('|');
    }
  }

  return { content: lines.join('\n'), diffs };
}

/**
 * The changed Status cells between current and reconciled content — convenience
 * for callers that already hold both strings. Drives the `--check` report.
 */
export function diffStatusColumn(
  beforeMd: string,
  afterMd: string,
  keyColIndex: number,
  statusColIndex: number,
): CellDiff[] {
  const before = lines(beforeMd);
  const after = lines(afterMd);
  const diffs: CellDiff[] = [];
  let inTable = false;
  for (let i = 0; i < before.length && i < after.length; i++) {
    const trimmed = before[i].trim();
    const isPipeRow = trimmed.startsWith('|');
    if (!inTable) {
      if (isPipeRow && innerCells(before[i]).includes('Status')) inTable = true;
      continue;
    }
    if (!isPipeRow) {
      inTable = false;
      continue;
    }
    if (isSeparatorRow(trimmed)) continue;
    const bCells = before[i].split('|');
    const aCells = after[i].split('|');
    const key = bCells[keyColIndex + 1]?.trim();
    const from = bCells[statusColIndex + 1]?.trim();
    const to = aCells[statusColIndex + 1]?.trim();
    if (key === undefined || from === undefined || to === undefined) continue;
    if (from !== to) diffs.push({ key, from, to });
  }
  return diffs;
}

const lines = (s: string): string[] => s.split('\n');

// ── Remediation-plan drift scan (check-only) ────────────────────────────────

/** Matches a plan row key we can resolve to a frontmatter source of truth. */
const KEY_RE = /^(task\.\d+|story\.\d+\.\d+(?:\.\d+)?|epic\.\d+|prd\.[AB])$/;

/**
 * Collapse any plan/frontmatter status token to a coarse bucket so the plan's
 * display vocab (`✅ Done`, `✅ Approved`, `📋 Draft`) and frontmatter vocab
 * (`accepted`, `Approved`, `Draft`, …) compare cleanly. Glyph-stripped first.
 * Throws on an unknown token (fail loud).
 */
export function statusBucket(raw: string): StatusBucket {
  const v = stripGlyph(stripQuotes(raw)).toLowerCase();
  if (
    v === 'accepted' ||
    v === 'complete' ||
    v === 'completed' ||
    v === 'done' ||
    v === 'resolved' ||
    v === 'approved'
  )
    return 'done';
  if (v === 'in progress' || v === 'in-progress' || v === 'ready for review' || v === 'in review')
    return 'in-progress';
  if (v === 'planned' || v === 'draft' || v === 'proposed') return 'planned';
  if (v === 'blocked') return 'blocked';
  throw new Error(`Unmapped status bucket: ${JSON.stringify(raw)}`);
}

/** Strip markdown emphasis/backticks from a cell so a key like `**epic.14**`
 *  or `` `task.10` `` still matches KEY_RE. */
const cleanKeyCell = (s: string): string => s.replace(/[*`]/g, '').trim();

/**
 * Take just the leading status phrase from a plan Status cell that may carry
 * trailing prose — e.g. `✅ Done (authored adr.0002…)` → `✅ Done`,
 * `🔄 In Progress — pending review` → `🔄 In Progress`. Keeps an optional leading
 * glyph plus the run of letters/spaces, dropping anything from the first
 * non-letter punctuation (`(`, `—`, `,`, backtick, …) onward.
 */
const leadingStatusPhrase = (cell: string): string => {
  const m = cell.match(/^([✅🔄📋⛔]️?\s*)?([A-Za-z][A-Za-z ]*[A-Za-z]|[A-Za-z])/u);
  return m ? `${m[1] ?? ''}${m[2]}` : cell;
};

/**
 * Pull `{ key, bucket }` for every plan row that (a) lives in a table with a
 * `Status` column and (b) has a cell resolving to a known key
 * (`task.N` / `story.N.M[.K]` / `epic.N` / `prd.A|B`). Rows in tables with no
 * Status column (e.g. the Completed table) and rows with no resolvable key
 * (PRD-parent prose, notes) are skipped. The bucket comes from the row's
 * Status cell.
 */
export function extractPlanRows(md: string): PlanRow[] {
  const rows: PlanRow[] = [];
  const ls = md.split('\n');
  let statusIdx = -1;
  let inTable = false;

  for (const line of ls) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) {
      inTable = false;
      statusIdx = -1;
      continue;
    }
    const cells = innerCells(line);
    if (!inTable) {
      // header row
      inTable = true;
      statusIdx = cells.indexOf('Status');
      continue;
    }
    if (isSeparatorRow(trimmed)) continue;
    if (statusIdx < 0) continue; // table has no Status column — skip its rows

    const key = cells.map(cleanKeyCell).find((c) => KEY_RE.test(c));
    if (!key) continue;
    const statusCell = cells[statusIdx];
    if (statusCell === undefined || statusCell.length === 0) continue;
    rows.push({ key, bucket: statusBucket(leadingStatusPhrase(statusCell)) });
  }

  return rows;
}

/**
 * For each extracted plan row whose key resolves in `statusByKey`, report the
 * rows whose plan bucket disagrees with the frontmatter bucket. Read-only — the
 * plan is never rewritten. Keys absent from `statusByKey` (unresolvable to a
 * file) are skipped here; the CLI warns about them separately.
 */
export function checkPlanDrift(
  planMd: string,
  statusByKey: Map<string, StatusBucket>,
): PlanDrift[] {
  const out: PlanDrift[] = [];
  for (const { key, bucket } of extractPlanRows(planMd)) {
    const actual = statusByKey.get(key);
    if (actual === undefined) continue;
    if (actual !== bucket) out.push({ key, planBucket: bucket, actualBucket: actual });
  }
  return out;
}
