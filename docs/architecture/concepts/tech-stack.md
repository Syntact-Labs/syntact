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
  `scripts/**/*.spec.ts` (~133 co-located spec files). `npm run harness` runs the credential/network-
  dependent `*.harness.ts` integration tests (~24; via `node --import tsx`, nightly in CI, not per-PR).
  Some modules that can't load under `--experimental-strip-types` (`@mastra/core`, octokit, jira.js) are
  covered by type-strip-safe helper extraction instead. [See project memory:
  `test-runner-strip-types-constraints`, `harness-runner-needs-tsx`.]
- **Coverage (task.126):** `npm run test:coverage` runs the same suite with Node's native
  `--experimental-test-coverage` (the two experimental flags coexist — no c8/nyc needed), writes an lcov
  report to `coverage/lcov.info` (gitignored), and **enforces a 95% line-coverage floor**
  (`--test-coverage-lines=95`). Spec and harness files are excluded from the denominator
  (`--test-coverage-exclude`) so the suite cannot inflate its own score.

  > **Read the denominator before trusting the number.** Node reports coverage only over modules the run
  > actually *loads*. Because the spec suite is deliberately `@mastra/core`-free, every module that can't
  > load under `--experimental-strip-types` is structurally absent from the denominator. At the task.126
  > baseline that meant **135 of 245 production files (~55%)** were measured. So the headline figure is
  > *"coverage of the strip-types-loadable subset"*, **not** repo-wide coverage — it reads considerably
  > higher than true repo coverage, and the gap is the untested-by-construction 45%.

  > **A rising number is not automatically good — the denominator ratchets.** Because the denominator is
  > the *loaded-module* set, **deleting a spec removes its module from the denominator entirely**, so the
  > reported percentage can rise while real coverage falls. Measured on the task.126 branch: dropping
  > `runs-route.spec.ts` (whose module sits at 65.03% lines) moved reported coverage **72.53% → 82.30%** —
  > a ~10-point "improvement" produced purely by deleting a test. The 95% floor does **not** catch this.
  >
  > `--test-coverage-include` does **not** fix it: include/exclude filter the loaded set, they cannot
  > extend it. Verified — with `--test-coverage-include="src/**/*.ts"`, a module no spec imports is still
  > absent from both the summary table and the lcov output.
  >
  > **So: when reviewing a PR where coverage went up, check whether specs were deleted.** A durable guard
  > (asserting the lcov `SF:` record count against a checked-in baseline, or gating on absolute covered
  > lines) is deliberate follow-up work, not implemented here.

  Baseline at introduction (2026-07-18, 1,933 tests): **96.84% lines**, 91.69% branches, 93.58% functions.
  The threshold is set at 95% — ~1.8pp below baseline, enough headroom to absorb ordinary churn without
  going toothless. Only *lines* is gated: branches and functions are reported for information but left
  ungated to keep the gate from turning brittle. Raising the floor as coverage improves is expected;
  lowering it should be treated as a regression needing justification.

  **Cost of the gate (measured, deliberate).** Coverage instrumentation is **~1.74× slower** than the plain
  suite — measured back-to-back on `src/mastra/pipeline/**/*.spec.ts`: 171,543 ms → 298,661 ms (+127 s).
  Because `.githooks/pre-push` runs the coverage gate, **every developer push pays this**. That is an
  accepted trade-off, not an oversight: it buys local coverage feedback before a push and keeps pre-push a
  true mirror of `ci.yml`. The alternative — plain `npm test` locally, `test:coverage` in CI only — was
  considered and **rejected**, because it breaks the "pre-push runs the same gate sequence as ci.yml"
  invariant that both files document, and defers coverage failures to CI. Revisit if suite runtime grows
  enough that the hook drives people to `git push --no-verify`, which bypasses *all four* gates, not just
  coverage.

  **`test` and `test:coverage` must be edited together.** `package.json` is strict JSON and cannot carry a
  comment, so the coupling is recorded here: the two scripts duplicate the spec globs
  (`"src/**/*.spec.ts" "scripts/**/*.spec.ts"`) and `--experimental-strip-types` with no mechanical link.
  CI and pre-push run **only** `test:coverage`, so adding a source root to `test` alone would silently keep
  the new specs out of the gate *and* out of the coverage denominator.
- **Quality gates (CI, per-PR):** `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`biome lint .`),
  `npm run format:check` (`biome format .`), `npm run test:coverage` (the test gate — coverage is a
  superset of `npm test`, so it *replaces* rather than supplements it; `.github/workflows/ci.yml` and
  `.githooks/pre-push` must stay in lockstep), and `sync-registry --check` (task-registry drift gate).
  [See project memory: `biome-config-gotchas`, `task-registry-drift-pr-scope`.]
- **Pipeline / smoke scripts:** `npm run pipeline` (drive a develop-* run locally), `npm run smoke:agents`
  (agent-contract smoke), `npm run lite-mode`, `npm run models:{show,list}`.
- **Config / secrets:** `.env` (see `.env.example`); never hard-code secrets — rely on
  `SensitiveDataFilter` to keep them out of traces.
</content>
