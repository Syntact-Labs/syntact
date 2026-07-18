import path from 'node:path';
import { readFileSync } from 'node:fs';

/** Injected for hermetic specs; default reads utf8 and throws (ENOENT) on a missing file. */
export type FileReader = (file: string) => string;
const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');

/** FR20 fallback set — clone-relative, resolved INSIDE the clone (never the framework tree). */
export const DEFAULT_ALWAYS_LOAD = [
  'docs/architecture/concepts/coding-standards.md',
  'docs/architecture/concepts/tech-stack.md',
  'docs/architecture/concepts/source-tree.md',
] as const;

export interface AlwaysLoadFile {
  path: string;
  contents: string;
}
export interface AlwaysLoadResult {
  source: 'config' | 'defaults';
  configFile: string;
  files: AlwaysLoadFile[];
  skipped: string[];
}

/**
 * Extract the `devLoadAlwaysFiles` block sequence from raw skills-config.yaml text.
 * Line-based on purpose — there is no YAML parser in the dep set and Epic 7 forbids adding one
 * (precedent: story-status.ts parses frontmatter the same way). Block style only; an inline flow
 * sequence (`devLoadAlwaysFiles: [a, b]`) returns [] so the caller falls back to defaults.
 */
export function parseDevLoadAlwaysFiles(yamlText: string): string[] {
  const lines = yamlText.split(/\r?\n/);
  const keyIdx = lines.findIndex((l) => l.trimStart().startsWith('devLoadAlwaysFiles:'));
  if (keyIdx === -1) return [];
  // Reject the inline-flow form: anything non-empty (and not a comment) after the colon.
  const afterColon = lines[keyIdx].slice(lines[keyIdx].indexOf(':') + 1).trim();
  if (afterColon && !afterColon.startsWith('#')) return [];
  const out: string[] = [];
  for (let i = keyIdx + 1; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === '') continue; // tolerate blank lines between items
    const indented = /^\s+/.test(raw);
    const item = raw.trim();
    if (!indented || !item.startsWith('- ')) break; // next key / dedent ends the sequence
    let val = item.slice(2).trim();
    const hash = val.indexOf(' #'); // strip trailing comment
    if (hash !== -1) val = val.slice(0, hash).trim();
    val = val.replace(/^['"]|['"]$/g, '').trim(); // strip surrounding quotes
    if (val) out.push(val);
  }
  return out;
}

/** Resolve the always-load context for the develop agent (FR20). Pure, read-only, never throws. */
export function resolveAlwaysLoad({
  cloneRoot,
  configFile = 'skills-config.yaml',
  readFile = defaultFileReader,
}: {
  cloneRoot: string;
  configFile?: string;
  readFile?: FileReader;
}): AlwaysLoadResult {
  let parsed: string[] = [];
  try {
    const text = readFile(path.join(cloneRoot, configFile));
    parsed = parseDevLoadAlwaysFiles(text);
  } catch {
    parsed = []; // config absent / unreadable → defaults
  }
  const source: 'config' | 'defaults' = parsed.length > 0 ? 'config' : 'defaults';
  const list = parsed.length > 0 ? parsed : [...DEFAULT_ALWAYS_LOAD];

  const files: AlwaysLoadFile[] = [];
  const skipped: string[] = [];
  for (const p of list) {
    try {
      files.push({ path: p, contents: readFile(path.join(cloneRoot, p)) });
    } catch {
      skipped.push(p); // missing always-load file: logged by the wrapper, non-blocking (FR20)
    }
  }
  return { source, configFile, files, skipped };
}
