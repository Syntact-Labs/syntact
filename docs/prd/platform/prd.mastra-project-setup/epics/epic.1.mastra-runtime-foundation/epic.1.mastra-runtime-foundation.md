---
epic_number: 1
title: "Mastra Runtime Foundation"
domain: "platform"
status: "✅ Complete"
priority: "Critical"
estimated_stories: 6
completion_percentage: 100
dependencies: []
created: 2026-06-01
target_completion: 2026-06-15
last_reviewed: 2026-06-01
prd_source: "prd.mastra-project-setup.md"
github_issue: 1
---

# Epic 1: Mastra Runtime Foundation - Brownfield Enhancement

## Epic Goal

Stand up a minimal but complete, Studio-verifiable Mastra runtime inside the `syntact` docs/skills
repository — dependencies, strict ESM/TS config, the `src/mastra/` composition root, and one working
example agent — so the project can actually run an agent for the first time and every later capability
(storage, observability, memory/evals/editor) has a green foundation to layer onto. This is the spine
that unblocks the downstream `prd.develop-story-workflow` PRD.

## Epic Description

**Existing System Context:**

- Current relevant functionality: `syntact` is today a **documentation- and skills-only scaffold** — a
  `package.json` with `"type": "module"`, no dependencies, no `src/`, no `tsconfig.json`, no `.env`. The
  load-bearing assets are the `docs/` tree, the agent-skills toolchain under `.claude/`/`.agents/`,
  `skills-config.yaml`, and `skills-lock.json`.
- Technology stack: target is Node ≥22.13.0, TypeScript (ESM/ES2022/bundler/strict), `@mastra/core` +
  `mastra` CLI + `zod@^4`, installed at `@latest` (the `tech-stack.md` `1.36.0` pin is aspirational and
  reconciled later in Epic 5).
- Integration points: additive `package.json` edits (deps/scripts/engines), a new `src/mastra/` tree, and
  new config files — all net-new alongside the untouched docs/skills toolchain. The architecture concept
  docs (`tech-stack.md`, `source-tree.md`, `coding-standards.md`) define the conventions this epic must
  conform to.

**Enhancement Details:**

- What's being added/changed: the Mastra runtime toolchain (FR1), lifecycle scripts + `engines` (FR2/FR3),
  a strict ESM `tsconfig.json` (FR4), `.env.example` + `.gitignore` (FR7–FR9), the `src/mastra/`
  composition root with an example weather agent/tool (FR5/FR6/FR10), an operator/version verification
  spike (FR11), and a Studio smoke test that proves the runtime end-to-end (FR17).
- How it integrates: purely additive — net-new files plus additive `package.json` edits. No existing
  docs/skills content is modified (NFR3/CR1). `src/mastra/index.ts` is the single, additively-extended
  composition root.
- Success criteria: `mastra dev` launches Studio on `localhost:4111`, the example agent is listed and
  invocable, `tsc --noEmit` is clean, `mastra build` succeeds, and a fresh clone + `npm install` (Node
  ≥22.13.0) reproduces it — with the docs/skills toolchain byte-for-byte unchanged.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** Organize by user value, not technical layers.
- **No Forward Dependencies:** Stories must NOT depend on future stories within the epic. Each must be independently completable.
- **Incremental Technical Setup:** Create infrastructure ONLY in the story that first needs them.

> **Note on size:** this epic carries 6 stories (above the usual 1–3 guideline) because it is the
> indivisible "minimal runnable runtime" increment carried verbatim from the source PRD — the foundation
> all other epics depend on. Each story is small, independently verifiable, and individually revertible.

### Stories Overview

| Story | Status         | Priority | Description                                                              |
| ----- | -------------- | -------- | ------------------------------------------------------------------------ |
| 1.1   | ✅ Complete     | High     | Dependencies, scripts & engines — install the runtime + TS toolchain     |
| 1.2   | ✅ Complete       | High     | TypeScript & ESM configuration — strict ESM/ES2022/bundler `tsconfig`    |
| 1.3   | ✅ Complete | High     | Environment & gitignore — `.env.example` provider keys + `.gitignore`    |
| 1.4   | ✅ Complete | High     | Composition root & example agent/tool — `src/mastra/` + weather agent    |
| 1.5   | ✅ Complete | Medium   | Operator/version verification spike — verify installed `@mastra/core`    |
| 1.6   | ✅ Complete | High     | Studio smoke test & foundation sign-off — prove the runtime end-to-end   |

### Story 1.1: Dependencies, scripts & engines

As a framework maintainer,
I want the Mastra runtime and TS toolchain installed with lifecycle scripts,
So that the repo has a real, lockfile-pinned dependency graph.

**Acceptance Criteria:**

- **AC1:** `mastra` (dev), `@mastra/core`, `zod@^4`, `typescript` (dev), `@types/node` (dev) are installed
  at `@latest` and recorded in `package.json` + a committed `package-lock.json`. (FR1)
- **AC2:** `package.json` exposes `dev`/`build`/`start` scripts (FR2) and an `engines` field
  `node: ">=22.13.0"` (FR3); `"type": "module"` is preserved.
