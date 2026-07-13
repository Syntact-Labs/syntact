import { readFileSync, writeFileSync } from 'node:fs';
import { isWritableSection } from '../../agents/shared/develop-output.ts';

export class DevRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DevRecordError';
  }
}

/**
 * The doc-heading LABELS the dev-record writes target (FR9(b), Story 15.4). Story values reproduce the
 * pre-15.4 hardcoded headings byte-for-byte; a task pipeline supplies its own ('Implementation Record', …)
 * via the work-item-neutral `requestContext` seam (see `dev-record-tool.ts` + `resolveTaskStep`).
 */
export interface DocHeadings {
  /** Checkbox/subtasks section label (used by the tool's eager write-surface guard). */
  tasks: string;
  devAgentRecord: string;
  changeLog: string;
  status: string;
}

/** The develop-story heading literals — the default for every function so the story path is byte-equivalent. */
export const STORY_HEADINGS: DocHeadings = {
  tasks: 'Tasks / Subtasks',
  devAgentRecord: 'Dev Agent Record',
  changeLog: 'Change Log',
  status: 'Status',
};

/**
 * Work-item write-surface config (FR9(b)). `allowedSections` is the case-normalized FR6 guard set
 * (default: the story set inside `isWritableSection`); `headings` are the doc-heading labels (default:
 * `STORY_HEADINGS`). Both default to the story values ⇒ develop-story writes are byte-equivalent.
 */
export interface DevRecordConfig {
  allowedSections?: ReadonlySet<string>;
  headings?: DocHeadings;
}

/** Escape regex metacharacters so a heading LABEL is matched literally when built into a RegExp. */
const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export type FileReader = (file: string) => string;
export type FileWriter = (file: string, content: string) => void;

export const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');
export const defaultFileWriter: FileWriter = (file, content) =>
  writeFileSync(file, content, 'utf8');

export interface DevAgentRecordData {
  completionNotes: string;
  fileList: string[];
  debugLogRefs: string[];
}

export interface ApplyDevRecordOptions {
  storyFileAbs: string;
  /** Task text patterns to check off (substring match on the task line). */
  tasksToTick?: string[];
  /** New status body text (e.g. "Ready for Review") — applied to both frontmatter and ## Status body. */
  status?: string;
  /** Content to write into the ## Dev Agent Record block and its subsections. */
  devAgentRecord?: DevAgentRecordData;
  /** A single changelog entry appended to the ## Change Log section. */
  changeLogEntry?: string;
  /**
   * Work-item write-surface config (FR9(b), Story 15.4). Absent ⇒ story defaults (byte-equivalent);
   * a task pipeline supplies `taskWritableSections` + task heading labels.
   */
  config?: DevRecordConfig;
  readFile?: FileReader;
  writeFile?: FileWriter;
}

export interface ApplyDevRecordResult {
  tasksTickedCount: number;
  statusUpdated: boolean;
  devAgentRecordWritten: boolean;
  changeLogAppended: boolean;
  content: string;
}

/**
 * Check off task checkboxes whose line text contains `pattern` (case-insensitive substring).
 * Only modifies `- [ ]` lines — already-checked `- [x]` lines are left as-is.
 */
export function tickTasks(
  content: string,
  patterns: string[],
): { content: string; tickedCount: number } {
  if (!patterns.length) return { content, tickedCount: 0 };
  let out = content;
  let tickedCount = 0;
  for (const pattern of patterns) {
    const lower = pattern.toLowerCase();
    const lines = out.split('\n');
    const updated = lines.map((line) => {
      if (/^(\s*)-\s+\[\s+\]/.test(line) && line.toLowerCase().includes(lower)) {
        tickedCount += 1;
        return line.replace(/^(\s*-\s+)\[\s+\]/, '$1[x]');
      }
      return line;
    });
    out = updated.join('\n');
  }
  return { content: out, tickedCount };
}

