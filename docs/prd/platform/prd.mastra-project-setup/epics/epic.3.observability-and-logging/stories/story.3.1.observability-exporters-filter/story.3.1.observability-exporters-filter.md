---
epic_number: 3
story_number: 1
title: "Observability exporters + SensitiveDataFilter"
status: "accepted"
priority: "High"
estimated_effort_hours: 4
created: 2026-06-02
updated: 2026-06-03
prd_source: "prd.mastra-project-setup.md"
story_type: "feature"
risk_level: "medium"
dependencies: [1, 2]
---

# Story 3.1: Observability exporters + SensitiveDataFilter

## Status

Accepted

**Review**: ✅ Optional recommendations from `story.3.1.review.1.observability-exporters-filter.md` implemented 2026-06-02
**Runtime verification**: ✅ AC2/AC3/IV1 confirmed at runtime 2026-06-03 (headless boot + agent invocation + span inspection + active filter test) — gate raised CONCERNS → PASS

## Story

**As a** framework maintainer,
**I want** the Mastra instance configured with observability exporters and a secret-redacting filter,
**so that** invoking the example agent emits auditable step/agent traces without leaking secrets.

## Acceptance Criteria

1. **AC1:** `@mastra/observability` installed at `@latest`; `Observability` configured with a
   `MastraStorageExporter` (and a `MastraPlatformExporter` gated on `MASTRA_PLATFORM_ACCESS_TOKEN`) and a
   `SensitiveDataFilter`, registered on the instance. (FR13)
2. **AC2:** invoking the example agent emits step/agent traces visible in Studio / the exporter. (NFR7)
3. **AC3:** no secret appears in any span (SensitiveDataFilter verified). (NFR6)
4. **AC4:** `MASTRA_PLATFORM_ACCESS_TOKEN` is documented (optional / commented) in `.env.example`, so
   every env var the runtime reads is captured and the platform exporter degrades gracefully when
   absent. (FR8/NFR6)

**Integration Verification:**

- **IV1:** the example agent and stores keep working unchanged; registration is additive. (NFR5/CR2)

## Tasks / Subtasks

> Detailed implementation guide: [story.3.1.plan.observability-exporters-filter.md](story.3.1.plan.observability-exporters-filter.md)

