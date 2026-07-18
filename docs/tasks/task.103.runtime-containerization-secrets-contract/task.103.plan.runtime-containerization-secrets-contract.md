---
id: task.103.plan
title: "Implementation Plan: Runtime containerization & deployment contract"
type: plan
task-ref: task.103.runtime-containerization-secrets-contract.md
---

# Implementation Plan: Runtime containerization & deployment contract

> Parent task: [task.103.runtime-containerization-secrets-contract.md](task.103.runtime-containerization-secrets-contract.md)

## Overview

Ship the **portable seam + documented contract** for running syntact as a container on any
substrate. Company/infrastructure specifics are pushed to the deployer. Five artifacts:

1. A cloud-agnostic multi-stage **`Dockerfile`** + **`.dockerignore`** (base `node:22.13-slim`
   / Debian-glibc; entrypoint `mastra start`; `HEALTHCHECK GET /api/agents` on `:4111`;
   `--platform=linux/amd64` cross-arch build note).
2. A **`docker-compose.yml`** example for local / self-host runs.
3. **`docs/deployment/index.md`** — deployment overview + links to sibling contract docs.
4. **`docs/deployment/deployment-contract.md`** — the portable contract: required/optional env &
   secrets, exposed port, healthcheck endpoint, storage / egress needs.

The task is additive and documentation-heavy. No source, schema, or build-path changes.

### Reconciled facts (verified against the repo — do not re-invent)

- `package.json`: `engines.node` = `>=22.13.0`; scripts `dev`=`mastra dev`, `build`=`mastra build`,
  `start`=`mastra start`. Build output: `.mastra/output/`.
- CI runs the Node 22.x matrix. Pin the image to **Node 22.13** on a **Debian/glibc** base
  (`node:22.13-slim`), **not** Alpine — `@mastra/duckdb` / `@mastra/libsql` have musl prebuild gaps.
- Server HTTP API: `http://localhost:4111/api` (default port `4111`) — `docs/runbooks/run-mastra-server.md`.
  `npm start` (`mastra start`) runs the built output without the dev/Studio layer — the production entrypoint.
- Composition root: `src/mastra/index.ts`. No Dockerfile / `.dockerignore` exist today
  (`find . -iname 'Dockerfile*'` returns nothing).
- Credential transform: `src/mastra/pipeline/tracker/auth/secret-backend.ts` — `envVarFor(ref, key)`
  = `CRED_${ref.toUpperCase().replace(/[^A-Z0-9]/g,'_')}_${SUFFIX}` where SUFFIX ∈
  {`GIT_TOKEN`, `GIT_USERNAME`, `TRACKER_TOKEN`}. Operator-side docs:
  `docs/runbooks/trigger-develop-pipeline.md` § Credential resolution.
- Model-provider env surface: `.env.example` — `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`,
  `GOOGLE_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY`, `DEEPSEEK_API_KEY`, gateway keys
  `OPENMODEL_API_KEY` / `OPENROUTER_API_KEY` (+ optional `*_BASE_URL`), tier overrides
  `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS`, and `SCORER_MODEL`. Which keys a
  deployment sets is env-driven per deployment — not a single definitive key.
- Target substrate is deployer-defined (any cloud or local/self-host). The contract names generic,
  env-driven inputs; concrete registry / orchestrator / secret-store wiring is out of scope.

## Phase-by-Phase Implementation Guide

### Phase 1 — Dockerfile + .dockerignore + healthcheck (Risk: Low)

**Goal.** A lean, cloud-agnostic multi-stage image that builds the Mastra server and runs it under
`mastra start`, with a valid healthcheck, verified by a local build+run — native modules resolving
on glibc.

**Steps.**

1. **Builder stage** (`FROM node:22.13-slim AS builder`):
   - `WORKDIR /app`; copy `package.json` + lockfile; install deps (full, incl. dev — `mastra build`
     needs the toolchain). Debian/glibc means `@mastra/duckdb` / `@mastra/libsql` prebuilds resolve
     (Alpine/musl would not).
   - Copy the source (`src/`, config) and run `npm run build` (`mastra build` → `.mastra/output/`).
2. **Runner stage** (`FROM node:22.13-slim AS runner`):
   - `WORKDIR /app`; copy `package.json` + lockfile; install **production** deps only
     (`npm ci --omit=dev`).
   - Copy `.mastra/output/` from the builder stage.
   - `EXPOSE 4111`.
   - `HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD`
     probe `GET http://localhost:4111/api/agents` (use a node one-liner with global `fetch`, or
     `wget -qO- .../api/agents || exit 1` if `wget` is present on slim).
   - `CMD ["npm", "start"]` (i.e. `mastra start`). Prefer running as a non-root user.
3. **`.dockerignore`.** Exclude `node_modules`, `.mastra`, `.git`, `docs`, `*.md` where not needed,
   local DB artifacts (`*.db`, `*.db-wal`, `*.db-shm`), test output, `.env*`. Keep the context to
   source + manifest only.
