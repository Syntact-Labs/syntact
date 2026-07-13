# Tech Stack

> Always-loaded development context. The committed `package-lock.json` is the authoritative source of
> version truth; `package.json` / `tsconfig.json` declare the ranges. Verify against the committed lockfile
> (`git show HEAD:package-lock.json`) before relying on a specific minor.

## Runtime

- **Node.js** `>=22.13.0` (enforced via `package.json#engines`).
- **Module system:** native ESM — `package.json#type` is `module`. No CommonJS; use `import`/`export`.

## Languages

- **TypeScript** `^6.0.3`, `strict: true`.
- `target` / `module`: **ES2022**.
- `moduleResolution`: **bundler** — relative imports are written **without file extensions**
  (e.g. `import { weatherTool } from '../tools/weather-tool'`).
- `esModuleInterop`, `forceConsistentCasingInFileNames`, `skipLibCheck` enabled; `noEmit: true`
  (the Mastra bundler emits; `tsc` is type-check only).
- **zod** `^4.4.3` for all runtime schemas (tool/step input & output, agent structured output).

## Frameworks & libraries

Lockfile-resolved versions (as committed). The declared ranges in `package.json` are caret-pinned; treat
the resolved version as the API contract for available operators, and re-verify when the lockfile moves.

| Package | Resolved | Role |
| --- | --- | --- |
| `@mastra/core` | `1.45.0` | Agents, workflows, tools, storage, mastra instance; `createScorer` (`@mastra/core/evals`); workspace filesystem tools (`@mastra/core/workspace`) |
| `@mastra/libsql` | `1.14.0` | Default storage (`LibSQLStore`, `file:./mastra.db`) — also backs agent `Memory` |
| `@mastra/duckdb` | `1.5.0` | Observability-domain store (`DuckDBStore`) |
| `@mastra/observability` | `1.15.0` | `Observability`, exporters, `SensitiveDataFilter` |
| `@mastra/loggers` | `1.2.0` | `PinoLogger` |
| `@mastra/memory` | `1.21.0` | Per-agent `Memory` (wired on `weatherAgent`) |
| `@mastra/evals` | `1.4.0` | Prebuilt eval scorers — `answerRelevancyScorer` uses `createAnswerRelevancyScorer` from `@mastra/evals/scorers/prebuilt` |
| `@mastra/editor` | `0.13.0` | `MastraEditor` (registered on the Mastra instance) |
| `jira.js` | `4.1.3` | Jira REST API client (Jira tracker adapter) |
| `octokit` | `5.0.5` | GitHub REST + GraphQL client (GitHub tracker adapter) |
| `mastra` (CLI, dev dep) | `1.15.0` | `mastra dev` / `build` / `start` (pulls in `@mastra/deployer`, `@mastra/server`) |
| `@biomejs/biome` (dev dep) | `2.5.0` | Linter + formatter (`npm run lint`, `npm run format`) — replaces ESLint/Prettier |
| `tsx` (dev dep) | `4.22.4` | TypeScript executor for scripts and harnesses (`npm run eval`, `npm run harness`, `npm run pipeline`) |
| `@types/node` (dev dep) | `25.9.1` | Node typings |

> **`@mastra/*` packages are installed at `@latest` and declared with caret ranges; the committed
> `package-lock.json` is the authoritative version truth** — not memory or older skill text. Do not rely
> on the `@mastra/core` API shape from memory; verify against the lockfile-resolved version (currently
> `1.45.0`). The Bitbucket tracker adapter uses `fetch` against the Bitbucket REST API directly (no
> dedicated client library alongside `octokit`/`jira.js`).

### Memory, evals & editor (Epic 4 — installed)

Delivered by `epic.4.memory-evals-editor` and wired into `src/mastra/`:

- **Memory** — `@mastra/memory`'s `Memory` is attached per-agent (`memory: new Memory()` on
  `weatherAgent`). With no explicit storage it inherits the instance's LibSQL default, so conversation
  threads persist into `mastra.db` (no separate memory DB file).
- **Evals** — three scorers are registered: the production LLM-judge `answerRelevancyScorer`
  (`createAnswerRelevancyScorer` from `@mastra/evals/scorers/prebuilt`) and the two heuristic pipeline
  scorers `gateConsistencyScorer` and `reviewCompletenessScorer` (built with `createScorer` from
  `@mastra/core/evals`; each keeps a pure heuristic core in a sibling `*.ts`, attached observer-only at
  ratio 0.2 to the review/qa-story agents — task.9). The reference `weatherScorer` is registered only
  behind `ENABLE_REFERENCE_AGENTS`. An offline eval harness (`src/mastra/evals/`, `npm run eval` /
  `npm run eval-report`) replays gate + review artifacts.
- **Editor** — `MastraEditor` from `@mastra/editor` is registered on the instance
  (`editor: new MastraEditor()`).

## Storage & observability

- Composite store: `MastraCompositeStore` with a **LibSQL** default (`file:./mastra.db`, also the backing
  store for agent `Memory`) and a **DuckDB** `observability` domain.
- Observability exporters: `MastraStorageExporter` (+ `MastraPlatformExporter` when
  `MASTRA_PLATFORM_ACCESS_TOKEN` is set); `SensitiveDataFilter` redacts secrets from spans.

