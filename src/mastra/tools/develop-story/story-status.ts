import { readFileSync } from 'node:fs';

export class ArtifactToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArtifactToolError';
  }
}

/** Injectable file reader — default over node:fs; spec overrides with a fixed string / thrower. */
export type FileReader = (file: string) => string;

export const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');

export type StatusSource = 'frontmatter' | 'body' | 'none';

export interface StatusResult {
  /** Raw, dequoted status string exactly as written in the document (Title-Case, etc.). */
  status: string | null;
  source: StatusSource;
  /**
   * Canonical lifecycle key derived from `status` (Story 10.2 / FR2): deprecated synonyms mapped,
   * then lowercased and whitespace runs collapsed to single hyphens. `null` when `status` is `null`.
   * Downstream `=== 'ready-for-development'` comparisons MUST read this field, not raw `status`.
   */
  canonicalStatus: string | null;
}

const dequote = (v: string) =>
  v
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();

/**
 * FR2 deprecated-synonym map. Keys are the legacy spellings; values the current canonical labels.
 * Applied to the RAW status BEFORE lowercasing (keys are Title-Case for the prose synonyms).
 */
const DEPRECATED_STATUS: Record<string, string> = {
  'Ready for QA': 'Ready for Review',
  Completed: 'Accepted',
  'Ready for Done': 'Accepted',
  'ready-for-dev': 'ready-for-development',
};

/** Map deprecated synonyms, then lowercase + collapse internal whitespace runs to single hyphens. */
function canonicalize(raw: string | null): string | null {
  if (!raw) return null;
  const synonymMapped = DEPRECATED_STATUS[raw] ?? raw;
  return synonymMapped.toLowerCase().replace(/\s+/g, '-');
}

/**
 * Pure status canonicalizer (Story 10.3 Task 2a). Public re-export of the private `canonicalize`
 * so the develop-loop exit predicate (`shouldExitDevelopLoop`) and loop-body status audit (R3-1)
 * can normalize a raw status without re-reading the file. Applies the deprecated-synonym map, then
 * lowercases + hyphenates: `'Ready for Review' → 'ready-for-review'`, `'Accepted' → 'accepted'`.
 * Reuses the single source of truth (`canonicalize`) — does NOT duplicate the synonym map. Pure
 * (node-only, no `@mastra/core`) so it loads under `node --experimental-strip-types`.
 */
export function normalizeStatus(raw: string | null): string | null {
  return canonicalize(raw);
}

export function readStoryStatus(opts: {
  storyFileAbs: string;
  readFile?: FileReader;
}): StatusResult {
  const readFile = opts.readFile ?? defaultFileReader;
  let content: string;
  try {
    content = readFile(opts.storyFileAbs);
  } catch {
    throw new ArtifactToolError(`readStoryStatus: cannot read story file at ${opts.storyFileAbs}`);
  }

  // 1. Frontmatter: leading --- ... --- block, scan for `status:`
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (fm) {
    const line = /^status:\s*(.+)$/m.exec(fm[1]);
    if (line) {
      const status = dequote(line[1]);
      if (status) return { status, source: 'frontmatter', canonicalStatus: canonicalize(status) };
    }
  }

  // 2. Body fallback: `## Status` heading, first non-blank line beneath it
  const body = /^##\s+Status\s*$/m.exec(content);
  if (body) {
    const after = content.slice(body.index + body[0].length).split(/\r?\n/);
    for (const raw of after) {
      const t = raw.trim();
      if (t) return { status: t, source: 'body', canonicalStatus: canonicalize(t) };
    }
  }

  return { status: null, source: 'none', canonicalStatus: null };
}