- **AC3:** `npm install` on a clean checkout completes with no errors. (NFR5)

**Integration Verification:**

- **IV1:** `skills-config.yaml`, `skills-lock.json`, and the `.claude/`/`.agents/` trees are
  byte-for-byte unchanged. (NFR3/CR1)
- **IV2:** the pre-existing stub `test` script and all `package.json` metadata fields are preserved (only
  additive edits). (NFR3)
- **IV3:** `package-lock.json` resolves and the install is reproducible. (NFR5)

**Rollback:** revert the `package.json`/lockfile change; `rm -rf node_modules`.

### Story 1.2: TypeScript & ESM configuration

As a maintainer,
I want a strict ESM `tsconfig.json`,
So that Mastra's bundler resolution works and code type-checks cleanly.

**Acceptance Criteria:**

- **AC1:** `tsconfig.json` matches CR3 exactly — `target`/`module` `ES2022`, `moduleResolution bundler`,
  `strict`, `esModuleInterop`, `forceConsistentCasingInFileNames`, `skipLibCheck`, `noEmit`,
  `outDir dist`, `include ["src/**/*"]`. (FR4/CR3)
- **AC2:** `tsc --noEmit` type-checks clean once `src/` is populated (Story 1.4); pre-1.4, with no `.ts` files under `src/`, `tsc` reports `TS18003: No inputs were found` — the expected, acceptable result for this story. (NFR1)
- **AC3:** no CommonJS settings are present. (FR4/NFR2)

**Integration Verification:**

- **IV1:** the config does not alter how the skills toolchain reads the repo. (CR1)

**Rollback:** delete `tsconfig.json`.

### Story 1.3: Environment & gitignore

As a maintainer,
I want documented env vars and a gitignore,
So that secrets and runtime artifacts never get committed.

**Acceptance Criteria:**

- **AC1:** `.env.example` enumerates provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`,
  `GOOGLE_GENERATIVE_AI_API_KEY`) with comments on the model-router string format. (FR7/FR8)
- **AC2:** `.gitignore` excludes `node_modules/`, `.env`, `.mastra/`, `dist/`, and
  `src/mastra/public/{*.db,*.duckdb,*-memory.db}`. (FR9)
- **AC3:** no real `.env` is committed. (NFR6)

**Integration Verification:**

- **IV1:** no existing tracked file becomes ignored by the new `.gitignore` (verify `git status` /
  `git check-ignore` against the current tree).

**Rollback:** delete `.env.example`/`.gitignore`.

### Story 1.4: Composition root & example agent/tool

As a maintainer,
I want the `src/mastra/` root with a working example agent,
So that the install is end-to-end verifiable.

**Acceptance Criteria:**

- **AC1:** `src/mastra/{index.ts,agents/weather-agent.ts,tools/weather-tool.ts}` exist per the
  manual-install shapes; the weather tool uses zod input/output schemas. (FR5/FR6)
- **AC2:** the agent's `model` is a provider-agnostic `"provider/model-name"` string validated via the
  model router (`provider-registry.mjs`). (FR7)
- **AC3:** `index.ts` exports `mastra` with the example agent registered, additively. (FR5/FR10)
- **AC4:** `tsc --noEmit` is clean and imports are extension-less ESM. (NFR1/NFR2/CR2)

**Integration Verification:**

- **IV1:** file naming/layout conforms to `source-tree.md` (kebab-case, named exports). (CR2)

**Rollback:** delete `src/mastra/`.

### Story 1.5: Operator/version verification spike

As a maintainer,
I want to confirm the installed `@mastra/core` exposes the operators downstream PRDs need,
So that we discover divergence now, not mid-implementation.

**Acceptance Criteria:**

- **AC1:** the installed `@mastra/core` version is recorded; the operator checklist of FR11
  (`stateSchema`/`setState`, `.branch`, `.dountil`, `.map`, `suspend`/`run.resume`, agent
  `structuredOutput`, `createRunAsync`, and the `@mastra/core/workspace`
  `Workspace`/`LocalFilesystem`/`LocalSandbox` exports) is checked against the embedded docs/types and
  each marked present/absent/changed. (FR11)
- **AC2:** any divergence from the develop-story PRD's `1.36.0` assumptions is written up as a reconcile
  item for Epic 5. (FR16/CR5)
- **AC3:** if a divergence is severe enough to break the develop-story design, a pin-vs-`@latest`
  recommendation is surfaced for a human decision (not silently absorbed).

**Integration Verification:**

- **IV1:** the existing `prd.develop-story-workflow` PRD file is unmodified by this spike (findings live
  in this PRD's reconcile list / the Epic 5 story).

**Rollback:** n/a (analysis only).

### Story 1.6: Studio smoke test & foundation sign-off

As a maintainer,
I want a green Studio run,
So that "the runtime works" is proven, not assumed.

**Acceptance Criteria:**

- **AC1:** `mastra build` succeeds and `mastra dev` launches Studio on `localhost:4111` with a populated
  `.env`. (FR17/NFR4)
- **AC2:** the example agent is listed and invocable in Studio, returning a response. (FR17)
- **AC3:** the verification steps (`npm install` → `tsc --noEmit` → `mastra build` → `mastra dev` →
  invoke) are captured as a repeatable procedure (carried to Story 5.3 for `README`/`AGENTS.md`).

**Integration Verification:**

- **IV1:** booting Studio does not write into `docs/`/`.claude/`/`.agents/`; only `.mastra/` and
  `src/mastra/public/` (git-ignored) are created. (NFR3)

**Rollback:** `rm -rf .mastra src/mastra/public`.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Story Flow

```mermaid
---
title: "Epic 1 — Mastra Runtime Foundation: Value Stream"
config:
  theme: neutral
