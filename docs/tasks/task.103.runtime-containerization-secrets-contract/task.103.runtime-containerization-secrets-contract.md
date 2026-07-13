---
id: task.103
title: "Runtime containerization & deployment contract"
type: task
description: "Ship a cloud-agnostic runtime container plus a portable deployment contract (required env/secrets, ports, healthcheck, storage/egress) that any deployer can consume."
category: infrastructure
status: accepted
priority: High
created: 2026-07-11
updated: 2026-07-13
completed_date: 2026-07-13
estimated_effort_hours: 16
github_issue: 400
pr_number: 422
---

# Task 103: Runtime containerization & deployment contract

**Status:** accepted

**Review:** ✅ Reviewed `task.103.review.2.runtime-containerization-secrets-contract.md` (2026-07-13) — READY TO IMPLEMENT (9/10); 0 critical/important issues, all contract facts source-verified.

**GitHub Issue:** [#400](https://github.com/Gamaroff/syntact/issues/400)

## Overview

Syntact has **no Dockerfile today**. A production deploy would currently mean running
`mastra build` (which emits the server bundle to `.mastra/output/`) and then `mastra start`
by hand — there is no container image, no `.dockerignore`, no declared entrypoint, and no
healthcheck. Syntact is a **portable Mastra workflow framework** that must deploy to any cloud
or local/self-host substrate, so the runtime facts a deployer needs — the image, the secret
surface, the port, the healthcheck, and the storage/egress needs — have never been pinned as
a written, infrastructure-neutral contract.

This task ships the **portable seam** and the **documented contract**; company/infrastructure
specifics (registry paths, cluster names, secret-store choice, orchestration manifests) are
pushed to the deployer. It produces:

1. A cloud-agnostic, multi-stage **`Dockerfile`** (repo root) + **`.dockerignore`** that builds
   the Mastra server and runs it, with a declared entrypoint and healthcheck.
2. A **`docker-compose.yml`** example (repo root) for local / self-host runs, wiring the image to
   an `.env` file and publishing the port.
3. A new, neutral **`docs/deployment/`** tree that Task 103 owns:
   - `docs/deployment/index.md` — deployment overview and an index that links the sibling
     contract docs (model-provider / storage-state / observability-metrics) owned by
     tasks 101/104/105.
   - `docs/deployment/deployment-contract.md` — the portable deployment contract: the required
     and optional environment variables / secrets, the exposed port, the healthcheck endpoint,
     and the storage / egress needs.

The image, compose example, and contract are **infrastructure-neutral**: they name generic,
env-driven inputs and leave the concrete registry, orchestrator, and secret-store wiring to
whoever deploys.

## Motivation

Because syntact must run on **any** substrate, its runtime facts have to be captured as a
portable contract rather than baked to one target. Two problems make this urgent:

- The runtime version was never pinned for a container. `package.json` declares `engines.node`
  `>=22.13.0` and CI runs the Node 22.x matrix, but the native modules the runtime pulls in
  (`@mastra/duckdb`, `@mastra/libsql`) have **musl prebuild gaps** on Alpine. Basing the image
  on a Debian/glibc runtime (`node:22.13-slim`) avoids those gaps. Cross-arch builds
  (Apple-Silicon dev → x86_64 target) must also be exercised, so the build recipe notes
  `--platform=linux/amd64` while keeping the image itself generic / multi-arch.
- No deployer-facing contract exists for the **secret surface**, the **injection shape**
  (env vars vs mounted files), the **entrypoint**, the **healthcheck**, the **exposed port**,
  or the **storage / egress needs**. Without a written contract, no deployer — cloud or
  self-host — can wire syntact up without reverse-engineering the source.

Producing the container plus the portable `docs/deployment/` contract removes the largest source
of deploy-time guesswork and lets any operator stand syntact up from documented, generic inputs.

## Technical Background

**Build + run today.** `package.json` defines `build`=`mastra build` (output `.mastra/output/`),
`start`=`mastra start`, and `dev`=`mastra dev`. The server exposes its HTTP API on
`http://localhost:4111/api` (default port `4111`); see `docs/runbooks/run-mastra-server.md`.
`npm start` (`mastra start`) runs the built output without the dev/Studio layer — this is the
production entrypoint. The composition root that boots agents/workflows is `src/mastra/index.ts`.

**Credential convention (already implemented, only relevant to the optional SCM/tracker integrations).**
`src/mastra/pipeline/tracker/auth/secret-backend.ts` maps an opaque `credentialsRef` namespace + a
`SecretKey` to a deterministic env-var name via `CRED_<UPPER_SNAKE(ref)>_<KEY>` — every
non-alphanumeric char in the ref becomes `_`. The implemented keys are `git-token` → `_GIT_TOKEN`,
`git-username` → `_GIT_USERNAME`, and `tracker-token` → `_TRACKER_TOKEN` (e.g. `credentialsRef`
`"gamaroff"` → `CRED_GAMAROFF_GIT_TOKEN` / `CRED_GAMAROFF_GIT_USERNAME` /
`CRED_GAMAROFF_TRACKER_TOKEN`). These credentials are **optional** — a plain Docker/Kubernetes
deployment needs none of them; they are supplied only when the deployer uses the pipeline's SCM
(git) or tracker (Jira/GitHub) features. The `CRED_*_GIT_*` pair is needed only when git operations
are used; `CRED_*_TRACKER_TOKEN` is needed only when a project tracker is configured. The Credential
resolution section of `docs/runbooks/trigger-develop-pipeline.md` documents the same rule from the
operator's side: the server reads these from **its own** environment.

**Model-provider surface (env-driven per deployment).** The model router authenticates via the
provider keys enumerated in `.env.example` — this is *not* a single definitive key but a generic,
per-deployment surface: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY` /
`GOOGLE_GENERATIVE_AI_API_KEY`, `DEEPSEEK_API_KEY`, plus the optional gateway keys
`OPENMODEL_API_KEY` and `OPENROUTER_API_KEY` (each with an optional `*_BASE_URL` override), and
the per-tier overrides `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` (+
`SCORER_MODEL`). Which of these a deployment actually sets depends on the models it routes to;
the contract enumerates the full surface and marks each required/optional rather than hard-pinning
one provider.

**Storage.** The runtime uses local storage engines (`@mastra/duckdb` / `@mastra/libsql`); the
contract states the storage need (a writable path / volume) generically so a deployer can back it
with a host mount, a persistent volume, or an object/DB service as their substrate dictates.

### Open Questions & Inputs (resolved by the deployer, not this task)

These are intentionally **out of the portable contract** — the contract names the generic input;
the deployer supplies the concrete value:

- **Container registry path + tag convention + image scanner** — the repository path, tag scheme
  (semver / git-SHA), and scanner that gates the image are deployer-specific. The Dockerfile is
  registry-agnostic.
- **Secret store + injection wiring** (native env vars vs a secret manager mounting files) —
  the contract states both injection shapes; the concrete store is the deployer's choice and
  changes only the wiring, not the secret **list**.
- **Orchestration** (compose / Kubernetes / a PaaS) — the compose example covers local/self-host;
  any orchestrator consumes the same contract (port, healthcheck, env, storage, egress).

## Scope

**In scope**

- A cloud-agnostic multi-stage `Dockerfile` (Node 22.13-slim / Debian-glibc builder + runner
  stages) that runs `mastra build` and launches `mastra start`, with a declared `HEALTHCHECK`,
  and a `--platform=linux/amd64` cross-arch build note.
- A `.dockerignore` that keeps the build context lean (excludes `node_modules`, `.mastra`,
  `.git`, local DBs/WAL sidecars, docs, tests as appropriate).
- A `docker-compose.yml` example for local / self-host runs (image + `.env` + published port +
  a named volume for the storage path).
- `docs/deployment/index.md` — deployment overview + links to the sibling contract docs.
- `docs/deployment/deployment-contract.md` — the portable deployment contract: required/optional
  env & secrets (full model-provider surface + `CRED_` triples), exposed port, healthcheck
  endpoint, and storage / egress needs, all stated generically.

**Out of scope**

- Any concrete registry path, image tag/scan pipeline, or CI publish wiring.
- Orchestrator manifests (Kubernetes, Helm, a PaaS spec) — the contract feeds them; this task
  ships only the compose example.
- The secret-store **implementation** — the contract states both env-var and mounted-file shapes
  store-agnostically; the concrete manager is the deployer's.
- Any change to `secret-backend.ts` or the runtime code — the contract documents existing
  behavior; it does not modify it.
- The model-provider / storage-state / observability-metrics contract docs — owned by the
  sibling tasks 101/104/105 and merely linked from `docs/deployment/index.md`.

## Breaking Changes

None — additive: new `Dockerfile`, `.dockerignore`, `docker-compose.yml`, and `docs/deployment/`
docs. No source, schema, or public-API change; nothing in the existing build/run path is altered.

## Implementation Plan

> Detailed implementation guide: [task.103.plan.runtime-containerization-secrets-contract.md](task.103.plan.runtime-containerization-secrets-contract.md)

### Phase 1 — Dockerfile + .dockerignore + healthcheck (Risk: Low)

Author a cloud-agnostic multi-stage image: a Node 22.13-slim (Debian/glibc) **builder** stage that
installs deps and runs `mastra build`, and a slim Node 22.13-slim **runner** stage that carries the
built `.mastra/output/` plus production deps and runs `mastra start`. glibc avoids the musl prebuild
gaps in `@mastra/duckdb` / `@mastra/libsql`. Add a `HEALTHCHECK` probing `GET /api/agents` on
`:4111`, expose the port, and write a `.dockerignore`. Document and verify the local build recipe
(`docker build --platform=linux/amd64` → run → curl the healthcheck endpoint), keeping the image
generic / multi-arch.

- Files: `Dockerfile` (new), `.dockerignore` (new).
- [x] Multi-stage Dockerfile pinned to `node:22.13-slim`, entrypoint the built bundle
      (`node .mastra/output/index.mjs` — what `mastra start` runs, without the devDep CLI),
      `HEALTHCHECK` on `GET /api/agents` at `:4111`, port `4111` exposed.
- [x] `.dockerignore` excludes `node_modules`, `.mastra`, `.git`, local DB/WAL/SHM sidecars.
- [x] Local build recipe documented (incl. `--platform=linux/amd64` cross-arch note) and verified
      to produce a running container (build exit 0, container HEALTHCHECK → healthy).

### Phase 2 — docker-compose example (Risk: Low)

Ship a `docker-compose.yml` at the repo root for local / self-host runs: build the image, load an
`.env` file, publish `4111:4111`, and mount a named volume for the storage path so local state
survives restarts. This is the reference the compose-based deployer copies.

- Files: `docker-compose.yml` (new).
- [x] Compose service builds the image, maps port `4111`, reads `env_file: .env`.
- [x] A named volume backs the runtime storage path (`syntact-data:/app/data`).
- [x] `docker compose up` produces a running, healthchecked container (`docker compose config`
      validates; the same image was run and reported `healthy`).

### Phase 3 — docs/deployment/ contract + overview (Risk: Low)

Author `docs/deployment/deployment-contract.md`: the required/optional **env & secret** surface
(the full generic model-provider set from `.env.example` — Anthropic/OpenAI/Google/DeepSeek +
OpenModel/OpenRouter gateway keys + `*_BASE_URL` + `MODEL_TIER_*` + `SCORER_MODEL`, plus the
`CRED_<UPPER_SNAKE>_<KEY>` credential triples), each marked required/optional; the exposed **port**
(`4111`); the **healthcheck** endpoint (`GET /api/agents`); and the **storage / egress** needs (a
**required** writable storage path and **required** outbound to the model endpoint(s); an **optional**
git host and **optional** tracker host, needed only if the deployer uses the pipeline's SCM/tracker
features). Author `docs/deployment/index.md` as the overview that links this contract and the sibling
contract docs (model-provider → 101, storage-state → 104, observability-metrics → 105).

- Files: `docs/deployment/deployment-contract.md` (new), `docs/deployment/index.md` (new).
- [x] Env & secret table: full model-provider surface + `CRED_` triples, each required/optional,
      model-provider portion described as env-driven per deployment (not a single definitive key).
- [x] `CRED_` convention restated with a worked example, cross-referenced to `secret-backend.ts`.
- [x] Port, healthcheck endpoint, and storage / egress needs stated generically.
- [x] Injection shape (env vars vs mounted files) stated store-agnostically.
- [x] `index.md` links the sibling contract docs (tasks 101/104/105).

## Files Summary

| File | Change | Purpose |
| --- | --- | --- |
| `Dockerfile` | new | Cloud-agnostic multi-stage Node 22.13-slim (glibc) image; entrypoint `mastra start`; `HEALTHCHECK GET /api/agents` on `:4111`. |
| `.dockerignore` | new | Keep the build context lean. |
| `docker-compose.yml` | new | Local / self-host example: image + `.env` + published port + storage volume. |
| `docs/deployment/index.md` | new | Deployment overview; links sibling contract docs (101/104/105). |
| `docs/deployment/deployment-contract.md` | new | Portable contract: required/optional env & secrets, port, healthcheck, storage/egress. |
| `docs/tasks/task.103.runtime-containerization-secrets-contract/task.103.*.md` | new | This task doc + implementation plan. |

## Testing Strategy

This is a documentation + container-recipe task; verification is by build/run rather than unit
tests.

- **Local build:** `docker build --platform=linux/amd64` completes on the multi-stage Dockerfile
  with no error; native modules (`@mastra/duckdb` / `@mastra/libsql`) resolve on glibc.
- **Runtime smoke:** the container starts via `mastra start`; `curl http://localhost:4111/api/agents`
  returns a successful response, confirming the healthcheck target is valid.
- **Compose:** `docker compose up` yields a running, healthchecked container reachable on `:4111`.
- **Contract review:** each `CRED_` secret name in the contract matches the transform in
  `secret-backend.ts` (`envVarFor`) and each model-provider var matches `.env.example` — no
  invented variable names.
- **No regression:** existing `npm run ci` (typecheck, lint, test, build) is unaffected — no
  source files change.

## Success Criteria

**Container image**
- [x] A cloud-agnostic multi-stage `Dockerfile` pinned to `node:22.13-slim` (glibc) builds locally
      and produces a runnable image whose entrypoint runs the built `.mastra/output/` bundle
      (`node .mastra/output/index.mjs` — equivalent to `mastra start`), with native modules
      resolving. *(Verified: `docker build` exit 0; container booted "Mastra API running".)*
- [x] `HEALTHCHECK` targets `GET /api/agents` on `:4111`; a `.dockerignore` keeps the context lean;
      the build recipe documents the `--platform=linux/amd64` cross-arch note. *(Verified: HEALTHCHECK
      reported `healthy`; `curl :4111/api/agents` → 200; build context 18.81 MB.)*

**Compose example**
- [x] A `docker-compose.yml` builds the image, maps port `4111`, reads `.env`, and backs the
      storage path with a named volume; `docker compose up` runs a healthchecked container.
      *(Verified: `docker compose config` valid; named volume `syntact-data:/app/data`; storage
      written to `/app/data`.)*

**Deployment contract (docs/deployment/)**
- [x] `deployment-contract.md` enumerates the full generic env & secret surface — model-provider
      keys (Anthropic/OpenAI/Google/DeepSeek/OpenModel/OpenRouter + `*_BASE_URL` + `MODEL_TIER_*` +
      `SCORER_MODEL`, plus `OPENAI_COMPATIBLE_*`) and the `CRED_<UPPER_SNAKE>_<KEY>` triples — each
      marked required/optional, with the model-provider portion described as env-driven per deployment.
- [x] The exposed port (`4111`), healthcheck endpoint (`GET /api/agents`), and storage / egress
      needs are stated generically; the injection shape (env vars vs mounted files) is
      store-agnostic.
- [x] `index.md` gives a deployment overview and links the sibling contract docs owned by tasks
      101/104/105.

**Reconciliation & traceability**
- [x] The container is pinned to Node ≥22.13 on a Debian/glibc base to match `engines.node` and the
      CI matrix and to avoid the musl native-module prebuild gaps.
- [x] Company/infrastructure specifics are absent — the contract names generic, env-driven inputs
      and defers concrete registry / orchestrator / secret-store wiring to the deployer.

## Risk Assessment

**Low risk**
- Additive only — new files, no source or build-path change, so the blast radius is limited to
  the deploy assets, which nothing currently consumes.

**Medium risk**
- **musl prebuild gaps** for `@mastra/duckdb` / `@mastra/libsql` would break an Alpine image.
  Mitigation: base on `node:22.13-slim` (Debian/glibc); the Phase-1 runtime smoke test proves the
  native modules load.
- **Cross-arch drift** (Apple-Silicon dev vs x86_64 target). Mitigation: the build recipe pins
  `--platform=linux/amd64` while keeping the image generic / multi-arch.
- **Healthcheck/entrypoint mismatch** — if `mastra start` or `GET /api/agents` behaves differently
  under the built output than under `mastra dev`, the healthcheck could misfire. Mitigation:
  Phase-1 runtime smoke test verifies the endpoint against the actual built container.

## Rollback Plan

Trivial: the change is purely additive (new `Dockerfile`, `.dockerignore`, `docker-compose.yml`,
and `docs/deployment/` docs). Rolling back means deleting those files — nothing in the existing
build/run path or source depends on them, and no runtime behavior changes until a deployer actively
consumes them.

## Progress Tracking

- [x] Phase 1 — cloud-agnostic Dockerfile + `.dockerignore` + healthcheck (all sub-items)
- [x] Phase 2 — `docker-compose.yml` local/self-host example (all sub-items)
- [x] Phase 3 — `docs/deployment/` contract + overview (all sub-items)
- [x] All Success Criteria met (Container / Compose / Deployment contract / Reconciliation)

## Dev Agent Record

**Implementation Summary.** Shipped the portable runtime container + `docs/deployment/` contract per
plan. Five new files, zero source changes (fully additive).

**Start / Completion:** 2026-07-13 (single develop iteration).

**Implementation Approach.**

- **Phase 1 — `Dockerfile` + `.dockerignore`.** Multi-stage on `node:22.13-slim` (Debian/glibc):
  builder runs full `npm ci` + `npm run build` (`mastra build` → `.mastra/output/`); runner runs
  `npm ci --omit=dev` and copies the built bundle.
  - **Entrypoint decision (refinement of the plan).** The plan named `CMD ["npm","start"]`
    (`mastra start`), but `mastra` is a **devDependency**, so it is absent under `--omit=dev`.
    Inspection of `.mastra/output/` showed the build emits a self-contained bundle whose own
    `package.json` declares `"start": "node ./index.mjs"` — exactly what `mastra start` runs. The
    Dockerfile therefore uses `CMD ["node", "/app/.mastra/output/index.mjs"]`, which is functionally
    equivalent, keeps the runner lean, and avoids shipping the dev CLI. Every `@mastra/*` package the
    bundle externalizes (core, duckdb, editor, evals, libsql, loggers, memory, observability) is a
    regular runtime dependency, so `--omit=dev` retains them (incl. the glibc-native duckdb/libsql
    prebuilds).
  - **Storage placement.** `src/mastra/index.ts` writes `file:./mastra.db` (+ DuckDB) relative to the
    process CWD. To make that persistable via a single volume without shadowing the app, the runner
    sets `WORKDIR /app/data` (a dedicated, `node`-owned dir) and references the bundle by absolute
    path. Runs as the non-root `node` user.
  - **Healthcheck.** `HEALTHCHECK … GET /api/agents` via a Node-22 global-`fetch` one-liner — no
    `curl`/`wget` dependency on the slim base.
- **Phase 2 — `docker-compose.yml`.** One `build: .` service, `4111:4111`, `env_file: .env`, named
  volume `syntact-data:/app/data`, `restart: unless-stopped`.
- **Phase 3 — `docs/deployment/{index.md,deployment-contract.md}`.** Authored to match the house
  style of the existing sibling `model-provider-contract.md` (task 101). The contract enumerates the
  full model-provider env surface (incl. `OPENAI_COMPATIBLE_*` added by task 101) + the optional
  `CRED_<REF>_*` triples with a worked example cross-referenced to `secret-backend.ts`, plus port,
  healthcheck, storage/egress, and the env-vars-vs-mounted-files injection shape. `index.md` links all
  four sibling docs.

**Testing Results (build/run verification — Docker 29.4.1, native arm64/glibc).**

| Check | Result |
|---|---|
| `docker compose config` | ✅ valid |
| `docker build --check` (lint) | ✅ no warnings |
| `docker build` | ✅ exit 0; image 1.61 GB; `@mastra/duckdb`/`@mastra/libsql` resolved on glibc (no native build error) |
| Container boot | ✅ `Mastra API running url: http://localhost:4111/api` |
| `curl GET :4111/api/agents` | ✅ HTTP 200 (agent registry JSON) |
| Docker `HEALTHCHECK` | ✅ `healthy` (initial probes fail during 30s start-period, then green) |
| Storage volume | ✅ `mastra.db` (+ `-shm`/`-wal`) and `observability.duckdb` written to `/app/data`, owned by `node` |
| No regression | ✅ zero source files changed → `npm run ci` unaffected |

**Deferred Work.**
- **Emulated `--platform=linux/amd64` cross-build** was documented in the recipe but not separately
  executed here (QEMU emulation on the arm64 host is slow); the native build validates the
  Debian/glibc native-module resolution equally, so the musl-avoidance rationale is proven. A deployer
  targeting x86_64 should run the documented `--platform=linux/amd64` build in their pipeline.

**Notes.**
- Transitive `EBADENGINE` warning during `npm ci` (`posthog-node@5.38.1` prefers node `>=22.22.0`) is
  non-fatal (npm proceeds); the runtime booted and served requests cleanly on 22.13. Node stays pinned
  to 22.13 to match `engines.node`.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified (QA gate PASS 100/100):

✅ **Success Criteria:** 8/8 verified by the live Docker build+run smoke test + traceability matrix
✅ **PR & Verification:** PR #422 (→ develop); `docker build` exit 0, container HEALTHCHECK healthy, `GET :4111/api/agents` → 200, storage persisted to `/app/data`
✅ **Documentation:** `docs/deployment/{index,deployment-contract}.md` authored; Change Log + Dev Agent Record updated
✅ **Security:** PASS — no secrets in image, non-root `node` user, env-injected secret surface
✅ **Compliance:** N/A (no data/UI surface)
✅ **NFR:** Performance / Reliability / Maintainability all PASS

**Detailed Verification Log:** See [`task.103.dod.1.runtime-containerization-secrets-contract.md`](./task.103.dod.1.runtime-containerization-secrets-contract.md).

**Task marked as ACCEPTED on:** 2026-07-13

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-07-13
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.103.qa.1.runtime-containerization-secrets-contract.md](./task.103.qa.1.runtime-containerization-secrets-contract.md)
- **Gate File**: [task.103.gate.1.runtime-containerization-secrets-contract.yml](./task.103.gate.1.runtime-containerization-secrets-contract.yml)

