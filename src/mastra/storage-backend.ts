import { MastraCompositeStore } from '@mastra/core/storage';
import type { PruneOptions, PruneResult, RetentionConfig } from '@mastra/core/storage';
import { DuckDBStore } from '@mastra/duckdb';
import { LibSQLStore } from '@mastra/libsql';
import { PostgresStore } from '@mastra/pg';

// Storage-backend selection seam (task.104 / Production-Roadmap A5; durable backend + retention: task.123).
// Mirrors the sandbox provider seam (`resolveProvider` / `SYNTACT_SANDBOX_PROVIDER` in
// pipeline/workspace/sandbox.ts): the backend is selectable per deployment (config, not code) with
// `local` as the trusted default.
//
// `local` builds the composition root's historical storage byte-for-byte — a LibSQL `default` domain
// (`file:./mastra.db`, backs Mastra memory/workflows/scores/agents state) plus a DuckDB `observability`
// domain (`./observability.duckdb`, the MastraStorageExporter target). `postgres` is the shipped durable
// backend (task.123): a single `PostgresStore` backs BOTH domains, so run state survives restarts and
// the observability domain becomes retention-capable (see `prune` below). Which managed backend a
// deployment points at is a deploy-time decision the deployer owns — see
// docs/deployment/storage-state-contract.md. The `local` paths are relative to the runtime CWD; under
// `mastra dev` the server runs with cwd = `src/mastra/public/`, so the bare `file:./mastra.db` /
// `./observability.duckdb` land where the Epic 1 .gitignore globs already cover them.
//
// This module intentionally imports only `@mastra/*` packages (no relative imports) so Node's native
// type-stripping can run its co-located spec directly — `src/mastra/index.ts` is NOT import-safe (it
// runs `import './agents/openmodel-env'` and constructs a live `new Mastra({...})` at module load).

/** 'local' (default, LibSQL + DuckDB) | 'postgres' (durable, Postgres-backed) | a future durable backend id. */
export type StorageBackend = 'local' | 'postgres' | (string & {});

/**
 * Resolve the backend key: explicit arg → `SYNTACT_STORAGE_BACKEND` env → `'local'`. Mirrors
 * `resolveProvider` in `pipeline/workspace/sandbox.ts` exactly (same precedence + `as` cast idiom).
 */
export function resolveStorageBackend(explicit?: StorageBackend): StorageBackend {
  return explicit ?? (process.env.SYNTACT_STORAGE_BACKEND as StorageBackend) ?? 'local';
}

/**
 * Resolve the durable-backend connection string from `SYNTACT_STORAGE_POSTGRES_URL`. This is the only
 * connection detail the seam reads — how it is injected (env var, mounted-file, Vault) is a deployer
 * decision, 1:1 with syntact's other `CRED_<REF>_*` secrets (see storage-state-contract.md §3). Throws
 * a clear, actionable error when a Postgres backend is selected without a URL, rather than connecting
 * to a silent default.
 *
 * @throws {Error} when `SYNTACT_STORAGE_POSTGRES_URL` is unset or blank.
 */
export function resolvePostgresConnectionString(explicit?: string): string {
  const url = explicit ?? process.env.SYNTACT_STORAGE_POSTGRES_URL;
  if (!url || url.trim() === '') {
    throw new Error(
      `Storage backend 'postgres' requires a connection string in SYNTACT_STORAGE_POSTGRES_URL, but it is unset. ` +
        `Inject it the same way as syntact's other secrets — see docs/deployment/storage-state-contract.md §3.`,
    );
  }
  return url;
}

/**
 * Resolve opt-in, table-granular age-based retention policies from `SYNTACT_STORAGE_RETENTION`, a JSON
 * object matching Mastra's `RetentionConfig` (per-domain, per-table `{ maxAge }`). Unset/blank ⇒
 * `undefined` (keep everything forever — the historical, byte-for-byte behaviour, so the `local` default
 * is unchanged when retention is not configured). Applied by `prune()` (below); the deployer chooses the
 * window and the cron cadence — this seam only ships the mechanism, not a policy (contract §4).
 *
 * @throws {Error} when the env var is set but is not valid JSON — fail fast rather than silently keep everything.
 * @example SYNTACT_STORAGE_RETENTION='{"observability":{"spans":{"maxAge":"7d"}},"memory":{"messages":{"maxAge":"30d"}}}'
 */
