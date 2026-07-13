import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join as joinPath, dirname } from 'node:path';

// Relative-import-free on purpose (node:test caveat — project memory: test-runner-strip-types-constraints):
// only node: builtins are imported and all I/O is INJECTABLE, so this module and its co-located spec
// run directly under `node --experimental-strip-types --test` without resolving any sibling .ts module.
// Mirrors the module-shape constraints of commit.ts:9-26 and dev-record.ts:11-15.

export class ImplementationReportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImplementationReportError';
  }
}

export type FileReader = (file: string) => string;
export type FileWriter = (file: string, content: string) => void;
export type ExistsChecker = (path: string) => boolean;
export type DirLister = (dir: string) => string[];

export const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');
export const defaultFileWriter: FileWriter = (file, content) =>
  writeFileSync(file, content, 'utf8');
export const defaultExists: ExistsChecker = (path) => existsSync(path);
export const defaultDirLister: DirLister = (dir) => readdirSync(dir);

/** The placeholder string a freshly-bootstrapped report carries until finalisation (R3-23). */
export const PENDING = '⏳ Pending';

/** Pipeline-Progress rows written by `bootstrapReport`, in spine order. */
export const PIPELINE_STAGES = [
  'create-branch',
  'review',
  'develop',
  'create-pr',
  'qa',
  'finalise',
  'commit',
] as const;

/**
 * Final-status values that satisfy the R3-23 **success-completion** gate. Deliberately success-only:
 * the failure-terminal statuses (`Failed`/`Halted`/`Aborted`) are valid finalisations but MUST NOT
 * let a run "complete successfully" — so `assertReportFinalised` correctly rejects them. Do not widen
 * this list to make the failure path pass the gate (see `assertReportFinalised` docs).
 */
const TERMINAL_STATUSES = ['Completed', 'Accepted'] as const;
export type FinalStatus = 'Completed' | 'Accepted' | 'Failed' | 'Halted' | 'Aborted';

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The skeleton written by `bootstrapReport` — metadata header + Pipeline-Progress table + sections. */
function reportSkeleton(stem: string, startedAt: string): string {
  const rows = PIPELINE_STAGES.map((s) => `| ${s} | ${PENDING} | |`).join('\n');
  return [
    `# Implementation Report — ${stem}`,
    '',
    '| Field | Value |',
    '|-------|-------|',
    `| Started | ${startedAt} |`,
    `| Finished | ${PENDING} |`,
    `| Final Status | ${PENDING} |`,
    `| Token Cost | ${PENDING} |`,
    '',
    '## Pipeline Progress',
    '',
    '| Stage | Status | Notes |',
    '|-------|--------|-------|',
    rows,
    '',
    '## Decisions',
    '',
    '## Issues',
    '',
    '## Approvals',
    '',
    '## QA Cycle History',
    '',
  ].join('\n');
}

/**
 * Pick the next free implementation-report number by scanning `storyDirAbs` for
 * `*.implementation.{N}.md` files. Returns the highest existing `{N}` + 1, or 1 when none exist
 * (matches the existing `.implementation.1.md` convention). Consulted ONLY for a fresh
 * re-implementation run — never on a resume, where `state.reportPath` is reused to keep
 * append-continuity across re-entries.
 */
export function nextReportNumber(storyDirAbs: string, list: DirLister = defaultDirLister): number {
  let max = 0;
  let found = false;
  let names: string[];
  try {
    names = list(storyDirAbs);
  } catch {
    return 1;
  }
  for (const name of names) {
    const m = /\.implementation\.(\d+)\.md$/.exec(name);
    if (m) {
      found = true;
      const n = Number(m[1]);
      if (n > max) max = n;
    }
  }
  return found ? max + 1 : 1;
}

/**
 * Write `{stem}.implementation.{N}.md` with the skeleton if absent, and return its absolute path. The
 * base name stem is `reportStem` when supplied (e.g. `task.8` ⇒ `task.8.implementation.{N}.md`) or
 * `story.{epic}.{story}` otherwise — so the develop-story path is byte-equivalent when `reportStem` is
 * absent (Story 15.3 / E3). No-op (returns the path unchanged) when the file already exists — so a
 * resume or a stage re-entry reuses the same report and appends rather than rewrites.
 */
export function bootstrapReport(args: {
  storyDirAbs: string;
  epicId: string;
  storyId: string;
  reportStem?: string;
  reportNumber?: number;
  startedAt: string;
  write?: FileWriter;
  exists?: ExistsChecker;
}): string {
  const {
    storyDirAbs,
    epicId,
    storyId,
    reportStem,
    reportNumber = 1,
    startedAt,
    write = defaultFileWriter,
    exists = defaultExists,
  } = args;
  const stem = reportStem ?? `story.${epicId}.${storyId}`;
  const reportPath = joinPath(storyDirAbs, `${stem}.implementation.${reportNumber}.md`);
  if (exists(reportPath)) return reportPath; // resume / re-entry — preserve append-continuity
  write(reportPath, reportSkeleton(stem, startedAt));
  return reportPath;
}

