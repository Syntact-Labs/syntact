// Pure, `@mastra/core`-free helpers for the QA-loop working-tree diff check (task.19).
//
// Imports only `node:path` — safe to load directly in `qa-loop-diff.spec.ts` under
// `node --experimental-strip-types --test`. Mirrors the `qa-loop-check.ts` pure-helper pattern
// (Story 10.4): the git execution + HALT live in `qa-loop-body-step`; this module owns only the
// pathspec-building logic so it can be unit-tested without git or `@mastra/core`.

import path from 'node:path';

/**
 * Build the `git diff HEAD -- <pathspecs>` pathspec list for the QA loop's working-tree diff check.
 *
 * The base pathspec is `.` (whole tree). Each `excludePath` becomes a `:(exclude)<rel>` magic pathspec
 * so that file is ignored by `git diff`. Absolute paths are made `workingDir`-relative (git pathspecs
 * are interpreted relative to the command's cwd, which is `workingDir`); paths that resolve outside
 * `workingDir` (relative form starts with `..`) or are empty/falsy are dropped — a pathspec outside the
 * `-- .` scope is meaningless and would be a silent no-op anyway.
 *
 * Why exclusions exist (task.19 / review C1): the QA loop writes files into the work-item directory
 * BEFORE `qaFixAgent` runs — the work-item doc (Step 7 status backward-edge, `Ready for Review → In
 * Progress`), the in-progress implementation report, and earlier-cycle bug reports (`upsertBugReports`).
 * A whole-tree `git diff HEAD -- .` would therefore always be dirty at the post-qa-fix check, so "qa-fix
 * produced no changes — unfixable" could never fire. The Step 8b caller excludes the entire work-item
 * directory (`storyDirAbs`) — `qaFixAgent` only edits source/test files outside it — so the diff reflects
 * ONLY qa-fix's own edits and the HALT fires exactly when the fix changed nothing. A directory path
 * excludes everything beneath it; an exclude pointing at a single file works too.
 *
 * With an empty `excludePaths` (the default), the result is `['.']` — i.e. the diff is byte-equivalent
 * to the original whole-tree `git diff HEAD -- .` (CR1: shared-step / develop-story parity preserved).
 */
export function buildDiffPathspecs(
  workingDir: string,
  excludePaths: readonly (string | undefined)[] = [],
): string[] {
  const excludes = excludePaths
    .filter((p): p is string => Boolean(p))
    .map((p) => (path.isAbsolute(p) ? path.relative(workingDir, p) : p))
    // Normalise to forward slashes for the git pathspec, regardless of host path separator.
    .map((p) => p.split(path.sep).join('/'))
    .filter((p) => p.length > 0 && !p.startsWith('../'))
    .map((p) => `:(exclude)${p}`);
  return ['.', ...excludes];
}