export function resolveRetention(explicit?: string): RetentionConfig | undefined {
  const raw = explicit ?? process.env.SYNTACT_STORAGE_RETENTION;
  if (!raw || raw.trim() === '') return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (cause) {
    throw new Error(
      `SYNTACT_STORAGE_RETENTION is set but is not valid JSON (expected a RetentionConfig object, e.g. ` +
        `'{"observability":{"spans":{"maxAge":"7d"}}}'): ${(cause as Error).message}`,
    );
  }
  // Guard the shape: valid JSON that is not a plain object (e.g. `[]`, `123`, `"x"`, `null`) would either
  // become a bogus truthy config threaded into the store or be silently ignored. Fail fast instead.
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(
      `SYNTACT_STORAGE_RETENTION must be a JSON object mapping domains to per-table policies ` +
        `(e.g. '{"observability":{"spans":{"maxAge":"7d"}}}'), not ${Array.isArray(parsed) ? 'an array' : JSON.stringify(parsed)}.`,
    );
  }
  return parsed as RetentionConfig;
}

export interface CreateCompositeStorageOptions {
  /** Overrides `SYNTACT_STORAGE_BACKEND`; defaults to `'local'`. */
  backend?: StorageBackend;
  /** Overrides `SYNTACT_STORAGE_POSTGRES_URL` (postgres backend only). */
  connectionString?: string;
  /** Overrides `SYNTACT_STORAGE_RETENTION` (parsed) — retention policies applied by `prune()`. */
  retention?: RetentionConfig;
}

/**
 * Construct the composition root's storage through the selection seam.
 *
 * - `local` (default) builds the identical `MastraCompositeStore` the runtime has always used, so an
 *   unconfigured runtime is byte-for-byte unchanged (a retention config is threaded in only when one is
 *   present, so the no-retention default construction is untouched).
 * - `postgres` binds BOTH domains to a single durable `PostgresStore` (run state survives restarts;
 *   observability becomes retention-capable). The connection string comes from
 *   `SYNTACT_STORAGE_POSTGRES_URL`.
 * - Any other key is a deployer extension point: the framework bundles no other durable backend, so it
 *   throws a clear, actionable error rather than silently falling back to local.
 *
 * @throws {Error} when an unknown backend is selected, or when `postgres` is selected without a connection string.
 */
export function createCompositeStorage(opts: CreateCompositeStorageOptions = {}): MastraCompositeStore {
  const backend = resolveStorageBackend(opts.backend);
  const retention = opts.retention ?? resolveRetention();
  // Only spread `retention` when present so the retention-less construction is byte-for-byte the
  // historical one (the `local` default invariant the co-located spec pins).
  const retentionOpt = retention ? { retention } : {};
  switch (backend) {
    case 'local':
      return new MastraCompositeStore({
        id: 'composite-storage',
        default: new LibSQLStore({
          id: 'mastra-storage',
          url: 'file:./mastra.db',
        }),
        domains: {
          observability: new DuckDBStore({
            path: './observability.duckdb',
          }).observability,
        },
        ...retentionOpt,
      });
    case 'postgres':
      // PostgresStore extends MastraCompositeStore and provides every domain (memory/workflows/scores/
      // observability), all retention-capable. Keep the composite id stable so downstream code that
      // reads `storage.id` is backend-agnostic. Construction is lazy (a pg.Pool that connects on first
      // query/init), so no database round-trip happens here.
      return new PostgresStore({
        id: 'composite-storage',
        connectionString: resolvePostgresConnectionString(opts.connectionString),
        ...retentionOpt,
      });
    default:
      throw new Error(
        `Storage backend '${backend}' is selected via SYNTACT_STORAGE_BACKEND but is not wired in this build. ` +
          `The framework ships the 'local' and 'postgres' backends; any other durable backend is a deploy-time ` +
          `decision — see docs/deployment/storage-state-contract.md.`,
      );
  }
}

/**
 * Bounded, resumable retention entry point. Deletes rows older than their configured `maxAge` across
 * every domain that declares a policy in `retention` and whose adapter implements retention (LibSQL and
 * Postgres do for the growth tables — memory/workflows/scores/observability; the DuckDB `observability`
 * store does NOT, so under the `local` backend observability is not pruned — see storage-state-contract.md
 * §4). Meant to be wired to a cron tick; a `PruneResult` with `done: false` means eligible rows remain,
 * so call again on the next tick. A no-op returning `[]` when no `retention` is configured.
 *
 * This is a thin, named seam over `MastraCompositeStore.prune()` so a deployer's rotation job (and this
 * task's tests) have one stable entry point rather than reaching into the store instance directly.
 */
export function pruneStorage(
  storage: MastraCompositeStore,
  options?: PruneOptions,
): Promise<PruneResult[]> {
  return storage.prune(options);
}
