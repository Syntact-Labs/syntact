// Pure helpers for `scripts/publish-public.sh` — tag-name derivation and snapshot divergence
// classification. This module is the SINGLE implementation of both: the bash script shells out to
// this CLI rather than keeping a parallel `comm`/`grep` pipeline. A TypeScript reimplementation of
// logic bash also implements separately would be two sources of truth, and the spec would prove
// nothing — the same failure mode the publish script already guards against by keeping
// PRIVATE_WORKFLOWS a single array. (task.133)
//
// Run:  node --experimental-strip-types scripts/publish-public-helpers.ts derive-tag <today> [explicit]
//       node --experimental-strip-types scripts/publish-public-helpers.ts divergence <expected-csv> < names
//
// Strip-types safe: imports only Node built-ins.
import { readFileSync } from 'node:fs';

/** `snapshot-YYYY-MM-DD`, or the operator's explicit `--tag=` value. */
export function deriveTagName(explicit: string | undefined, today: string): string {
  if (explicit !== undefined) {
    const trimmed = explicit.trim();
    // An empty `--tag=` is an operator typo, not "absent". Falling back to the derived default here
    // would silently publish under a name the operator did not ask for, and would quietly falsify
    // the "publishing untagged is impossible" criterion. (review.2 I3)
    if (trimmed === '') {
      throw new Error('--tag= requires a non-empty value');
    }
    return trimmed;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) {
    throw new Error(`expected today as YYYY-MM-DD, got: ${JSON.stringify(today)}`);
  }
  return `snapshot-${today}`;
}

/** Normalise a path list: drop blanks, de-duplicate, sort. */
function normalise(paths: string[]): string[] {
  return [...new Set(paths.map((p) => p.trim()).filter((p) => p !== ''))].sort();
}

/**
 * Paths the snapshot diverges by that are NOT in the allowlist — the blocking set. These are
 * additions/modifications that would reach the public repo, most often working-tree contamination
 * that the dirty-tree precondition could not see (it runs before `git checkout $SOURCE_BRANCH`, so a
 * cross-branch `.gitignore` differential slips past it).
 */
export function unexpectedDivergence(expected: string[], actual: string[]): string[] {
  const allow = new Set(normalise(expected));
  return normalise(actual).filter((p) => !allow.has(p));
}

/**
 * Allowlist entries that did NOT show up in the diff — a stale allowlist. Non-blocking by decision
 * (review.2 Q1): a missing entry means the private workflow was already absent from the source
 * branch, so nothing private leaked and the snapshot is safe. Blocking here would be exactly the
 * over-strictness the task's Risk 4 rates Major. Warn loudly instead so the list cannot rot silently.
 */
export function missingAllowlistEntries(expected: string[], actual: string[]): string[] {
  const seen = new Set(normalise(actual));
  return normalise(expected).filter((p) => !seen.has(p));
}

/** Split a comma-separated CLI list. */
function splitCsv(raw: string): string[] {
  return raw.split(',');
}

// --- CLI ---------------------------------------------------------------------
// EVERY result line is prefix-tagged (`TAG` / `UNEXPECTED` / `MISSING`) and the caller extracts by
// prefix. This is not decoration — it is load-bearing. A `node` shim (nvm's lazy loader is the one
// observed here) can print several KB of banner text to STDOUT before the real process runs, so a
// naive `VAR="$(node ...)"` captures the banner too. Prefix-tagging makes the contract immune to any
// preamble, and it avoids a jq dependency at publish time. Verified: an unguarded capture returned
// 8.7 KB of nvm help text with the tag appended. (task.133 / review.2 I5)
function main(): void {
  const [command, ...rest] = process.argv.slice(2);

  if (command === 'derive-tag') {
    const [today, explicit] = rest;
    if (today === undefined) {
      console.error('usage: publish-public-helpers derive-tag <today> [explicit]');
      process.exit(2);
    }
    console.log(`TAG\t${deriveTagName(explicit, today)}`);
    return;
  }

  if (command === 'divergence') {
    const [expectedCsv] = rest;
    if (expectedCsv === undefined) {
      console.error('usage: publish-public-helpers divergence <expected-csv>  (actual on stdin)');
      process.exit(2);
    }
    const expected = splitCsv(expectedCsv);
    const actual = readFileSync(0, 'utf8').split('\n');
    for (const p of unexpectedDivergence(expected, actual)) {
      console.log(`UNEXPECTED\t${p}`);
    }
    for (const p of missingAllowlistEntries(expected, actual)) {
      console.log(`MISSING\t${p}`);
    }
    return;
  }

  console.error(`unknown command: ${String(command)} (expected derive-tag | divergence)`);
  process.exit(2);
}

// Run main() only when invoked as a script, not when imported by the spec.
if (process.argv[1]?.endsWith('publish-public-helpers.ts')) {
  try {
    main();
  } catch (err) {
    console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
}