/**
 * Reuse-or-bootstrap the report for a story, returning its absolute path. On a resume (an
 * `existingReportPath` is in state) the same `{N}` is reused so the report is appended-not-rewritten
 * across re-entries (and re-created if the clone was re-materialised — bootstrapReport is
 * existsSync-guarded). On a fresh run `nextReportNumber` picks the next free `{N}`. The single
 * call site each stage uses so the bootstrap-on-first-append rule holds for any stage that runs first.
 */
export function ensureReportForStory(args: {
  storyFileAbs: string;
  epicId: string;
  storyId: string;
  reportStem?: string;
  startedAt: string;
  existingReportPath?: string;
  write?: FileWriter;
  exists?: ExistsChecker;
  list?: DirLister;
}): string {
  const {
    storyFileAbs,
    epicId,
    storyId,
    reportStem,
    startedAt,
    existingReportPath,
    write,
    exists,
    list,
  } = args;
  const storyDirAbs = dirname(storyFileAbs);
  const reportNumber = existingReportPath
    ? Number(/\.implementation\.(\d+)\.md$/.exec(existingReportPath)?.[1] ?? '1')
    : nextReportNumber(storyDirAbs, list);
  return bootstrapReport({
    storyDirAbs,
    epicId,
    storyId,
    reportStem,
    reportNumber,
    startedAt,
    write,
    exists,
  });
}

/** Flip a Pipeline-Progress row's Status cell PENDING → ✅ (idempotent) and optionally set its Notes. */
function flipStageRow(content: string, stage: string, note?: string): string {
  const rowRe = new RegExp(`^(\\| *${escapeRegExp(stage)} *\\|)([^|]*)\\|([^|]*)\\|(.*)$`, 'm');
  return content.replace(
    rowRe,
    (_full, head: string, statusCell: string, notesCell: string, tail: string) => {
      const newStatus = statusCell.includes('⏳') ? ' ✅ ' : statusCell;
      const newNotes = note != null ? ` ${note} ` : notesCell;
      return `${head}${newStatus}|${newNotes}|${tail}`;
    },
  );
}

/** Append lines to the body of a `## {heading}` section (before the next `## ` heading or EOF). */
function appendToSection(content: string, heading: string, lines: string[]): string {
  if (!lines.length) return content;
  const headRe = new RegExp(`^##\\s+${escapeRegExp(heading)}\\s*$`, 'm');
  const m = headRe.exec(content);
  if (!m) return content; // section missing → skip (never throw on an audit append)
  const bodyStart = m.index + m[0].length;
  const after = content.slice(bodyStart);
  const next = /^##\s+/m.exec(after);
  const bodyEnd = next ? bodyStart + next.index : content.length;
  const before = content.slice(0, bodyEnd).replace(/\s+$/, '');
  const rest = content.slice(bodyEnd);
  return `${before}\n${lines.join('\n')}\n\n${rest}`;
}

/**
 * Append a stage-transition entry and flip that stage's Pipeline-Progress row PENDING → ✅.
 * The row flip is idempotent (a row already non-pending is left as-is, never duplicated — composes
 * with the ADR-0001 commit-stage re-entry idempotency). `decisions`/`issues` land under their
 * sections; `historyRow` lands under `## QA Cycle History`.
 */
export function appendStageTransition(args: {
  reportPath: string;
  stage: string;
  decisions?: string[];
  issues?: string[];
  progressNote?: string;
  historyRow?: string;
  read?: FileReader;
  write?: FileWriter;
}): void {
  const {
    reportPath,
    stage,
    decisions = [],
    issues = [],
    progressNote,
    historyRow,
    read = defaultFileReader,
    write = defaultFileWriter,
  } = args;
  let content = read(reportPath);
  content = flipStageRow(content, stage, progressNote);
  if (decisions.length)
    content = appendToSection(
      content,
      'Decisions',
      decisions.map((d) => `- **${stage}**: ${d}`),
    );
  if (issues.length)
    content = appendToSection(
      content,
      'Issues',
      issues.map((i) => `- **${stage}**: ${i}`),
    );
  if (historyRow) content = appendToSection(content, 'QA Cycle History', [`- ${historyRow}`]);
  write(reportPath, content);
}

