# Deploying syntact

> **Audience:** whoever deploys syntact — any cloud, PaaS, Kubernetes, or local/self-host Docker.
> syntact is a portable [Mastra](https://mastra.ai) workflow framework. It ships a cloud-agnostic
> **container** plus a set of **deployment contracts** that name generic, env-driven inputs and leave
> the concrete registry, orchestrator, and secret-store wiring to you. Nothing here is baked to one
> target and no company/infrastructure specifics are committed.

## Overview

To stand syntact up you need three things, all documented here:

1. **A runtime image** — a multi-stage `Dockerfile` (`node:22.13-slim` / Debian-glibc) that runs
   `mastra build` and launches the built server bundle, with a `HEALTHCHECK` on `GET /api/agents` at
   `:4111`. A `.dockerignore` keeps the build context lean.
2. **A way to run it** — a `docker-compose.yml` example for local / self-host runs (build, `.env`,
   published port `4111`, and a named volume for the storage path). Any other orchestrator
   (Kubernetes, a PaaS) consumes the same contract.
3. **The deployment contract** — the required/optional env & secrets, the exposed port, the
   healthcheck endpoint, and the storage/egress needs (`deployment-contract.md`).

### Quick start (local / self-host)

```bash
cp .env.example .env        # fill in the provider key(s) your routed models need
docker compose up --build   # builds the image, starts a healthchecked container on :4111
curl -s http://localhost:4111/api/agents   # -> 200
```

Cross-arch (Apple-Silicon dev → x86_64 target): `docker build --platform=linux/amd64 -t syntact:local .`
The image itself stays generic / multi-arch; the flag only pins the build.

## The deployment-contract set

The canonical `docs/deployment/` layout is these five docs. Task 103 owns the container assets
(`Dockerfile`, `.dockerignore`, `docker-compose.yml`) plus the first two docs; the sibling contracts
are owned by their own tasks and may not all exist yet.

| Document | Owner task | Covers |
|----------|-----------|--------|
| `index.md` (this file) | 103 | Deployment overview + index. |
| [`deployment-contract.md`](deployment-contract.md) | 103 | Portable contract: env/secrets, port `4111`, healthcheck `GET /api/agents`, storage/egress. |
| [`model-provider-contract.md`](model-provider-contract.md) | 101 | Model-provider surface and tier↔model routing (incl. the OpenAI-compatible portability path). |
| `storage-state-contract.md` | 104 | Storage/state details — retention, backup, external-store swap. |
| [`observability-metrics-contract.md`](observability-metrics-contract.md) | 105 | Observability / in-run cost + metric contract. |

> Source control and a project tracker are **optional framework integrations, not deployment
> requirements** — there is no tracker / approval / acceptance contract doc. The container requires
> only a writable storage path and outbound to the model endpoint(s); the git/tracker credential
> surface (`CRED_<REF>_*`) is documented in `deployment-contract.md` §4b and applies only when those
> features are used.

## What you supply

The contracts name generic, env-driven inputs; you provide the concrete wiring:

- **Container registry** path, tag convention, and image scanner — the `Dockerfile` is
  registry-agnostic.
- **Secret store** and injection wiring — env vars or mounted files; the secret **list** is the same
  either way (`deployment-contract.md` §6).
- **Orchestration** — compose / Kubernetes / a PaaS; all consume the same port, healthcheck, env,
  storage, and egress contract.

## References

- [`deployment-contract.md`](deployment-contract.md) — the portable deployment contract.
- `Dockerfile`, `.dockerignore`, `docker-compose.yml` (repo root) — the container + local example.
- `docs/runbooks/run-mastra-server.md` — server port/endpoint, `mastra build`/`start`, `.mastra/output/`.
- `docs/runbooks/trigger-develop-pipeline.md` — § Credential resolution.
