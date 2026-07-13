# Runbook: Running the Mastra Server

**Purpose:** Build and boot the Mastra runtime locally, open Studio, and invoke an agent.
**Audience:** Developers and operators running the runtime on a workstation.
**Last verified:** 2026-06-01 (Story 1.6 smoke test — [PR #13](https://github.com/Gamaroff/syntact/pull/13))

---

## Prerequisites

- **Node ≥ 22.13.0** (`engines.node` in `package.json`). Check with `node --version`.
- A local `.env` (un-committed) with a provider API key matching the agent's model string.
- Dependencies installed: `npm install`.

> **Provider key required.** The runtime boots without a key, but **invoking an agent** needs a key for that agent's provider. The default `weatherAgent` model lives in `src/mastra/agents/weather-agent.ts`.

---

## Environment Setup

1. Copy the template and fill in a real key:

   ```bash
   cp .env.example .env
   ```

2. Set the key that matches the agent's `model` string. The model uses Mastra's
   `provider/model-name` router format, so the **provider prefix decides which env var is read**:

   | Agent model string | Required env var | Get a key |
   |---|---|---|
   | `google/gemini-2.5-flash` | `GOOGLE_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
   | `openai/gpt-4o-mini` | `OPENAI_API_KEY` | [platform.openai.com](https://platform.openai.com/api-keys) |
   | `anthropic/claude-haiku-4.5` | `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com) |

   > ⚠️ **Gotcha — Google key name.** Mastra's model router reads **`GOOGLE_API_KEY`**, *not*
   > `GOOGLE_GENERATIVE_AI_API_KEY` (the AI-SDK convention). If you only set the latter you'll get
   > `Could not find API key process.env.GOOGLE_API_KEY`. Set `GOOGLE_API_KEY`.

3. `.env` is git-ignored — never commit it. Only `.env.example` (placeholders) is tracked.

---

## Build and Boot

```bash
npm install            # Node ≥ 22.13.0
npx tsc --noEmit       # type check — expect zero errors
npm run build          # mastra build — outputs to .mastra/output/
npm run dev            # mastra dev — Studio on http://localhost:4111
```

| Step | Expected result |
|---|---|
| `tsc --noEmit` | exit 0, no errors |
| `npm run build` | "Build successful…" — artifacts in `.mastra/output/` |
| `npm run dev` | Studio at `http://localhost:4111`, API at `http://localhost:4111/api` |

**Other scripts:** `npm start` (`mastra start`) runs the built output without the dev/Studio layer.

> **NVM shadowing note.** In some shells an `nvm` function shadows `node`, printing NVM help text as
> preamble. Execution is unaffected (exit codes are authoritative). If it interferes with scripting,
> invoke binaries directly: `node_modules/.bin/mastra dev`, `node_modules/.bin/tsc --noEmit`.

---

## Verify an Agent

**In Studio (browser):**
1. Open `http://localhost:4111` → **Agents** → select **Weather Agent**.
2. Send: `What's the weather in London?` → expect a returned response.

**Headless (curl):**

```bash
# List registered agents
curl -s http://localhost:4111/api/agents

# Invoke the weather agent
curl -s -X POST http://localhost:4111/api/agents/weather-agent/generate \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"What is the weather in London?"}]}'
```

Expected response shape:

```json
{ "text": "The weather in London is Clear with a temperature of 21 degrees Celsius.", ... }
```

> The `weatherTool` returns **synthetic data** (`temperatureC: 21, conditions: Clear`) — no live
> weather API. The only outbound network call is to the LLM provider.

---

## Port Override

Port `4111` is the default. If it is occupied:

```bash
MASTRA_DEV_PORT=4222 npm run dev    # or set MASTRA_DEV_PORT in .env
```

To free the default port instead:

```bash
kill $(lsof -ti:4111)
```

---

## Generated Artifacts (git-ignored)

Booting writes only to these locations — both ignored, safe to delete:

| Path | Contents |
|---|---|
| `.mastra/` | Build output and runtime cache |
| `src/mastra/public/*.db`, `*.duckdb`, `*-memory.db` | Studio database files |

A clean boot must **not** touch `docs/`, `.claude/`, or `.agents/`. Confirm with `git status --short`.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Could not find API key process.env.GOOGLE_API_KEY` | Set `GOOGLE_GENERATIVE_AI_API_KEY` instead | Add `GOOGLE_API_KEY` to `.env` (see Gotcha above) |
| `Incorrect API key provided` (OpenAI) | Placeholder or wrong key | Put a real key for the agent's provider in `.env` |
| `Your credit balance is too low` (Anthropic) | Account out of credits | Top up at console.anthropic.com, or switch the agent's model to a provider you have credit for |
| `EADDRINUSE` / port 4111 busy | Another process on the port | Use `MASTRA_DEV_PORT`, or `kill $(lsof -ti:4111)` |
| NVM help text in output | `nvm` shadows `node` | Use `node_modules/.bin/...` direct paths |
| Agent missing from `/api/agents` | Not registered in composition root | Add it to `agents: {}` in `src/mastra/index.ts` |

**Switching an agent's model:** edit the `model` string in `src/mastra/agents/<agent>.ts`, set the
matching provider key in `.env`, then **rebuild** (`npm run build`) before `npm run dev`. The format
is provider-agnostic — only the string and key change, no code refactor.

---

## Rollback

The server writes nothing permanent to source. To reset:

```bash
# Stop the dev server (Ctrl+C, or):
kill $(lsof -ti:4111)
# Remove regenerable artifacts:
rm -rf .mastra src/mastra/public
```

Re-running `npm run dev` recreates them.

---

## References

- Runtime composition root: `src/mastra/index.ts`
- Example agent: `src/mastra/agents/weather-agent.ts`
- Env template: `.env.example`
- Smoke-test story: `docs/prd/platform/prd.mastra-project-setup/epics/epic.1.mastra-runtime-foundation/stories/story.1.6.studio-smoke-test/`