/**
 * Story 13.5 — append pre-rendered approval-decision rows under `## Approvals` (the audit surface for
 * the resolved gate trail, NFR7). Takes `rows: string[]` (pre-rendered via `renderApprovalDecisionRows`
 * in the pure `approval-transport` module) rather than `ApprovalLogEntry[]`, so this module stays free
 * of any approval-domain import and remains relative-import-free / strip-types-safe. Mirrors
 * `appendStageTransition`: callers pass only the *new* rows; `appendToSection` no-ops when the section
 * is missing (older reports), so this never throws on an audit append. An empty `rows` is a no-op.
 */
export function appendApprovalDecisions(args: {
  reportPath: string;
  rows: string[];
  read?: FileReader;
  write?: FileWriter;
}): void {
  const { reportPath, rows, read = defaultFileReader, write = defaultFileWriter } = args;
  if (!rows.length) return;
  const content = appendToSection(read(reportPath), 'Approvals', rows);
  write(reportPath, content);
}

/**
 * Ensure a `## {heading}` section exists, appending an empty one at EOF when absent. Returns the
 * content unchanged when the heading is already present (idempotent). This is the missing bootstrap
 * step the audit-append helpers (`appendGitLedgerRow`, `appendExcludedUntracked`) need: the private
 * `appendToSection` no-ops on a missing heading, and `reportSkeleton` deliberately does NOT seed the
 * task.20 sections (they must appear only when written, to keep no-ledger reports byte-equivalent).
 */
function ensureSection(content: string, heading: string): string {
  const headRe = new RegExp(`^##\\s+${escapeRegExp(heading)}\\s*$`, 'm');
  if (headRe.test(content)) return content;
  return `${content.replace(/\s+$/, '')}\n\n## ${heading}\n`;
}

/**
 * task.20 — append one Git Ledger row, bootstrapping `## Git Ledger` on first write. Records the
 * git/push outcome of an **intermediate** push site (create-pr, each qa-fix cycle) — stage/cycle label,
 * short commit hash, and whether the push actually happened vs the idempotent no-op re-entry path. The
 * commit stage deliberately writes NO row (its hash is born after the report is finalised/staged/
 * committed — see commit-step). Idempotent on re-append (a resume re-running a stage): an identical row
 * already present is a no-op, so the ledger never accumulates duplicates. The section is invisible to
 * `assertReportFinalised` (it keys only on Pipeline Progress / Final Status / Finished).
 */
export function appendGitLedgerRow(args: {
  reportPath: string;
  stage: string;
  cycle?: number;
  commitHash: string;
  pushed: boolean;
  read?: FileReader;
  write?: FileWriter;
}): void {
  const {
    reportPath,
    stage,
    cycle,
    commitHash,
    pushed,
    read = defaultFileReader,
    write = defaultFileWriter,
  } = args;
  const short = commitHash.slice(0, 9);
  const label = cycle != null ? `${stage} (cycle ${cycle})` : stage;
  const row = `- ${label} — \`${short}\` — ${pushed ? 'pushed' : 'no-op (already pushed)'}`;
  const content = read(reportPath);
  if (content.includes(row)) return; // resume re-append — idempotent no-op
  write(reportPath, appendToSection(ensureSection(content, 'Git Ledger'), 'Git Ledger', [row]));
}

/**
 * task.20 — record out-of-scope untracked files the allowlist (task.18) deliberately left uncommitted,
 * bootstrapping `## Out-of-Scope (not committed)` on first write. Replaces the prior `console.warn`-only
 * signal so the one cue an operator needs for "did I miss anything?" is durable. No-op when `paths` is
 * empty (so a clean run never materialises the section, preserving develop-story byte-equivalence). Rows
 * already present are skipped, so re-running a stage on resume does not duplicate them.
 */
export function appendExcludedUntracked(args: {
  reportPath: string;
  stage: string;
  paths: string[];
  read?: FileReader;
  write?: FileWriter;
}): void {
  const { reportPath, stage, paths, read = defaultFileReader, write = defaultFileWriter } = args;
  if (!paths.length) return;
  const heading = 'Out-of-Scope (not committed)';
  const content = read(reportPath);
  const rows = paths.map((p) => `- [${stage}] \`${p}\``).filter((row) => !content.includes(row));
  if (!rows.length) return; // all rows already recorded — idempotent no-op
  write(reportPath, appendToSection(ensureSection(content, heading), heading, rows));
}

/** Flip any remaining `⏳ Pending` markers inside the `## {heading}` section to `resolved`. */
function resolvePendingRowsInSection(content: string, heading: string, resolved: string): string {
  const headRe = new RegExp(`^##\\s+${escapeRegExp(heading)}\\s*$`, 'm');
  const m = headRe.exec(content);
  if (!m) return content;
  const bodyStart = m.index + m[0].length;
  const after = content.slice(bodyStart);
  const next = /^##\s+/m.exec(after);
  const bodyEnd = next ? bodyStart + next.index : content.length;
  const body = content
    .slice(bodyStart, bodyEnd)
    .replace(new RegExp(escapeRegExp(PENDING), 'g'), resolved);
  return content.slice(0, bodyStart) + body + content.slice(bodyEnd);
}