/**
 * Update the dual-status fields:
 * 1. Frontmatter `status:` (converted to lowercase-kebab)
 * 2. Body `## Status` section first non-blank line
 *
 * Guards via `isWritableStorySection('Status')` — always true per FR6 allowlist.
 */
export function updateStatus(
  content: string,
  status: string,
  config?: DevRecordConfig,
): { content: string; updated: boolean } {
  const headings = config?.headings ?? STORY_HEADINGS;
  if (!isWritableSection(headings.status, config?.allowedSections)) {
    throw new DevRecordError(
      `updateStatus: "${headings.status}" is not a writable section (FR6 guard failure)`,
    );
  }
  let out = content;
  let updated = false;

  const kebab = status.toLowerCase().replace(/\s+/g, '-');

  // 1. Frontmatter status:
  const fm = /^(---\r?\n)([\s\S]*?)(\r?\n---)/.exec(out);
  if (fm && /^status:[ \t]*.+$/m.test(fm[2])) {
    const newBlock = fm[2].replace(/^status:[ \t]*.+$/m, `status: "${kebab}"`);
    out = `${out.slice(0, fm.index)}${fm[1]}${newBlock}${fm[3]}${out.slice(fm.index + fm[0].length)}`;
    updated = true;
  }

  // 2. Body status section — replace first non-blank line beneath the heading (label from config).
  const bodyStatusRe = new RegExp(
    `^(#{1,6}[ \\t]+${escapeRegExp(headings.status)}[ \\t]*\\r?\\n)([ \\t]*\\r?\\n)*([ \\t]*\\S[^\\r\\n]*)`,
    'm',
  );
  if (bodyStatusRe.test(out)) {
    out = out.replace(
      bodyStatusRe,
      (_full, head, blanks = '', _firstLine) => `${head}${blanks}${status}`,
    );
    updated = true;
  }

  return { content: out, updated };
}

/**
 * Build the Dev Agent Record block content from structured data.
 */
export function buildDevAgentRecord(data: DevAgentRecordData): string {
  const fileListMd = data.fileList.length
    ? data.fileList.map((f) => `- ${f}`).join('\n')
    : '_none_';
  const debugRefsMd = data.debugLogRefs.length
    ? data.debugLogRefs.map((r) => `- ${r}`).join('\n')
    : '_none_';

  return [
    '### Completion Notes',
    '',
    data.completionNotes || '_none_',
    '',
    '### File List',
    '',
    fileListMd,
    '',
    '### Debug Log References',
    '',
    debugRefsMd,
  ].join('\n');
}

/**
 * Replace the `## Dev Agent Record` section body with the rendered record.
 * Guards via `isWritableStorySection('Dev Agent Record')`.
 */
export function writeDevAgentRecord(
  content: string,
  data: DevAgentRecordData,
  config?: DevRecordConfig,
): { content: string; written: boolean } {
  const headings = config?.headings ?? STORY_HEADINGS;
  if (!isWritableSection(headings.devAgentRecord, config?.allowedSections)) {
    throw new DevRecordError(
      `writeDevAgentRecord: "${headings.devAgentRecord}" is not a writable section (FR6 guard failure)`,
    );
  }

  const headingRe = new RegExp(
    `^(#{1,6})[ \\t]+${escapeRegExp(headings.devAgentRecord)}[ \\t]*$`,
    'm',
  );
  const m = headingRe.exec(content);
  if (!m) return { content, written: false };

  const level = m[1].length;
  const bodyStart = m.index + m[0].length;
  const after = content.slice(bodyStart);

  const boundaryRe = new RegExp(`^#{1,${level}}[ \\t]+\\S`, 'm');
  const bm = boundaryRe.exec(after);
  const bodyEnd = bm ? bodyStart + bm.index : content.length;

  const record = buildDevAgentRecord(data);
  const tail = content.slice(bodyEnd);
  const newContent = `${content.slice(0, bodyStart)}\n\n${record}\n\n${tail}`;
  return { content: newContent, written: true };
}

/**
 * Append a change-log entry to the `## Change Log` section.
 * Guards via `isWritableStorySection('Change Log')`.
 */
