# Runbook: Triggering the develop-story / develop-task pipeline via REST

**Purpose:** Kick off `developStoryWorkflow` / `developTaskWorkflow` programmatically against the
`mastra dev` server — from curl, Postman, or any HTTP client — instead of pasting JSON into Studio.
**Audience:** Developers dogfooding or debugging the pipeline who want a repeatable, scriptable trigger.
**Last verified:** 2026-06-18 against the live `mastra dev` server (port 4111) and
`src/mastra/index.ts` / `src/mastra/pipeline/state/input-schema.ts`.

> This runbook covers **invoking** the pipeline. To stand up a target repo for it to build, see
> [`../development/dogfood-test-repo.md`](../development/dogfood-test-repo.md). To boot the server
> itself, see [`run-mastra-server.md`](./run-mastra-server.md). For the **packaged dogfood proof
> run** (one-command reset → run → archive → analytics, no server needed), see
> [`live-e2e-dogfood-run.md`](./live-e2e-dogfood-run.md).

---

## Prerequisites

- The server is running. For a **real run**, use `npm run start` (`mastra start`, built bundle, no
  watcher) → API at `http://localhost:4111/api`. Use `npm run dev` (`mastra dev`) only when actively
  editing pipeline code — see the watcher-restart gotcha below. (See
  [`run-mastra-server.md`](./run-mastra-server.md).)
