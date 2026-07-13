import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Neutral, `@mastra/core`-free scaffolding shared by the develop-task and develop-story Phase-0
 * work-item resolvers (task.23).
 *
 * Holds the pieces that were 65–80% copy-paste between `resolve-task*.ts` and `resolve-story*.ts`:
 *   - the injected-fs contract (`ResolveFsOps`) + glob primitives (`globToRegExp` / `matchGlob`),
 *     previously OWNED by `develop-story/resolve-story.ts` and cross-imported by the task side;
 *   - the real `node:fs` helpers (`walk`, `escapeRegExp`, `createRealFsOps`) that were duplicated
 *     VERBATIM in the two `resolve-{task,story}-step.ts` files;
 *   - the small structural helpers (`stripTrailingSlash`, `FRONTMATTER_RE`, `makeUnresolved`,
 *     `makeIsCanonicalFile`) duplicated across both pure helpers;
 *   - the parameterised ref-form resolver (`resolveCommonForm`) and status gate
 *     (`classifyStatusGate`) that carry the shared structure while the per-work-item rules
 *     (noun, canonical-file pattern, recognized/terminal status sets, the bare-id task form, the
 *     `epic:` precondition) stay in each thin wrapper.
 *
 * Imports only `node:fs` + `node:path` so the module loads under the configured test runner
 * (`node --experimental-strip-types --test "src/**\/*.spec.ts"`) — mirrors the pure-module pattern
 * of `pipeline/loops/qa-loop-diff.ts`. [Source: task.23 §3–§4; project memory — test-runner-strip-types-constraints]
 */

/**
 * Injected filesystem operations. Keeps the pure resolvers free of `node:fs` at the call site so the
 * specs drive them with hermetic in-memory fakes; the `*-step.ts` wrappers supply the real `node:fs`
 * implementations via `createRealFsOps`. [Source: story-status.ts FileReader pattern; story.12.2.plan §Task 1]
 */
export interface ResolveFsOps {
  /** Return absolute paths under `cwd` whose path relative to `cwd` matches the glob `pattern`. */
  glob: (pattern: string, cwd: string) => string[];
  /** Read a UTF-8 file; throws on a missing path (reused for the `epic:` frontmatter probe). */
  readFile: (abs: string) => string;
  /** Return absolute work-item-file paths under `docsRoot` whose frontmatter contains the `key: value` `needle`. */
  grepFrontmatter: (needle: string, docsRoot: string) => string[];
}

/** Failure half of every resolver's discriminated union. */
export type UnresolvedResult = { ok: false; blockingIssues: string[] };

/** Outcome of `resolveCommonForm`: a single candidate file, or a settled unresolved HALT. */
export type ResolveOutcome = { ok: true; resolvedAbs: string } | UnresolvedResult;

/** The ref forms whose resolution is identical (modulo the work-item noun) across task and story. */
export type CommonRefForm = 'abs-path' | 'rel-path' | 'dir' | 'bare' | 'gh-issue' | 'jira-key';

const REGEX_SPECIALS = new Set(['.', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\']);

/**
 * Convert a glob (`**` crosses directories, `*` matches within a path segment) to an anchored RegExp.
 * Pure + node-only so both the real `node:fs` glob (in the step) and the spec fake can share it.
 */
export function globToRegExp(glob: string): RegExp {
  let re = '^';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?'; // `**/` — any number of leading dirs, including none
        } else {
          re += '.*'; // `**` — any chars, crossing slashes
        }
      } else {
        re += '[^/]*'; // `*` — any chars within a single path segment
      }
    } else if (REGEX_SPECIALS.has(c)) {
      re += `\\${c}`;
    } else {
      re += c;
    }
  }
  return new RegExp(`${re}$`);
}

/** True when `relPath` matches the glob `pattern`. */
export function matchGlob(pattern: string, relPath: string): boolean {
  return globToRegExp(pattern).test(relPath);
}

/** Strip a single trailing slash (directory refs). */
export function stripTrailingSlash(s: string): string {
  return s.endsWith('/') ? s.slice(0, -1) : s;
}

/** Shared frontmatter-block matcher: captures the YAML between the leading `---` fences. */
export const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---/;