- [x] **Task 1: Install `@mastra/observability` at `@latest`** (AC: 1)
  - [x] Run `npm install @mastra/observability@latest` — adds the observability package that ships `Observability`, `MastraStorageExporter`, `MastraPlatformExporter`, and `SensitiveDataFilter` (these classes are **not** in `@mastra/core`; the `@mastra/core/observability` subpath only exports context utilities) [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#L108] [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-processors-sensitive-data-filter.md#auto-applied-by-default]
  - [x] Confirm `package.json` records the new dependency and `package-lock.json` is updated and committed [Source: epic.3.observability-and-logging.md#compatibility-requirements] [Source: tech-stack.md#tooling--ops]
  - [x] **Note the installed version** in the Dev Agent Record — `tech-stack.md` lists `@mastra/observability ^1.13.0`; any divergence from the `@latest`-installed version is captured for the Epic 5 reconciliation (FR16), not fixed here [Source: tech-stack.md#frameworks--libraries] [Source: epic.3.observability-and-logging.md#risk-mitigation]
- [x] **Task 2: VERIFY THE INSTALLED API before wiring** (AC: 1) — _do this first; the epic's Primary Risk is API drift_
  - [x] After install, read the installed package's type surface (`node_modules/@mastra/observability/dist/*.d.ts`) and embedded docs to confirm the **exact** export names and constructor shapes for `Observability`, `MastraStorageExporter`, `MastraPlatformExporter`, and `SensitiveDataFilter` before relying on the shapes quoted in this story [Source: story.2.2.duckdb-observability-composite.md#previous-story-insights] [Source: coding-standards.md#patterns-to-avoid]
  - [x] Confirm the `Mastra({ observability })` option accepts an `Observability` instance (`ObservabilityEntrypoint`); the canonical wiring is `new Observability({ configs: { default: { serviceName, exporters: [...] } } })` [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#L108-L127]
  - [x] Confirm `Observability` **auto-applies** a `SensitiveDataFilter` to every configured instance by default (`sensitiveDataFilter` defaults to `true`); decide whether the default satisfies AC3 or an explicit/customized filter is warranted [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-processors-sensitive-data-filter.md#auto-applied-by-default] [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-configuration.md#observabilityregistryconfig]
- [x] **Task 3: Register `Observability` on the instance in `src/mastra/index.ts`** (AC: 1; IV1)
  - [x] Import `{ Observability, MastraStorageExporter, MastraPlatformExporter }` from `@mastra/observability` (package-root import), keeping ESM / extension-less / named-import style consistent with the existing root [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#L108] [Source: coding-standards.md#modules-imports]
  - [x] Add an `observability:` key to the **existing** `new Mastra({ ... })` call (alongside `agents` and `storage`) — additive only; do **not** mutate the `agents` or `storage` entries (CR2) [Source: source-tree.md#registration] [Source: coding-standards.md#registration]
  - [x] Configure `new Observability({ configs: { default: { serviceName: 'syntact', exporters: [ ...gatedExporters ] } } })`. The `MastraStorageExporter` persists spans to the instance's configured `storage` — which already routes the `observability` domain to the Epic 2 DuckDB store; no path config is needed on the exporter [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#L108-L116] [Source: src/mastra/index.ts]
  - [x] **Gate `MastraPlatformExporter` on `MASTRA_PLATFORM_ACCESS_TOKEN`** — build the `exporters` array conditionally so the platform exporter is included only when the env var is set; absence must never break the local runtime [Source: epic.3.observability-and-logging.md#story-3.1] [Source: coding-standards.md#patterns-to-avoid]
  - [x] Rely on the auto-applied `SensitiveDataFilter` (or pass an explicit `sensitiveDataFilter` option per the Task 2 decision) so secrets are redacted before spans reach any exporter (AC3) [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-processors-sensitive-data-filter.md#auto-applied-by-default]
- [x] **Task 4: Document `MASTRA_PLATFORM_ACCESS_TOKEN` in `.env.example`** (AC: 4)
  - [x] Add `MASTRA_PLATFORM_ACCESS_TOKEN` as an **optional / commented** entry in `.env.example` with a one-line comment explaining it enables the `MastraPlatformExporter` and that the runtime degrades gracefully when absent — every env var the runtime reads must be captured (FR8) [Source: epic.3.observability-and-logging.md#story-3.1] [Source: .env.example]
  - [x] Do **not** add the token to `.env` or commit any real value — `.env` stays git-ignored [Source: docs/runbooks/run-mastra-server.md#environment-setup] [Source: coding-standards.md#patterns-to-avoid]
- [x] **Task 5: Verify type-check, traces, redaction, and no regression** (AC: 2, 3; IV1)
  - [x] Run `npx tsc --noEmit` — expect zero errors (the Mastra bundler emits; `tsc` is type-check only) (NFR1) [Source: prd.mastra-project-setup.md#NFR1] [Source: tech-stack.md#languages]
  - [x] Boot Studio (`npm run dev`, `http://localhost:4111`) per the runbook; confirm the instance loads cleanly with observability attached and the `weatherAgent` still appears (IV1) — verified 2026-06-03: server ready in 8s, `/api/agents` returns `weather-agent → Weather Agent`, boot log shows Studio+API listening with no errors [Source: docs/runbooks/run-mastra-server.md#build-and-boot]
  - [x] **Invoke** the `weatherAgent` (requires `GOOGLE_API_KEY`) and confirm step/agent traces are visible in Studio / via the storage exporter (AC2/NFR7) — verified 2026-06-03: `POST /api/agents/weather-agent/generate` returned the expected synthetic response; `GET /api/observability/traces` surfaced the persisted `agent_run` trace with a 12-span tree (`model_inference`, `model_generation`, `tool_call`, …) [Source: docs/runbooks/run-mastra-server.md#environment-setup] [Source: epic.3.observability-and-logging.md#story-3.1]
  - [x] **Verify AC3:** inspect the emitted spans (Studio trace view or the DuckDB observability store) and confirm no secret (e.g. the provider API key, `MASTRA_PLATFORM_ACCESS_TOKEN`) appears in any span field — input, output, attributes, or metadata — verified 2026-06-03: scanned all 22 spans across 2 traces for the real `.env` secret values → zero occurrences; additionally ran the installed `SensitiveDataFilter` against a synthetic span carrying `apiKey`/`authorization`/`password`/`token` → all redacted to `[REDACTED]`, safe fields preserved [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-processors-sensitive-data-filter.md#processed-fields] [Source: epic.3.observability-and-logging.md#story-3.1]

## Dev Notes

### Previous Story Insights

- **Story 2.2 created the DuckDB `observability` store; this story populates it.** 2.2 wrapped the LibSQL
  default in a `MastraCompositeStore` and bound a `DuckDBStore` to the `observability` domain, with an
  explicit comment: _"Exporters that populate the DuckDB store are Epic 3 (FR13) — not here."_ This story
  wires those exporters. The `MastraStorageExporter` writes to the instance's configured `storage`, so it
  reaches the DuckDB observability domain automatically — no exporter-side path config. [Source: story.2.2.duckdb-observability-composite.md#data-models] [Source: src/mastra/index.ts]
- **Verify the API against the installed package, not memory — this is the epic's Primary Risk.** Story
  1.4 hit `@mastra/core` API drift (installed `1.37.1` vs docs `1.36.0`), and Story 2.2 re-verified store
  shapes after install. Do the same here: the installed `@mastra/observability` export surface is the
  source of truth, not this story's quoted shapes. [Source: story.2.2.duckdb-observability-composite.md#previous-story-insights] [Source: epic.3.observability-and-logging.md#risk-mitigation]
- **The example agent is the regression canary.** Epic 1's Studio smoke test (Story 1.6) signed off the
  foundation with the `weatherAgent` on `google/gemini-2.5-flash`. IV1 re-runs that same load + invocation
  with observability attached; AC2 additionally requires the invocation to emit visible traces. [Source: story.2.2.duckdb-observability-composite.md#previous-story-insights] [Source: docs/runbooks/run-mastra-server.md]
- **Storage paths use bare filenames because `mastra dev` runs with cwd = `src/mastra/public/`.** The
  current `index.ts` uses `file:./mastra.db` and `./observability.duckdb` (not `./src/mastra/public/...`).
  This story adds **no** new file paths (exporters use the existing registered storage), so this concern
  is informational only. [Source: src/mastra/index.ts#L13-L31]

### Git History Insights

- `e548464` / `5b38a5d` (Story 2.2): added the DuckDB observability-domain composite store — the target
  this story's `MastraStorageExporter` writes into. The composite store is already live in `index.ts`.
- `c602ee4` (Epic 3 review pass): declared `dependencies: [1, 2]`, added the `.env.example` token AC
  (AC4 here), and confirmed Epic 2 is the hard prerequisite for AC1's storage exporter. [Source: epic.3.review.1.observability-and-logging.md#M1]
- Convention from 2.x stories: net-new dep + additive registration on `index.ts`, gated by
  `tsc --noEmit` + a Studio load. This story follows the identical shape. [Source: story.2.2.duckdb-observability-composite.md#tasks--subtasks]

### Data Models

- **No new persisted schema authored here.** The `observability` domain schema (traces + spans) is owned
  by the Epic 2 DuckDB store and initializes on first use. This story only produces the span data that
  flows into it via the exporter. [Source: story.2.2.duckdb-observability-composite.md#data-models]
- **`ObservabilityRegistryConfig`** — the shape accepted by `new Observability({...})`:
  - `default?: { enabled?: boolean }` — shortcut that enables `MastraStorageExporter` + `MastraPlatformExporter`.
  - `configs?: Record<string, ObservabilityInstanceConfig | ObservabilityInstance>` — named instances; the canonical key is `default`.
  - `sensitiveDataFilter?: boolean | SensitiveDataFilterOptions` — **defaults to `true`**; the filter is auto-appended to every instance's `spanOutputProcessors` and runs last.
  - [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-configuration.md#observabilityregistryconfig]
- **`ObservabilityInstanceConfig`** (the `configs.default` value): key fields are `serviceName` (string,
  appears in traces), `exporters` (`ObservabilityExporter[]`), `sampling` (defaults to `always`),
  `spanOutputProcessors`, and `logging`. Minimum viable config for this story is `{ serviceName, exporters }`. [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-configuration.md#observabilityinstanceconfig]

### API Specifications

- **No HTTP API.** The runtime surface is Mastra Studio + the `mastra api` CLI. Traces are viewed in
  Studio's observability view and persisted via the storage exporter to the DuckDB observability domain. [Source: prd.mastra-project-setup.md#FR10] [Source: node_modules/@mastra/core/dist/docs/references/docs-studio-observability.md]
- **Canonical wiring** (verified against the installed `@mastra/core@1.37.1` `Mastra` config type — the
  embedded `observability?:` JSDoc example):

  ```typescript
  import { Observability, MastraStorageExporter, MastraPlatformExporter } from '@mastra/observability';

  new Mastra({
    // ...agents, storage unchanged...
    observability: new Observability({
      configs: {
        default: {
          serviceName: 'syntact',
          exporters: [new MastraStorageExporter(), new MastraPlatformExporter()],
        },
      },
    }),
  });
  ```

  `Observability` auto-applies a `SensitiveDataFilter` span output processor to every configured instance
  — no manual filter add is needed to satisfy AC3 (set `sensitiveDataFilter: false` to opt out, or pass
  `SensitiveDataFilterOptions` to customize). [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#L108-L127] [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-processors-sensitive-data-filter.md#auto-applied-by-default]
- **Token-gated platform exporter.** `MastraPlatformExporter` requires `MASTRA_PLATFORM_ACCESS_TOKEN`.
  Build the `exporters` array conditionally — `[new MastraStorageExporter(), ...(process.env.MASTRA_PLATFORM_ACCESS_TOKEN ? [new MastraPlatformExporter()] : [])]` — so the storage exporter always runs and the
  platform exporter degrades gracefully when the token is absent (FR8/NFR6). _Confirm the exact
  `MastraPlatformExporter` constructor signature against the installed package — it may read the env var
  itself or accept an explicit `{ accessToken }`._ [Source: epic.3.observability-and-logging.md#story-3.1] [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#L108]
- **`SensitiveDataFilter` defaults** (verified): redacts case-insensitive, separator-agnostic field names
  including `password, token, secret, key, apikey, auth, authorization, bearer, bearertoken, jwt,
  credential, clientsecret, privatekey, refresh, ssn`; default `redactionToken` is `"[REDACTED]"`; default
  `redactionStyle` is `"full"`. It processes `attributes`, `metadata`, `input`, `output`, and `errorInfo`
  recursively (handles nested/circular). [Source: node_modules/@mastra/core/dist/docs/references/reference-observability-tracing-processors-sensitive-data-filter.md#sensitivedatafilteroptions]

### Component Specifications

- N/A — no UI component. The only source change is adding an additive `observability:` key to the
  existing `new Mastra({...})` call in `src/mastra/index.ts`, plus a commented `.env.example` entry. [Source: source-tree.md#registration]

### File Locations

- `src/mastra/index.ts` — the single composition root; add the `observability:` key additively. **This is
  the only source file edited.** [Source: source-tree.md#registration] [Source: src/mastra/index.ts]
- `.env.example` — add the optional/commented `MASTRA_PLATFORM_ACCESS_TOKEN` entry. [Source: .env.example]
- `package.json` / `package-lock.json` — record the new `@mastra/observability` dependency. [Source: tech-stack.md#tooling--ops]
- Import `Observability` and the exporters from the **package root** `@mastra/observability` (not a
  `@mastra/core` subpath — the classes do not live in core). [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#L108]
- No files under `src/mastra/public/` are authored; spans land in the existing git-ignored
  `observability.duckdb` via the storage exporter. [Source: source-tree.md#top-level-layout]

### Testing Requirements

- **No test runner is configured** (`npm test` is a stub) — automated tests are out of scope at this
  stage. Verification is `npx tsc --noEmit` (type-clean gate, NFR1) plus a manual Studio load + agent
  invocation (IV1/AC2) and a manual span inspection for redaction (AC3). [Source: tech-stack.md#tooling--ops] [Source: prd.mastra-project-setup.md#NFR1]
- No `.spec.ts` files are added for this story. [Source: tech-stack.md#tooling--ops]

### Manual Testing Steps

**Prerequisites:**

- Node ≥ 22.13.0; `npm install` run (now including `@mastra/observability`). [Source: docs/runbooks/run-mastra-server.md#prerequisites]
- A local `.env` with `GOOGLE_API_KEY` set — the `weatherAgent` model is `google/gemini-2.5-flash`; the
  router reads `GOOGLE_API_KEY`, **not** `GOOGLE_GENERATIVE_AI_API_KEY`. Needed only to *invoke* the agent
  (AC2); the instance boots without it. Leave `MASTRA_PLATFORM_ACCESS_TOKEN` **unset** for the primary run
  to prove graceful degradation (AC4). [Source: docs/runbooks/run-mastra-server.md#environment-setup]

**Navigation Path:**

1. Terminal → `npx tsc --noEmit` (type-check gate). [Source: docs/runbooks/run-mastra-server.md#build-and-boot]
2. Terminal → `npm run dev` → open `http://localhost:4111` (Mastra Studio).
3. Studio → **Agents** → **Weather Agent** → send a prompt (e.g. "weather in London").
4. Studio → **Observability** / traces view (or query `src/mastra/public/observability.duckdb`).

**Verification Steps:**

- **AC1:** Open `src/mastra/index.ts` → confirm the `observability:` key is present on the existing
  `Mastra({...})` call with `MastraStorageExporter` (+ token-gated `MastraPlatformExporter`) and the
  auto-applied/explicit `SensitiveDataFilter`; confirm `agents` and `storage` entries are unchanged.
- **AC2 / NFR7:** After invoking the agent, confirm step/agent spans appear in Studio's trace view (and/or
  rows land in the DuckDB observability store) → expect a visible trace tree for the invocation.
- **AC3 / NFR6:** Inspect the emitted spans' `input`/`output`/`attributes`/`metadata` → expect **no**
  provider API key, `MASTRA_PLATFORM_ACCESS_TOKEN`, or other secret in plaintext (redacted as
  `[REDACTED]`).
- **AC4 / FR8:** Confirm `.env.example` documents `MASTRA_PLATFORM_ACCESS_TOKEN` (commented/optional);
  with the token unset, confirm the runtime boots and the agent runs without error (platform exporter
  silently absent).
- **IV1:** Confirm the `weatherAgent` still loads and runs and both stores still work → no boot error, no
  regression from the Epic 1 + Epic 2 baseline.

**Edge Cases / Key Risks:**

- **API drift (Primary Risk):** if the installed `@mastra/observability` export names or constructor
  shapes differ from those quoted here, `tsc --noEmit` will fail or the instance won't load — re-verify
  against the installed `.d.ts` before assuming a wiring bug.
- **Redaction gap:** the `SensitiveDataFilter` matches field *names*; a secret echoed into a span under a
  non-matching field name (e.g. a custom attribute) could leak. If AC3 inspection finds a leak, extend
  `sensitiveDataFilter.sensitiveFields` rather than removing the data ad hoc.
- **Platform exporter throwing when token absent:** verify the conditional gating actually prevents
  `MastraPlatformExporter` from constructing/initializing without a token (don't rely on it no-op-ing).

### Rollback Plan

- **What to revert:** the additive `observability:` key in `src/mastra/index.ts`, the
  `@mastra/observability` dependency in `package.json` / `package-lock.json`, and the
  `MASTRA_PLATFORM_ACCESS_TOKEN` line in `.env.example`.
- **Revert steps:** (1) remove the `observability:` key from the `Mastra({...})` call and its import;
  (2) `npm uninstall @mastra/observability`; (3) remove the `.env.example` entry; (4) `npx tsc --noEmit`
  to confirm the instance still type-checks; (5) boot Studio to confirm the weatherAgent + stores still
  load. Reverting returns the instance to its Epic 2 (composite storage, no observability) shape.
- **Impact of rollback:** no captured traces and no structured audit trail; the example agent and stores
  continue working unchanged (the change is purely additive).
- **Rollback complexity:** Simple (revert PR) — net-new dep + one additive registration; no migration, no
  mutated data (the DuckDB observability store simply stops receiving new spans).

### Technical Constraints

- **Versions:** `@mastra/observability` installed at `@latest` (`tech-stack.md` lists `^1.13.0`; record
  the actual installed version for the Epic 5 reconciliation, FR16). `@mastra/core` is `1.37.1` in
  `package.json` (`tech-stack.md` says pinned `1.36.0` — drift reconciled in Epic 5, not here). [Source: tech-stack.md#frameworks--libraries] [Source: package.json]
- **Additive registration only (CR2):** never mutate the `agents` or `storage` entries on the existing
  `Mastra({...})` call. [Source: coding-standards.md#registration]
- **Secret hygiene (NFR6):** no hard-coded secrets; the `SensitiveDataFilter` must keep secrets out of
  spans; `.env` stays git-ignored; the platform exporter is gated on the optional token and degrades
  gracefully when absent. [Source: coding-standards.md#patterns-to-avoid] [Source: epic.3.observability-and-logging.md#compatibility-requirements]
- **Type-clean gate (NFR1):** `npx tsc --noEmit` must report zero errors. [Source: prd.mastra-project-setup.md#NFR1]
- **ESM / named imports / extension-less relative imports** consistent with the existing root. [Source: coding-standards.md#modules-imports]

## Testing

- Type-check gate: `npx tsc --noEmit` → zero errors (NFR1). [Source: prd.mastra-project-setup.md#NFR1]
- Manual Studio verification per the runbook: instance loads, `weatherAgent` invocation emits visible
  traces (AC2/NFR7), and span inspection confirms no secret leaks (AC3/NFR6). [Source: docs/runbooks/run-mastra-server.md]
- No automated test runner is configured; no `.spec.ts` added. [Source: tech-stack.md#tooling--ops]

## Change Log

| Date       | Version | Description                              | Author   |
| ---------- | ------- | ---------------------------------------- | -------- |
| 2026-06-02 | 1.0     | Initial draft created by Scrum Master    | SM Agent |
| 2026-06-02 | 1.1     | Review passed (9.6/10) — `bearertoken` added to filter field list; status → Ready for Development | Review-Story |
| 2026-06-02 | 1.2     | Implementation complete — installed @mastra/observability@1.14.0, wired Observability with storage/platform exporters, added tsconfig types:node fix, documented env token; tsc → 0 errors | Dev Agent |
| 2026-06-03 | 1.3     | Runtime verification complete — headless boot + agent invocation confirmed AC2 (traces emitted, 12-span tree persisted), AC3 (zero secret leakage across 22 spans + active SensitiveDataFilter redaction proof), AC4 (clean boot with token unset), IV1 (weatherAgent + both stores unchanged). Gate CONCERNS → PASS; status → accepted | Claude |

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Start Date

2026-06-02

### Completion Date

2026-06-02

### Implementation Summary

Installed `@mastra/observability@1.14.0` and wired `Observability` with `MastraStorageExporter` (always-on) and `MastraPlatformExporter` (gated on `MASTRA_PLATFORM_ACCESS_TOKEN`) as an additive `observability:` key on the existing `Mastra` instance in `src/mastra/index.ts`. Added `"types": ["node"]` to `tsconfig.json` (required for `process.env` access). Documented `MASTRA_PLATFORM_ACCESS_TOKEN` as a commented optional entry in `.env.example`. `npx tsc --noEmit` passes with zero errors.

### Implementation Approach

- **Task 1**: Ran `npm install @mastra/observability@latest` — installed version **1.14.0** (tech-stack.md lists `^1.13.0`; 1.14.0 is a minor bump within the semver range, noted here for Epic 5 FR16 reconciliation — no action needed now).
- **Task 2 (API verification)**: Read `node_modules/@mastra/observability/dist/index.d.ts`, `default.d.ts`, `exporters/mastra-storage.d.ts`, `exporters/mastra-platform.d.ts`, and `config.d.ts`. Confirmed:
  - `Observability`, `MastraStorageExporter`, `MastraPlatformExporter` all exported from package root.
  - Both exporters take an optional no-arg constructor — no required arguments.
  - `ObservabilityRegistryConfig.configs` is `Record<string, Omit<ObservabilityInstanceConfig, 'name'> | ObservabilityInstance>`; the key acts as the name.
  - `sensitiveDataFilter` defaults to `true` — auto-applied; no manual filter add needed.
  - No API drift from the shapes quoted in Dev Notes; all class names and constructor signatures matched exactly.
- **Task 3**: Added import line for `{ Observability, MastraStorageExporter, MastraPlatformExporter }` from `@mastra/observability` (package-root, extension-less, named imports — consistent with existing style). Added `observability:` key after `storage:` in the existing `new Mastra({...})` call — `agents` and `storage` blocks unchanged (CR2). The `MastraPlatformExporter` is included only when `process.env.MASTRA_PLATFORM_ACCESS_TOKEN` is truthy; the spread pattern keeps the `exporters` array clean.
- **tsconfig fix**: `npx tsc --noEmit` reported `Cannot find name 'process'`. Root cause: `tsconfig.json` had `moduleResolution: "bundler"` but no `"types"` field — Node.js globals were not in scope. Added `"types": ["node"]` (the `@types/node@^25.9.1` devDependency was already present). This is a necessary project-level fix (not a story-specific workaround); `process.env` is used elsewhere by the Mastra runtime.
- **Task 4**: Appended a four-line optional/commented block for `MASTRA_PLATFORM_ACCESS_TOKEN` to `.env.example` — no value committed, token stays git-ignored.
- **Task 5 (automated)**: `npx tsc --noEmit` → zero errors after the `"types": ["node"]` fix. Manual Studio/trace verification left for QA per story testing requirements.

### Testing Results

- `npx tsc --noEmit` → 0 errors (NFR1 type-clean gate). No automated test runner configured for this project; no `.spec.ts` files added. Manual AC2/AC3/IV1 verification via Studio is for QA.

### Debug Log References

None — implementation was straightforward after the `tsconfig.json` types fix.

### Completion Notes

- **Installed `@mastra/observability` version: 1.14.0** (tech-stack.md lists `^1.13.0`; minor bump within range — FR16 reconciliation note for Epic 5, not a blocker here).
- **No API-drift deviations** from the shapes quoted in Dev Notes — all class names, constructor signatures, and `ObservabilityRegistryConfig` shape matched exactly.
- **`tsconfig.json` change**: Added `"types": ["node"]` to fix `process` not-found error. `@types/node@^25.9.1` was already a devDependency; this is a project-level omission fix, not a story-specific addition.
- `SensitiveDataFilter` is satisfied by the default auto-apply (`sensitiveDataFilter: true`) — no explicit/customized filter warranted.

### File List

**Modified:**
- `src/mastra/index.ts` — added `@mastra/observability` import and `observability:` key (additive)
- `.env.example` — added `MASTRA_PLATFORM_ACCESS_TOKEN` optional/commented entry
- `tsconfig.json` — added `"types": ["node"]` to compilerOptions
- `package.json` — `@mastra/observability@^1.14.0` added as a dependency (by npm install)
- `package-lock.json` — updated by npm install

## QA Handoff

**Completed**: 2026-06-02
**Developer**: Dev Agent (claude-sonnet-4-6)
**Branch**: feature/story.3.1.observability-exporters-filter
**PR**: https://github.com/Gamaroff/syntact/pull/18

### Summary of Changes

Installed `@mastra/observability@1.14.0` and wired `Observability` into the Mastra instance in `src/mastra/index.ts` with `MastraStorageExporter` (always-on, writes spans to the Epic 2 DuckDB observability store) and `MastraPlatformExporter` (gated on `MASTRA_PLATFORM_ACCESS_TOKEN` env var). `Observability` auto-applies `SensitiveDataFilter` (default). Added `"types": ["node"]` to `tsconfig.json` (required for `process.env`). Documented `MASTRA_PLATFORM_ACCESS_TOKEN` as a commented optional entry in `.env.example`. `npx tsc --noEmit` passes with zero errors.

### Testing Instructions for QA

Follow the Manual Testing Steps in the Dev Notes section. Key steps:
1. `npx tsc --noEmit` → expect 0 errors (already verified).
2. `npm run dev` → open `http://localhost:4111` (Mastra Studio). Confirm the instance loads without errors and `weatherAgent` appears (IV1).
3. In Studio: Agents → Weather Agent → send a prompt (needs `GOOGLE_API_KEY` in `.env`). Confirm step/agent spans appear in the Observability/traces view (AC2).
4. Inspect span `input`/`output`/`attributes`/`metadata` — confirm no API key or `MASTRA_PLATFORM_ACCESS_TOKEN` value appears in plaintext (AC3 — should show `[REDACTED]`).
5. Run with `MASTRA_PLATFORM_ACCESS_TOKEN` unset (default) — confirm no boot error and the agent runs normally (AC4 graceful degradation).

### Areas Requiring Special Attention

- **AC3 (SensitiveDataFilter)**: The filter is auto-applied by default. However, verify that secrets echoed into spans under non-standard field names are also caught. The `SensitiveDataFilter` matches field names (e.g. `key`, `token`, `apikey`, `authorization`) — if a custom attribute name is used, it may slip through.
- **IV1 regression**: Ensure the `weatherAgent` and both stores (LibSQL + DuckDB) still function normally after the additive observability registration.
- **API drift note**: `@mastra/observability@1.14.0` was installed vs tech-stack `^1.13.0` — confirmed no breaking changes; all APIs matched exactly.

### Known Limitations

- Manual Studio verification (AC2/AC3/IV1) requires `GOOGLE_API_KEY` to invoke the `weatherAgent` and generate traces.
- No automated test runner is configured for this project; no `.spec.ts` files were added. All verification is manual + `tsc --noEmit`.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS (runtime verification 2026-06-03 closed the 2026-06-02 CONCERNS)
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-02 (static) → 2026-06-03 (runtime)
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.3.1.qa.1.observability-exporters-filter.md](./story.3.1.qa.1.observability-exporters-filter.md)
- **Gate File**: [story.3.1.gate.1.observability-exporters-filter.yml](./story.3.1.gate.1.observability-exporters-filter.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 4/4 (AC1 ✅, AC4 ✅ static; AC2 ✅, AC3 ✅, IV1 ✅ runtime 2026-06-03)
- **Tests Executed**: `npx tsc --noEmit` → 0 errors; static code review; headless runtime verification (boot, agent invocation, span inspection, active filter test)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: CONCERNS (no automated test runner — documented project-level limitation, not a story defect)

### Key Findings

All four acceptance criteria verified. AC1/AC4 statically confirmed 2026-06-02; AC2 (trace emission), AC3 (SensitiveDataFilter effectiveness), and IV1 (regression) confirmed at runtime 2026-06-03 via the runbook's headless curl path — see "Runtime Verification Evidence" under Definition of Done. Implementation is correct; the original CONCERNS (runtime confirmation outstanding) is resolved.

[Full report link above]

## Definition of Done - Verified

**Status:** ✅ COMPLETE — all acceptance criteria verified at runtime 2026-06-03

### DoD Summary

| Category | Result |
|---|---|
| QA Gate | ✅ PASS (runtime verification closed the CONCERNS) |
| AC1 | ✅ PASS (statically verified) |
| AC2 | ✅ PASS — agent invocation emitted a persisted 12-span trace (surfaced via `/api/observability/traces`) |
| AC3 | ✅ PASS — zero secret values across 22 spans + active `SensitiveDataFilter` redaction proof |
| AC4 | ✅ PASS — clean boot with `MASTRA_PLATFORM_ACCESS_TOKEN` unset (graceful degradation) |
| IV1 | ✅ PASS — `weatherAgent` + LibSQL/DuckDB stores unchanged after additive registration |
| Security | ✅ PASS |
| Compliance | ✅ PASS |
| Documentation | ✅ PASS |

### Runtime Verification Evidence (2026-06-03)

Verified headlessly (no browser) per the runbook's curl path:

1. **Boot / IV1** — `node_modules/.bin/mastra dev` ready in 8s; `GET /api/agents` → `weather-agent → Weather Agent`; boot log shows `Studio: http://localhost:4111` + `API: http://localhost:4111/api`, zero errors.
2. **AC2** — `POST /api/agents/weather-agent/generate` ("weather in London") returned the expected synthetic response (`Clear … 21 degrees Celsius`, finishReason `stop`). `GET /api/observability/traces/{traceId}` returned a 12-span tree (`agent_run`, `model_step`, `model_inference`, `model_generation`, `tool_call`, `processor_run`, …) persisted via `MastraStorageExporter` → DuckDB observability store.
3. **AC3** — scanned all 22 spans (2 traces) for the real `.env` secret values (`GOOGLE_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) → **zero occurrences**. Positive proof: ran the installed `SensitiveDataFilter` (default config, as auto-applied) against a synthetic span with `apiKey`/`authorization`/`password`/`token` fields → all four redacted to `[REDACTED]`, safe fields (`city`, `region`, `note`) preserved.
4. **AC4** — primary run with `MASTRA_PLATFORM_ACCESS_TOKEN` unset booted and served without error; `MastraPlatformExporter` silently absent (conditional spread), `MastraStorageExporter` always-on.
5. **NFR1** — `npx tsc --noEmit` → 0 errors.

**DoD Verification Log:** [story.3.1.dod.1.observability-exporters-filter.md](./story.3.1.dod.1.observability-exporters-filter.md)

**Verification Completed:** 2026-06-03

---

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