- An **LLM provider key** in `.env` (the pipeline's agents need it — same as any agent run).
- **Git (and tracker) credentials** exported in the **server's** environment — see
  [Credential resolution](#credential-resolution) below. The server reads them from its **own**
  `process.env`, so they must be set in the shell that ran `npm run dev` (or in `.env`, which
  `mastra dev` loads).

---

## ⚠️ Run real pipelines against `mastra start`, not `mastra dev` (observability)

**For any real/dogfood pipeline run, boot the server with the built, non-watching `mastra start` — not the
watching `mastra dev`.** `mastra dev` (what `npm run dev` runs) watches the source tree and **rebundles +
SIGINT-restarts the server on file changes**. The pipeline's QA Format Gate commits a formatting diff each
QA cycle; that write trips the watcher mid-run, tearing down the observability / tracker exporter. The git
branch still completes, but **late PR comments (e.g. `qa-cycle-2`, the finalise DoD) never post** — the run
looks "done" but is only partially observable (task.57, dogfood `task.1` PR #19).

```bash
npm run build         # produce the bundle
npm run start         # = `mastra start` — serves the built bundle, NO file watcher
# now trigger the workflow exactly as below (same REST API, port 4111)
```

Use `mastra dev` only for **editing pipeline code** with live reload; never for a run whose PR comments you
need to be complete. Verify the symptom in a `mastra dev` log by watching for `Bundling...` immediately
after `[qa-loop] Format Gate HEALED … committing`. There is no `mastra dev` watch-ignore that reliably
excludes the per-run clone + `mastra.db` WAL, so `mastra start` is the fix, not a config tweak.

> Tool-call robustness is orthogonal but related: task.57's central `tool-call-repair` seam keeps DeepSeek/
> OpenModel malformed-args tool calls from being silently dropped. It is on by default; set
> `PIPELINE_TOOLCALL_REPAIR=0` in the server env to disable (rollback).

---

## ⚠️ The one gotcha: use the camelCase workflow id

The REST path uses the **registration key** from `src/mastra/index.ts`
(`workflows: { developStoryWorkflow, developTaskWorkflow }`), **not** the workflow's internal
display id (`develop-story-workflow`, which is what Studio's title shows).

| Use this (registration key) | NOT this (internal id / Studio title) |
|---|---|
| `developStoryWorkflow` | ~~`develop-story-workflow`~~ |
| `developTaskWorkflow` | ~~`develop-task-workflow`~~ |

Using the hyphenated id returns **500** (workflow not found). Confirm the live ids any time with:

```bash
curl -s http://localhost:4111/api/workflows | python3 -c "import sys,json;print(*json.load(sys.stdin),sep='\n')"
# → developStoryWorkflow
#   developTaskWorkflow
```

---

## Request body

Only `inputData` is required. It mirrors `developStoryInputSchema`
(`src/mastra/pipeline/state/input-schema.ts`):

```json
{
  "inputData": {
    "repoUrl": "https://github.com/Gamaroff/syntact-dogfood.git",
    "storyRef": "1.1",
    "credentialsRef": "gamaroff",
    "baseBranch": "develop"
  }
}
```

| Field | Required | Notes |
|---|---|---|
| `repoUrl` | yes | Clone URL of the **target** repo (`.git`). |
| `storyRef` | yes | Full path, or bare number `1.1`. **Not** the dotted `story.1.1.<name>` — see dogfood doc Step 5b. (`developTaskWorkflow` uses `taskRef` instead.) |
| `credentialsRef` | yes | Opaque namespace → env vars (see below). Never the secret itself. |
| `baseBranch` | no | Defaults to `develop`. |
| `jiraBaseUrl`, `trackerOverride`, `repoHost`, `approvalGates` | no | Optional overrides; see the input schema. |

> **No `initialState` needed.** The repo/credential state fields (`repoUrl`, `repoHost`, `repoOwner`,
> `repoName`, `credentialsRef`) are optional in the state schema and are written by the Phase-1 steps
> from `inputData`. (Earlier they were required, forcing a duplicated `initialState` block — that was
> fixed by making them `.optional()` in `pipeline/state/pipeline-state.ts`.)

---

## Endpoints

Base: `http://localhost:4111/api/workflows/{workflowId}` where `{workflowId}` is `developStoryWorkflow`.

| Method & path | Purpose | Blocking? |
|---|---|---|
| `GET  /api/workflows` | List registered workflow ids | — |
| `POST /api/workflows/{id}/start-async` | Create + run in one call; returns final state | Yes (holds the connection for the whole run) |
| `POST /api/workflows/{id}/stream` | Same, but emits SSE events per step | Streams |
| `POST /api/workflows/{id}/create-run` | Create a run, returns `{ "runId": "..." }` | No |
| `POST /api/workflows/{id}/start?runId={runId}` | Start a previously-created run | No (returns immediately) |
| `GET  /api/workflows/{id}/runs` | List runs | — |
| `GET  /api/workflows/{id}/runs/{runId}/execution-result` | Poll a run's result/status | — |

The pipeline is long-running (clone → review → develop → PR → QA). Prefer **`stream`** to watch
progress, or **`create-run` + `start` + poll `execution-result`** for fire-and-forget.

---

## Unattended job-intake: `POST /api/runs` + `GET /api/runs/:id` (task.122)

The built-in endpoints above are Mastra's generic per-workflow surface. task.122 adds a **consolidated,
outcome-aware job-intake** for **unattended** operation (a webhook / cron / queue in staging): submit a run
in **one** call, get a run id back **immediately** (no held connection), and poll a single status endpoint
that maps the run to the pipeline's OWN terminal verdict (`classifyRunOutcome`) — including a `bail()`ed
non-acceptance and the `infra-error` / `budget-exceeded` inconclusive terminals.

| Method & path | Purpose | Blocking? |
|---|---|---|
| `POST /api/runs` | Validate `{ kind, input }`, start the run in the **background**, return `{ runId }` (202) | No — returns immediately |
| `GET  /api/runs/:id` | Poll `{ status, phase, accepted, terminalReason, inconclusive, outcomeLabel, tokenUsage }` | — |

> **Path is `/api/runs`** (the `/api` prefix, like every other route here) — `registerApiRoute('/runs', …)`
> mounts relative to the Mastra server. **Auth:** unlike `GET /metrics`, these routes **inherit** the
> task.119 auth provider — when `SYNTACT_API_AUTH_MODE=static-token`, send `Authorization: Bearer <token>`
> or they return 401 (a run spends tokens + uses the server's `CRED_*` creds, so intake fails-closed).

```bash
# Submit a task run unattended — returns { "runId": "...", "kind": "task", "status": "accepted" } (202):
curl -s -X POST http://localhost:4111/api/runs \
  -H "Content-Type: application/json" \
  -d '{
    "kind": "task",
    "input": {
      "repoUrl": "https://github.com/Gamaroff/syntact-dogfood.git",
      "taskRef": "1",
      "credentialsRef": "gamaroff",
      "baseBranch": "develop"
    }
  }'

# Poll the run (swap in the runId). phase is "running" until terminal, then "terminal" with the verdict:
curl -s http://localhost:4111/api/runs/<runId>
# → { "runId":"…","status":"success","phase":"terminal","accepted":true,
#     "terminalReason":"completed","inconclusive":false,"outcomeLabel":"✔ …","tokenUsage":{…} }
```

`kind` is `"story"` (validates `input` against `developStoryInputSchema`, needs `storyRef`) or `"task"`
(`developTaskInputSchema`, needs `taskRef`). A bad envelope / input → 400 with the zod issues; an unknown
run id → 404.

### Optional broker-gated queue consumer (Phase 3 — deployer-wired)

For a pull-based intake (a message broker instead of an inbound webhook), set `SYNTACT_JOB_QUEUE_URL` and
wire a broker binding into `startQueueConsumer` (`src/mastra/pipeline/job-intake/queue-consumer.ts`). It is
**inert when the env is unset** (the default), reuses the same `POST /api/runs` submission path, and takes
the concrete broker subscription via **dependency injection** (`{ submit, subscribe }`) so no AMQP client is
a hard dependency of this repo. Job intake is a **separate concern** from task.118's model transport even if
they later share a broker. The consumer is not auto-started at boot — standing it up is a deployer step.

---

## curl quickstart

```bash
# One-shot, blocks until the run finishes, prints final state:
curl -s -X POST http://localhost:4111/api/workflows/developStoryWorkflow/start-async \
  -H "Content-Type: application/json" \
  -d '{
    "inputData": {
      "repoUrl": "https://github.com/Gamaroff/syntact-dogfood.git",
      "storyRef": "1.1",
      "credentialsRef": "gamaroff",
      "baseBranch": "develop"
    }
  }'

# Stream step-by-step progress (-N disables curl buffering):
curl -N -X POST http://localhost:4111/api/workflows/developStoryWorkflow/stream \
  -H "Content-Type: application/json" \
  -d '{"inputData":{"repoUrl":"https://github.com/Gamaroff/syntact-dogfood.git","storyRef":"1.1","credentialsRef":"gamaroff","baseBranch":"develop"}}'
```

For a standalone task, swap the id to `developTaskWorkflow` and `storyRef` to `taskRef`.

---

## Postman setup

1. **Create an environment** with a variable:
   - `baseUrl` = `http://localhost:4111/api`

2. **Fire-and-forget flow (recommended for the long pipeline):**

   **Request A — Create run**
   - `POST {{baseUrl}}/workflows/developStoryWorkflow/create-run`
   - Body → raw → JSON: `{}`
   - In the **Tests** tab, capture the runId for the next request:
     ```javascript
     pm.environment.set("runId", pm.response.json().runId);
     ```

   **Request B — Start run**
   - `POST {{baseUrl}}/workflows/developStoryWorkflow/start?runId={{runId}}`
   - Body → raw → JSON:
     ```json
     {
       "inputData": {
         "repoUrl": "https://github.com/Gamaroff/syntact-dogfood.git",
         "storyRef": "1.1",
         "credentialsRef": "gamaroff",
         "baseBranch": "develop"
       }
     }
     ```
   - Returns immediately (`{ "message": "Workflow started" }`).

   **Request C — Poll result**
   - `GET {{baseUrl}}/workflows/developStoryWorkflow/runs/{{runId}}/execution-result`
   - Re-send until `status` is terminal (`success`, `failed`, `bailed`, `suspended`).

3. **Or, single-request flow:** one `POST {{baseUrl}}/workflows/developStoryWorkflow/start-async`
   with the `inputData` body. Simpler, but the request hangs for the full run — raise Postman's
   request timeout (**Settings → General → Request timeout**, set high or `0`).

> Save these as a Postman **Collection** so the team can import them. Keep secrets in a Postman
> environment, not in the saved request bodies.

---

## Credential resolution

`credentialsRef` is an arbitrary namespace string. The server maps it to env vars by
upper-snake-casing it (`src/mastra/pipeline/tracker/auth/secret-backend.ts`):

```
credentialsRef "gamaroff"  →  CRED_GAMAROFF_GIT_TOKEN
                              CRED_GAMAROFF_GIT_USERNAME
                              CRED_GAMAROFF_TRACKER_TOKEN   (only if using a tracker)
```

Rule: `CRED_<UPPER_SNAKE(ref)>_<KEY>` — every non-alphanumeric char in the ref becomes `_`. Set these
in the **server's** env (the shell running `npm run dev`, or `.env`). The git token needs `repo` +
`workflow` scope (or a fine-grained PAT with Contents, Pull requests, Workflows = read/write).

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `500` on `/start-async` | Hyphenated id (`develop-story-workflow`) | Use the camelCase registration key `developStoryWorkflow` |
| `[inputData] Required` | Body not wrapped | Wrap fields in `{ "inputData": { ... } }` |
| `Invalid initial data: … received undefined` | Stale build before the optional-fields fix | Rebuild (`npm run build`) so the optional `pipeline-state.ts` schema is in effect — no `initialState` is needed |
| Run HALTs immediately, "Missing credentialsRef / no git credential" | Cred env vars not in the **server's** env | Export `CRED_<REF>_GIT_TOKEN` (and `_GIT_USERNAME`) where `npm run dev` runs, then restart it |
| Resolver HALT: "unresolved ref" / "no story file in directory" | Dotted `story.1.1.<name>` ref, or layout breaks a rule | Use full path or bare `1.1`; recheck the five layout rules in the dogfood doc |
| Request times out in Postman | `start-async` holds the connection for the whole run | Use the create-run + start + poll flow, or raise Postman's request timeout |
| Late PR comments missing (`qa-cycle-2`, finalise DoD) but the branch completed | Ran against `mastra dev`; a QA-cycle format-commit tripped the watcher → mid-run SIGINT restart killed the tracker exporter | Run against `mastra start` (built bundle, no watcher) — see the observability gotcha above (task.57) |
| `Error converting tool call input to JSON` in the run log (DeepSeek/OpenModel tiers) | Provider emitted malformed tool-call argument JSON (invalid escape / fence) | Ensure `PIPELINE_TOOLCALL_REPAIR` is not set to `0` (the repair seam is on by default, task.57) |

---

## References

- Workflow registration (the REST ids): `src/mastra/index.ts`
- Async job-intake routes (task.122): `src/mastra/server/runs-route.ts` (POST `/runs` + GET `/runs/:id`);
  helpers `src/mastra/pipeline/job-intake/{submit-run,run-status,queue-consumer}.ts`
- Input schema (the `inputData` contract): `src/mastra/pipeline/state/input-schema.ts`
- State schema (optional repo/cred fields): `src/mastra/pipeline/state/pipeline-state.ts`
- Credential → env-var mapping: `src/mastra/pipeline/tracker/auth/secret-backend.ts`
- Standing up a target repo: [`../development/dogfood-test-repo.md`](../development/dogfood-test-repo.md)
- The canonical target repo (what it is + "built by the pipeline, never hand-edited" invariant): [`../development/syntact-dogfood-repo.md`](../development/syntact-dogfood-repo.md)
- Booting the server: [`run-mastra-server.md`](./run-mastra-server.md)