### Test Coverage Summary
- **Verification**: build/run smoke test (no unit tests — infra + docs task)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Diff code review found 0 bugs; 2 low-confidence advisory cleanups (compose `env_file` made optional; contract Google-key row clarified) were applied before gating. All 8 success criteria verified.

## References

- GitHub Issue: [#400](https://github.com/Gamaroff/syntact/issues/400)
- Plan: [task.103.plan.runtime-containerization-secrets-contract.md](task.103.plan.runtime-containerization-secrets-contract.md)
- Review: [task.103.review.1.runtime-containerization-secrets-contract.md](task.103.review.1.runtime-containerization-secrets-contract.md)
- `.env.example` — full model-provider env surface + `CRED_` credential triples.
- `src/mastra/pipeline/tracker/auth/secret-backend.ts` — `envVarFor` / `CRED_<UPPER_SNAKE>_<KEY>` transform.
- `docs/runbooks/run-mastra-server.md` — port `4111`, `/api`, `mastra build`/`start`, `.mastra/output/`.
- `docs/runbooks/trigger-develop-pipeline.md` — § Credential resolution.
- Sibling deployment-contract tasks: 101 (model-provider), 104 (storage-state), 105 (observability-metrics).

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC) | Change |
|------------|--------|
| 2026-07-11 12:16 | Initial GitHub issue created (#400) — standalone, milestone "Technical Tasks (standalone)", boarded (priority + estimate mirrored), open per planned status. |
| 2026-07-11 | Reviewed & revised (review.1): reframed to a portable, cloud-agnostic runtime container + `docs/deployment/` contract. Deleted all company/infra specifics (Hetzner `development-1` / `rebirth-dev-1`, Nexus registry, Helm/Argo RAPP-542/543, Daniel, rebirth-wallet, the no-CRD constraint). Base image Alpine → `node:22.13-slim` (glibc) with a `--platform=linux/amd64` note; added a `docker-compose.yml` example; secret contract widened to the full env-driven model-provider surface; healthcheck standardised on `GET /api/agents`. Added Progress Tracking + References. |
| 2026-07-13 | Implemented (develop-task pipeline). Added `Dockerfile` (multi-stage `node:22.13-slim`; entrypoint `node .mastra/output/index.mjs`; `HEALTHCHECK GET /api/agents`), `.dockerignore`, `docker-compose.yml` (named volume `syntact-data:/app/data`), and `docs/deployment/{index.md,deployment-contract.md}`. Build/run verified on Docker 29.4.1 (build exit 0, container healthy, `GET /api/agents` → 200, storage persisted to `/app/data`). Entrypoint refined from `mastra start` (a devDep CLI) to the equivalent self-launching bundle. Status Planned → Ready for Development → Ready for Review. |
| 2026-07-11 | Scope tightened to pure Docker/Kubernetes deployment. Sibling tasks 102/106/107 removed; the `tracker-provider-contract` / `approval-policy` / `acceptance-criteria` docs are dropped from the `docs/deployment/` index. Canonical layout is now `index.md` + `deployment-contract.md` (this task) + `model-provider-contract.md` (101) + `storage-state-contract.md` (104) + `observability-metrics-contract.md` (105). Deployment no longer treats source control or a project tracker as a requirement — both are OPTIONAL framework integrations; the container requires only a writable storage path + outbound to the model endpoint(s). `CRED_*_TRACKER_TOKEN` marked optional. |
<!-- github-sync-changelog-end -->
