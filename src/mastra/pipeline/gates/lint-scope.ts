// Pure, `@mastra/core`-free changed-file scoping for the Lint Gate (task.36, follow-up to task.34).
// Imports nothing — loads directly under `node --experimental-strip-types --test`, exactly like
// `run-lint.ts` (the task.34 precedent).
//
// WHY this exists: task.34 ships the Lint Gate advisory-first because a whole-repo `npm run lint` FAILs
// on a repo's PRE-EXISTING lint debt, not just the change. So `failOnLint:true` is unusable on any repo
// that is not already lint-clean. The fix is to judge only the violations the current change introduced:
// the pipeline owns the base ref (`state.baseBranch`) and therefore the changed-file set, and hands that
// set to the repo's OWN lint command via a generic `{{changed}}` placeholder it declares in
// `lintCommandOverride`. Tool knowledge stays in the repo's config (ADR 0004 single-source-of-truth);
// this module only parses a diff and substitutes a token — NO product/tool strings ('biome'/'eslint'/…).

/** The generic placeholder a repo puts in its scoped `lintCommandOverride` (e.g. `["npx","biome","lint","{{changed}}"]`). */
export const CHANGED_TOKEN = '{{changed}}';

/**
 * Default cap on the changed-file count before the gate safe-degrades to an unscoped, advisory run.
 * Guards against command-line-length overflow when `{{changed}}` expands to hundreds of paths (Risk #2).
 */
export const DEFAULT_CHANGED_FILE_CAP = 200;

/**
 * Parse `git diff --name-only <base>...HEAD` stdout into a deduplicated, order-preserving file list.
 *
 * Pure string work — no git, no imports. Splits on newlines, trims each line, drops blanks, and dedupes
 * (a path can legitimately appear once per `--name-only` line, but a defensive dedupe keeps the expanded
 * command minimal). Returns `[]` for empty/whitespace input — the caller reads that as an empty changeset.
 */
export function changedLintFiles(diffNameOnlyStdout: string): string[] {
  if (!diffNameOnlyStdout?.trim()) return [];
  const seen = new Set<string>();
  const files: string[] = [];
  for (const line of diffNameOnlyStdout.split('\n')) {
    const file = line.trim();
    if (!file || seen.has(file)) continue;
    seen.add(file);
    files.push(file);
  }
  return files;
}

/** True when the resolved lint command carries the `{{changed}}` token — the guard that gates the diff. */
export function hasChangedToken(cmd: string[]): boolean {
  return cmd.includes(CHANGED_TOKEN);
}

/**
 * Drop every `{{changed}}` element from a command, yielding its unscoped form
 * (`["npm","run","lint","{{changed}}"]` → `["npm","run","lint"]`).
 *
 * Used on the SAFE-DEGRADE path: when the changed set cannot be computed (diff failure / unresolvable
 * base ref) or is too large (over the cap), the gate runs the repo's lint whole-repo — but the literal
 * token must never reach the linter as an argument, so it is stripped first. Pairs with the caller
 * forcing advisory mode on this path (a whole-repo blocking run would FAIL on pre-existing debt).
 */
export function stripChangedToken(cmd: string[]): string[] {
  return cmd.filter((part) => part !== CHANGED_TOKEN);
}

export interface SubstituteChangedOptions {
  /** Max changed files before signalling `over-cap` (caller safe-degrades to unscoped). Default {@link DEFAULT_CHANGED_FILE_CAP}. */
  cap?: number;
}

/**
 * Outcome of substituting the changed-file list into a token-bearing lint command. A discriminated union
 * so the Step 2e caller switches exhaustively over the four real cases (plus the unreachable `no-token`,
 * kept so the function is total and independently testable):
 *
 * - `substituted` — token present, non-empty changeset within the cap → run `cmd` (scoped; blocking allowed)
 * - `empty`       — token present but the changeset is empty → SKIP the gate (the change touched nothing to lint)
 * - `over-cap`    — token present but the changeset exceeds the cap → caller degrades to unscoped + advisory
 * - `no-token`    — command had no `{{changed}}` → return `cmd` verbatim (byte-identical to task.34)
 */
export type SubstituteChangedOutcome =
  | { status: 'substituted'; cmd: string[]; fileCount: number }
  | { status: 'empty' }
  | { status: 'over-cap'; fileCount: number }
  | { status: 'no-token'; cmd: string[] };

/**
 * Replace every `{{changed}}` element in `cmd` with the changed-file list, in place
 * (`["npx","biome","lint","{{changed}}"]` + `["a.ts","b.ts"]` → `["npx","biome","lint","a.ts","b.ts"]`).
 *
 * Pure. Signals `empty` / `over-cap` / `no-token` to the caller rather than deciding policy itself — the
 * Step 2e wiring owns the SKIP vs degrade-to-advisory routing. The `cap` (default
 * {@link DEFAULT_CHANGED_FILE_CAP}) bounds command-line length (Risk #2).
 */
export function substituteChangedToken(
  cmd: string[],
  files: string[],
  opts?: SubstituteChangedOptions,
): SubstituteChangedOutcome {
  if (!hasChangedToken(cmd)) return { status: 'no-token', cmd };
  if (files.length === 0) return { status: 'empty' };
  const cap = opts?.cap ?? DEFAULT_CHANGED_FILE_CAP;
  if (files.length > cap) return { status: 'over-cap', fileCount: files.length };

  const out: string[] = [];
  for (const part of cmd) {
    if (part === CHANGED_TOKEN) out.push(...files);
    else out.push(part);
  }
  return { status: 'substituted', cmd: out, fileCount: files.length };
}