## Models & providers

Pipeline agents don't hard-code a single model. They resolve a **per-role tier** from
`src/mastra/agents/model-config.ts` (task.8), each a fallback chain tried in order (committed defaults
are DeepSeek-primary since task.75's parent PR #343):

- **`code`** (develop / qa-fix — code-writing) → `deepseek/deepseek-v4-pro` → `google/gemini-2.5-flash`.
- **`review`** (review / qa judgment) → `deepseek/deepseek-v4-flash` → `google/gemini-2.5-pro`.
- **`analysis`** (surface-map, triage, traceability, tracker-poll, …) → same DeepSeek-flash→Gemini-pro chain.

DeepSeek needs `DEEPSEEK_API_KEY`; without it the `deepseek/*` primary passes through unmapped
(keyless-safe — module load never throws) and real calls fail over to the `google/*` fallback (set
`GOOGLE_API_KEY`). Each tier is overridable via `MODEL_TIER_{CODE,REVIEW,ANALYSIS}` in `.env` — an
override replaces the **primary only**; the committed fallback is always retained, so a tier can never
lose its failover path. Model ids are provider-prefixed strings: `google/*`, `anthropic/*`, `openai/*`
resolve natively via Mastra's model router; four gateway / endpoint seams sit in front of it:

- **`openmodel/*`** — the OpenModel multi-model gateway (Anthropic-Messages protocol) fronts
  DeepSeek/GLM/Qwen/Kimi/etc. without a per-provider key. `openmodel-env.ts` (imported first in
  `index.ts`) repoints `ANTHROPIC_BASE_URL` **globally** — while active, ALL `anthropic/*` ids route
  through the gateway. Inspect with `npm run models:show` / `npm run models:list`. [See project memory:
  `openmodel-gateway-routing`.]
- **`deepseek/*`** and **`openrouter/*`** — direct provider seams (OpenAI-compatible inline configs) with
  their own base URLs/keys; no global env mutation, so they coexist with native `anthropic/*`.
- **`openai-compatible/*`** — a generic seam for a self-hosted or cloud **OpenAI-compatible** `/v1`
  `chat/completions` endpoint (vLLM, Ollama, TGI, LM Studio, or any OpenAI-API-shaped server). Same inline
  custom-provider config as `deepseek/`/`openrouter/`, driven by `OPENAI_COMPATIBLE_BASE_URL` (required)
  and an optional `OPENAI_COMPATIBLE_API_KEY` — **keyless by default** (self-hosted endpoints often need no
  auth). The endpoint URL, auth scheme, and tier→model mapping are deploy-time config; enumerate a
  catalogue with `npm run models:list-openai-compatible`. [See `docs/deployment/model-provider-contract.md`;
  task.101.]

LLM-judge scorers use a separate single-model seam: `SCORER_MODEL` (default `google/gemini-2.5-flash` —
scorer factories take one model with no fallback chain, so the cheap keyless-safe Google judge stays the
default). Structured output has **no separate model** — it runs on the calling agent's tier model via
`jsonStructuredOutput` (`jsonPromptInjection`); a dedicated `STRUCTURED_OUTPUT_MODEL` seam was removed in
task.75 (setting `structuredOutput.model` flips Mastra into a second-LLM-call "processor" mode with no
failover — evaluated and rejected).

> Reasoning models (e.g. DeepSeek) wrap structured JSON in prose / Markdown fences that Mastra's parser
> can't strip — always route pipeline structured-output calls through `jsonStructuredOutput` +
> `generateStructured` (see [Coding standards → Schemas](coding-standards.md#schemas-zod)).

## Tooling & ops

- **Package manager:** npm (`package-lock.json` committed).
- **Studio / build:** `dev` → `mastra dev` (Studio at `localhost:4111`), `build` → `mastra build`
  (with a `postbuild` that copies the baseline skill into the bundle), `start` → `mastra start`.
- **Test runner:** `npm test` runs `node --experimental-strip-types --test` over `src/**/*.spec.ts` +
  `scripts/**/*.spec.ts` (~98 co-located spec files). `npm run harness` runs the credential/network-
  dependent `*.harness.ts` integration tests (~19; via `node --import tsx`, nightly in CI, not per-PR).
  Some modules that can't load under `--experimental-strip-types` (`@mastra/core`, octokit, jira.js) are
  covered by type-strip-safe helper extraction instead. [See project memory:
  `test-runner-strip-types-constraints`, `harness-runner-needs-tsx`.]
- **Quality gates (CI, per-PR):** `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`biome lint .`),
  `npm run format:check` (`biome format .`), `npm test`, and `sync-registry --check` (task-registry
  drift gate). [See project memory: `biome-config-gotchas`, `task-registry-drift-pr-scope`.]
- **Pipeline / smoke scripts:** `npm run pipeline` (drive a develop-* run locally), `npm run smoke:agents`
  (agent-contract smoke), `npm run lite-mode`, `npm run models:{show,list}`.
- **Config / secrets:** `.env` (see `.env.example`); never hard-code secrets — rely on
  `SensitiveDataFilter` to keep them out of traces.
</content>
