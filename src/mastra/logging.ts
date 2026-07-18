/**
 * task.124 (roadmap P1-6/P1-7) — correlated run observability. Two pure seams:
 *
 *   1. Config-driven log FORMAT selection (`resolveLoggerOptions`) — `src/mastra/index.ts` spreads the
 *      result into `new PinoLogger({ name, ... })`, so prod emits parseable JSON to stdout (aggregator-
 *      friendly) while dev keeps pino-pretty. An unconfigured runtime is byte-for-byte unchanged (pretty,
 *      level `info`).
 *   2. A `runId` child-logger seam (`bindRunLogger`) — binds `{ runId }` into a child logger at the run
 *      boundary so a line emitted for one run is greppable by its id (the log→trace→metric pivot).
 *
 * This module intentionally imports NOTHING from `@mastra/*` (or any relative sibling): it is pure so
 * Node's native `--experimental-strip-types` test runner executes its co-located `logging.spec.ts`
 * directly, and so `index.ts` (which constructs a live `new Mastra({...})` at load) can import it without a
 * heavy/circular dependency. Mirrors the env→resolved-value seam style of `storage-backend.ts`.
 */

export type LogFormat = 'json' | 'pretty';

/**
 * Pino's accepted level names (mirrors `@mastra/core`'s `LogLevel` enum values — DEBUG/INFO/WARN/ERROR
 * and NONE=`silent`). Declared locally so this module stays `@mastra/*`-free/strip-safe; the string values
 * are identical, so `index.ts` casts a resolved `LogLevelName` to the Mastra enum without runtime effect.
 */
export type LogLevelName = 'debug' | 'info' | 'warn' | 'error' | 'silent';
const VALID_LOG_LEVELS = new Set<LogLevelName>(['debug', 'info', 'warn', 'error', 'silent']);

/** Read-only view of the environment; defaults to `process.env`. Injected in specs for hermetic tests. */
type Env = Record<string, string | undefined>;

/**
 * Resolve the log FORMAT from the environment:
 *   - explicit `LOG_FORMAT=json|pretty` wins (case/whitespace-insensitive; any other value is ignored);
 *   - else `json` when `NODE_ENV=production` (structured logs slot into Loki/ELK/CloudWatch);
 *   - else `pretty` (the historical dev default — unchanged for an unconfigured local runtime).
 *
 * `LOG_FORMAT=pretty` explicitly forces pretty even under `NODE_ENV=production` — the documented rollback
 * (see the task Rollback Plan + the troubleshoot-run-by-runid runbook).
 */
export function resolveLogFormat(env: Env = process.env): LogFormat {
  const explicit = env.LOG_FORMAT?.trim().toLowerCase();
  if (explicit === 'json' || explicit === 'pretty') return explicit;
  return env.NODE_ENV === 'production' ? 'json' : 'pretty';
}

/**
 * Resolve the log LEVEL from `LOG_LEVEL`, VALIDATED against the accepted set. An unset, blank, OR
 * unrecognised value (e.g. a typo like `warning`) falls back to `'info'`. Validation matters: PinoLogger
 * only guards a *falsy* level (`options.level || LogLevel.INFO`), so an invalid non-empty string reaches
 * pino and throws `unknown level` at construction — crashing boot inside `new Mastra({...})`. Returning a
 * guaranteed-valid `LogLevelName` makes that impossible.
 */
export function resolveLogLevel(env: Env = process.env): LogLevelName {
  const level = env.LOG_LEVEL?.trim().toLowerCase();
  return level && VALID_LOG_LEVELS.has(level as LogLevelName) ? (level as LogLevelName) : 'info';
}

export interface ResolvedLoggerOptions {
  /** `false` ⇒ Pino writes newline-delimited JSON to stdout; `true` ⇒ pino-pretty (dev). */
  prettyPrint: boolean;
  /** Validated Pino level (`info` default) — safe to pass straight to PinoLogger. */
  level: LogLevelName;
}

/**
 * The `{ prettyPrint, level }` slice `index.ts` spreads into `new PinoLogger({ name: 'Mastra', ... })`.
 * `PinoLogger`'s `prettyPrint` defaults to `true`, so passing `false` selects Pino's default JSON stdout
 * stream (verified against `@mastra/loggers`' constructor).
 */
export function resolveLoggerOptions(env: Env = process.env): ResolvedLoggerOptions {
  return { prettyPrint: resolveLogFormat(env) === 'pretty', level: resolveLogLevel(env) };
}

// ─── runId correlation seam ─────────────────────────────────────────────────────────────────────────

/**
 * Minimal structural logger — the four Pino levels syntact uses. Kept `@mastra/core`-free on purpose so
 * this module stays strip-safe; `IMastraLogger` (and `console`) both satisfy it structurally.
 */
export interface MinimalLogger {
  debug(message: string, args?: Record<string, unknown>): void;
  info(message: string, args?: Record<string, unknown>): void;
  warn(message: string, args?: Record<string, unknown>): void;
  error(message: string, args?: Record<string, unknown>): void;
}

/** A logger that can spawn a child with bound context (Pino's `.child`). */
interface ChildCapableLogger extends MinimalLogger {
  child(bindings: Record<string, unknown>): MinimalLogger;
}

/**
 * Bind `runId` into a child logger so every line it emits carries `{ runId }` — the greppable field that
 * lets an operator pivot a log line → its trace → its metric contribution for one run.
 *
 * Returns the base logger UNCHANGED (never throws) when:
 *   - `runId` is absent — an early-crash run has a null runId (see `evals/token-run-ledger.ts`); stamping
 *     an empty id would add a misleading `runId: ""` field; or
 *   - the logger cannot spawn a child (a degraded/non-Pino logger) — degrade to the base logger rather
 *     than throw inside a lifecycle callback.
 *
 * NOTE (secret hygiene, task.124 review): the child binding adds only `runId` — never log secret-bearing
 * values through it. The `Observability` `SensitiveDataFilter` redacts trace/span attributes, NOT Pino log
 * lines, so JSON logs shipped to an aggregator would carry any secret placed in a log message verbatim.
 */
export function bindRunLogger(
  logger: MinimalLogger,
  runId: string | null | undefined,
): MinimalLogger {
  if (!runId) return logger;
  const candidate = logger as Partial<ChildCapableLogger>;
  return typeof candidate.child === 'function' ? candidate.child({ runId }) : logger;
}
