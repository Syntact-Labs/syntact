import { readFileSync, writeFileSync } from 'node:fs';

/**
 * Pure, `@mastra/core`-free story-doc edit/promote helper for `reviewAgent`'s FR5 write surface.
 *
 * Reads a story document, applies targeted section replacements, optionally promotes the dual status
 * fields (frontmatter `status:` + body `## Status`), and writes the result back. File IO is injectable
 * (`FileReader`/`FileWriter`) so the logic is fully unit-tested under the strip-types test runner,
 * mirroring `story-status.ts`. The `createTool` wrapper in `story-edit-tool.ts` stays thin and supplies
 * the `repoRoot(requestContext)` re-rooting (FR21). [Source: src/mastra/tools/develop-story/story-status.ts]
 */

export class StoryEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoryEditError';
  }
}

/** Injectable file reader — default over node:fs; specs override with a fixed string / thrower. */
export type FileReader = (file: string) => string;
/** Injectable file writer — default over node:fs; specs capture the written content. */
export type FileWriter = (file: string, content: string) => void;

export const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');
export const defaultFileWriter: FileWriter = (file, content) =>
  writeFileSync(file, content, 'utf8');

/** A targeted section replacement: replace the body of the `## {section}` heading with `replacement`. */
export interface SectionEdit {
  section: string;
  replacement: string;
}

/** Dual status-field promotion values (see `promotionEdits()` in review-output.ts). */
export interface PromoteTo {
  /** Frontmatter `status:` value, e.g. "ready-for-development" (lowercase-kebab). */
  frontmatter: string;
  /** Body `## Status` value, e.g. "Ready for Development" (Title Case). */
  body: string;
}

export interface ApplyStoryEditsOptions {
  storyFileAbs: string;
  edits?: SectionEdit[];
  promoteTo?: PromoteTo;
  /**
   * Upsert arbitrary frontmatter key-value pairs (acceptance-path fields: completed_date, updated,
   * pr_number). Applied AFTER any `promoteTo` status write. Adds the key if absent, overwrites if
   * present. Operates only within the leading --- ... --- block; noops if the block is absent.
   */
  frontmatterFields?: Record<string, string>;
  readFile?: FileReader;
  writeFile?: FileWriter;
}

export interface ApplyStoryEditsResult {
  /** How many section edits matched a heading and were applied. */
  applied: number;
  /** True when a status promotion was requested AND at least one status field was rewritten. */
  promoted: boolean;
  /** The final document content (also written via the FileWriter). */
  content: string;
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Replace the body of a markdown section (the text between its heading and the next heading of the
 * same-or-higher level). Returns `ok: false` (content unchanged) when the section heading is absent —
 * the restricted write surface never invents sections.
 */
export function replaceSection(
  content: string,
  section: string,
  replacement: string,
): { content: string; ok: boolean } {
  const headingRe = new RegExp(`^(#{1,6})[ \\t]+${escapeRegExp(section)}[ \\t]*$`, 'm');
  const m = headingRe.exec(content);
  if (!m) return { content, ok: false };

  const level = m[1].length;
  const bodyStart = m.index + m[0].length;
  const after = content.slice(bodyStart);

  // Boundary = the next heading at level <= the current heading's level.
  const boundaryRe = new RegExp(`^#{1,${level}}[ \\t]+\\S`, 'm');
  const bm = boundaryRe.exec(after);
  const bodyEnd = bm ? bodyStart + bm.index : content.length;

  const tail = content.slice(bodyEnd);
  const newContent = `${content.slice(0, bodyStart)}\n\n${replacement}\n\n${tail}`;
  return { content: newContent, ok: true };
}

/**
 * Upsert key-value pairs in the YAML frontmatter block (--- ... ---). Each key is either added
 * (if absent) or overwritten (if present). No-op when the frontmatter block is absent or the
 * fields map is empty.
 */
export function applyFrontmatterFields(content: string, fields: Record<string, string>): string {
  if (!fields || Object.keys(fields).length === 0) return content;
  const fm = /^(---\r?\n)([\s\S]*?)(\r?\n---)/.exec(content);
  if (!fm) return content;

  let block = fm[2];
  for (const [key, value] of Object.entries(fields)) {
    const lineRe = new RegExp(`^${escapeRegExp(key)}:[ \\t]*.+$`, 'm');
    const newLine = `${key}: ${value}`;
    if (lineRe.test(block)) {
      block = block.replace(lineRe, newLine);
    } else {
      block = block + `\n${newLine}`;
    }
  }

  return `${content.slice(0, fm.index)}${fm[1]}${block}${fm[3]}${content.slice(fm.index + fm[0].length)}`;
}

/** Promote the dual status fields. Returns whether each field was rewritten. */
export function applyPromotion(
  content: string,
  promoteTo: PromoteTo,
): { content: string; promoted: boolean } {
  let out = content;
  let frontmatterChanged = false;
  let bodyChanged = false;

  // 1. Frontmatter `status:` inside the leading --- ... --- block.
  const fm = /^(---\r?\n)([\s\S]*?)(\r?\n---)/.exec(out);
  if (fm && /^status:[ \t]*.+$/m.test(fm[2])) {
    const newBlock = fm[2].replace(/^status:[ \t]*.+$/m, `status: ${promoteTo.frontmatter}`);
    out = `${out.slice(0, fm.index)}${fm[1]}${newBlock}${fm[3]}${out.slice(fm.index + fm[0].length)}`;
    frontmatterChanged = true;
  }

  // 2. Body `## Status` heading — replace the first non-blank line beneath it.
  const bodyStatusRe = /^(#{1,6}[ \t]+Status[ \t]*\r?\n[\s\S]*?\n)([ \t]*\S[^\r\n]*)/m;
  if (bodyStatusRe.test(out)) {
    out = out.replace(
      bodyStatusRe,
      (_full, head: string, _firstLine: string) => `${head}${promoteTo.body}`,
    );
    bodyChanged = true;
  }

  return { content: out, promoted: frontmatterChanged || bodyChanged };
}

/**
 * Apply review fixes + optional status promotion to a story doc, writing the result.
 * The write surface is restricted to section replacements + the dual status promotion (FR5) — it is
 * NOT a general-purpose editor and holds no tracker/commit side-effects (ADR 0001).
 */
export function applyStoryEdits(opts: ApplyStoryEditsOptions): ApplyStoryEditsResult {
  const readFile = opts.readFile ?? defaultFileReader;
  const writeFile = opts.writeFile ?? defaultFileWriter;

  let content: string;
  try {
    content = readFile(opts.storyFileAbs);
  } catch {
    throw new StoryEditError(`applyStoryEdits: cannot read story file at ${opts.storyFileAbs}`);
  }

  let applied = 0;
  for (const edit of opts.edits ?? []) {
    const res = replaceSection(content, edit.section, edit.replacement);
    if (res.ok) {
      content = res.content;
      applied += 1;
    }
  }

  let promoted = false;
  if (opts.promoteTo) {
    const res = applyPromotion(content, opts.promoteTo);
    content = res.content;
    promoted = res.promoted;
  }

  if (opts.frontmatterFields && Object.keys(opts.frontmatterFields).length > 0) {
    content = applyFrontmatterFields(content, opts.frontmatterFields);
  }

  writeFile(opts.storyFileAbs, content);
  return { applied, promoted, content };
}
