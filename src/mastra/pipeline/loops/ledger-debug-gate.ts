/**
 * task.108 (A12) — explicit debug-flag gate for the task.99 SC4 QA-ledger observability seam.
 *
 * The QA-loop judge-preamble capture (writing `judge-preamble.cycle-{n}.txt` when
 * `QA_LEDGER_DEBUG_DIR` is set) is a development/test-only observability hook. task.99 kept it
 * env-gated and byte-unchanged in production, but a bare `process.env` read still leaves it live in
 * the acceptance-gating path: an operator who set `QA_LEDGER_DEBUG_DIR` in a production environment
 * would silently start writing artifacts to disk on every QA cycle.
 *
 * This helper adds an explicit debug-build flag on top of the directory check so the hook is
 * unambiguously inert by default in a production build. The flag defaults ON everywhere except
 * `NODE_ENV === 'production'` — the sole consumer of `QA_LEDGER_DEBUG_DIR` is the task.99
 * live-oscillation dev/test harness, which runs outside production, so a non-production default-on
 * gate keeps that capture workflow fully functional while closing the production foot-gun.
 *
 * Pure and `@mastra/core`-free so it loads under the `--experimental-strip-types` test runner.
 */

/**
 * True when the QA-ledger debug seam is enabled for the current build — i.e. the process is NOT a
 * production build. Defaults on when `NODE_ENV` is unset (dev/test), off only for
 * `NODE_ENV === 'production'`.
 */
export function isLedgerDebugBuild(nodeEnv: string | undefined): boolean {
  return nodeEnv !== 'production';
}

/**
 * Resolve the directory the QA-ledger judge-preamble capture should write to, or `undefined` when
 * capture must be skipped. Capture runs only when BOTH a directory is configured
 * (`QA_LEDGER_DEBUG_DIR`) AND the debug flag is on ({@link isLedgerDebugBuild}). Returning the
 * directory (rather than a bare boolean) lets the call site narrow it to `string` without a
 * non-null assertion.
 *
 * @param ledgerDebugDir the raw `QA_LEDGER_DEBUG_DIR` value (may be undefined/empty)
 * @param nodeEnv the raw `NODE_ENV` value (may be undefined)
 */
export function resolveLedgerDebugCaptureDir(
  ledgerDebugDir: string | undefined,
  nodeEnv: string | undefined,
): string | undefined {
  if (!ledgerDebugDir) return undefined;
  if (!isLedgerDebugBuild(nodeEnv)) return undefined;
  return ledgerDebugDir;
}
