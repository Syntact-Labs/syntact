# syntact

[![CI](https://github.com/Syntact-Labs/syntact/actions/workflows/ci.yml/badge.svg)](https://github.com/Syntact-Labs/syntact/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node ≥22.13](https://img.shields.io/badge/node-%E2%89%A522.13-brightgreen.svg)](package.json)

**syntact is an AI development framework that runs a software-development lifecycle as an
agentic pipeline.** Built on the [Mastra](https://mastra.ai) runtime, it wires together
analysis, source-writing, and review agents — grouped into independently overridable model
tiers — to take a story or task from specification through implementation, QA, and finalise.
It's designed to be **cloned and used as a base for your own agentic development system**; if
that's you, start with [HANDOFF.md](HANDOFF.md).

A [Mastra](https://mastra.ai) runtime project. The composition root is `src/mastra/`
— `index.ts` is the single registration point (`new Mastra({ agents, scorers, storage,
logger, observability, editor })`); the example **Weather Agent**
(`src/mastra/agents/weather-agent.ts`) is the Studio-verifiable smoke test.

> **New here?** Start with [docs/development/getting-started.md](docs/development/getting-started.md) —
> one command (`npm run setup`) plus a guided path to a working runtime, memory, and skills.
>
> **Forking this as a base?** Read [HANDOFF.md](HANDOFF.md) first — it lists the
> owner-specific references you must repoint at your own org and the credentials required.

## Using syntact as a build input — pin a tag, not `main`

This repository is a **published mirror**, not the development repo. Each release is a fresh
squashed snapshot **force-pushed** to `main`, which orphans the previous snapshot commit — it
becomes unreachable from any ref and is eventually garbage-collected.

**Practical consequence:** a commit SHA from `main` is not a durable reference. Pin one and your
build breaks silently at the next publish, resolving to a ref that no longer exists. Cloning `main`
without a ref gives you a moving target for the same reason.

Every snapshot is tagged `snapshot-YYYY-MM-DD`. **Tags are immutable and are never moved**, so they
are the supported way to depend on syntact:

```bash
git clone --branch snapshot-2026-07-18 --depth 1 https://github.com/Syntact-Labs/syntact.git
```

In CI, pin the tag explicitly and fail loudly if it ever moves or disappears, rather than silently
building the wrong source:

```bash
export SYNTACT_REF=snapshot-2026-07-18
git clone --branch "$SYNTACT_REF" --depth 1 https://github.com/Syntact-Labs/syntact.git
cd syntact && git describe --tags --exact-match   # fails the build if the tag is gone
```

Bump the pin deliberately when you want new work — don't auto-track the latest tag, or the pin stops
being a pin. See
[`docs/architecture/decisions/adr.0005.public-distribution-model.md`](docs/architecture/decisions/adr.0005.public-distribution-model.md)
for the distribution model and why it works this way.

## Architecture at a glance

syntact clones a target repo and drives a work item (a *story* or *task*) through a bounded,
deterministic loop where **LLM agents do semantic work** and **code gates do structural
enforcement**:

```
resolve → review → develop → [ QA loop: static/test/lint gates → LLM judge ] → PR → finalise
                       ▲___________________ reject / blocking gate __________________|
```

The loop is always bounded (`MAX_ITER=5`), no agent grades its own work, and every step-to-step
handoff is a typed object. See **[ARCHITECTURE.md](ARCHITECTURE.md)** for the full picture and
[`docs/architecture/concepts/agent-loops.md`](docs/architecture/concepts/agent-loops.md) for the
design rationale.

## Core concepts

| Term | What it is here |
| --- | --- |
| **Agent** | An LLM step with a typed output schema (`src/mastra/agents/`). Reasoning only — never given deterministic side-effect tools. |
| **Tool** | A `createTool(...)` function an agent or step calls (`src/mastra/tools/`, or deterministic git/test tools under `pipeline/tools/`). |
| **Gate** | A deterministic code check (static / test / lint / format / approval) that fences the agents (`pipeline/gates/`). |
| **Scorer** | An observer that grades agent output for evals — never mutates pipeline state (`src/mastra/scorers/`). |
| **Descriptor** | A `WorkItemDescriptor` that supplies per-work-item specifics to the reusable pipeline factory (`pipelines/<type>/`). |
| **Model tier** | One of `code` / `review` / `analysis`, each independently overridable via `MODEL_TIER_*` (`agents/model-config.ts`). |

**Project structure:** [`docs/architecture/concepts/source-tree.md`](docs/architecture/concepts/source-tree.md)
is the authoritative directory map (the crucial `pipeline/` framework vs `pipelines/` instances split).

## Prerequisites

- **Node ≥ 22.13.0** — check with `node --version` (see `engines.node` in `package.json`).
- A local `.env` (git-ignored) with the provider key matching the agent's `model` string.
  Copy the template: `cp .env.example .env`.

  > ⚠️ **Google key gotcha.** The default `weatherAgent` resolves to `google/gemini-2.5-flash`
  > (via the `analysis` model tier in `model-config.ts`),
  > so Mastra's model router reads **`GOOGLE_API_KEY`** — *not* `GOOGLE_GENERATIVE_AI_API_KEY`
  > (the AI-SDK convention). Setting only the latter yields
  > `Could not find API key process.env.GOOGLE_API_KEY`.

### Per-role model tiers (optional overrides)

The pipeline agents are grouped into three model tiers in
[`src/mastra/agents/model-config.ts`](src/mastra/agents/model-config.ts), each independently
overridable at deploy time without a code change:

| Env var | Tier | Default primary | Committed fallback | Agents |
| --- | --- | --- | --- | --- |
| `MODEL_TIER_CODE` | `code` | `deepseek/deepseek-v4-pro` | `google/gemini-2.5-flash` | source-writing: `developAgent`, `qaFixAgent`, `developTaskAgent`, `qaFixTaskAgent` |
| `MODEL_TIER_REVIEW` | `review` | `deepseek/deepseek-v4-pro` | `google/gemini-2.5-pro` | review / QA-gate / finalise agents (task.80: acceptance-gating judge on the strong primary) |
| `MODEL_TIER_ANALYSIS` | `analysis` | `deepseek/deepseek-v4-flash` | `google/gemini-2.5-pro` | classifier / summariser / poll / detector nodes (+ `weatherAgent`) |

The committed default primary is **DeepSeek** (`deepseek/deepseek-v4-*`), with a `google/*` fallback per
tier. DeepSeek needs `DEEPSEEK_API_KEY`; when it is absent the `deepseek/*` primary is passed through
unmapped (keyless-safe — module load never throws) and a real call fails over to the Google fallback, so
set both `DEEPSEEK_API_KEY` and `GOOGLE_API_KEY`. An override replaces **only the tier's primary model id**
(a `provider/model-name` string); the committed fallback is always retained, so an override can never
leave a tier without a failover path. Leave a var unset to use the committed default. To revert a tier to
Google, e.g. set `MODEL_TIER_CODE=google/gemini-2.5-pro`.

## Verify the runtime (repeatable procedure)

Run these six steps from a clean checkout to reproduce a working runtime:

> **Reference-agent flag.** The Weather Agent is a reference template, **off by default**. Steps 1–4
> work without it, but the smoke test (steps 5–6) needs it: boot with `ENABLE_REFERENCE_AGENTS=1 npm run
> dev` so `GET /api/agents` lists `weather-agent`. With the flag unset, only the pipeline agents are
> registered.

| Step | Command | Expected result |
| --- | --- | --- |
| 1. Install | `npm install` | Clean install, no errors (`package-lock.json` is the source of truth). |
| 2. Type-check | `npm run typecheck` | Exit 0, no errors (`tsc --noEmit`). |
| 3. Lint | `npm run lint` | Exit 0, **0 errors** (`biome lint .`; warnings are a tracked backlog). |
| 3a. Registry drift | `npm run sync-registry -- --check` | Exit 0 — epic/task registry Status columns (and the remediation plan's keyed rows) match work-item frontmatter. Run `npm run sync-registry` (no flag) to regenerate the registries if it fails. |
| 4. Test + coverage | `npm run test:coverage` | All specs pass **and** line coverage meets the 95% floor — the same runner as `npm test` plus `--experimental-test-coverage` (133 spec files). Writes `coverage/lcov.info` (gitignored). Plain `npm test` still works for a faster run without the coverage gate. |
| 5. Build | `npm run build` | `mastra build` — "Build successful…", artifacts in `.mastra/output/`. |
| 6. Boot | `ENABLE_REFERENCE_AGENTS=1 npm run dev` | `mastra dev` — Studio on `http://localhost:4111`, API on `…/api`; weather agent registered. |
| 7. Invoke | Studio → **Agents → Weather Agent** → "What's the weather in London?" | A returned response; trace visible. |

> **CI runs steps 2–4 automatically.** Every PR (and pushes to `develop`/`main`) is gated by
> `.github/workflows/ci.yml` on
> `npm run typecheck && npm run lint && npm run sync-registry -- --check && npm run test:coverage` (Node 22.x).
> Run that sequence locally before opening a PR — `.githooks/pre-push` runs the same four gates on every push.
> Use `npm run format` (Biome) to apply formatting; `npm run lint:fix`
> for safe lint auto-fixes. The 24 integration harnesses (`npm run harness`) run **nightly** via
> `.github/workflows/harness.yml`, not per-PR. See [`AGENTS.md`](AGENTS.md#ci-contract) for the full
> tooling/CI reference, and
> [`docs/architecture/concepts/tech-stack.md`](docs/architecture/concepts/tech-stack.md) for the coverage
> baseline, threshold, and — importantly — what the coverage denominator does and does not span.

Headless invocation (instead of step 5 in the browser):

```bash
# List registered agents (expect "weather-agent" — only when booted with ENABLE_REFERENCE_AGENTS=1)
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

> - The runtime **boots** without a provider key, but **invoking** the agent needs one
>   (steps 1–4 work key-free; step 5 is key-gated).
> - `weatherTool` returns **synthetic data** (`21°C, Clear`) — the only outbound network call is to
>   the LLM provider, so the response is deterministic.
> - **Port 4111 busy?** `MASTRA_DEV_PORT=4222 npm run dev`, or free it with `kill $(lsof -ti:4111)`.

## Scorers & evals

The pipeline scores its own reasoning agents (Task 9). Scorers are **observers** (ADR 0001): they
never mutate pipeline state, and a scorer error never fails or blocks an agent call.

**Live sampling** — `reviewAgent`, `qaStoryAgent`, and `finaliseAgent` declare construction-time
`scorers:` with a 20% ratio sample. The two heuristic scorers (`gate-consistency-scorer`,
`review-completeness-scorer`) cost no tokens; `answer-relevancy-scorer` is LLM-judged, so sampling
keeps cost and store volume bounded. Sampled scores land in the LibSQL `default` store.

**Offline eval** — replay the project's own historical artifacts through the live agents and report
how often the agent agrees with the recorded decision:

```bash
# Grade qaStoryAgent vs the recorded *.gate.*.yml decisions and reviewAgent vs *.review.*.md verdicts.
npm run eval -- --dataset all --limit 10
```

- Makes **real LLM calls** — needs `GOOGLE_API_KEY` set (see Prerequisites). Run manually / nightly,
  not per-PR. The full corpus is ~82 gate + ~127 review artifacts; use `--limit N` to bound cost.
- `--dataset gate|review|all` selects which agents to grade. WAIVED gates are excluded (a human
  override has no reproducible decision).

**Aggregate report** — print the pipeline's velocity/quality dashboard from the stores:

```bash
npm run eval-report          # human-readable table + JSON
npm run eval-report -- --json  # JSON only
```

Reports per-scorer count + average (from live sampling) and a best-effort workflow-run rollup
(total runs, halts, gate-decision distribution) from the DuckDB observability domain. Read-only;
empty stores print zeroes.

## Documentation

Start with the curated index: **[`docs/README.md`](docs/README.md)** — it steers you to the ~30
genuinely developer-facing docs and flags the internal project-history folders you can ignore.

- **Architecture map:** [`ARCHITECTURE.md`](ARCHITECTURE.md) · concepts under
  [`docs/architecture/`](docs/architecture/) (`source-tree.md`, `agent-loops.md`, ADRs).
- **Extending syntact:** [`docs/development/extending-the-pipeline.md`](docs/development/extending-the-pipeline.md)
  (add an agent / tool / scorer / gate / work-item type / model tier).
- **Run & operate:** [`docs/runbooks/run-mastra-server.md`](docs/runbooks/run-mastra-server.md)
  (setup, troubleshooting, port override, rollback) and [`docs/runbooks/`](docs/runbooks/).
- **Deploy:** [`docs/deployment/`](docs/deployment/) (cloud-agnostic contracts).
- **Contributor / agent orientation:** [`AGENTS.md`](AGENTS.md) · contributing:
  [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, the branching
model, and the CI gate; [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations;
and [SECURITY.md](SECURITY.md) to report a vulnerability privately.

## License

MIT — see [LICENSE](LICENSE).
