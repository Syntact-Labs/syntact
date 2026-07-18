---
title: Mastra Project Setup & Configuration — Brownfield Foundation PRD
domain: platform
feature: mastra-project-setup
type: prd
status: ✅ Complete
mode: brownfield
version: 1.0
created: 2026-06-01
updated: 2026-06-04
author: gamaroff@gmail.com
stepsCompleted: [1, 2, 3, 4, 5, 6]
---

# Mastra Project Setup & Configuration — Brownfield Foundation PRD

## Intro Project Analysis and Context

### Existing Project Overview

**Analysis Source:** IDE-based fresh analysis of the `syntact` repository (no `document-existing-project`
output present). Findings cross-checked against the official Mastra manual-install guide
(`https://mastra.ai/docs/getting-started/manual-install`), the `mastra` agent skill (its
`create-mastra` and `model-selection` references), and the repo's own architecture concept docs.

**Current Project State:** `syntact` ("AI Development Framework", `package.json#version 1.0.0`) is at
present a **documentation- and skills-only scaffold**, *not* a runnable Mastra application. Concretely:

- `package.json` declares `"type": "module"` and project metadata, but has **no dependencies** of any
  kind — no `@mastra/*` packages, no `mastra` CLI, no `zod` — and only a stub `test` script.
- There is **no `src/` tree, no `tsconfig.json`, no `.env`/`.env.example`, no `.gitignore`, and no
  `node_modules/`.** The Mastra packages are confirmed absent (`ls node_modules/@mastra` → not found).
- What *does* exist and must be preserved: the `docs/` tree (`architecture/concepts/*`, `prd/*`,
  `development/*`), the agent-skills toolchain under `.claude/` and `.agents/`, `skills-config.yaml`,
  and `skills-lock.json`.

**The load-bearing gap this PRD closes.** The repo's own always-load architecture concept docs —
`docs/architecture/concepts/tech-stack.md` and `source-tree.md` — describe `syntact` *as if it were
already a fully-configured Mastra application*: a pinned `@mastra/core 1.36.0`, a `MastraCompositeStore`
(LibSQL default + DuckDB `observability` domain), observability exporters with `SensitiveDataFilter`,
`@mastra/memory`, `@mastra/evals` scorers, `@mastra/editor`, `PinoLogger`, and registered
agents/workflows/scorers under `src/mastra/`. **None of that physically exists in the repository.**
These docs are aspirational — inherited from a `test-mastra` reference repo that `syntact` descends
from. Furthermore, the existing **`prd.develop-story-workflow`** PRD (`docs/prd/development/...`) is
written entirely on top of that assumed runtime: it depends on the Mastra instance, the LibSQL snapshot
store, the workspace/sandbox primitive, and operators verified against `@mastra/core 1.36.0`.

This PRD is therefore **foundational**: its job is to **bootstrap the actual Mastra application that the
existing documentation and the develop-story PRD already assume exists**, making the repository conform
to its own architecture docs.

> **Bootstrap, not rewrite.** Because there is no `src/` runtime today, every change here is *net-new
> file creation*. There is no existing Mastra runtime to refactor or break. The "existing system" this
> brownfield PRD must respect is the **docs + skills toolchain and its conventions** (ESM/TS-strict,
> kebab-case file naming, additive registration, the `docs/` tree layout, Gitflow per
> `git-strategy.md`), not a running application.

### Available Documentation Analysis

- [x] Tech Stack Documentation — `docs/architecture/concepts/tech-stack.md` (describes the **target**
  stack; currently aspirational, to be reconciled to actually-installed versions by Epic 5 / NFR8).
- [x] Source Tree/Architecture — `docs/architecture/concepts/source-tree.md` (defines the target
  `src/mastra/{agents,workflows,tools,scorers,public}` layout and registration rules this PRD realizes).
- [x] Coding Standards — `docs/architecture/concepts/coding-standards.md` (ESM, TS-strict idioms,
  zod-on-every-tool/step, named exports, additive registration) — the FR-level conventions to honor.
- [x] External Setup Reference — official Mastra manual-install guide + the `mastra` skill's
  `create-mastra.md` (verbatim tsconfig, scripts, directory layout, example agent/tool/index code).
- [ ] API Documentation — n/a (no HTTP API surface; runtime is Mastra Studio + `mastra api` CLI).
- [ ] UX/UI Guidelines — n/a (headless framework; the only "UI" is the framework-provided Mastra Studio).
- [x] Technical Debt Documentation — the documentation/runtime mismatch itself is the canonical debt
  this PRD pays down; `git-strategy.md` and `documentation-standards.md` govern how the change lands.
- [x] Git Strategy — `docs/development/git-strategy.md` (Gitflow v3.0) — **NORMATIVE** for the
  branch/commit/PR shape of this work (see CR4).

> **Caution carried forward from the develop-story PRD:** the architecture concept docs describe repo
> conventions and a *desired* dependency set — **they are not the Mastra API surface, and their version
> pins are currently unverified against an actual install.** Per the locked decision (see Change Log),
> this PRD installs `@mastra/*` at **`@latest`** and then **reconciles `tech-stack.md` to whatever
> actually installs** (Epic 5). The source of truth for Mastra APIs remains the embedded docs in the
> installed package (`node_modules/@mastra/*/dist/docs/`), verified before any code is written.

### Enhancement Scope Definition

**Enhancement Type:** Greenfield-within-brownfield **foundation / project initialization** — standing up
the Mastra runtime inside an existing docs/skills repository (Integration with the existing toolchain
and conventions, not modification of running code).

**Enhancement Description:** Configure `syntact` as a working Mastra project by adding the runtime
toolchain (TypeScript + `mastra` CLI + `@mastra/core` + `zod`), the `src/mastra/` composition root with
a single Studio-verifiable example agent, and the supporting config (`tsconfig.json`, `.env.example`,
`.gitignore`, package scripts, `engines`). The richer stack the architecture docs describe — composite
storage, observability, memory, evals/scorers, editor — is then layered in **phased** epics on top of
that minimal, verified foundation. Versions are installed at `@latest` and the architecture docs are
reconciled to the real install in a final epic.

**Impact Assessment:** Moderate-to-Significant Impact — substantial net-new code and config, but
**purely additive** to a repository with no existing runtime. Zero modification of existing source
(there is none); the only edits to existing files are additive (`package.json` deps/scripts/engines)
and the docs reconciliation in Epic 5.

**Out of Scope (Non-Goals):**

- **Implementing the `develop-story` Mastra workflow.** That is the separate `prd.develop-story-workflow`
  PRD. This PRD only provisions the runtime that PRD depends on; it does **not** build the workflow,
  its agents, tools, the tracker adapter, or the workspace/sandbox provisioning logic.
- **Production deployment / hosting.** No Dockerfile, CI/CD pipeline beyond a local type-check/build
  verification, Mastra Cloud deployment, or `MASTRA_PLATFORM_ACCESS_TOKEN` provisioning. (The
  observability exporter is *wired to support* a platform token when present, but provisioning the
  platform account is out of scope.)
- **Migrating or porting the existing skills toolchain.** `.claude/`/`.agents/` and `skills-config.yaml`
  are untouched runtime-config; this PRD does not refactor them.
- **Authoring production domain agents/workflows.** Only the one example agent (a smoke test) ships. Real
  domain logic is future work; a story explicitly flags the example for later removal/replacement.
