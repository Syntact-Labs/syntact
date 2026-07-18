// Pure, `@mastra/core`-free core for the Lint Gate (task.34). Imports nothing — loads directly under
// `node --experimental-strip-types --test`, exactly like `tools/run-tests.ts` (the test-gate precedent).
//
// The rules are NOT here: this module never encodes a single lint rule. It only (a) finds the target
// repo's OWN `lint` script and (b) classifies the run by exit code. The repo's lint config is the single
// source of truth (ADR 0003/0004); the gate carries no product strings. [task.34; mirrors run-tests.ts]

export interface LintRunInput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface LintRunSummary {
  lintStatus: 'pass' | 'fail';
  rawOutput: string;
}

/**
 * Extract the `lint` npm script value from a package.json text body.
 *
 * Returns null when package.json is empty/unparseable, has no `scripts` object, or has no `scripts.lint`.
 * There is no Node default lint stub to special-case (unlike `extractTestCommand`'s "no test specified").
 * Detects `lint` only — typecheck is intentionally a separate, deferred concern (task.34, lint-only v1).
 */
export function extractLintCommand(packageJsonText: string): string | null {
  if (!packageJsonText?.trim()) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(packageJsonText) as Record<string, unknown>;
  } catch {
    return null;
  }
  const scripts = parsed['scripts'];
  if (!scripts || typeof scripts !== 'object') return null;
  const lintScript = (scripts as Record<string, unknown>)['lint'];
  if (typeof lintScript !== 'string') return null;
  return lintScript.trim() || null;
}

/**
 * Classify a completed lint run by exit code.
 *
 * - `lintStatus: 'pass'` — exit code 0 (linter found no blocking violations)
 * - `lintStatus: 'fail'` — non-zero exit code
 *
 * `rawOutput` is the trimmed `stdout`+`stderr`, fed verbatim to the fix step on FAIL. There is no
 * "empty" classification (a lint run with nothing to check still exits 0 = pass); the no-script case
 * is SKIPped upstream in `runLintGate` (no command configured).
 */
export function classifyLintRun(result: LintRunInput): LintRunSummary {
  const { exitCode, stdout, stderr } = result;
  const rawOutput = `${stdout}\n${stderr}`.trim();
  return { lintStatus: exitCode === 0 ? 'pass' : 'fail', rawOutput };
}
