import { resolveCoverageGate } from '../../agents/shared/develop-output.ts';

export interface TestRunInput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface TestRunSummary {
  testStatus: 'pass' | 'fail' | 'none';
  coverage: {
    source: 'repo-config' | 'none';
    threshold: number | null;
    met: boolean | null;
  };
  rawOutput: string;
}

const NO_TESTS_PATTERNS = [
  /no tests? (found|ran|collected)/i,
  /0 (tests?|specs?|suites?) (found|ran|passed)/i,
  /^no test files found/im,
  /test suite: 0 total/i,
  /tests:\s+0\s+total/i,
  /no test files match/i,
];

/**
 * Return true when stdout/stderr indicate no tests exist in the repo
 * (empty test suite, no test files found, etc.).
 */
export function looksLikeNoTests(stdout: string, stderr: string): boolean {
  const combined = `${stdout}\n${stderr}`;
  return NO_TESTS_PATTERNS.some((p) => p.test(combined));
}

/**
 * Extract the "test" npm script value from a package.json text body.
 * Returns null when the field is absent or set to the default no-op stub
 * ("echo \"Error: no test specified\" && exit 1").
 */
export function extractTestCommand(packageJsonText: string): string | null {
  if (!packageJsonText || !packageJsonText.trim()) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(packageJsonText) as Record<string, unknown>;
  } catch {
    return null;
  }
  const scripts = parsed['scripts'];
  if (!scripts || typeof scripts !== 'object') return null;
  const testScript = (scripts as Record<string, unknown>)['test'];
  if (typeof testScript !== 'string') return null;
  // Node default no-op stub — treat as absent
  if (testScript.includes('no test specified')) return null;
  return testScript.trim() || null;
}

/**
 * Parse a line-coverage percentage from test runner stdout.
 * Supports Istanbul / nyc / c8 / Vitest / Jest summary formats.
 * Returns null when no recognisable coverage line is found.
 */
export function extractCoveragePercent(stdout: string): number | null {
  // c8 / Istanbul text table: "Lines  |  85.00 |" or "All files | ... | 85.00 |"
  const tablePatterns = [
    /lines\s*\|\s*(\d+(?:\.\d+)?)\s*\|/i,
    /all files\s*\|[^|]*\|[^|]*\|[^|]*\|\s*(\d+(?:\.\d+)?)\s*\|/i,
    /all files\s*\|[^|]*\|[^|]*\|\s*(\d+(?:\.\d+)?)\s*\|/i,
  ];
  for (const pat of tablePatterns) {
    const m = pat.exec(stdout);
    if (m) {
      const v = parseFloat(m[1]);
      if (!isNaN(v) && v >= 0 && v <= 100) return v;
    }
  }
  // "Lines: 85.00%" or "Stmts: 80%" (Jest --coverage summary)
  const summaryPatterns = [
    /lines\s*:\s*(\d+(?:\.\d+)?)\s*%/i,
    /statements\s*:\s*(\d+(?:\.\d+)?)\s*%/i,
  ];
  for (const pat of summaryPatterns) {
    const m = pat.exec(stdout);
    if (m) {
      const v = parseFloat(m[1]);
      if (!isNaN(v) && v >= 0 && v <= 100) return v;
    }
  }
  return null;
}

/**
 * Classify a completed test run.
 *
 * - `testStatus: 'none'`  — no tests exist in the repo (empty suite pattern matched)
 * - `testStatus: 'pass'`  — exit code 0 (and tests were found)
 * - `testStatus: 'fail'`  — non-zero exit code
 *
 * Coverage gate: threshold is read from `coverageConfigText` via `resolveCoverageGate`
 * (never hard-coded). `met` is null when no threshold is configured or coverage percent
 * cannot be parsed from the output.
 */
export function classifyTestRun(
  result: TestRunInput,
  coverageConfigText: string = '',
): TestRunSummary {
  const { exitCode, stdout, stderr } = result;
  const rawOutput = `${stdout}\n${stderr}`.trim();

  const noTests = looksLikeNoTests(stdout, stderr);
  const testStatus: 'pass' | 'fail' | 'none' = noTests ? 'none' : exitCode === 0 ? 'pass' : 'fail';

  const gate = resolveCoverageGate(coverageConfigText);

  let met: boolean | null = null;
  if (gate.source === 'repo-config' && gate.threshold !== null) {
    const actualPercent = extractCoveragePercent(stdout);
    if (actualPercent !== null) {
      met = actualPercent >= gate.threshold;
    }
  }

  return {
    testStatus,
    coverage: {
      source: gate.source,
      threshold: gate.threshold,
      met,
    },
    rawOutput,
  };
}