---
flowchart TD
    S1["1.1 Dependencies, scripts & engines<br/>(installs @mastra/core + lockfile)"]
    S2["1.2 TypeScript & ESM config<br/>(strict tsconfig)"]
    S3["1.3 Environment & gitignore<br/>(.env.example + .gitignore)"]
    S4["1.4 Composition root & example agent/tool<br/>(src/mastra/)"]
    S5["1.5 Operator/version verification spike<br/>(analysis only)"]
    S6["1.6 Studio smoke test & sign-off<br/>(prove runtime end-to-end)"]

    S1 --> S2
    S1 --> S5
    S2 --> S4
    S3 --> S4
    S4 --> S6
    S5 --> S6

    classDef analysis fill:#eee,stroke:#999,stroke-dasharray:5 5;
    class S5 analysis;
```

**Architectural assumptions:** Story 1.1 (the install) is the hard prerequisite for everything — both the
type-check config (1.2) and the verification spike (1.5) depend on packages being on disk. The example
agent (1.4) needs both the TS config (1.2) and the env/gitignore scaffolding (1.3) in place; the final
smoke test (1.6) gates on the runnable agent (1.4) and a completed verification spike (1.5). Story 1.3 is
independent of 1.1/1.2 and can land in parallel.

## Compatibility Requirements

- [ ] Existing docs/skills toolchain (`skills-config.yaml`, `skills-lock.json`, `.claude/`, `.agents/`)
      remains unchanged (NFR3/CR1)
- [ ] Only additive `package.json` edits (deps/scripts/engines); metadata and stub `test` preserved
- [ ] New files follow `source-tree.md` conventions — `src/mastra/{agents,tools}`, kebab-case naming,
      named exports, additive registration in `index.ts` (CR2)
- [ ] TypeScript config is exactly the ESM/ES2022/bundler/no-emit shape; no CommonJS (CR3)
- [ ] Branches/commits/PR conform to `git-strategy.md` (Gitflow v3.0) + Conventional Commits (CR4/NFR9)

## Risk Mitigation

- **Primary Risk:** installing `@mastra/*` at `@latest` may yield a `@mastra/core` whose API diverges from
  the operators the downstream `prd.develop-story-workflow` "verified" against `1.36.0` (renamed operator,
  moved `workspace` export, changed constructor).
- **Mitigation:** the Story 1.5 verification spike runs the operator checklist against the installed
  version *before* the foundation is signed off; any gap is captured for the Epic 5 reconciliation, and a
  pin-vs-`@latest` recommendation is surfaced for human decision if a divergence is severe (FR11/CR5).
  Secondary risks — CommonJS/module-resolution errors (mitigated by CR3 + the NFR1 `tsc --noEmit` gate)
  and toolchain collision (mitigated by the manual, non-CLI install per NFR3/CR1).
- **Rollback Plan:** the whole epic is net-new files plus additive `package.json` edits — `git revert` the
  epic PR and `rm -rf node_modules .mastra src/mastra/public` returns the repo to its docs/skills-only
  state with no residual coupling.

## Definition of Done

- [ ] All 6 stories completed with acceptance criteria met
- [ ] `tsc --noEmit` reports zero errors (NFR1)
- [ ] `mastra build` succeeds and `mastra dev` lists + runs the example agent on `localhost:4111`
      (FR17/NFR4)
- [ ] Fresh clone + `npm install` (Node ≥22.13.0) reproduces a runnable runtime (NFR5)
- [ ] Operator-verification findings recorded for Epic 5 reconciliation (FR11/CR5)
- [ ] Docs/skills toolchain verified unchanged (NFR3/CR1)
- [ ] No secrets committed; `.env` git-ignored (NFR6)
- [ ] Branches/commits/PR conform to Gitflow + Conventional Commits (CR4/NFR9)

## Completion Tracking

**Epic Progress**: [100%] (Update as stories complete)

**Timeline**:

- **Started**: TBD
- **Target**: 2026-06-15
- **Completed**: TBD

**Story Completion**:

- Story 1.1: ✅ Complete
- Story 1.2: ✅ Complete
- Story 1.3: ✅ Complete
- Story 1.4: ✅ Complete
- Story 1.5: ✅ Complete
- Story 1.6: ✅ Complete

**Update Progress**: Calculate as (completed stories / total stories) × 100
