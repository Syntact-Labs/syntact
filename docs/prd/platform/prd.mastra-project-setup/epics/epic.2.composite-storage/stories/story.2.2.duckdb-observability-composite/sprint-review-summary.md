# Sprint Review Summary — Story 2.2

**Story:** Add DuckDB observability-domain store (composite)
**Epic:** Epic 2 — Composite Storage
**Status:** ✅ Accepted — 2026-06-02
**PR:** [#15](https://github.com/Gamaroff/syntact/pull/15) (base `feature/epic.2.composite-storage`)

## Summary

Added a `MastraCompositeStore` to the Mastra composition root: LibSQL as the default store (handling memory/workflows/scores/agents) and a `DuckDBStore` bound to the `observability` domain. This establishes domain-routed durable storage additively on the Epic 1 foundation, without disturbing the example agent.

## Acceptance Criteria Met

- **AC1 (FR12):** `@mastra/duckdb@1.4.0` installed; `DuckDBStore` bound to `observability` inside a `MastraCompositeStore` alongside the LibSQL default. ✅
- **AC2 (FR9):** Composite store loads cleanly in Studio; generated `*.db`/`*.duckdb` git-ignored under `src/mastra/public/`. ✅
- **IV1 (NFR4/NFR5):** Example `weatherAgent` + LibSQL default keep working — agent registration unchanged, instance boots clean. ✅ (live invocation deferred to manual QA — needs `GOOGLE_API_KEY`)

## Key Implementation Details

- **Files modified:** `src/mastra/index.ts` (composite store; `agents` entry unchanged), `.gitignore` (WAL/SHM sidecar globs), `package.json`/`package-lock.json` (deps).
- **Story 2.1 folded in:** LibSQL default install + registration (2.1 was unmerged) — now the composite `default`.
- **Two issues found & fixed during develop:**
  1. DB-path CWD bug (SQLite error 14) — `mastra dev` runs with cwd=`src/mastra/public/`; corrected paths to bare `file:./mastra.db` / `./observability.duckdb`.
  2. `.gitignore` did not cover SQLite/DuckDB WAL/SHM sidecars — added globs.

## Testing & QA

- `tsc --noEmit`: 0 errors. Studio boot: clean (`mastra 1.10.2 ready`). DBs materialize under `src/mastra/public/`, all git-ignored.
- QA Gate: **PASS (95/100)** — no high/medium issues.
- No automated tests (no test runner configured — out of scope per story/tech-stack).

## Known Limitations / Future Work

- Live `weatherAgent` invocation (IV1) is a manual check (needs `GOOGLE_API_KEY`) — run before epic branch merges to `develop`.
- Observability **exporters** that populate the DuckDB store are deferred to Epic 3 (FR13).
- `tech-stack.md` version reconciliation (`@mastra/libsql@1.11.1`, `@mastra/core@1.37.1`) is Epic 5 (FR16).

## Demo Notes

Boot `npm run dev` → Studio at `http://localhost:4111`; the Weather Agent loads with the composite store attached. `ls src/mastra/public/` shows `mastra.db` + `observability.duckdb`.
