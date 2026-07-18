# Sprint Review Summary — Task 103: Runtime containerization & deployment contract

**Status:** ✅ Accepted · **Date:** 2026-07-13 · **PR:** [#422](https://github.com/Gamaroff/syntact/pull/422) · **Issue:** [#400](https://github.com/Gamaroff/syntact/issues/400)

## Summary

Shipped a cloud-agnostic runtime **container** and a portable, infrastructure-neutral **`docs/deployment/` contract** so any deployer (cloud, PaaS, Kubernetes, or local/self-host Docker) can stand syntact up from documented, generic inputs. Fully additive — no source or build-path changes.

## Success Criteria Met

All 8 success criteria verified (QA gate PASS, 100/100):
- Multi-stage `node:22.13-slim` (glibc) Dockerfile builds; entrypoint runs the built bundle; native `@mastra/duckdb`/`@mastra/libsql` resolve.
- `HEALTHCHECK GET /api/agents` on `:4111`; lean `.dockerignore`; `--platform=linux/amd64` cross-arch note.
- `docker-compose.yml` builds, maps 4111, reads `.env`, backs storage with a named volume.
- `deployment-contract.md` enumerates the full env/secret surface (+ `OPENAI_COMPATIBLE_*`) + optional `CRED_<REF>_*` triples, each required/optional.
- Port, healthcheck, storage/egress stated generically; injection shape store-agnostic.
- `index.md` overview + links sibling contract docs (101/104/105).
- Node ≥22.13 Debian/glibc to match `engines.node`/CI, avoiding musl prebuild gaps.
- No company/infrastructure specifics — wiring deferred to the deployer.

## Key Features

- **Portable runtime image** with a self-launching bundle entrypoint (`node .mastra/output/index.mjs`), non-root user, and a Node-`fetch` healthcheck (no curl/wget dependency).
- **Local/self-host compose example** with an optional `.env` (keyless boot) and a named storage volume.
- **Portable deployment contract** documenting the exact env/secret surface, port, healthcheck, and storage/egress needs — every fact cross-referenced to source.

## Files

| File | Change |
| --- | --- |
| `Dockerfile` | new |
| `.dockerignore` | new |
| `docker-compose.yml` | new |
| `docs/deployment/index.md` | new |
| `docs/deployment/deployment-contract.md` | new |

## Testing & QA

- Verified on **Docker 29.4.1 / Compose v5.1.3**: `docker build` exit 0 (glibc native modules resolve), container HEALTHCHECK healthy, `GET :4111/api/agents` → 200, storage (LibSQL + DuckDB) persisted to `/app/data` as the non-root `node` user.
- QA gate: **PASS (100/100)**, 1 cycle. Diff code review: 0 bugs; 2 low-confidence advisory cleanups applied before gating.
- No source changed → `npm run ci` unaffected.

## Security & Compliance

- Security: PASS — no secrets in image, non-root user, env-injected store-agnostic secret surface.
- Compliance: N/A (no data/UI surface).

## Known Limitations / Future Work

- The emulated `--platform=linux/amd64` cross-build is documented as a recipe but not separately executed on this arm64 host (native glibc build validates the musl-avoidance rationale equally).
- Sibling contract docs `storage-state-contract.md` (104) and `observability-metrics-contract.md` (105) are linked from `index.md` but land with their own tasks.
