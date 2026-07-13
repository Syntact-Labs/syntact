import { MastraCompositeStore } from '@mastra/core/storage';
import { DuckDBStore } from '@mastra/duckdb';
import { LibSQLStore } from '@mastra/libsql';

// Storage-backend selection seam (task.104 / Production-Roadmap A5). Mirrors the sandbox provider
// seam (`resolveProvider` / `SYNTACT_SANDBOX_PROVIDER` in pipeline/workspace/sandbox.ts): the backend
// is selectable per deployment (config, not code) with `local` as the trusted default.
//
// `local` builds the composition root's historical storage byte-for-byte — a LibSQL `default` domain
// (`file:./mastra.db`, backs Mastra memory/workflows/scores/agents state) plus a DuckDB `observability`
// domain (`./observability.duckdb`, the MastraStorageExporter target). Which managed backend a
// deployment points at for a durable/shared store is a deploy-time decision the deployer owns —
// see docs/deployment/storage-state-contract.md. The paths are relative to the runtime CWD; under
// `mastra dev` the server runs with cwd = `src/mastra/public/`, so the bare `file:./mastra.db` /
// `./observability.duckdb` land where the Epic 1 .gitignore globs already cover them.
//
// This module intentionally imports only `@mastra/*` packages (no relative imports) so Node's native
// type-stripping can run its co-located spec directly — `src/mastra/index.ts` is NOT import-safe (it
// runs `import './agents/openmodel-env'` and constructs a live `new Mastra({...})` at module load).

/** 'local' (default, the current LibSQL + DuckDB construction) | a deployer-selected durable backend id. */
export type StorageBackend = 'local' | (string & {});

/**
 * Resolve the backend key: explicit arg → `SYNTACT_STORAGE_BACKEND` env → `'local'`. Mirrors
 * `resolveProvider` in `pipeline/workspace/sandbox.ts` exactly (same precedence + `as` cast idiom).
 */
export function resolveStorageBackend(explicit?: StorageBackend): StorageBackend {
  return explicit ?? (process.env.SYNTACT_STORAGE_BACKEND as StorageBackend) ?? 'local';
}

export interface CreateCompositeStorageOptions {
  /** Overrides `SYNTACT_STORAGE_BACKEND`; defaults to `'local'`. */
  backend?: StorageBackend;
}

/**
 * Construct the composition root's storage through the selection seam. The `local` branch builds the
 * identical `MastraCompositeStore` the runtime has always used, so an unconfigured runtime is
 * byte-for-byte unchanged. Any non-`local` key is a deployer extension point: the framework
 * deliberately bundles no specific durable backend (that is a deploy-time choice), so it throws a
 * clear, actionable error rather than silently falling back to local.
 *
 * @throws {Error} when a durable backend is selected via `SYNTACT_STORAGE_BACKEND` but not wired in this build.
 */
export function createCompositeStorage(opts: CreateCompositeStorageOptions = {}): MastraCompositeStore {
  const backend = resolveStorageBackend(opts.backend);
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
      });
    default:
      throw new Error(
        `Storage backend '${backend}' is selected via SYNTACT_STORAGE_BACKEND but is not wired in this build. ` +
          `The framework ships only the 'local' backend; a durable backend is a deploy-time decision — ` +
          `see docs/deployment/storage-state-contract.md.`,
      );
  }
}