/** Escape regex metacharacters so a literal frontmatter value never reaches the RegExp as syntax. */
export const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Read the tracker issue ref from a work-item document's frontmatter: `github_issue` (number → numeric
 * string, e.g. `"40"`) or `jira_key` (e.g. `"PROJ-123"`). Returns null when neither field is present
 * or parseable. Used by `resolveTaskStep` / `resolveStoryStep` to populate `state.trackerIssueRef` so
 * downstream tracker calls receive the REAL linked issue — never a digit fabricated from the work-item
 * id / branch name (which would signal a nonexistent or unrelated issue). Work-item-neutral: the story
 * and task resolve steps both call it. [Source: tracker issueRef wiring]
 */
export function readTrackerIssueRef(docFile: string, fsOps: ResolveFsOps): string | null {
  let content: string;
  try {
    content = fsOps.readFile(docFile);
  } catch {
    return null;
  }
  const fm = FRONTMATTER_RE.exec(content);
  if (!fm) return null;
  const body = fm[1];
  const ghMatch = /^github_issue:\s*(\d+)\s*$/m.exec(body);
  if (ghMatch) return ghMatch[1];
  const jiraMatch = /^jira_key:\s*([A-Z][A-Z0-9]+-\d+)\s*$/m.exec(body);
  if (jiraMatch) return jiraMatch[1];
  return null;
}

/** Recursively list every file path under `dir` (returns [] when `dir` is unreadable/absent). */
export function walk(dir: string): string[] {
  const out: string[] = [];
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(abs));
      else out.push(abs);
    }
  } catch {
    // unreadable/absent directory contributes nothing
  }
  return out;
}

/**
 * Build the real `node:fs`-backed `ResolveFsOps` injected into the pure resolvers. `candidateBasename`
 * is the per-work-item canonical-doc basename matcher (`/^story\.\d+\.\d+\./` or `/^task\.\d+\./`) used
 * to pre-filter `grepFrontmatter` to the right document family before reading frontmatter.
 *
 * Defence-in-depth: callers only pass regex-safe needles (numeric issue IDs, `[A-Z]+-\d+` Jira keys),
 * but both `key` and `value` are escaped so a future caller's metacharacters can never be interpreted
 * as RegExp syntax.
 */
export function createRealFsOps(candidateBasename: RegExp): ResolveFsOps {
  return {
    readFile: (abs) => readFileSync(abs, 'utf8'),
    glob: (pattern, cwd) => walk(cwd).filter((abs) => matchGlob(pattern, path.relative(cwd, abs))),
    grepFrontmatter: (needle, docsRoot) => {
      const colon = needle.indexOf(':');
      const key = needle.slice(0, colon).trim();
      const value = needle.slice(colon + 1).trim();
      const lineRe = new RegExp(`^${escapeRegExp(key)}:\\s*${escapeRegExp(value)}\\s*$`, 'm');
      return walk(docsRoot)
        .filter((abs) => abs.endsWith('.md') && candidateBasename.test(path.basename(abs)))
        .filter((abs) => {
          let content: string;
          try {
            content = readFileSync(abs, 'utf8');
          } catch {
            return false;
          }
          const fm = FRONTMATTER_RE.exec(content);
          return !!fm && lineRe.test(fm[1]);
        });
    },
  };
}

/**
 * Build the canonical-doc predicate for a work item: a basename matching `idPattern` that is NOT a
 * co-located sub-artifact (matched by `excludePattern`). Story passes `/^story\.\d+\.\d+\./` +
 * `/\.(qa|gate|bug|implementation|review|plan)\./`; task adds the `dod` exclusion.
 */
export function makeIsCanonicalFile(
  idPattern: RegExp,
  excludePattern: RegExp,
): (abs: string) => boolean {
  return (abs) => {
    const base = path.basename(abs);
    return idPattern.test(base) && !excludePattern.test(base);
  };
}

/**
 * Build the `unresolved(ref, detail)` factory for a resolver, embedding its `label` (`resolve-story`
 * or `resolve-task`) so every unresolved HALT carries the identical, prefixed blocking-issue string.
 */
export function makeUnresolved(label: string): (ref: string, detail?: string) => UnresolvedResult {
  return (ref, detail) => ({
    ok: false,
    blockingIssues: [`${label}: unresolved ref '${ref}'${detail ? ` — ${detail}` : ''}`],
  });
}