4. **Verify locally** (keep the image generic / multi-arch; pin the *build* to the target arch):
   - `docker build --platform=linux/amd64 -t syntact:local .`
   - `docker run --rm -p 4111:4111 --env-file .env syntact:local`
   - `curl -s http://localhost:4111/api/agents` returns 200 → confirms the healthcheck target,
     entrypoint, and native-module load are valid.

**Note on the healthcheck one-liner:** a
`node -e "fetch('http://localhost:4111/api/agents').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`
form works on Node 22 (global `fetch`) without adding curl.

**Note on `--platform`:** the flag pins the *build* to the deploy arch (Apple-Silicon dev →
x86_64 target); the Dockerfile itself stays generic so a deployer can build for their own arch or a
multi-arch manifest.

**Acceptance for the phase.**
- [ ] Image builds from a clean context on `node:22.13-slim`; native modules resolve.
- [ ] Container starts via `mastra start`; `GET /api/agents` returns success.
- [ ] `.dockerignore` present; build context excludes `node_modules`/`.mastra`/`.git`/DB sidecars.
- [ ] Build recipe documents the `--platform=linux/amd64` cross-arch note.

### Phase 2 — docker-compose example (Risk: Low)

**Goal.** A copy-pasteable `docker-compose.yml` at the repo root that stands syntact up locally /
self-host from the same image and contract.

**Steps.**

1. Define one service that `build`s the repo-root Dockerfile (or references a published image tag as
   a commented alternative).
2. `ports: ["4111:4111"]`; `env_file: .env` (the model-provider + `CRED_` surface from Phase 3).
3. Mount a **named volume** at the runtime storage path so local DuckDB/libSQL state survives
   restarts.
4. Keep it substrate-neutral — no host-specific paths, registry, or secret-manager references.

**Acceptance for the phase.**
- [ ] Compose service builds the image, maps port `4111`, reads `env_file: .env`.
- [ ] A named volume backs the runtime storage path.
- [ ] `docker compose up` produces a running, healthchecked container reachable on `:4111`.

### Phase 3 — docs/deployment/ contract + overview (Risk: Low)

**Goal.** The portable deployment contract every deployer consumes, plus an index that links the
sibling contract docs.

**Env & secret surface (author this table in `deployment-contract.md`).**

Model-provider keys — env-driven per deployment (set the ones your routed models need):

| Purpose | Env var | Required? | Source of truth |
| --- | --- | --- | --- |
| Anthropic provider | `ANTHROPIC_API_KEY` | Optional (if routing `anthropic/*`) | `.env.example` |
| OpenAI provider | `OPENAI_API_KEY` | Optional (if routing `openai/*`) | `.env.example` |
| Google provider | `GOOGLE_API_KEY` (+ `GOOGLE_GENERATIVE_AI_API_KEY`) | Optional (committed fallback tier uses `google/*`) | `.env.example` |
| DeepSeek provider | `DEEPSEEK_API_KEY` | Optional (committed default primary) | `.env.example` |
| OpenModel gateway | `OPENMODEL_API_KEY` (+ `OPENMODEL_BASE_URL`) | Optional | `.env.example` |
| OpenRouter gateway | `OPENROUTER_API_KEY` (+ `OPENROUTER_BASE_URL`) | Optional | `.env.example` |
| Per-tier model override | `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` | Optional | `.env.example` |
| LLM-judge scorer model | `SCORER_MODEL` | Optional | `.env.example` |

Credential triples (per `credentialsRef` namespace the server serves) — **all optional**: a plain
Docker/Kubernetes deployment needs none of them. They apply only when the deployer opts into the
pipeline's SCM (git) or tracker (Jira/GitHub) features, which are optional framework integrations:

| Purpose | Env var (via `credentialsRef`) | Required? | Source of truth |
| --- | --- | --- | --- |
| Git access (clone/push) | `CRED_<REF>_GIT_TOKEN` | Optional — only if git/SCM features are used | `secret-backend.ts` |
| Git identity | `CRED_<REF>_GIT_USERNAME` | Optional — only if git/SCM features are used | `secret-backend.ts` |
| Tracker (Jira/GitHub) | `CRED_<REF>_TRACKER_TOKEN` | Optional — only if a project tracker is configured | `secret-backend.ts` |

**Steps.**

1. State the **`CRED_<UPPER_SNAKE(ref)>_<KEY>`** rule with a worked example
   (`credentialsRef` `"gamaroff"` → `CRED_GAMAROFF_GIT_TOKEN` etc.), citing `secret-backend.ts`
   (`envVarFor`) and `docs/runbooks/trigger-develop-pipeline.md` § Credential resolution. Do not
   invent variable names — every name must be reproducible by the transform / present in `.env.example`.
2. Note that `credentialsRef` is per-run (arbitrary namespace); a single deployed server can hold
   **multiple** `CRED_<REF>_*` triples (one per namespace it serves).