export function appendChangeLog(
  content: string,
  entry: string,
  config?: DevRecordConfig,
): { content: string; appended: boolean } {
  const headings = config?.headings ?? STORY_HEADINGS;
  if (!isWritableSection(headings.changeLog, config?.allowedSections)) {
    throw new DevRecordError(
      `appendChangeLog: "${headings.changeLog}" is not a writable section (FR6 guard failure)`,
    );
  }

  const headingRe = new RegExp(`^(#{1,6})[ \\t]+${escapeRegExp(headings.changeLog)}[ \\t]*$`, 'm');
  const m = headingRe.exec(content);
  if (!m) return { content, appended: false };

  const level = m[1].length;
  const bodyStart = m.index + m[0].length;
  const after = content.slice(bodyStart);

  const boundaryRe = new RegExp(`^#{1,${level}}[ \\t]+\\S`, 'm');
  const bm = boundaryRe.exec(after);
  const bodyEnd = bm ? bodyStart + bm.index : content.length;

  const existingBody = content.slice(bodyStart, bodyEnd);
  const isBodyEmpty = !existingBody.trim();
  const newBody = isBodyEmpty ? `\n\n${entry}\n\n` : `${existingBody}\n${entry}\n`;
  const newContent = `${content.slice(0, bodyStart)}${newBody}${content.slice(bodyEnd)}`;
  return { content: newContent, appended: true };
}

/**
 * Enforce FR6 write-surface guard for an arbitrary target section heading.
 * Throws `DevRecordError` when the section is read-only (AC/Dev Notes/Testing/etc.).
 */
export function assertWritable(section: string, allowed?: ReadonlySet<string>): void {
  if (!isWritableSection(section, allowed)) {
    throw new DevRecordError(
      `applyDevRecord: write to "${section}" is forbidden by the FR6 write-surface guard — ` +
        "only the work item's writable sections (Tasks/Progress, Dev/Implementation Record, " +
        'Change Log, Status, + record subsections) are writable.',
    );
  }
}

/**
 * Apply all authorised develop-agent writes to a story document:
 * - Tick task checkboxes by pattern
 * - Update Status (frontmatter + body)
 * - Write Dev Agent Record block
 * - Append Change Log entry
 *
 * All operations are guarded by `isWritableStorySection`. Any attempt to target a read-only
 * section (Acceptance Criteria, Dev Notes, Testing, Story, …) throws `DevRecordError` — the
 * agent never accidentally overwrites spec content.
 */
export function applyDevRecord(opts: ApplyDevRecordOptions): ApplyDevRecordResult {
  const readFile = opts.readFile ?? defaultFileReader;
  const writeFile = opts.writeFile ?? defaultFileWriter;

  let content: string;
  try {
    content = readFile(opts.storyFileAbs);
  } catch {
    throw new DevRecordError(`applyDevRecord: cannot read story file at ${opts.storyFileAbs}`);
  }

  let tasksTickedCount = 0;
  if (opts.tasksToTick?.length) {
    const res = tickTasks(content, opts.tasksToTick);
    content = res.content;
    tasksTickedCount = res.tickedCount;
  }

  let statusUpdated = false;
  if (opts.status !== undefined) {
    const res = updateStatus(content, opts.status, opts.config);
    content = res.content;
    statusUpdated = res.updated;
  }

  let devAgentRecordWritten = false;
  if (opts.devAgentRecord !== undefined) {
    const res = writeDevAgentRecord(content, opts.devAgentRecord, opts.config);
    content = res.content;
    devAgentRecordWritten = res.written;
  }

  let changeLogAppended = false;
  if (opts.changeLogEntry !== undefined) {
    const res = appendChangeLog(content, opts.changeLogEntry, opts.config);
    content = res.content;
    changeLogAppended = res.appended;
  }

  writeFile(opts.storyFileAbs, content);
  return { tasksTickedCount, statusUpdated, devAgentRecordWritten, changeLogAppended, content };
}