- **Choosing or hard-wiring a single model provider.** Per the locked decision the setup is
  **provider-agnostic**: the model-router string format is documented and `.env.example` lists multiple
  provider keys; the concrete default model is selected at implementation time, not mandated here.
- **A test runner / test suite.** Standing up Vitest/Jest and writing unit tests for the example agent is
  deferred; `npm test` remains a stub until a later initiative. Verification in this PRD is `tsc
  --noEmit` + a manual Studio smoke test (NFR4/NFR7).

### Goals and Background Context

**Goals**

- Turn `syntact` from a docs/skills scaffold into a **runnable Mastra project** that boots in Mastra
  Studio (`mastra dev` → `localhost:4111`) and exposes at least one working agent end-to-end.
- Establish the canonical `src/mastra/` composition root and config (`tsconfig.json` ES2022/bundler,
  ESM, strict; `.env.example`; `.gitignore`; package scripts; `engines`) exactly as the architecture
  concept docs prescribe, so future modules drop into a conforming scaffold.
- Layer the documented stack — composite LibSQL+DuckDB storage, observability + logging, memory,
  evals/scorers, editor — **incrementally on a verified foundation**, so each capability is added and
  proven in isolation rather than in one big-bang push.
- Install `@mastra/*` at `@latest`, **verify the operator/API surface the existing develop-story PRD
  depends on against the actually-installed version**, and **reconcile `tech-stack.md`** (and any
  affected develop-story assumptions) to the real versions — eliminating the doc/runtime drift.
- Keep the change **additive and low-risk**: no existing docs/skills behavior altered, a clean rollback
  path (revert the bootstrap commit), and Gitflow/Conventional-Commit compliance throughout.
- Unblock the `prd.develop-story-workflow` PRD by delivering the runtime, storage, and instance it
  assumes.

**Background Context**

`syntact`'s documentation got ahead of its code: the always-load architecture docs and an entire
downstream PRD describe a Mastra application that was never actually instantiated in this repo (the code
was inherited as docs from a `test-mastra` reference). The result is a repository that *reads* like a
configured Mastra project but, on disk, has no runtime, no dependencies, and no `src/`. Any attempt to
build the develop-story workflow — or any agent — would fail at `import { Mastra } from '@mastra/core'`.

Closing this gap is a well-bounded initiative because Mastra ships a documented manual-install path and
the `mastra` skill provides verbatim, version-current scaffolding. The risk is concentrated in one
place: the architecture docs pin `@mastra/core 1.36.0` with operators "verified" by the develop-story
PRD, but nothing in this repo has ever installed that version. Rather than trust an unverified pin, this
PRD installs `@latest`, re-verifies the operators that matter, and updates the docs to match reality —
converting an aspirational spec into a tested foundation, phased so each layer is provable on its own.

### Change Log