3. **Model-provider keys:** present the full surface above and state it is **env-driven per
   deployment** — the deployer sets whichever provider/gateway keys its routed models need; there is
   no single definitive key. Cross-reference the model-fit contract owned by task 101.
4. **Injection shape.** State: today the runtime reads secrets from **environment variables** (the
   server reads them from its own env — trigger runbook). If a deployer's secret manager mounts
   files instead, the mapping is 1:1 — each `CRED_*` / provider var becomes a mounted file whose
   contents are the value; the *list* is unchanged (store-agnostic). Present both shapes.
5. **Port + healthcheck.** Exposed port `4111`; healthcheck / readiness endpoint `GET /api/agents`
   (same target as the Docker `HEALTHCHECK`).
6. **Storage / egress needs (stated generically).**
   - **Storage:** a writable path for the local DuckDB/libSQL state (a host mount, a persistent
     volume, or a backing DB service per the deployer's substrate). Cross-reference the storage/state
     contract owned by task 104.
   - **Egress:** **required** outbound to the **model endpoint(s)** (provider APIs or a self-host /
     gateway host). **Optional** outbound to a **git host** (clone/push, only if git/SCM features are
     used) and a **tracker host** (only if a project tracker is configured). Source control and a
     tracker are optional framework integrations, not deployment requirements.
7. **`index.md`.** Write the deployment overview and an index over the canonical `docs/deployment/`
   layout — exactly five docs: `index.md` and `deployment-contract.md` (both owned by Task 103),
   plus the sibling contract docs `model-provider-contract.md` → task 101, `storage-state-contract.md`
   → task 104, and `observability-metrics-contract.md` → task 105. Note that Task 103 also owns the
   `Dockerfile`, `.dockerignore`, and `docker-compose.yml`. There is no tracker / approval /
   acceptance contract doc — source control and a project tracker are optional framework
   integrations, not deployment requirements.

**Acceptance for the phase.**
- [ ] Env & secret table complete: full model-provider surface + `CRED_` triples, each
      required/optional; model-provider portion described as env-driven per deployment.
- [ ] `CRED_` rule restated with a worked example, cross-referenced to `secret-backend.ts`.
- [ ] Port (`4111`), healthcheck (`GET /api/agents`), storage, and egress needs stated generically.
- [ ] Env-vars-vs-mounted-files injection shape stated store-agnostically.
- [ ] `index.md` links the sibling contract docs (tasks 101/104/105).

## Open Questions & Notes (resolved by the deployer)

| Question | Owner | Note |
| --- | --- | --- |
| Container registry path + tag convention + image scanner | Deployer | Dockerfile is registry-agnostic; does not block authoring. |
| Secret store + injection wiring (env vars vs mounted files) | Deployer | Changes injection wiring, **not** the secret list; contract stays store-agnostic. |
| Orchestration (compose / Kubernetes / PaaS) | Deployer | Compose example covers local/self-host; any orchestrator consumes the same contract. |
| Confirm `mastra start` entrypoint + `GET /api/agents` healthcheck acceptable | syntact team | Verified by the Phase-1 runtime smoke test. |

## Testing Approach

- **Build:** `docker build --platform=linux/amd64` succeeds on the multi-stage Dockerfile (clean
  context); native modules resolve on glibc.
- **Runtime smoke:** container runs `mastra start`; `curl http://localhost:4111/api/agents` → 200,
  validating entrypoint + healthcheck target + native-module load.
- **Compose:** `docker compose up` yields a running, healthchecked container on `:4111`.
- **Contract accuracy:** every `CRED_` name is reproducible by `secret-backend.ts`'s `envVarFor`;
  every model-provider var appears in `.env.example` — no invented names.
- **No regression:** no source changes → `npm run ci` (typecheck, lint, test, build) unaffected.

## Key References

- `.env.example` — full model-provider env surface (`ANTHROPIC_/OPENAI_/GOOGLE_/DEEPSEEK_API_KEY`,
  `OPENMODEL_/OPENROUTER_API_KEY` + `*_BASE_URL`, `MODEL_TIER_*`, `SCORER_MODEL`) + `CRED_` triples.
- `docs/runbooks/run-mastra-server.md` — port `4111`, `/api`, `mastra build`/`start`, `.mastra/output/`.
- `docs/runbooks/trigger-develop-pipeline.md` — § Credential resolution, `CRED_` mapping.
- `src/mastra/pipeline/tracker/auth/secret-backend.ts` — `envVarFor` / `resolveSecret`,
  `CRED_<UPPER_SNAKE>_<KEY>` transform.
- `src/mastra/index.ts` — composition root (what boots).
- GitHub Issue [#400](https://github.com/Gamaroff/syntact/issues/400).
- Sibling deployment-contract tasks: 101 (model-provider), 104 (storage-state),
  105 (observability-metrics).