/**
 * Resolve one of the six common ref forms to a single candidate file inside the clone, enforcing the
 * FR21 out-of-clone guard. The per-work-item specifics arrive as parameters — the `noun`
 * (`'story'` / `'task'`, woven into both the globs `${noun}.*.md` / `**\/${noun}.*.md` and every
 * detail message), the `docsRoot` to search (`docs` vs `docs/tasks`), the `isCanonical` predicate, and
 * the resolver's `unresolved` factory — so this function never branches on a work-item flag.
 *
 * The task-only `bare-id` form (recursive `**\/task.{id}.*.md` + registry cross-check) is NOT handled
 * here: it stays in the task wrapper, which intercepts it before delegating the remaining forms.
 */
export function resolveCommonForm(
  form: CommonRefForm,
  ref: string,
  opts: {
    noun: string;
    workingDir: string;
    docsRoot: string;
    isCanonical: (abs: string) => boolean;
    fsOps: ResolveFsOps;
    unresolved: (ref: string, detail?: string) => UnresolvedResult;
  },
): ResolveOutcome {
  const { noun, workingDir, docsRoot, isCanonical, fsOps, unresolved } = opts;

  if (form === 'abs-path' || form === 'rel-path') {
    const abs = path.isAbsolute(ref) ? path.resolve(ref) : path.resolve(workingDir, ref);
    // FR21 / IV2: a path that escapes the clone resolves as unresolved (no out-of-clone read).
    const rel = path.relative(workingDir, abs);
    if (rel.startsWith('..') || path.isAbsolute(rel))
      return unresolved(ref, 'path is outside the clone (FR21)');
    try {
      fsOps.readFile(abs); // existence probe
    } catch {
      return unresolved(ref, `${noun} file not found in clone`);
    }
    return { ok: true, resolvedAbs: abs };
  }

  if (form === 'dir') {
    const dirAbs = path.isAbsolute(ref)
      ? path.resolve(stripTrailingSlash(ref))
      : path.resolve(workingDir, stripTrailingSlash(ref));
    const rel = path.relative(workingDir, dirAbs);
    if (rel.startsWith('..') || path.isAbsolute(rel))
      return unresolved(ref, 'directory is outside the clone (FR21)');
    const matches = fsOps.glob(`${noun}.*.md`, dirAbs).filter(isCanonical);
    if (matches.length !== 1) {
      return unresolved(
        ref,
        matches.length === 0
          ? `no ${noun} file in directory`
          : `multiple ${noun} files in directory`,
      );
    }
    return { ok: true, resolvedAbs: matches[0] };
  }

  if (form === 'bare') {
    const frag = ref.replace(new RegExp(`^${noun}\\.`), '').replace(/\.md$/, '');
    const all = fsOps.glob(`**/${noun}.*.md`, docsRoot).filter(isCanonical);
    const matches = Array.from(new Set(all.filter((p) => path.basename(p).includes(frag))));
    if (matches.length !== 1) {
      return unresolved(
        ref,
        matches.length === 0
          ? `no matching ${noun} file`
          : `ambiguous — multiple ${noun} files match`,
      );
    }
    return { ok: true, resolvedAbs: matches[0] };
  }

  if (form === 'gh-issue') {
    const num = (/\d+/.exec(ref) ?? [])[0];
    if (!num) return unresolved(ref, 'no issue number');
    const matches = Array.from(
      new Set(fsOps.grepFrontmatter(`github_issue: ${num}`, docsRoot).filter(isCanonical)),
    );
    if (matches.length === 0) return unresolved(ref, `no ${noun} with github_issue: ${num}`);
    return { ok: true, resolvedAbs: matches[0] };
  }

  // jira-key
  const matches = Array.from(
    new Set(fsOps.grepFrontmatter(`jira_key: ${ref}`, docsRoot).filter(isCanonical)),
  );
  if (matches.length === 0) return unresolved(ref, `no ${noun} with jira_key: ${ref}`);
  return { ok: true, resolvedAbs: matches[0] };
}

/** Outcome of the shared status set-membership check; the wrapper builds its own message per case. */
export type StatusGate = 'proceed' | 'terminal' | 'unexpected';

/**
 * Classify a normalized/canonical status against a work item's recognized + terminal sets. `terminal`
 * wins over `recognized` (terminal members are also recognized). Messages stay in each wrapper because
 * their noun + enum phrasing genuinely diverge; only the set-membership structure is shared here.
 */
export function classifyStatusGate(
  status: string,
  recognized: ReadonlySet<string>,
  terminal: ReadonlySet<string>,
): StatusGate {
  if (terminal.has(status)) return 'terminal';
  if (!recognized.has(status)) return 'unexpected';
  return 'proceed';
}