/**
 * Stamp a non-placeholder `Finished` timestamp, set `Final Status`, and flip any remaining
 * `⏳ Pending` Pipeline-Progress rows to `n/a`. Idempotent — the metadata replacements only fire on
 * the placeholder, so a second call (e.g. the lifecycle hook after the success-path call) is a
 * harmless no-op (no double timestamp, no double flip). [R3-23]
 */
export function finaliseReport(args: {
  reportPath: string;
  finalStatus: FinalStatus;
  finishedAt: string;
  /**
   * Rendered Token Cost cell (e.g. from `formatRunTokenCost`). Optional — when omitted the seeded
   * `Token Cost` row resolves to `'unavailable'` so it is never left as the `⏳ Pending` placeholder
   * (mirroring how leftover Pipeline-Progress rows flip to `n/a`). The replace ALWAYS fires.
   */
  tokenCost?: string;
  read?: FileReader;
  write?: FileWriter;
}): void {
  const {
    reportPath,
    finalStatus,
    finishedAt,
    tokenCost,
    read = defaultFileReader,
    write = defaultFileWriter,
  } = args;
  let content = read(reportPath);
  content = content.replace(
    new RegExp(`(\\|\\s*Finished\\s*\\|\\s*)${escapeRegExp(PENDING)}(\\s*\\|)`),
    `$1${finishedAt}$2`,
  );
  content = content.replace(
    new RegExp(`(\\|\\s*Final Status\\s*\\|\\s*)${escapeRegExp(PENDING)}(\\s*\\|)`),
    `$1${finalStatus}$2`,
  );
  content = content.replace(
    new RegExp(`(\\|\\s*Token Cost\\s*\\|\\s*)${escapeRegExp(PENDING)}(\\s*\\|)`),
    `$1${tokenCost ?? 'unavailable'}$2`,
  );
  content = resolvePendingRowsInSection(content, 'Pipeline Progress', 'n/a');
  write(reportPath, content);
}

/** Read a `## {heading}` section body (between the heading line and the next `## ` heading / EOF). */
function sectionBody(content: string, heading: string): string {
  const headRe = new RegExp(`^##\\s+${escapeRegExp(heading)}\\s*$`, 'm');
  const m = headRe.exec(content);
  if (!m) return '';
  const bodyStart = m.index + m[0].length;
  const after = content.slice(bodyStart);
  const next = /^##\s+/m.exec(after);
  return next ? after.slice(0, next.index) : after;
}

/**
 * R3-23 **success-completion** gate — PURE predicate, no I/O. Returns a `string[]` of blocking issues
 * when the report still has a placeholder `Finished` timestamp, a `Final Status` that is not a SUCCESS
 * terminal (`Completed`/`Accepted` — see `TERMINAL_STATUSES`), or any `⏳ Pending` Pipeline-Progress
 * row. An empty array means the report is ready for a **successful** completion.
 *
 * Contract — call ONLY on the success path (its sole production caller is `commitStep`). It is NOT a
 * general "is this report finalised?" check: a failure-path report finalised by the lifecycle hook to
 * `Halted`/`Failed`/`Aborted` is legitimately finalised yet INTENTIONALLY fails this gate (a run must
 * never complete successfully with a non-success terminal). To verify a failure-path finalisation,
 * assert its fields directly (real `Finished` timestamp + the expected terminal status + no
 * `⏳ Pending` rows) — see `cleanup.spec.ts` — do not reuse this predicate.
 */
export function assertReportFinalised(reportText: string): string[] {
  const issues: string[] = [];

  const finishedMatch = /\|\s*Finished\s*\|\s*([^|\n]*?)\s*\|/.exec(reportText);
  const finishedVal = finishedMatch?.[1] ?? '';
  if (
    !finishedVal ||
    finishedVal.includes('⏳') ||
    /pending/i.test(finishedVal) ||
    !/\d{4}-\d{2}-\d{2}/.test(finishedVal)
  ) {
    issues.push('report Finished timestamp is a placeholder');
  }

  const statusMatch = /\|\s*Final Status\s*\|\s*([^|\n]*?)\s*\|/.exec(reportText);
  const statusVal = (statusMatch?.[1] ?? '').trim();
  if (!(TERMINAL_STATUSES as readonly string[]).includes(statusVal)) {
    issues.push('report Final Status is not terminal');
  }

  const pendingCount = (sectionBody(reportText, 'Pipeline Progress').match(/⏳ Pending/g) ?? [])
    .length;
  if (pendingCount > 0) {
    issues.push(`report has ${pendingCount} pending pipeline-progress rows`);
  }

  return issues;
}
