# Deployment Contract (portable)

> **Audience:** whoever deploys syntact — any cloud, PaaS, Kubernetes, or local/self-host Docker.
> This document is the **contract** between the portable syntact codebase and your infrastructure:
> the environment/secret surface, the exposed port, the healthcheck endpoint, and the storage/egress
> needs. Everything here is **deploy-time config** — nothing is baked into the repo, and no registry,
> orchestrator, or secret-store specifics are committed. You supply those; the repo supplies the
> container (`Dockerfile`, `docker-compose.yml`) and this contract.
>
> _Part of syntact's portable deployment-contract set. Sibling contracts
> (`model-provider-contract.md`, `storage-state-contract.md`, `observability-metrics-contract.md`)
> are owned by their own tasks (101/104/105); see [`index.md`](index.md). This contract is
> self-contained and does not depend on them._

## 1. What runs

syntact is a portable [Mastra](https://mastra.ai) workflow framework. The production entrypoint is the
built server bundle:

- `npm run build` → `mastra build` emits the server bundle to `.mastra/output/`.
- The bundle is self-launching: `.mastra/output/package.json` declares `"start": "node ./index.mjs"`,
  which is exactly what `mastra start` runs. The container therefore runs
  `node /app/.mastra/output/index.mjs` directly and does **not** need the `mastra` CLI (a
  devDependency) at runtime.
- The HTTP API is served on **port `4111`** at `/api` (see `docs/runbooks/run-mastra-server.md`).

The image is pinned to **`node:22.13-slim`** (Debian/**glibc**) to match `package.json`
`engines.node` (`>=22.13.0`) and the CI Node 22.x matrix, and to avoid the **musl prebuild gaps** in
`@mastra/duckdb` / `@mastra/libsql` (Alpine would break the native modules).

## 2. Exposed port

| Port | Protocol | Purpose |
|------|----------|---------|
| `4111` | HTTP | Mastra server API (`/api`) and the healthcheck target below. Default; overridable by the deployer at the orchestration layer (publish/forward as you like). |

## 3. Healthcheck / readiness

| Endpoint | Method | Success |
|----------|--------|---------|
| `/api/agents` | `GET` | `200` — the server is up and the agent registry resolved. |

This is the same target the `Dockerfile` `HEALTHCHECK` probes (via Node 22's global `fetch`, so no
`curl`/`wget` is needed on the slim base). Any orchestrator (compose, Kubernetes liveness/readiness
probes, a load-balancer health check) can point at `GET :4111/api/agents`.

> **When API auth is enabled (§3a):** `/api/agents` is a protected route, so an unauthenticated probe
> gets `401`. Either give the healthcheck the bearer credential (`Authorization: Bearer <token>`) **or**
> re-point liveness at the always-open `GET :4111/metrics` (`200`, no credential). A bare
> `GET :4111/api/agents` HEALTHCHECK will report the container unhealthy once a token is set.

## 3a. API authentication (optional, task.119 — roadmap P0-1)

The Mastra server exposes the **pipeline trigger surface** (`/api/workflows`, `/api/agents`) and the
Studio/editor on `:4111`. A trigger call starts a pipeline run — which **spends model tokens and
clones/pushes code with the server's `CRED_*` credentials** — so on a shared/staging cluster this surface
must not be open by default.

Auth is a **config-driven, fail-closed** seam (`src/mastra/server/auth-backend.ts`), resolved
explicit-arg → env → default:

| Env var | Values | Effect |
|---------|--------|--------|
| `SYNTACT_API_AUTH_MODE` | `none` (default) \| `static-token` | `none` = **inert**: `/api/*` stays open and a loud boot WARNING is logged. `static-token` = registers a bearer check; unauthenticated `/api/*` → `401`. |
| `SYNTACT_API_AUTH_TOKEN` | secret string | **Required** when mode is `static-token`. Callers send `Authorization: Bearer <token>` (CLI/harness) or `X-Playground-Access: <token>` (Studio playground) — both headers carry the same secret. Inject as a deploy secret; never commit. |

- **Protected surface:** everything under `/api/*` (workflow/agent trigger API + Studio) when configured.
- **Open by design:** `GET /metrics` keeps `requiresAuth: false` and is reachable without a credential in
  every mode (its control is network isolation — see `observability-metrics-contract.md`).
- **Default posture:** unconfigured runtimes (e.g. local `docker compose up`) stay open but log the
  boot WARNING, so the gap is visible rather than silent. Set the mode + token to fail-close.
- **Extension point:** `static-token` uses the framework's built-in `SimpleAuth`. A full SSO/JWT/OIDC
  provider is a deployer swap in `auth-backend.ts` + `index.ts` — no framework fork needed.
- **Rollback:** unset `SYNTACT_API_AUTH_TOKEN` / set `SYNTACT_API_AUTH_MODE=none` → surface reverts to
  open with no code redeploy.

> The end-to-end HTTP behaviour (unauth `/api/*`→401, auth→200, `/metrics`→open) is formalised as a
> server-contract test in **task.125**.

## 3b. Unattended job-intake trigger (task.122 — roadmap P0-4)

For **unattended** operation (a webhook / cron / queue, not an interactive CLI or a synchronous held REST
call), the server exposes an **async job-intake** on the same `:4111` `/api` surface:

| Route | Method | Behaviour |
|-------|--------|-----------|
| `/api/runs` | `POST` | Body `{ kind: "story"\|"task", input: {…} }`. Validates, starts the run in the **background**, returns `{ runId }` with `202` **immediately** (no held connection). |
| `/api/runs/:id` | `GET` | Returns `{ status, phase, accepted, terminalReason, inconclusive, outcomeLabel, tokenUsage }` — the pipeline's own outcome (`classifyRunOutcome`), pollable after the fact. |

- **Auth:** both routes are under `/api/*`, so they are **fail-closed** under §3a exactly like the workflow
  API (they do **not** carry `/metrics`'s `requiresAuth:false` exemption). A run is submitted only with a
  valid `Authorization: Bearer <token>` when `SYNTACT_API_AUTH_MODE=static-token`.
- **Durability:** background runs persist in the same composite storage as every run (no parallel store);
  an interrupted run is resumable via the durable backend (task.123), giving at-least-once semantics.
- **Optional queue consumer:** `SYNTACT_JOB_QUEUE_URL` (unset ⇒ **inert**) gates a broker-pull consumer
  (`src/mastra/pipeline/job-intake/queue-consumer.ts`) that reuses the `POST /api/runs` submission path. The
  concrete broker client is deployer-injected (no AMQP dependency shipped); the consumer is not auto-started.
- **Rollback:** disable the routes / unset `SYNTACT_JOB_QUEUE_URL` → callers fall back to the synchronous
  workflow REST API + CLI (both unchanged).

> Curl examples and the full request/response shape: `docs/runbooks/trigger-develop-pipeline.md`.

## 4. Environment & secret surface

Two groups: **model-provider** keys (which models syntact routes to) and the optional **credential
triples** (only for the pipeline's SCM/tracker integrations). Everything is injected as **environment
variables** — see §6 for the env-vars-vs-mounted-files injection shape.

### 4a. Model-provider keys — env-driven per deployment

There is **no single definitive key**. syntact resolves three model **tiers** (`code`, `review`,
`analysis`) plus an LLM-judge scorer to provider-prefixed model ids; a deployment sets whichever
provider/gateway keys the models it routes to require. The full surface (source of truth:
`.env.example`):

| Purpose | Env var(s) | Required? |
|---------|------------|-----------|
| Anthropic provider | `ANTHROPIC_API_KEY` (+ optional `ANTHROPIC_BASE_URL`) | Optional — if routing `anthropic/*` |
| OpenAI provider | `OPENAI_API_KEY` | Optional — if routing `openai/*` |
| Google provider | `GOOGLE_API_KEY` (the key the model router reads for the `google/*` prefix; `GOOGLE_GENERATIVE_AI_API_KEY` is a **separate** SDK-level key the router does not use — set `GOOGLE_API_KEY`) | Optional — the committed fallback tier routes `google/*` |
| DeepSeek provider | `DEEPSEEK_API_KEY` | Optional — the committed default primary |
| OpenModel gateway | `OPENMODEL_API_KEY` (+ optional `OPENMODEL_BASE_URL`) | Optional — for `openmodel/*` (Anthropic-Messages protocol) |
| OpenRouter gateway | `OPENROUTER_API_KEY` (+ optional `OPENROUTER_BASE_URL`) | Optional — for `openrouter/*` |
| OpenAI-compatible endpoint | `OPENAI_COMPATIBLE_BASE_URL` (+ optional `OPENAI_COMPATIBLE_API_KEY`) | Optional — **required** for any `openai-compatible/*` id (vLLM/Ollama/TGI/LM Studio/cloud). Base URL required when used; key is optional (keyless by default). See `model-provider-contract.md`. |
| Per-tier model override | `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` | Optional — point a tier's primary at a specific provider/model |
| LLM-judge scorer model | `SCORER_MODEL` | Optional |

> The concrete tier↔model routing and the OpenAI-compatible portability path are documented in the
> sibling **`model-provider-contract.md`** (task 101). This contract enumerates the surface; that one
> explains the routing.

### 4b. Credential triples — all optional (SCM / tracker integrations only)

A plain Docker/Kubernetes deployment needs **none** of these. They apply only when the deployer opts
into the pipeline's **git (SCM)** or **project-tracker (Jira/GitHub)** features — optional framework
integrations, not deployment requirements.

Names are produced by the transform in `src/mastra/pipeline/tracker/auth/secret-backend.ts`
(`envVarFor`): **`CRED_<UPPER_SNAKE(ref)>_<KEY>`** — the `credentialsRef` namespace is uppercased with
every non-alphanumeric character replaced by `_`, then suffixed by the key.

| Purpose | Env var | Required? |
|---------|---------|-----------|
| Git access (clone/push) | `CRED_<REF>_GIT_TOKEN` | Optional — only if git/SCM features are used |
| Git identity | `CRED_<REF>_GIT_USERNAME` | Optional — only if git/SCM features are used |
| Tracker (Jira/GitHub) token | `CRED_<REF>_TRACKER_TOKEN` | Optional — only if a project tracker is configured |

**Worked example.** `credentialsRef` `"gamaroff"` →
`CRED_GAMAROFF_GIT_TOKEN`, `CRED_GAMAROFF_GIT_USERNAME`, `CRED_GAMAROFF_TRACKER_TOKEN`.
`credentialsRef` `"acme-bot"` → `CRED_ACME_BOT_GIT_TOKEN` (the `-` becomes `_`).

`credentialsRef` is a per-run, arbitrary namespace, so a **single deployed server can hold multiple
`CRED_<REF>_*` triples** — one per namespace it serves. Never invent a variable name: every name must
be reproducible by the transform above, and the operator-side rule is documented in
`docs/runbooks/trigger-develop-pipeline.md` § Credential resolution (the server reads these from **its
own** environment).

## 5. Storage & egress

### Storage (required)

syntact uses local storage engines — **LibSQL** (`file:./mastra.db`, the `default` domain) and
**DuckDB** (the `observability` domain), configured in `src/mastra/index.ts`. The runtime writes
`mastra.db` (+ its `-wal`/`-shm` sidecars) and the DuckDB file **relative to the server's working
directory**.

- **Need:** a **writable path** for that state. In the shipped container the server runs with
  `/app/data` as its working directory, so back **`/app/data`** with a host mount, a persistent
  volume, or a backing DB/object service per your substrate. `docker-compose.yml` mounts a named
  volume (`syntact-data:/app/data`) so local state survives restarts.
- The storage/state details (retention, backup, swapping in an external store) are covered by the
  sibling **`storage-state-contract.md`** (task 104).

### Egress

| Destination | Required? | Why |
|-------------|-----------|-----|
| Model endpoint(s) — provider APIs or a self-host/gateway host | **Required** | The pipeline calls out to the model(s) it routes to. |
| Git host | Optional | Clone/push — only if git/SCM features are used. |
| Tracker host (Jira/GitHub) | Optional | Only if a project tracker is configured. |

Source control and a project tracker are **optional framework integrations, not deployment
requirements** — the container itself requires only a writable storage path and outbound to the model
endpoint(s).

## 6. Injection shape (store-agnostic)

Today the runtime reads every secret from **environment variables** — the server reads them from its
own process env (see the trigger runbook). If your secret manager **mounts files** instead (e.g.
Kubernetes secret volumes, a Vault agent), the mapping is **1:1 and the list is unchanged**: each
`CRED_*` / provider variable becomes a file whose contents are the value, and your entrypoint/wrapper
exports it into the environment before the server starts. Both shapes are valid; only the wiring
differs — the **set of names** is identical either way.

## 7. What the deployer owns (out of this contract)

| Concern | Note |
|---------|------|
| Container registry path, tag convention, image scanner | The `Dockerfile` is registry-agnostic. |
| Secret store + injection wiring (env vars vs mounted files) | Changes the wiring, not the secret **list** (§6). |
| Orchestration (compose / Kubernetes / PaaS) | The compose example covers local/self-host; any orchestrator consumes this same contract (port, healthcheck, env, storage, egress). |

## References

- `Dockerfile`, `.dockerignore`, `docker-compose.yml` — the portable container + local example.
- `.env.example` — the full model-provider env surface + `CRED_` triples.
- `src/mastra/pipeline/tracker/auth/secret-backend.ts` — `envVarFor` / `CRED_<UPPER_SNAKE>_<KEY>` transform.
- `src/mastra/index.ts` — storage configuration (LibSQL + DuckDB composite store).
- `docs/runbooks/run-mastra-server.md` — port `4111`, `/api`, `mastra build`/`start`, `.mastra/output/`.
- `docs/runbooks/trigger-develop-pipeline.md` — § Credential resolution.
- Sibling contracts: [`model-provider-contract.md`](model-provider-contract.md) (101),
  `storage-state-contract.md` (104), `observability-metrics-contract.md` (105).
