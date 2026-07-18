# QA Traceability Matrix

**Task**: task.103.runtime-containerization-secrets-contract.md
**Generated**: 2026-07-13

> Infrastructure + documentation task — no unit/spec tests. The **Spec / verifying evidence**
> column lists the docs and in-doc build/run verification records that confirm each criterion;
> the **Src / implementing files** column lists the shipped artifacts that satisfy it.

| Criterion | Spec / verifying evidence | Src / implementing files | Coverage | Uncertainty |
|-----------|---------------------------|--------------------------|----------|-------------|
| SC1: Cloud-agnostic multi-stage `Dockerfile` pinned to `node:22.13-slim` (glibc) builds locally, entrypoint runs the built `.mastra/output/` bundle, native modules resolve | Task Dev Agent Record "Testing Results" table (`docker build` exit 0; boot "Mastra API running"; duckdb/libsql resolved on glibc) | `Dockerfile` (builder + runner stages, `CMD ["node","/app/.mastra/output/index.mjs"]`) | full | — |
| SC2: `HEALTHCHECK` targets `GET /api/agents` on `:4111`; `.dockerignore` keeps context lean; build recipe documents `--platform=linux/amd64` | Dev Agent Record ("HEALTHCHECK healthy", `curl :4111/api/agents` 200, build context 18.81 MB) | `Dockerfile` (`HEALTHCHECK` line + `EXPOSE 4111` + cross-arch note), `.dockerignore` | full | — |
| SC3: `docker-compose.yml` builds image, maps port `4111`, reads `.env`, backs storage with a named volume; `docker compose up` runs healthchecked | Dev Agent Record (`docker compose config` valid; named volume; storage written to `/app/data`) | `docker-compose.yml` (`build: .`, `4111:4111`, `env_file: .env`, `syntact-data:/app/data`) | full | — |
| SC4: `deployment-contract.md` enumerates full env & secret surface (model-provider keys incl. `OPENAI_COMPATIBLE_*` + `CRED_<UPPER_SNAKE>_<KEY>` triples), each marked required/optional, model-provider portion env-driven per deployment | `.env.example` (provider vars source of truth); `src/mastra/pipeline/tracker/auth/secret-backend.ts` (`envVarFor` transform) | `docs/deployment/deployment-contract.md` §4a/§4b | full | — |
| SC5: Exposed port (`4111`), healthcheck endpoint (`GET /api/agents`), storage/egress stated generically; injection shape (env vars vs mounted files) store-agnostic | Cross-ref `src/mastra/index.ts` (LibSQL/DuckDB storage); `docs/runbooks/run-mastra-server.md` (port/endpoint) | `docs/deployment/deployment-contract.md` §2, §3, §5, §6 | full | — |
| SC6: `index.md` gives a deployment overview and links sibling contract docs owned by tasks 101/104/105 | Sibling `docs/deployment/model-provider-contract.md` (101) present; 104/105 linked (may not yet exist) | `docs/deployment/index.md` ("deployment-contract set" table) | full | 104/105 sibling docs linked but not yet shipped — expected per task scope |
| SC7: Container pinned to Node >=22.13 on Debian/glibc to match `engines.node` + CI matrix and avoid musl native-module prebuild gaps | `package.json` `engines.node` `>=22.13.0`; `.github/workflows/*.yml` `node-version: '22.x'` | `Dockerfile` (`FROM node:22.13-slim` + rationale comment), `docs/deployment/deployment-contract.md` §1 | full | — |
| SC8: Company/infrastructure specifics absent — contract names generic env-driven inputs, defers concrete registry/orchestrator/secret-store wiring to the deployer | Task Change Log (company/infra specifics deleted in review.1) | `docs/deployment/index.md` (§"What you supply"), `docs/deployment/deployment-contract.md` §7; `Dockerfile`/`docker-compose.yml` header comments | full | — |
