# Sprint Review Summary — task.123: Durable storage backend + observability retention

**Status:** ✅ Accepted (2026-07-17) · **PR:** [#466](https://github.com/Gamaroff/syntact/pull/466) → `develop` · **Issue:** #454 · **QA Gate:** PASS 100/100 (2 cycles)

## Summary

Closed roadmap **A5**: syntact now ships a durable, non-`local` storage backend and framework-native retention. `SYNTACT_STORAGE_BACKEND=postgres` binds a single `@mastra/pg` `PostgresStore` to both the `default` (run-state) and `observability` domains — run state survives restarts and observability becomes retention-capable. The `local` default is byte-for-byte unchanged.

## Key features

- **`postgres` durable backend** — `@mastra/pg@^1.15.1` (peer-compatible with core 1.50.x), lazy construction, connection from `SYNTACT_STORAGE_POSTGRES_URL` (fail-fast if unset).
- **Native retention** — `SYNTACT_STORAGE_RETENTION` (JSON `RetentionConfig`) + `pruneStorage()` / `npm run prune-storage` (bounded, resumable cron entry point; `--drain` for manual cleanup; per-pass caps).
- **Backends determination + contract** — `storage-state-contract.md` now names the implemented option, documents the "backends required + why" answer, and the DuckDB-`local` retention caveat.

## Technical details / files

- Core: `src/mastra/storage-backend.ts` (postgres branch + `resolvePostgresConnectionString` + `resolveRetention` + `pruneStorage`).
- Tests: `storage-backend.spec.ts` (21 unit, incl. network-free prune bounded-growth proof); `storage-backend.postgres.spec.ts` (opt-in live proof).
- Ops: `scripts/prune-storage.ts` (`npm run prune-storage`).
- Docs/config: `docs/deployment/storage-state-contract.md`, `.env.example`, `package.json`.

## Testing & QA

- Full suite **1859 (1857 pass / 0 fail / 2 opt-in skipped)**; typecheck 0; lint clean.
- **Live-proven** against Docker `postgres:16-alpine`: durable-across-restart, `prune()` bounds growth, and `prune-storage --drain` deletes aged rows.
- QA: cycle 1 CONCERNS (dead `--drain` loop + retention shape guard) → qa-fix `851b522` → cycle 2 PASS.

## Impact & rollback

Additive and opt-in — zero default behavior change. Instant rollback by unsetting `SYNTACT_STORAGE_BACKEND`.

## Known limitations / future

- DuckDB (`local` observability) has no native retention — bounded observability requires the `postgres` backend (documented). Provisioning managed Postgres + choosing the retention window/cadence are deployer decisions (out of scope).