| Change | Date | Version | Description | Author |
| --- | --- | --- | --- | --- |
| Initial draft | 2026-06-01 | 1.0 | First PRD to bootstrap `syntact` as a Mastra project. Locked decisions (via elicitation): **(1)** phased scope — Epic 1 minimal foundation, then storage / observability / memory+evals+editor / docs-reconciliation as separate epics; **(2)** provider-agnostic model config (`.env.example` lists multiple keys, model-router string format documented, default chosen at impl time); **(3)** install `@mastra/*` at `@latest` then reconcile `tech-stack.md` to the real install (rather than blindly pinning the docs' `1.36.0`); **(4)** include the manual-install weather-agent/tool as a Studio-verifiable smoke test, with a later removal/replacement story. | gamaroff@gmail.com |
| Status rollup | 2026-06-03 | 1.0 | Status reconciled to delivery reality. **Epics 1–4 ✅ Complete** (all 13 stories accepted, gates PASS — Story 3.1 closed out via headless runtime verification of AC2/AC3/IV1). **Epic 5 🔄 In Progress (2/3)**: Stories 5.1 & 5.2 accepted; **Story 5.3 (capture the repeatable verification procedure in `README.md`/`AGENTS.md`) was planned in the epic but never created** — the sole outstanding gap blocking PRD completion. PRD status Draft → In Progress. | gamaroff@gmail.com |
| PRD completion | 2026-06-04 | 1.0 | **All 5 epics ✅ Complete; all 16 stories accepted.** Corrects the 2026-06-03 row: Story 5.3 *was* subsequently created and accepted (gate PASS) — it is not missing. Gate decisions are PASS **or accepted-with-CONCERNS** (Stories 3.2/4.1/4.2/4.3 each carry a medium CONCERNS for manual-Studio verification deferred under the project-wide no-test-runner waiver), not unanimous PASS. Foundation re-verified on this date: `tsc --noEmit` clean + `mastra build` successful + live Studio invocation of `weatherAgent`. PRD status In Progress → ✅ Complete. | gamaroff@gmail.com |

---

## Requirements

### Functional Requirements

- **FR1 (runtime dependencies):** The project MUST declare and install the Mastra runtime toolchain —
  `mastra` (CLI, dev dependency), `@mastra/core`, `zod` (`^4`), and the TypeScript dev toolchain
  (`typescript`, `@types/node`) — via npm, with `package-lock.json` committed. `@mastra/*` packages MUST
  be installed at `@latest` at install time (per the locked version policy), not at the unverified
  `1.36.0` pin currently in `tech-stack.md`.
- **FR2 (package scripts):** `package.json` MUST expose the standard Mastra lifecycle scripts: `dev` →
  `mastra dev`, `build` → `mastra build`, and `start` → `mastra start` (the latter per the repo's
  `tech-stack.md`). The pre-existing stub `test` script MAY remain a stub (Out of Scope).
- **FR3 (engines):** `package.json` MUST declare a Node `engines` constraint of `>=22.13.0` to match
  `tech-stack.md`. `"type": "module"` MUST be preserved.
- **FR4 (TypeScript config):** A `tsconfig.json` MUST be created with `target` and `module` of `ES2022`,
  `moduleResolution: "bundler"`, `strict: true`, `esModuleInterop`, `forceConsistentCasingInFileNames`,
  `skipLibCheck`, `noEmit: true`, `outDir: "dist"`, and `include: ["src/**/*"]`. CommonJS settings MUST
  NOT be used (they cause Mastra resolution errors). Relative imports across `src/mastra/` MUST be
  written **without file extensions** (bundler resolution), per `tech-stack.md`.
- **FR5 (composition root & directory layout):** The canonical `src/mastra/` tree MUST be created — at
  minimum `src/mastra/index.ts` (the single Mastra instance / composition root), `src/mastra/agents/`,
  and `src/mastra/tools/` — matching the layout in `source-tree.md`. `index.ts` MUST be the sole
  registration point, and adding modules MUST be additive (never mutating existing registrations).
- **FR6 (example agent smoke test):** An example agent MUST be created — the manual-install **weather
  agent** (`src/mastra/agents/weather-agent.ts`) backed by a **weather tool**
  (`src/mastra/tools/weather-tool.ts`, a `createTool` with zod input/output schemas) — registered on the
  Mastra instance, so the install is end-to-end verifiable in Studio. The tool's `execute` MAY return a
  stubbed result (the agent's purpose is to prove the runtime, not to fetch real weather).
- **FR7 (provider-agnostic model config):** The example agent's `model` MUST be expressed as a
  model-router `"provider/model-name"` string. The PRD/setup MUST NOT hard-wire a single provider as the
  only option: `.env.example` MUST enumerate the common provider keys (`ANTHROPIC_API_KEY`,
  `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`), and the chosen default model string MUST be
  validated against the model router (the `mastra` skill's `provider-registry.mjs`) at implementation
  time rather than guessed from memory.
- **FR8 (environment & secrets):** A committed `.env.example` MUST document every environment variable
  the runtime reads (at least the provider API keys of FR7; later epics add storage/observability vars).
  The real `.env` MUST NOT be committed. No secrets may be hard-coded in source.
- **FR9 (gitignore):** A `.gitignore` MUST exclude runtime/build artifacts and secrets — at minimum
  `node_modules/`, `.env`, `.mastra/`, `dist/`, and the generated runtime DBs under `src/mastra/public/`
  (`mastra.db`, `*.duckdb`, `*-memory.db`) per `source-tree.md`.
- **FR10 (Studio discoverability):** Every agent/workflow/scorer/store this PRD adds MUST be registered
  on the Mastra instance such that it is discoverable and runnable via Mastra Studio (`mastra dev`) and
  the `mastra api` CLI.
- **FR11 (operator/version verification spike):** Before declaring the foundation done, a verification
  step MUST confirm the actually-installed `@mastra/core` version and verify that the
  workflow/agent/storage operators the **existing `prd.develop-story-workflow`** depends on (e.g.
  `stateSchema`/`setState`, `.branch`, `.dountil`, `.map`, `suspend`/`run.resume`, agent
  `structuredOutput`, `createRunAsync`, and the `@mastra/core/workspace` `Workspace`/`LocalFilesystem`/
  `LocalSandbox` exports) are present in that version. Divergences MUST be recorded for the
  docs-reconciliation epic (FR16).
- **FR12 (composite storage):** The Mastra instance MUST be configured with a `MastraCompositeStore` — a
  **LibSQL** default store (`file:./...`, under `src/mastra/public/`) plus a **DuckDB** store bound to
  the `observability` domain — per `tech-stack.md`/`source-tree.md`, using `@mastra/libsql` and
  `@mastra/duckdb` installed at `@latest`. Generated DB files MUST live under `src/mastra/public/` and be
  git-ignored (FR9).
- **FR13 (observability & logging):** The instance MUST be configured with `@mastra/observability`
  (`Observability` + `MastraStorageExporter`, plus `MastraPlatformExporter` activated only when
  `MASTRA_PLATFORM_ACCESS_TOKEN` is present) and a `SensitiveDataFilter` that redacts secrets from spans,
  and with a `PinoLogger` from `@mastra/loggers`. Step/agent traces MUST be visible in Studio / the
  configured exporters.
- **FR14 (memory):** The runtime MUST support per-agent `Memory` via `@mastra/memory`, demonstrated by
  attaching memory to the example agent (or a documented pattern), with its backing store git-ignored
  per FR9.
- **FR15 (evals/scorers & editor):** The instance MUST support eval scorers via `@mastra/evals` (a
  `src/mastra/scorers/` module, one domain-grouped file, registered on the instance) and the
  `MastraEditor` from `@mastra/editor`, matching `source-tree.md`/`tech-stack.md`.
- **FR16 (docs reconciliation):** After the stack is installed and verified, `tech-stack.md` MUST be
  updated so its version table reflects the **actually-installed** versions (replacing the aspirational
  `@mastra/core 1.36.0` pin and the other listed versions where they differ), and any assumption in the
  existing `prd.develop-story-workflow` that is invalidated by a version difference MUST be flagged
  (with a recommended follow-up) rather than silently left stale. `source-tree.md` MUST be reconciled to
  the directory layout actually created.
- **FR17 (foundation verification):** The setup MUST be verifiable by a documented, repeatable procedure:
  a clean `npm install`, a clean `tsc --noEmit`, `mastra build` succeeding, and `mastra dev` launching
  Studio with the example agent invocable. This procedure MUST be captured (e.g. in `README.md`/
  `AGENTS.md`) so a fresh clone can reproduce a working runtime.

### Non-Functional Requirements

- **NFR1 (type safety):** All new code MUST type-check cleanly under the strict ESM `tsconfig.json`
  (`target ES2022`, `module ES2022`, `moduleResolution bundler`, `strict: true`) with `tsc --noEmit`
  reporting zero errors.
- **NFR2 (ESM-only):** All source MUST be native ESM (`import`/`export`); no CommonJS (`require`,
  `module.exports`) anywhere, consistent with `package.json#type: module` and the bundler resolution.
- **NFR3 (additive, non-destructive):** The bootstrap MUST NOT modify or remove any existing `docs/`,
  `.claude/`, `.agents/`, `skills-config.yaml`, or `skills-lock.json` content beyond the explicit
  docs-reconciliation edits of FR16. Existing repository behavior (skills toolchain, docs tooling) MUST
  be unaffected.
- **NFR4 (Studio boot):** `mastra dev` MUST start Studio on `localhost:4111` and list the registered
  example agent within a normal cold-start (no manual post-install fixup beyond a populated `.env`). If
  port 4111 is occupied the documented procedure MUST note the override.
- **NFR5 (clean reproducible install):** A fresh `git clone` + `npm install` (Node ≥22.13.0) MUST produce
  a runnable project with no manual dependency surgery; `package-lock.json` is the source of truth and
  MUST be committed.
- **NFR6 (secret hygiene):** No secret may appear in committed files, traces, snapshots, or logs.
  Provider keys live only in the un-committed `.env`; the `SensitiveDataFilter` (FR13) redacts secrets
  from spans. `.gitignore` MUST cover `.env`.
- **NFR7 (observability of the smoke test):** Invoking the example agent MUST emit step/agent traces
  visible in Studio / the configured exporter, demonstrating the observability wiring actually works
  (not merely that it loads).
- **NFR8 (version-truth):** After Epic 5, no version statement in `tech-stack.md` may contradict the
  committed `package-lock.json`. The lockfile is authoritative; the docs follow it.
- **NFR9 (Gitflow compliance):** All branches, commits, and the PR for this work MUST conform to
  `git-strategy.md` (Gitflow v3.0) — Conventional-Commit messages (`<type>(<scope>): <description>`),
  the strategy's PR template, and the prescribed branch topology (CR4).

> **Deliberately not specified (considered and N/A for a foundation PRD):** runtime
> *performance/throughput/latency* targets and *availability/SLA/fault-tolerance* requirements. This
> PRD provisions a **local development runtime** (Mastra Studio + `mastra` CLI), not a hosted service —
> there is no request load, uptime obligation, or capacity envelope to constrain. Performance and
> reliability NFRs become relevant only when a deployment initiative (Out of Scope here) is undertaken.

### Success Metrics

The foundation is "done and working" when all of the following are objectively true:

- **Boots:** `mastra dev` launches Studio on `localhost:4111` and lists the example agent (NFR4).
- **Invocable:** the example agent returns a response in Studio and emits a visible trace (FR17/NFR7).
- **Type-clean:** `tsc --noEmit` reports zero errors (NFR1).
- **Builds:** `mastra build` succeeds (FR17).
- **Reproducible:** a fresh clone + `npm install` (Node ≥22.13.0) yields the above with no manual
  dependency surgery (NFR5).
- **Doc-truthful:** after Epic 5, no version row in `tech-stack.md` contradicts `package-lock.json`
  (NFR8), and every develop-story operator assumption is verified-or-flagged (FR11/CR5).
- **Non-destructive:** the docs/skills toolchain (`.claude/`, `.agents/`, `skills-config.yaml`,
  `skills-lock.json`) is unchanged (NFR3/CR1).

### Compatibility Requirements

- **CR1 (docs/skills toolchain compatibility):** Adding the Mastra runtime MUST NOT break the existing
  agent-skills toolchain. `skills-config.yaml`, `skills-lock.json`, and the `.claude/`/`.agents/` skill
  trees keep working unchanged; the new `src/`/`tsconfig.json`/`node_modules` MUST not collide with any
  path the toolchain relies on.
- **CR2 (docs-tree convention compatibility):** New runtime files MUST respect the conventions the docs
  already encode — `src/mastra/{agents,workflows,tools,scorers,public}` per `source-tree.md`, kebab-case
  `<name>-agent.ts`/`<name>-tool.ts` file naming, named exports, and additive registration in
  `index.ts`. The `docs/` tree layout (PRD/architecture roots from `skills-config.yaml`) is unchanged.
- **CR3 (build/toolchain compatibility):** The TypeScript configuration MUST be exactly the
  ESM/ES2022/bundler/no-emit shape `tech-stack.md` and the manual-install guide specify; `tsc` is
  type-check-only (the Mastra bundler emits). No alternative module/target settings.
- **CR4 (Git-strategy compliance — normative):** Branch naming, source/target, commit format, and PR
  title/description MUST conform to `docs/development/git-strategy.md` (Gitflow v3.0). This is a
  foundational change that does not belong to a story/epic lane, so it is delivered on a standard
  feature branch cut from and merged (via reviewed PR) to **`develop`**, with Conventional-Commit
  messages and the strategy's PR template. Where the legacy inherited conventions conflict with
  `git-strategy.md`, git-strategy wins.
- **CR5 (downstream-PRD compatibility):** The bootstrap MUST remain compatible with the assumptions of
  the existing `prd.develop-story-workflow` PRD — the Mastra instance, a LibSQL snapshot-capable store,
  and the `@mastra/core/workspace` primitives MUST all be present and verified (FR11). Where the
  installed `@latest` version diverges from that PRD's `1.36.0` operator assumptions, the divergence MUST
  be surfaced and reconciled (FR16), not ignored.

---

## UI Enhancement Goals

**Not applicable.** `syntact` is a headless framework; the only user-facing surface is the
Mastra-provided **Studio** (`mastra dev` → `localhost:4111`), which is shipped by the framework and not
customized by this PRD. There are no screens, design-system, or accessibility deliverables. Success at
the "UI" level is purely: *the example agent appears in Studio and is invocable* (NFR4/FR17). No
`create-frontend-spec` / UX Expert handoff is warranted.

---

## Technical Constraints and Integration Requirements

### Existing Technology Stack

> The table below is the **target** stack the architecture docs prescribe. Per the locked version
> policy, packages are installed at `@latest` and the *actual* installed versions reconciled back into
> `tech-stack.md` in Epic 5 (FR16/NFR8). Treat the versions here as the documented intent, not a pin.

| Layer | Technology | Documented Version (to verify on install) |
| --- | --- | --- |
| Runtime | Node.js | `>=22.13.0` (installed locally: v24.13.1) |
| Language | TypeScript (ESM, strict) | `target ES2022`, `module ES2022`, `moduleResolution bundler`, `noEmit` |
| Framework | `@mastra/core` | install `@latest` (docs currently say `1.36.0` — to reconcile) |
| Schemas | `zod` | `^4` |
| CLI (dev dep) | `mastra` | `@latest` (`mastra dev`/`build`/`start`) |
| Node typings (dev dep) | `@types/node` | `@latest` |
| Default storage | `@mastra/libsql` (`LibSQLStore`, `file:./...`) | `@latest` (Epic 2) |
| Observability store | `@mastra/duckdb` (`DuckDBStore`, `observability` domain) | `@latest` (Epic 2) |
| Memory | `@mastra/memory` (`Memory`) | `@latest` (Epic 4) |
| Observability | `@mastra/observability` (`Observability`, exporters, `SensitiveDataFilter`) | `@latest` (Epic 3) |
| Logging | `@mastra/loggers` (`PinoLogger`) | `@latest` (Epic 3) |
| Evals | `@mastra/evals` (scorers) | `@latest` (Epic 4) |
| Editor | `@mastra/editor` (`MastraEditor`) | `@latest` (Epic 4) |
| Workspace/sandbox | `Workspace`/`LocalFilesystem`/`LocalSandbox` from `@mastra/core/workspace` | verify ships with installed core (FR11) |
| Package manager | npm (`package-lock.json` committed) | — |

### Integration Approach

**Initialization strategy.** The official Mastra manual-install path is followed (the `mastra` skill's
"Automatic setup / manual installation"): create `package.json` deps/scripts, `tsconfig.json`,
`.env.example`, the `src/mastra/{index,agents,tools}.ts` files, then `mastra dev`. The interactive
`npm create mastra@latest` CLI is **not** used — the repo already exists with content that the CLI's
scaffolding could clobber; files are added by hand (or via the skill's automatic-setup steps) so the
existing `docs/`/skills tree is never touched.

**Verbatim scaffolding (from the manual-install guide / `mastra` skill).** The following are the
reference shapes the implementation starts from (exact code verified against the installed package at
implementation time, per FR11):

- `tsconfig.json` — `{ compilerOptions: { target: "ES2022", module: "ES2022", moduleResolution:
  "bundler", esModuleInterop: true, forceConsistentCasingInFileNames: true, strict: true, skipLibCheck:
  true, noEmit: true, outDir: "dist" }, include: ["src/**/*"] }`.
- `package.json` scripts — `{ "dev": "mastra dev", "build": "mastra build", "start": "mastra start" }`.
- `src/mastra/tools/weather-tool.ts` — a `createTool({ id, description, inputSchema, outputSchema,
  execute })` with zod schemas.
- `src/mastra/agents/weather-agent.ts` — an `Agent({ id, name, instructions, model, tools })` whose
  `model` is a provider-agnostic `"provider/model-name"` string (validated via the model router).
- `src/mastra/index.ts` — `export const mastra = new Mastra({ agents: { weatherAgent } })`, extended
  additively in later epics with `{ storage, logger, observability, scorers, editor }`.

**Layering order (phased, dependency-driven).** The minimal foundation (FR1–FR11) is stood up and
verified *first* and in isolation; storage (FR12), observability+logging (FR13), and memory+evals+editor
(FR14/FR15) are each added on top of an already-green foundation and re-verified independently, so a
failure in any layer is isolated to its epic. Docs reconciliation (FR16) runs last, once the real
versions and layout are settled.

**Verification seam.** Verification is `tsc --noEmit` (type-check) + `mastra build` (bundler) + a manual
Studio smoke test (`mastra dev`, invoke the example agent, confirm a trace). No automated test runner is
introduced (Out of Scope); the verification procedure is documented for repeatability (FR17).

### Code Organization and Standards

- **File layout:** strictly per `source-tree.md` — application code under `src/mastra/`, one file per
  agent/tool/workflow/scorer, generated DBs under `src/mastra/public/` (never authored, always
  git-ignored).
- **Naming:** kebab-case `<name>-agent.ts` / `<name>-tool.ts` / `<name>-workflow.ts` /
  `<domain>-scorer.ts`; named const exports (no default exports).
- **Registration:** `src/mastra/index.ts` is the single composition root; workflows, agents, scorers,
  storage, logger, observability, and editor register there. Registration is **additive** — adding a
  module never changes an existing entry. Tools are imported directly into their consuming agent/workflow
  (`tools: { weatherTool }`), not registered on the instance.
- **Schemas:** zod (`^4`) on every tool/step input and output and for agent structured output.
- **Imports:** relative, extension-less (bundler resolution); ESM only.

### Deployment and Operations

- **Local runtime:** `mastra dev` (Studio at `localhost:4111`) for development; `mastra build` then
  `mastra start` for a built run. Production hosting/CI is Out of Scope.
- **Configuration:** all runtime config via `.env` (documented in `.env.example`); `MASTRA_PLATFORM_
  ACCESS_TOKEN` optionally enables the platform observability exporter (FR13) when present.
- **Generated artifacts:** the LibSQL/DuckDB/memory DB files materialize under `src/mastra/public/` at
  runtime and are git-ignored; they are not part of the committed tree.
- **Rollback:** because the change is additive net-new files plus additive `package.json` edits, rollback
  is a single `git revert` of the bootstrap PR (and `rm -rf node_modules .mastra src/mastra/public`),
  returning the repo to its docs/skills-only state with no residual coupling.

### Risk Assessment and Mitigation

- **Technical debt (the doc/runtime mismatch):** the architecture docs and the develop-story PRD describe
  a runtime that does not exist. *Mitigation:* this PRD is precisely the paydown; FR16/NFR8 force the
  docs to follow the lockfile, and FR11/CR5 force the develop-story assumptions to be re-verified rather
  than trusted.
- **Version-divergence risk (`@latest` vs documented `1.36.0`):** installing `@latest` may yield a
  `@mastra/core` whose API differs from the operators the develop-story PRD "verified" against `1.36.0`
  (e.g. a renamed operator, a moved `workspace` export, a changed constructor). *Mitigation:* the FR11
  verification spike runs the operator checklist against the installed version *before* the foundation is
  declared done; any gap is captured and reconciled in Epic 5 (FR16) with a flagged follow-up on the
  develop-story PRD — and, if the divergence is severe, the team may elect to pin to a known-good version
  instead (the policy decision is surfaced, not silently absorbed).
- **CommonJS/module-resolution risk:** wrong `tsconfig.json` `module`/`moduleResolution` causes Mastra
  resolution errors. *Mitigation:* CR3 mandates the exact ES2022/bundler shape; NFR1 gates on a clean
  `tsc --noEmit`.
- **Toolchain collision risk:** new `src/`/`tsconfig.json`/`node_modules` could interfere with the
  skills toolchain. *Mitigation:* NFR3/CR1 forbid touching the existing toolchain; the manual (not CLI)
  install avoids scaffolder clobbering.
- **Secret-leak risk:** provider keys could be committed or appear in traces. *Mitigation:* FR8/FR9/NFR6
  (`.env` git-ignored, `.env.example` only, `SensitiveDataFilter` on spans).
- **Provider-availability risk:** a documented model string may be invalid/unavailable at run time.
  *Mitigation:* FR7 mandates validation via the model router (`provider-registry.mjs`) at implementation
  time; provider-agnostic config means swapping providers is an `.env` + model-string change.

---

## Epic and Story Structure

### Complexity Assessment (6-signal rubric)

| Signal | Present? | Rationale |
| --- | --- | --- |
| Domain breadth | ✅ | Spans config/build, storage, observability/logging, memory/evals/editor, and docs reconciliation — 5 distinct concerns. |
| Parallelism opportunity | ✅ | Once the foundation is green, storage, observability, and memory/evals/editor are largely independent layers. |
| Story volume | ✅ | ~15 stories across the five areas (target 3–6 per epic). |
| Dependency isolation | ✅ | Each capability layers onto the foundation and is independently verifiable; the foundation is the only hard prerequisite. |
| Risk isolation | ✅ | The high-risk work (install `@latest` + operator verification + version reconciliation) is isolated to the foundation epic and the reconciliation epic. |
| Timeline variance | ✅ | The foundation is urgent (unblocks the develop-story PRD); later layers are valuable but not blocking. |

**Score: 6/6 → multiple epics.** Matches the locked phased breakdown. Five epics, each delivering an
independently verifiable, deployable increment of the runtime.

### Epic List

- **Epic 1 — Mastra Runtime Foundation:** dependencies (`@latest`), TS/ESM config, `.env.example`,
  `.gitignore`, `src/mastra/` composition root, example weather agent/tool, lifecycle scripts, operator
  verification, and a green Studio smoke test. *(FR1–FR11, NFR1–NFR7, NFR9, CR1–CR5)*
- **Epic 2 — Composite Storage:** `MastraCompositeStore` (LibSQL default + DuckDB `observability`
  domain), registered on the instance, DBs git-ignored. *(FR12)*
- **Epic 3 — Observability & Logging:** `@mastra/observability` exporters + `SensitiveDataFilter` +
  `PinoLogger`, with the example agent's traces visible. *(FR13, NFR7)*
- **Epic 4 — Memory, Evals & Editor:** `@mastra/memory` on the example agent, a `@mastra/evals` scorer
  module, and `MastraEditor`. *(FR14, FR15)*
- **Epic 5 — Docs Reconciliation & Verification:** reconcile `tech-stack.md`/`source-tree.md` to the real
  install, flag invalidated develop-story assumptions, and capture the repeatable verification
  procedure. *(FR16, FR17, NFR8)*

**Cross-epic dependency map:** Epic 1 is the spine — Epics 2, 3, and 4 each depend only on Epic 1 and may
proceed in parallel after it (Epic 3 lightly benefits from Epic 2's store for the storage exporter, but
can wire the platform/console exporter independently). Epic 5 depends on Epics 1–4 being installed
(needs the real versions and final layout to reconcile against).

---

## Epic Details

### Epic 1 — Mastra Runtime Foundation

**Goal:** Stand up a minimal but complete, Studio-verifiable Mastra runtime in the repo, on top of which
every later capability layers. Delivers the first moment `syntact` can actually run an agent.

**Integration note:** every story is net-new file creation plus additive `package.json` edits; existing
docs/skills are untouched (NFR3/CR1). Rollback for the whole epic is a single revert of its PR.

#### Story 1.1 — Dependencies, scripts & engines

*As a framework maintainer, I want the Mastra runtime and TS toolchain installed with lifecycle scripts,
so that the repo has a real, lockfile-pinned dependency graph.*

- **AC1:** `mastra` (dev), `@mastra/core`, `zod@^4`, `typescript` (dev), `@types/node` (dev) are
  installed at `@latest` and recorded in `package.json` + a committed `package-lock.json`.
- **AC2:** `package.json` exposes `dev`/`build`/`start` scripts (FR2) and an `engines` field
  `node: ">=22.13.0"` (FR3); `"type": "module"` is preserved.
- **AC3:** `npm install` on a clean checkout completes with no errors (NFR5).
- **IV1:** `skills-config.yaml`, `skills-lock.json`, and the `.claude/`/`.agents/` trees are byte-for-byte
  unchanged (NFR3/CR1).
- **IV2:** the pre-existing stub `test` script and all `package.json` metadata fields are preserved (only
  additive edits).
- **IV3:** `package-lock.json` resolves and the install is reproducible (NFR5).
- **Rollback:** revert the `package.json`/lockfile change; `rm -rf node_modules`.

#### Story 1.2 — TypeScript & ESM configuration

*As a maintainer, I want a strict ESM `tsconfig.json`, so that Mastra's bundler resolution works and code
type-checks cleanly.*

- **AC1:** `tsconfig.json` matches CR3 exactly (`target`/`module` `ES2022`, `moduleResolution bundler`,
  `strict`, `esModuleInterop`, `forceConsistentCasingInFileNames`, `skipLibCheck`, `noEmit`, `outDir
  dist`, `include ["src/**/*"]`).
- **AC2:** `tsc --noEmit` runs clean against an (initially empty) `src/` (NFR1).
- **AC3:** no CommonJS settings are present (FR4/NFR2).
- **IV1:** the config does not alter how the skills toolchain reads the repo (CR1).
- **Rollback:** delete `tsconfig.json`.

#### Story 1.3 — Environment & gitignore

*As a maintainer, I want documented env vars and a gitignore, so that secrets and runtime artifacts never
get committed.*

- **AC1:** `.env.example` enumerates provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`,
  `GOOGLE_GENERATIVE_AI_API_KEY`) (FR7/FR8) with comments on the model-router string format.
- **AC2:** `.gitignore` excludes `node_modules/`, `.env`, `.mastra/`, `dist/`, and
  `src/mastra/public/{*.db,*.duckdb,*-memory.db}` (FR9).
- **AC3:** no real `.env` is committed (NFR6).
- **IV1:** no existing tracked file becomes ignored by the new `.gitignore` (verify `git status` /
  `git check-ignore` against the current tree).
- **Rollback:** delete `.env.example`/`.gitignore`.

#### Story 1.4 — Composition root & example agent/tool

*As a maintainer, I want the `src/mastra/` root with a working example agent, so that the install is
end-to-end verifiable.*

- **AC1:** `src/mastra/{index.ts,agents/weather-agent.ts,tools/weather-tool.ts}` exist per the
  manual-install shapes (FR5/FR6); the weather tool uses zod input/output schemas.
- **AC2:** the agent's `model` is a provider-agnostic `"provider/model-name"` string validated via the
  model router (`provider-registry.mjs`) (FR7).
- **AC3:** `index.ts` exports `mastra` with the example agent registered, additively (FR5/FR10).
- **AC4:** `tsc --noEmit` is clean (NFR1) and imports are extension-less ESM (NFR2/CR2).
- **IV1:** file naming/layout conforms to `source-tree.md` (kebab-case, named exports) (CR2).
- **Rollback:** delete `src/mastra/`.

#### Story 1.5 — Operator/version verification spike

*As a maintainer, I want to confirm the installed `@mastra/core` exposes the operators downstream PRDs
need, so that we discover divergence now, not mid-implementation.*

- **AC1:** the installed `@mastra/core` version is recorded; the operator checklist of FR11
  (`stateSchema`/`setState`, `.branch`, `.dountil`, `.map`, `suspend`/`run.resume`, agent
  `structuredOutput`, `createRunAsync`, `@mastra/core/workspace` exports) is checked against the embedded
  docs/types and each marked present/absent/changed.
- **AC2:** any divergence from the develop-story PRD's `1.36.0` assumptions is written up as a reconcile
  item for Epic 5 (FR16/CR5).
- **AC3:** if a divergence is severe enough to break the develop-story design, a pin-vs-`@latest`
  recommendation is surfaced for a human decision (not silently absorbed).
- **IV1:** the existing `prd.develop-story-workflow` PRD file is unmodified by this spike (findings live
  in this PRD's reconcile list / the Epic 5 story).
- **Rollback:** n/a (analysis only).

#### Story 1.6 — Studio smoke test & foundation sign-off

*As a maintainer, I want a green Studio run, so that "the runtime works" is proven, not assumed.*

- **AC1:** `mastra build` succeeds and `mastra dev` launches Studio on `localhost:4111` (NFR4) with a
  populated `.env`.
- **AC2:** the example agent is listed and invocable in Studio, returning a response (FR17).
- **AC3:** the verification steps (`npm install` → `tsc --noEmit` → `mastra build` → `mastra dev` →
  invoke) are captured as a repeatable procedure (carried to Story 5.3 for `README`/`AGENTS.md`).
- **IV1:** booting Studio does not write into `docs/`/`.claude/`/`.agents/`; only `.mastra/` and
  `src/mastra/public/` (git-ignored) are created (NFR3).
- **Rollback:** `rm -rf .mastra src/mastra/public`.

### Epic 2 — Composite Storage

**Goal:** Add the `MastraCompositeStore` (LibSQL default + DuckDB observability domain) the architecture
docs prescribe and the develop-story PRD's snapshot persistence depends on.

#### Story 2.1 — Install & wire LibSQL default store

- **AC1:** `@mastra/libsql` installed at `@latest`; a `LibSQLStore` (`file:./...` under
  `src/mastra/public/`) is configured as the default store and registered on the instance (FR12/FR10).
- **AC2:** `tsc --noEmit` clean (NFR1); the DB file is git-ignored (FR9).
- **IV1:** the three nonexistent-but-documented downstream needs aside, the example agent still loads and
  runs in Studio with the store attached (NFR4) — registration is additive (CR2).
- **IV2:** no existing instance entry is mutated (additive registration).
- **Rollback:** remove the store registration + dep; `rm -f src/mastra/public/*.db`.

#### Story 2.2 — Add DuckDB observability-domain store (composite)

- **AC1:** `@mastra/duckdb` installed at `@latest`; a `DuckDBStore` is bound to the `observability`
  domain inside a `MastraCompositeStore` alongside the LibSQL default, per `tech-stack.md` (FR12).
- **AC2:** the composite store loads cleanly in Studio; generated `*.duckdb` is git-ignored (FR9).
- **IV1:** the example agent and the LibSQL default keep working unchanged (NFR4/NFR5).
- **Rollback:** revert to the LibSQL-only store (Story 2.1 state).

### Epic 3 — Observability & Logging

**Goal:** Make runtime activity observable and auditable — the traces NFR7 and the develop-story PRD's
audit trail rely on.

#### Story 3.1 — Observability exporters + SensitiveDataFilter

- **AC1:** `@mastra/observability` installed; `Observability` configured with `MastraStorageExporter`
  (and `MastraPlatformExporter` gated on `MASTRA_PLATFORM_ACCESS_TOKEN`) and a `SensitiveDataFilter`,
  registered on the instance (FR13).
- **AC2:** invoking the example agent emits step/agent traces visible in Studio / the exporter (NFR7).
- **AC3:** no secret appears in any span (SensitiveDataFilter verified) (NFR6).
- **IV1:** the example agent and stores keep working unchanged; registration is additive (NFR5/CR2).
- **Rollback:** remove the observability registration + dep.

#### Story 3.2 — PinoLogger

- **AC1:** `@mastra/loggers` installed; a `PinoLogger` is configured on the instance (FR13).
- **AC2:** structured logs appear on `mastra dev`; `tsc --noEmit` clean (NFR1).
- **IV1:** prior behavior unchanged (NFR5).
- **Rollback:** remove the logger registration + dep.

### Epic 4 — Memory, Evals & Editor

**Goal:** Complete the documented capability set — per-agent memory, eval scorers, and the editor.

#### Story 4.1 — Per-agent Memory

- **AC1:** `@mastra/memory` installed; `Memory` attached to the example agent (or a documented pattern),
  its backing store git-ignored (FR14/FR9).
- **AC2:** a multi-turn interaction in Studio demonstrates memory; `tsc --noEmit` clean (NFR1).
- **IV1:** the example agent still loads/runs; registration additive (NFR5/CR2).
- **Rollback:** detach memory + remove dep; `rm -f src/mastra/public/*-memory.db`.

#### Story 4.2 — Evals/scorers module

- **AC1:** `@mastra/evals` installed; a `src/mastra/scorers/<domain>-scorer.ts` module exists and is
  registered on the instance (FR15), per `source-tree.md` naming.
- **AC2:** the scorer is visible/runnable in Studio; `tsc --noEmit` clean (NFR1).
- **IV1:** prior behavior unchanged; registration additive (NFR5/CR2).
- **Rollback:** remove the scorer module + registration + dep.

#### Story 4.3 — MastraEditor

- **AC1:** `@mastra/editor` installed; `MastraEditor` configured on the instance (FR15).
- **AC2:** the editor loads in Studio; `tsc --noEmit` clean (NFR1).
- **IV1:** prior behavior unchanged (NFR5).
- **Rollback:** remove the editor registration + dep.

### Epic 5 — Docs Reconciliation & Verification

**Goal:** Make the documentation tell the truth — versions follow the lockfile, the layout follows the
disk, and downstream assumptions are reconciled — and lock in a repeatable verification procedure.

#### Story 5.1 — Reconcile `tech-stack.md` to the real install

- **AC1:** every version row in `tech-stack.md` matches the committed `package-lock.json` (FR16/NFR8),
  replacing the aspirational `@mastra/core 1.36.0` pin and any other drifted versions.
- **AC2:** the "pinned 1.36.0" narrative is updated to reflect the actual policy/version that landed.
- **IV1:** no version statement in `tech-stack.md` contradicts the lockfile (NFR8).
- **Rollback:** revert the doc edit.

#### Story 5.2 — Reconcile `source-tree.md` & flag develop-story divergences

- **AC1:** `source-tree.md` matches the directory layout actually created (FR16).
- **AC2:** any develop-story PRD assumption invalidated by the installed version (from Story 1.5) is
  flagged with a recommended follow-up — appended to this PRD's reconcile list and/or raised as an issue;
  the develop-story PRD is **not** silently edited here (CR5).
- **IV1:** the existing `prd.develop-story-workflow` PRD remains a separate, owner-reviewed artifact.
- **Rollback:** revert the doc edit.

#### Story 5.3 — Verification procedure in README/AGENTS

- **AC1:** the repeatable verification procedure (`npm install` → `tsc --noEmit` → `mastra build` →
  `mastra dev` → invoke example agent) is documented in `README.md` and/or `AGENTS.md` (FR17).
- **AC2:** a fresh clone following the procedure yields a runnable runtime (NFR5).
- **IV1:** doc-only change; runtime untouched.
- **Rollback:** revert the doc edit.

---

## Reconcile Findings

> **Purpose.** The living destination for divergence findings surfaced by the **FR11 operator/version
> verification spike (Story 1.5)** and consumed by **Epic 5** (Story 5.1 version reconcile, Story 5.2
> `source-tree.md` reconcile & develop-story flagging). Story 1.5 appends here; the develop-story PRD is
> **not** edited (CR5/IV1). Each entry is one divergence vs the documented `1.36.0` assumptions, tagged
> with its destination story and — where breaking — a pin-vs-`@latest` recommendation for a human.

### Operator Verification (Story 1.5)

_Installed `@mastra/core` version: **1.37.1** (from `package-lock.json`). PRD documented assumption: `1.36.0`. Delta: one minor version ahead. Recorded 2026-06-01._

> **Update (2026-06-04):** the committed lockfile now resolves `@mastra/core` to **1.38.0** (Story 5.1
> landed the `^1.38.0` bump); `tech-stack.md` is the authoritative current version. The `1.37.1` figures
> in the tables below are the as-recorded Story 1.5 findings (2026-06-01), retained for audit — the
> operator verdicts (7/8 present, 1 non-breaking rename, zero breaking) still hold at 1.38.0.

| Operator / export | Verdict | Doc/type citation | Destination | Breaking? + pin-vs-`@latest` note |
| --- | --- | --- | --- | --- |
| `stateSchema` / `setState` | ✅ **Present** | `dist/docs/references/docs-workflows-workflow-state.md`; `dist/workflows/workflow.d.ts` | 5.2 | Not breaking. API identical to 1.36.0 assumption: `stateSchema` on workflow + step; `setState()` async in `execute`. |
| `.branch` | ✅ **Present** | `dist/docs/references/reference-workflows-workflow-methods-branch.md` | 5.2 | Not breaking. API identical: `workflow.branch([[conditionFn, step], ...])`. |
| `.dountil` | ✅ **Present** | `dist/docs/references/reference-workflows-workflow-methods-dountil.md` | 5.2 | Not breaking. API identical: `workflow.dountil(step, conditionFn)`. |
| `.map` | ✅ **Present** | `dist/docs/references/reference-workflows-workflow-methods-map.md` | 5.2 | Not breaking. API identical; additionally exposes declarative `mapVariable()` form (additive). |
| `suspend` / `run.resume` | ✅ **Present** | `dist/docs/references/docs-workflows-suspend-and-resume.md`; `reference-workflows-run-methods-resume.md` | 5.2 | Not breaking. `suspend()` in step `execute`; `run.resume({ step, resumeData })` — API identical. |
| agent `structuredOutput` (→ `result.object`) | ✅ **Present** | `dist/docs/references/docs-agents-structured-output.md` | 5.2 | Not breaking. `agent.generate('...', { structuredOutput: { schema: z.object({…}) } })`; result at `response.object` — confirmed. |
| `createRunAsync` | ⚠️ **Changed** | `dist/workflows/workflow.d.ts`; `CHANGELOG.md`; `reference-workflows-workflow-methods-create-run.md`; `reference-workflows-run-methods-startAsync.md` | 5.1, 5.2 | **Non-breaking (renamed/moved).** `createRunAsync` was a transient name in v0.17.x; in 1.37.1 it is `workflow.createRun()` (returns a `Run` object, same semantics) + `run.startAsync()` (fire-and-forget, returns `{ runId }`). PRD and develop-story skill text that references `createRunAsync` should be updated to `createRun()` + `run.startAsync()`. No pin needed — the split API is richer, not missing. |
| `Workspace` / `LocalFilesystem` / `LocalSandbox` (`@mastra/core/workspace`) | ✅ **Present** | `workspace.d.ts`; `reference-workspace-workspace-class.md`; `reference-workspace-local-filesystem.md`; `reference-workspace-local-sandbox.md` | 5.2 | Not breaking. All three exported from `@mastra/core/workspace`; added in `@mastra/core@1.1.0` so present well before 1.36.0 baseline. |

**Version row** (for Story 5.1):

| Item | Finding | Destination |
| --- | --- | --- |
| `@mastra/core` installed version | **1.38.0** (Story 5.1 landed the `^1.38.0` bump; `1.37.1` was the original 2026-06-01 finding) | Story 5.1 — ✅ reconciled in `tech-stack.md` |

**Summary:** 7 of 8 FR11 operators **present** with identical APIs. 1 operator **changed** (non-breaking rename: `createRunAsync` → `createRun()` + `run.startAsync()`). Zero breaking divergences. No pin-vs-`@latest` escalation required — `@latest` is safe to retain. Develop-story PRD references to `createRunAsync` should be updated in Epic 5 / Story 5.2.

_Findings recorded by Story 1.5 — 2026-06-01._

### Develop-story flagging (Story 5.2)

_Re-confirmed against the committed lockfile (`@mastra/core` resolves **1.38.0** — verified via
`git show HEAD:package-lock.json`; Story 5.1 landed the `^1.38.0` bump) on 2026-06-03 — the Story 1.5
verdicts still hold (7/8 operators present, 1 changed, zero breaking). NB: the **Version row** above still
reads `1.37.1`; that row is corrected by **Story 5.1** (version-row reconcile in `tech-stack.md`), not by
this story._

The one operator divergence Story 1.5 surfaced is flagged here as a recommended follow-up on the
develop-story PRD. Per **CR5**, `prd.develop-story-workflow.md` is owner-reviewed and is **not** edited by
this story — the follow-up is recorded here and raised as a GitHub issue.

| Divergence | Recommended follow-up (owner-reviewed; out of Epic 5 scope per CR5) | Affected file (read-only) |
| --- | --- | --- |
| `createRunAsync` → `createRun()` + `run.startAsync()` (non-breaking rename/split; `createRunAsync` was a transient v0.17.x name) | Update the references to `workflow.createRun()` (returns a `Run`) + `run.startAsync()` (returns `{ runId }`) | `prd.develop-story-workflow.md` lines 286, 323, 361, 483, 616, 770 (plus a historical change-log mention at line 176) |

_Recorded by Story 5.2 — 2026-06-03._

---

## Checklist Results

**Validation:** `pm-checklist` (comprehensive mode), 2026-06-01. **Decision: ✅ READY FOR ARCHITECT.**

- **Overall completeness:** ~94% (N/A-by-design categories weighted out).
- **MVP scope:** Just Right (phased; Epic 1 foundation is truly minimal).
- **Readiness:** Ready for architecture phase. No blockers; no HIGH issues.

| Category | Status | Notes |
| --- | --- | --- |
| 1. Problem Definition & Context | PASS | Market/user-research checks N/A (internal tooling). |
| 2. MVP Scope Definition | PASS | Phased MVP + 8-item Out-of-Scope with rationale. |
| 3. User Experience Requirements | N/A | Headless; Studio is framework-provided (documented). |
| 4. Functional Requirements | PASS | 17 capability-focused, traceable, testable FRs. |
| 5. Non-Functional Requirements | PASS | SMART NFRs; perf/availability documented as N/A. |
| 6. Epic & Story Structure | PASS | 6/6 complexity; 5 epics, ~15 stories with IV + rollback. |
| 7. Technical Guidance | PASS | Architect prompt, risk register, pin-vs-`@latest` decision framework. |
| 8. Cross-Functional Requirements | PASS (scoped) | Data/integration minimal by design (CR1/CR5). |
| 9. Clarity & Communication | PASS | Versioned, structured; no diagram (judged not justified). |

**Issues addressed during validation:**

- *(MEDIUM, fixed)* Performance and reliability NFRs were implicitly absent; now **explicitly marked
  considered-and-N/A** for a local-runtime foundation PRD (see the note under Non-Functional
  Requirements).
- *(LOW, fixed)* Added an explicit **Success Metrics** list (boots / invocable / type-clean / builds /
  reproducible / doc-truthful / non-destructive) to sharpen the architect's done-definition.

**Remaining LOW (optional):** a 5-box epic-dependency diagram — judged not justified (prose conveys the
spine + parallel-layers + reconcile structure clearly); add on request.

**Self-checks confirmed:** measurability (concrete NFR conditions, no vague adjectives), no harmful
implementation leakage (named tech *is* the mandated capability), full FR→Goal traceability, and
compatibility coverage (CR1–CR5 + per-story IV/rollback; the `@latest`-vs-`1.36.0` divergence has an
explicit FR11 verification and FR16 reconciliation path).

---

## Next Steps

### Architect Prompt

> **Context:** `syntact` is a docs/skills-only repo whose architecture docs and the
> `prd.develop-story-workflow` PRD assume a Mastra runtime that does not yet exist on disk. This PRD
> (`docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md`) bootstraps that runtime in
> five phased epics.
>
> **Your task (integration-focused architecture):** Produce the foundation architecture for standing up
> the Mastra runtime, emphasizing **integration with the existing repo and downstream PRD**, not a
> greenfield design. Specifically:
> 1. Confirm the exact install order and the precise `Mastra({...})` composition for each phase (Epics
>    1→4), keeping every step **additive** to `src/mastra/index.ts`.
> 2. Define the operator-verification procedure (FR11/Story 1.5) against the installed `@mastra/core`
>    `@latest`, and the decision rule for pin-vs-`@latest` if it diverges from the develop-story PRD's
>    `1.36.0` operator assumptions (CR5).
> 3. Specify the composite-store wiring (LibSQL default + DuckDB observability domain), the observability
>    exporter/`SensitiveDataFilter`/`PinoLogger` wiring, and memory/evals/editor registration — each as
>    an isolated, independently-verifiable layer.
> 4. Define the verification gates (`tsc --noEmit`, `mastra build`, Studio smoke test) and the rollback
>    procedure per epic.
> 5. Call out any reconciliation the install forces on `tech-stack.md`/`source-tree.md` and the
>    develop-story PRD (FR16).
>
> **Constraints:** ESM/ES2022/bundler/no-emit TS only (CR3); additive, non-destructive to the
> docs/skills toolchain (NFR3/CR1); Gitflow + Conventional Commits (CR4/NFR9); secret hygiene (NFR6);
> versions install at `@latest` then reconcile (NFR8). Verify every Mastra API against the installed
> package's embedded docs — not memory or skill text — before specifying it.

### UX Expert Prompt

**Not applicable** — headless framework; the only UI is the framework-provided Mastra Studio (see *UI
Enhancement Goals*). No UX Expert handoff.

### Integration Testing & Rollback Guidance

- **Integration verification:** after each epic, run the verification gate (`tsc --noEmit` + `mastra
  build` + Studio smoke test) and confirm the per-story IV checks (existing toolchain untouched,
  registration additive, prior agents/stores still load).
- **Gradual rollout:** the phased epics *are* the gradual rollout — ship and verify the foundation
  before any storage/observability/memory layer; each layer is a separately revertible PR.
- **Rollback:** every story documents its rollback; the whole initiative reverts cleanly because it is
  net-new files plus additive `package.json` edits — `git revert` the PR(s) and `rm -rf node_modules
  .mastra src/mastra/public` returns the repo to its current docs/skills-only state.
- **Monitoring existing functionality:** the "existing functionality" is the docs/skills toolchain;
  confirm `skills-config.yaml`/`skills-lock.json` and `.claude/`/`.agents/` are unchanged after each
  epic (NFR3/CR1).

---

## Handoff

This PRD is **documentation only** — no implementation has been started. To proceed:

1. Run `pm-checklist` to validate the PRD and populate the *Checklist Results* section.
2. Invoke **`/create-epic`** (or `/shard-prd` then `/create-epics-from-shards`) to generate the epic
   files — epic numbers are assigned from the global registry (`docs/development/epic-registry.md`); the
   "Epic 1–5" labels here are relative.
3. Hand the *Architect Prompt* above to the architecture phase for the foundation design.

Do **not** begin implementation from this document; it is a planning artifact.
