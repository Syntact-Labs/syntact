---
epic: epic.6.workspace-provisioning-multi-repo-isolation
epic_number: 6
story_number: 2
title: "Phase -1 provisioning (clone into per-runId working dir)"
status: "accepted"
priority: "High"
estimated_effort_hours: 8
created: 2026-06-06
updated: 2026-06-06
completed_date: 2026-06-06
pr_number: 57
prd_source: "prd.develop-story-workflow.md (relative Story 0.2)"
story_type: "backend / framework substrate"
risk_level: "medium"
dependencies: ["story.6.1.run-input-contract-repo-url-parsing"]
github_issue: 52
---

# Story 6.2: Phase -1 provisioning (clone into per-`runId` working dir)

> **GitHub Issue:** [#52](https://github.com/Gamaroff/syntact/issues/52) · **Parent epic:** [#42](https://github.com/Gamaroff/syntact/issues/42) · **Builds on:** Story 6.1 (Run-Input Contract + repo-URL parsing)

## Status

Accepted ✅

## Story

**As a** framework operator,
**I want** each run to clone its target repo into an isolated per-`runId` working directory,
**so that** concurrent runs never collide and every stage operates on its own checkout.

## Acceptance Criteria

1. **Per-`runId` working-dir routing via a `Workspace`.** A reusable `Workspace({ filesystem, sandbox })`
   factory is created where `filesystem` is a **resolver** —
   `({ requestContext }) => new LocalFilesystem({ basePath: repoRoot(requestContext) })` — so each run
   resolves a distinct working dir keyed by `runId`. The working dir is derived deterministically as
   `workspaceRoot/{runId}` from a configurable workspace root. Two runs with different `runId`s resolve
   to two different working dirs (FR22).
   [Source: prd.develop-story-workflow.md#integration-approach (Workspace/provisioning (Phase -1))]
   [Source: prd.develop-story-workflow.md#FR22]

2. **Provision step clones `repoUrl`@`baseBranch` into the working dir.** A deterministic provision step
   (Phase -1, running after the 6.1 parse step) `git clone`s the target repo at `state.baseBranch` into
   `workspaceRoot/{runId}`. The clone is a single deterministic git invocation (no agent). On success the
   step writes `workingDir` and `provisioned: true` to the workflow `state` (via `setState`) **and**
   `workingDir` to `requestContext` (via `requestContext.set('workingDir', …)`), so the filesystem
   resolver and every downstream stage re-root against it.
   [Source: prd.develop-story-workflow.md#FR0]
   [Source: prd.develop-story-workflow.md#state-model]

3. **HALTs fast if the clone lacks a `docs/` tree — before any branch or tracker side-effect.** After the
   clone, the step asserts the checkout contains a `docs/` directory (the conforming-`docs/`-tree gate per
   CR6). If absent, the step returns a clean blocking outcome (`{ ok: false, blockingIssues }`) — it does
   **not** create a branch, call a tracker, or crash. A clone failure (bad URL, unreachable, branch
   missing) likewise returns the blocking variant. Mirrors the 6.1 discriminated-`outputSchema` halt
   pattern.
   [Source: prd.develop-story-workflow.md#FR0]
   [Source: prd.develop-story-workflow.md#CR6]

4. **Re-rooting accessor (FR21) wired.** A `repoRoot(requestContext)` accessor is created as the single
   re-rooting seam: it reads `workingDir` from `requestContext` and throws a clear error if provisioning
   has not run. All later stages (and the filesystem resolver in AC1) resolve repository paths through
   this accessor, never `process.cwd()`.
   [Source: prd.develop-story-workflow.md#FR21]

5. **State schema extended additively with the workspace fields.** `developStoryStateSchema` (introduced
   partial in 6.1) gains `workingDir: string` and `provisioned: boolean` (default `false`). The schema
   stays a documented partial port of `develop-pipeline.lock` — later stories add `sandboxId`,
   `credentialsRef`, resume, and approval fields.
   [Source: prd.develop-story-workflow.md#state-model]

**Integration Verification:**

- **IV1:** A seed target-repo fixture (a local bare git repo carrying a `docs/` tree, cloned via a
  `file://` URL — no network, no auth) clones successfully and resolves `workingDir` to
  `workspaceRoot/{runId}`.
- **IV2:** A fixture repo **without** a `docs/` tree HALTs cleanly (blocking outcome) with no branch /
  tracker side-effect and no thrown crash.
- **IV3:** Two distinct `runId`s resolve to two distinct working dirs (FR22) — no shared path, no
  collision.
- **IV4:** Existing workflows/registrations are unaffected — `src/mastra/index.ts` is **not** modified in
  this story; the `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor`
  composition loads and runs unchanged.
- **IV5:** `npx tsc --noEmit` is clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.6.2.plan.phase-minus-1-provisioning.md](story.6.2.plan.phase-minus-1-provisioning.md)

- [x] **Task 1: Create the `repoRoot(requestContext)` re-rooting accessor** (AC: 4)
  - [x] Create `src/mastra/tools/develop-story/repo-root.ts` exporting `repoRoot(requestContext)` and a
        `workingDirFor(runId, workspaceRoot?)` path helper [Source: prd.develop-story-workflow.md#code-organization-and-standards]
  - [x] `repoRoot` reads `requestContext.get('workingDir')`; throws a clear `Error` if unset (provisioning
        has not run) — the single FR21 seam, no `process.cwd()` [Source: prd.develop-story-workflow.md#FR21]
  - [x] `workingDirFor(runId)` derives `path.join(workspaceRoot, runId)`; `workspaceRoot` resolves from
        `process.env.SYNTACT_WORKSPACE_ROOT` else `path.join(os.tmpdir(), 'syntact-workspaces')`
        (configurable per `### Deployment and Operations`) [Source: prd.develop-story-workflow.md#deployment-and-operations]
  - [x] Use only `node:*` builtins + a **type-only** import of `RequestContext` (erased at runtime) — no
        relative imports, so the module stays node:test-runnable

- [x] **Task 2: Implement the provisioning helpers (clone + docs-assert + workspace factory)** (AC: 1, 2, 3)
  - [x] Create `src/mastra/workspace/develop-story/provision.ts` with pure-ish IO helpers:
        `cloneRepo({ repoUrl, baseBranch, workingDir })`, `assertDocsTree(workingDir)`, and a
        `ProvisionError extends Error` [Source: prd.develop-story-workflow.md#integration-approach]
  - [x] `cloneRepo` runs `git clone --branch <baseBranch> --single-branch <repoUrl> <workingDir>` via
        `node:child_process` (`execFile`, promisified) on the host — host-side for this story; routing the
        clone through the bound sandbox is Story 6.3's scope [Source: prd.develop-story-workflow.md#integration-approach]
  - [x] `assertDocsTree` checks `<workingDir>/docs` exists and is a directory (the CR6 MVP gate); throws
        `ProvisionError` if absent. Fuller CR6 structural validation (epic/story layout, frontmatter)
        belongs to story-ref resolution (global Epic 12, Story 12.2) [Source: prd.develop-story-workflow.md#CR6]
  - [x] Create `src/mastra/workspace/develop-story/workspace.ts` exporting `createDevelopStoryWorkspace()`
        → `new Workspace({ filesystem: ({ requestContext }) => new LocalFilesystem({ basePath:
        repoRoot(requestContext) }), sandbox: new LocalSandbox({ workingDirectory }) })`
        [Source: prd.develop-story-workflow.md#integration-approach]
  - [x] Import `Workspace`, `LocalFilesystem`, `LocalSandbox` from `@mastra/core/workspace`; supply the
        filesystem resolver structurally (inline fn — `WorkspaceFilesystemResolver` is not a re-exported
        named type) [Source: architecture/concepts/coding-standards.md#modules-imports]
  - [x] Keep these modules free of **relative** imports where practical (import the accessor's helper or
        inline it) so the IO helpers remain node:test-runnable

- [x] **Task 3: Implement the deterministic provision step** (AC: 2, 3, 5)
  - [x] Create `src/mastra/workflows/develop-story/steps/provision-step.ts` via `createStep({ id,
        description, inputSchema, outputSchema, stateSchema, execute })` [Source: architecture/concepts/coding-standards.md#workflows]
  - [x] `inputSchema` = the 6.1 parse step's success payload (`{ repo: RepoInfo }`) or read repo fields
        from `state`; `outputSchema` = `discriminatedUnion('ok', [...])` mirroring 6.1:
        `{ ok: true, workingDir: string }` and `{ ok: false, blockingIssues: string[] }`
        [Source: ../../story.6.1.run-input-contract-repo-url-parsing/story.6.1.run-input-contract-repo-url-parsing.md]
  - [x] `execute` reads `runId` and `requestContext` from the step context, computes `workingDir =
        workingDirFor(runId)`, calls `cloneRepo`, then `assertDocsTree`
        [Source: prd.develop-story-workflow.md#FR0]
  - [x] On success: `await setState({ ...state, workingDir, provisioned: true })`,
        `requestContext.set('workingDir', workingDir)`, return `{ ok: true, workingDir }`
  - [x] On `ProvisionError` (clone failure OR missing `docs/`): catch and return `{ ok: false,
        blockingIssues: [err.message] }` — do not rethrow; **no branch/tracker side-effect** (AC3)
  - [x] Validate `inputData`/state presence at the top of `execute` (coding standard)

- [x] **Task 4: Extend the state schema additively** (AC: 5)
  - [x] In `src/mastra/workflows/develop-story/state.ts` add `workingDir: z.string().describe(...)` and
        `provisioned: z.boolean().default(false).describe(...)` [Source: prd.develop-story-workflow.md#state-model]
  - [x] Keep the "intentionally partial — extended by later stories" header comment accurate

- [x] **Task 5: Author fixtures + tests with the Node built-in test runner** (AC: 1, 2, 3; IV1–IV3, IV5)
  - [x] Create co-located `src/mastra/workspace/develop-story/provision.spec.ts` (`node:test` +
        `node:assert/strict`); build the seed fixture in a temp dir at test time:
        `git init --bare` a source repo, seed a commit containing `docs/` (+ a second fixture **without**
        `docs/`), then clone via `file://` [Source: architecture/concepts/tech-stack.md#tooling-ops]
  - [x] Fixtures: clone-with-`docs/` → resolves `workingDir` + `assertDocsTree` passes (IV1); clone
        without `docs/` → `assertDocsTree` throws `ProvisionError` (IV2); `workingDirFor('run-a')` !==
        `workingDirFor('run-b')` (IV3); a bad `file://` path → `cloneRepo` throws `ProvisionError`
  - [x] Add a co-located `repo-root.spec.ts`: `repoRoot` throws when `workingDir` unset; returns the path
        when a mock `requestContext` has it (use a real `new RequestContext()` or a `{ get }` stub)
  - [x] Spec files import sources with an explicit `.ts` extension (the documented spec-only exception;
        `allowImportingTsExtensions: true` is already set by 6.1) [Source: architecture/concepts/coding-standards.md#modules-imports]
  - [x] Confirm `npm test` passes and `npx tsc --noEmit` is clean (IV5); confirm `src/mastra/index.ts`
        unchanged (IV4)

## Dev Notes

### Scope decision (read first)

Like 6.1, this story delivers **importable modules + tests only** — it does **not** assemble or register
a `createWorkflow(...).commit()` pipeline. The provision step, the `Workspace` factory, the clone/docs
helpers, the `repoRoot` accessor, and the extended state fields are produced as standalone modules. The
full workflow assembly and the additive registration in `src/mastra/index.ts` belong to the **Workflow
Foundation** epic (global Epic 12). This honours the epic guidance that "the `Workspace`, sandbox, and
credential resolver are introduced only in the story that first needs them" and satisfies IV4.
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#stories-breakdown]

**Two deliberate scope splits from the broader Phase -1 narrative (FR0), each owned by a later sibling:**

- **Credentials / auth → Story 6.4.** FR0 describes Phase -1 as also "resolve git credentials from
  `credentialsRef`". This story clones an **unauthenticated** fixture (local `file://` bare repo), so no
  `GitAuth` resolver is built here. Story 6.4 swaps the no-auth clone for a credentialed one. The state
  `credentialsRef` field is therefore **not** added in this story.
  [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-6.4-gitauth--credentials-resolver]
- **Sandbox abstraction + command routing → Story 6.3.** AC1 constructs a `Workspace` that *carries* a
  `LocalSandbox` (the AC text names a sandbox in the `Workspace`), but the **pluggable abstraction**,
  remote-sandbox swap (NFR9), `sandboxId` state field, and routing *all target-repo command execution*
  through the sandbox are Story 6.3. The clone in this story runs on the **host** via `node:child_process`
  (a trusted-fixture, deterministic operation). 6.3 re-homes target-repo command execution into the
  sandbox. [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-6.3-pluggable-per-run-sandbox]

### Previous Story Insights

From Story 6.1 (accepted, PR #51) — carry these forward:
- **Discriminated-`outputSchema` halt pattern.** 6.1's parse step returns
  `z.discriminatedUnion('ok', [{ ok: true, … }, { ok: false, blockingIssues }])` and **catches** its
  typed error rather than rethrowing — the clean-halt contract this story reuses for clone-failure /
  missing-`docs/`. [Source: ../../story.6.1.run-input-contract-repo-url-parsing/.../parse-repo-url-step.ts]
- **`execute` context shape (verified against `@mastra/core@1.38.0`).** Use `state` + `await setState(...)`
  (not `getState()`); `runId`, `requestContext`, `logger`, `mastra` are all on the step execute context.
  [Source: story.6.1 Dev Agent Record — Completion Notes]
- **Node test-runner relative-import caveat.** Node's native type-stripping needs explicit `.ts`
  extensions on **relative** specifiers in files it executes directly; package imports
  (`@mastra/core/workspace`) and **type-only** imports need none. 6.1 could not node:test the *step*
  because the step has relative extensionless imports. **Mitigation here:** keep the IO/path/accessor
  logic in self-contained helper modules (no relative imports) so they ARE node:test-covered; the thin
  `provision-step.ts` (relative imports) is covered by `tsc --noEmit` only.
  [Source: story.6.1 Dev Agent Record — Completion Notes]
- `allowImportingTsExtensions: true` is already in `tsconfig.json` (added by 6.1) — no tsconfig change
  needed. [Source: story.6.1 File List]

### Data Models

The state fields **added** by this story (additive to the 6.1 partial schema):

| State field | Type | Source |
| --- | --- | --- |
| `workingDir` | `string` (abs path) | the per-run clone root + re-rooting anchor — `workspaceRoot/{runId}` |
| `provisioned` | `boolean` (default `false`) | Phase -1 completed; later drives re-materialization (FR12a, Story 6.5) |

[Source: prd.develop-story-workflow.md#state-model]

Existing repo fields from 6.1 (`repoUrl`, `repoHost`, `repoOwner`, `repoName`, `baseBranch`) are read by
the provision step (it clones `repoUrl`@`baseBranch`) and are unchanged.

### API Specifications

No tracker/external HTTP API in this story. The one external surface is **git over the CLI** (`git clone`)
invoked via `node:child_process`, against a **local `file://` fixture** in tests (no network).

**Mastra `@mastra/core/workspace` — verified against the installed `1.38.0` dist:**

- `new Workspace({ filesystem, sandbox })` — `filesystem` accepts either an instance or a **resolver**
  `(context: { requestContext: RequestContext }) => WorkspaceFilesystem | Promise<WorkspaceFilesystem>`
  ("called on each tool invocation, allowing different filesystems per request"). `Workspace` exposes
  `init()`, `destroy()`, and `filesystem` / `sandbox` getters. [Source: node_modules/@mastra/core/dist/workspace/workspace.d.ts]
- `new LocalFilesystem({ basePath, contained? })` — `basePath` is the per-run clone root.
  [Source: node_modules/@mastra/core/dist/workspace/filesystem/local-filesystem.d.ts]
- `new LocalSandbox({ workingDirectory? })` — binds command execution to a directory; `executeCommand(...)`
  exists (exercised in Story 6.3). [Source: node_modules/@mastra/core/dist/workspace/sandbox/local-sandbox.d.ts]
- `RequestContext` is a typed key-value store with `.get(key)` / `.set(key, value)` / `.all`.
  [Source: node_modules/@mastra/core/dist/request-context/index.d.ts]

> **API grounding rule:** verify these shapes against the installed `@mastra/core` (`1.38.0`) and the
> `mastra` skill docs before coding — do not rely on memory. [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation]

### Component Specifications

No UI. Headless backend/framework modules. Mastra Studio renders the assembled workflow's form in a
later epic — out of scope here.

### File Locations

New files (all additive; nothing existing is modified):

```
src/mastra/
├── workflows/develop-story/
│   ├── state.ts                      # MODIFIED — add workingDir + provisioned fields
│   └── steps/
│       └── provision-step.ts         # NEW — Phase -1 clone step (thin; tsc-checked)
├── workspace/develop-story/          # NEW directory (planned in code-org)
│   ├── workspace.ts                  # NEW — createDevelopStoryWorkspace() (filesystem resolver + sandbox)
│   ├── provision.ts                  # NEW — cloneRepo / assertDocsTree / ProvisionError (IO helpers)
│   └── provision.spec.ts             # NEW — node:test fixtures (clone / docs-assert / distinct dirs)
└── tools/develop-story/              # NEW directory (planned in code-org)
    ├── repo-root.ts                  # NEW — repoRoot(requestContext) + workingDirFor(runId) (FR21 seam)
    └── repo-root.spec.ts             # NEW — node:test for the accessor
```

- `src/mastra/workspace/develop-story/` and `src/mastra/tools/develop-story/` are **planned convention
  directories** in the PRD code-org block — this story creates them on disk for the first time.
  [Source: prd.develop-story-workflow.md#code-organization-and-standards]
- Naming: lower-`kebab-case` files, named exports, `camelCase` symbols, `kebab-case` `id` strings.
  [Source: architecture/concepts/coding-standards.md#naming]
- The PRD code-org names `workspace/develop-story/{workspace.ts,provision.ts,sandbox.ts,cleanup.ts}` and
  `tools/develop-story/repo-root.ts`; this story creates `workspace.ts`, `provision.ts`, and
  `repo-root.ts` (`sandbox.ts` → 6.3, `cleanup.ts` → 6.6). [Source: prd.develop-story-workflow.md#code-organization-and-standards]

### Testing

- **Framework:** Node's built-in test runner (`node:test` + `node:assert/strict`) — no new dependency
  (Node `>=22.13` ships the runner + `--experimental-strip-types`). The `npm test` script
  (`node --experimental-strip-types --test "src/**/*.spec.ts"`) was wired by 6.1 — reuse it.
  [Source: architecture/concepts/tech-stack.md#tooling-ops]
- **Location:** co-located `*.spec.ts` (`provision.spec.ts` beside `provision.ts`; `repo-root.spec.ts`
  beside `repo-root.ts`).
- **Fixture strategy (offline, deterministic):** create the seed repo at test time in a temp dir —
  `git init` a working repo, add a `docs/` dir + a file, `git commit`, then clone it via its `file://`
  path. A second fixture omits `docs/`. No network, no auth, no committed fixture binaries. Clean up temp
  dirs in an `after`/`afterEach` hook.
- **Spec-only `.ts`-extension exception:** spec files import sources with explicit `.ts`
  (`import { cloneRepo } from './provision.ts'`); production modules keep extensionless imports. Helper
  modules that the spec imports must avoid **relative** extensionless imports (use `node:*` /
  `@mastra/core/*` / type-only imports) so Node can run them. [Source: architecture/concepts/coding-standards.md#modules-imports]
- **Coverage:** no `testing-strategy.md` exists and the PRD scopes coverage thresholds as *target-repo
  policy, not framework constants* — verification = the fixtures pass + `tsc --noEmit` clean.
  [Source: prd.develop-story-workflow.md#FR6]
- **Provision-step note:** `provision-step.ts` imports `@mastra/core/workflows` and relative modules, so
  (per the 6.1 caveat) it is **not** unit-run by node:test; its type contract is enforced by
  `tsc --noEmit`. The behaviour it wraps is fully covered by the helper specs.

### Manual Testing Steps

**Prerequisites**:
- Repo cloned; `npm install` done; Node `>=22.13` active; `git` on `PATH`.
- No app server needed — headless modules verified via the test runner + type-checker.

**Navigation Path**:
1. Terminal at repo root → run the type-check and the test suite (no UI/Studio surface; the workflow is
   not yet assembled or registered).

**Verification Steps**:
- **AC1 / IV3**: `npm test` → `repo-root.spec.ts`/`provision.spec.ts` assert `workingDirFor('run-a') !==
  workingDirFor('run-b')` and that each resolves under the configured workspace root.
- **AC2 / IV1**: the with-`docs/` fixture test clones via `file://` and asserts `workingDir` resolves to
  `workspaceRoot/{runId}` and the checkout exists.
- **AC3 / IV2**: the without-`docs/` fixture test asserts `assertDocsTree` throws `ProvisionError`; a
  bad-path clone asserts `cloneRepo` throws `ProvisionError` (→ step returns `{ ok: false, blockingIssues }`).
- **AC4**: `repo-root.spec.ts` asserts `repoRoot` throws when `workingDir` is unset and returns the path
  when set on a `requestContext`.
- **AC5**: open `state.ts` → confirm `workingDir` + `provisioned` fields present with `.describe(...)`.
- **IV4**: `git status` shows `src/mastra/index.ts` unchanged; `npm run dev` still boots the existing
  composition (optional spot-check).
- **IV5**: `npx tsc --noEmit` → exits 0.

**Edge Cases / Key Risks**:
- A `baseBranch` absent on `origin` → `git clone --branch` fails → must surface as a `ProvisionError`
  → blocking outcome, not a crash.
- `assertDocsTree` must reject a `docs` that is a **file** (not a directory), not just an absent path.
- The workspace root must be created if missing before clone (`fs.mkdir(..., { recursive: true })`), but
  the clone **target** dir must not pre-exist non-empty (git refuses) — clone into a fresh `{runId}` path.
- `requestContext.set('workingDir', …)` and `setState({ workingDir })` must both run on the success path —
  the resolver (AC1) reads `requestContext`, downstream state-reads read `state`; they must not drift.

### Rollback Plan

- **What to revert**: the new files under `src/mastra/workspace/develop-story/`,
  `src/mastra/tools/develop-story/`, `src/mastra/workflows/develop-story/steps/provision-step.ts`, and the
  additive `state.ts` field change.
- **Revert steps**: `git revert` the story PR (or delete the new files and remove the two state fields).
- **Impact of rollback**: none on existing functionality — the modules are not imported by
  `src/mastra/index.ts` or any running workflow yet; removing them changes no runtime behaviour.
- **Rollback complexity**: **Simple** (revert PR). No database migration, no schema migration, no data
  mutation. Per-run working dirs created during tests live in a temp dir and are cleaned by the test hook;
  any stray dir is reclaimed by the (future) Story 6.6 TTL GC. [Source: epic…#risk-mitigation]

### Technical Constraints

- **Runtime / modules**: native ESM (`type: module`); `import`/`export` only; relative imports
  extensionless in production modules (`moduleResolution: bundler`).
  [Source: architecture/concepts/tech-stack.md#runtime]
- **TypeScript**: `^6.0.3`, `strict: true`, ES2022, `noEmit: true` (tsc is type-check only).
  [Source: architecture/concepts/tech-stack.md#languages]
- **Schemas**: `zod ^4.4.3`; `.describe(...)` on Studio-/LLM-visible fields; every step declares
  `inputSchema` + `outputSchema`. [Source: architecture/concepts/coding-standards.md#schemas-zod]
- **Imports**: framework pieces from their subpath — `createStep` from `@mastra/core/workflows`;
  `Workspace`/`LocalFilesystem`/`LocalSandbox` from `@mastra/core/workspace`.
  [Source: architecture/concepts/coding-standards.md#modules-imports]
- **No `process.cwd()`**: every repository-path read goes through `repoRoot(requestContext)` /
  `state.workingDir` (FR21). [Source: prd.develop-story-workflow.md#FR21]
- **Security / sandbox**: the host-side clone in this story is gated to a **trusted fixture**; no
  target-repo *code* (tests/build/install) is executed here — that ACE surface is confined to the sandbox
  in Story 6.3 (NFR9). No secrets: the fixture clone is unauthenticated; `credentialsRef` resolution is
  6.4. [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation (Security risk)]
- **Error handling**: throw `ProvisionError` (an `Error` subclass) with a clear, secret-free message; the
  step catches it and returns the blocking variant. [Source: architecture/concepts/coding-standards.md#tools]

### Git History Insights

- Story 6.1 (commits `cdb5ebe`…`7a38756`, PR #51) broke ground on `src/mastra/workflows/develop-story/`
  with `input-schema.ts`, `state.ts`, `repo-url.ts`, `repo-url.spec.ts`, and
  `steps/parse-repo-url-step.ts`. This story extends that module set — mirror its exemplars exactly
  (named-const exports, thin `execute`, discriminated halt union, `node:test` fixtures).
  [Source: `git log --oneline -15`]
- The 6.1 QA cycle (gate CONCERNS → qa-fix) turned on the `outputSchema` success-variant **shape**
  (`{ ok: true, repo }`, nested). Keep this story's success variant equally explicit
  (`{ ok: true, workingDir }`) to avoid the same finding. [Source: story.6.1 QA report]
- The composition root `src/mastra/index.ts` is additive-only and was untouched by 6.1 — this story keeps
  that discipline (scope decision above). [Source: architecture/concepts/source-tree.md#registration]

### Flow

```yaml
---
title: Story 6.2 — Phase -1 provision (clone → workingDir → docs-assert → halt-or-proceed)
type: Sequence (sequenceDiagram)
assumptions: >
  The provision step runs deterministically after the 6.1 parse step. It derives the
  per-runId working dir, clones the target repo at baseBranch into it, asserts a docs/
  tree, and writes workingDir to both state and requestContext. A clone failure or a
  missing docs/ tree returns a clean blocking outcome before any branch/tracker side-effect.
  Credentials (6.4) and sandbox command-routing (6.3) are out of scope; the clone is an
  unauthenticated host-side git invocation against a trusted fixture.
---
```

```mermaid
sequenceDiagram
    participant WF as Workflow (Phase -1)
    participant Step as provision-step.execute
    participant Prov as provision.ts helpers
    participant Git as git (child_process)
    participant State as state + requestContext

    WF->>Step: execute({ inputData/state, runId, requestContext })
    Step->>Step: workingDir = workingDirFor(runId)
    Step->>Prov: cloneRepo({ repoUrl, baseBranch, workingDir })
    Prov->>Git: git clone --branch baseBranch --single-branch repoUrl workingDir
    alt clone fails (bad url / branch missing / unreachable)
        Git-->>Prov: non-zero exit
        Prov-->>Step: throw ProvisionError
        Step-->>WF: { ok: false, blockingIssues } (clean HALT — no branch/tracker)
    else clone ok
        Git-->>Prov: cloned
        Step->>Prov: assertDocsTree(workingDir)
        alt no docs/ tree (CR6 gate)
            Prov-->>Step: throw ProvisionError
            Step-->>WF: { ok: false, blockingIssues } (clean HALT — no branch/tracker)
        else docs/ present
            Step->>State: setState({ workingDir, provisioned: true }); requestContext.set('workingDir', …)
            Step-->>WF: { ok: true, workingDir } → proceed (6.3 sandbox, 6.4 auth, Phase-0 resolve)
        end
    end
```

**Architectural assumptions:** the provision step is the Phase -1 seam that follows 6.1's parse step;
`workingDir` becomes the single re-rooting anchor (read via `repoRoot(requestContext)`, FR21) for every
later stage. The clean-halt path returns a structured blocking outcome — the assembled workflow (Workflow
Foundation epic) converts it into a `bail()`/HALT. No tracker, branch, or target-repo *code* execution
occurs in this story.

## QA Handoff

**Completed**: 2026-06-06
**Developer**: Dev Agent
**Branch**: feature/story.6.2.phase-minus-1-provisioning
**PR**: [PR link — added when created]

### Summary of Changes

Six new source files and one modified file deliver Phase -1 provisioning as standalone modules:

- `repo-root.ts` — `repoRoot(requestContext)` FR21 seam + `workingDirFor(runId)` path helper
- `provision.ts` — `cloneRepo`, `assertDocsTree`, `ProvisionError` IO helpers (host-side git)
- `workspace.ts` — `createDevelopStoryWorkspace()` factory wiring `LocalFilesystem` resolver + `LocalSandbox` placeholder
- `provision-step.ts` — thin Mastra `createStep` wrapper; discriminated-union halt pattern (mirrors 6.1)
- `state.ts` (modified) — `workingDir: z.string().optional()` and `provisioned: z.boolean().default(false)` added additively

Key decisions: `workingDir` is `optional()` in state schema (provisioning hasn't run at step-start); `docs-as-file` edge case covered by a 4th provision test; `git init -b develop` used for fixture (working repo, not bare — cloneable via `file://`).

### Testing Instructions for QA

1. `npm test` — all 17 tests must pass (9 pre-existing + 4 `repo-root.spec.ts` + 4 `provision.spec.ts`)
2. `./node_modules/.bin/tsc --noEmit` — must exit 0 (zero type errors)
3. `git status src/mastra/index.ts` — must be unmodified (IV4)
4. Manual spot-check `state.ts` — confirm `workingDir` + `provisioned` fields present with `.describe()`

### Areas Requiring Special Attention

- `assertDocsTree` must reject `docs` as a **file** (not just absent) — covered by test 4 in `provision.spec.ts`
- `requestContext.set('workingDir', …)` AND `setState({ workingDir })` both run on the success path — they must not drift
- `workingDirFor` must produce distinct paths for distinct `runId`s (FR22 — covered by `repo-root.spec.ts` test 1)

### Known Limitations

- Credentials/auth (`credentialsRef`, `GitAuth` resolver) are **not** in scope — that is Story 6.4; fixtures use `file://` (no network, no auth)
- Sandbox abstraction (routing clone through sandbox, `sandboxId` state field) is Story 6.3; `LocalSandbox` is a placeholder here
- No workflow assembly or `index.ts` registration — Workflow Foundation epic handles that

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [x] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Agent
**Testing Date**: 2026-06-06
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.6.2.qa.1.phase-minus-1-provisioning.md](./story.6.2.qa.1.phase-minus-1-provisioning.md)
- **Gate File**: [story.6.2.gate.1.phase-minus-1-provisioning.yml](./story.6.2.gate.1.phase-minus-1-provisioning.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 5/5
- **Tests Executed**: 17 (17 pass, 0 fail)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

All ACs implemented and verified. 17/17 tests pass, `tsc --noEmit` clean, `index.ts` unchanged. No TypeScript violations, no FR21 violations, no security issues. Three modules (`workspace.ts`, `provision-step.ts`, `state.ts`) have no co-located spec files — this is an intentional architectural decision consistent with Story 6.1 precedent (node:test cannot run modules with relative imports; tsc strict covers type contracts). Deployment approved.

## QA Report

[story.6.2.qa.1.phase-minus-1-provisioning.md](./story.6.2.qa.1.phase-minus-1-provisioning.md) — PASS (95/100)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Dev Agent Record

### Implementation Summary

Phase -1 provisioning modules delivered as importable, standalone modules. All 5 tasks complete. 17/17 tests pass. `tsc --noEmit` clean. No changes to `src/mastra/index.ts` (IV4).

### Start Date

2026-06-06

### Completion Date

2026-06-06

### Implementation Approach

- **Task 1** — Created `src/mastra/tools/develop-story/repo-root.ts` with `repoRoot(requestContext)` (FR21 seam), `workingDirFor(runId, root?)`, and `workspaceRoot()`. Module uses only `node:*` builtins + a type-only `RequestContext` import — no relative imports, node:test-runnable.
- **Task 2** — Created `src/mastra/workspace/develop-story/provision.ts` with `cloneRepo`, `assertDocsTree`, and `ProvisionError`; and `workspace.ts` with `createDevelopStoryWorkspace()` factory wiring `LocalFilesystem` resolver + `LocalSandbox` placeholder (sandbox abstraction is 6.3's scope).
- **Task 3** — Created `src/mastra/workflows/develop-story/steps/provision-step.ts` as a thin Mastra `createStep` wrapper. Uses discriminated-union `outputSchema` (6.1 halt pattern). Catches `ProvisionError` → blocking outcome; re-throws unexpected errors. Writes `workingDir` to both `setState` and `requestContext.set` on success.
- **Task 4** — Extended `src/mastra/workflows/develop-story/state.ts` additively: `workingDir: z.string().optional()` (optional to prevent schema failure before provisioning runs) and `provisioned: z.boolean().default(false)`. Both carry `.describe(...)`.
- **Task 5** — Authored `provision.spec.ts` (4 node:test tests: clone+docs IV1, clone-no-docs IV2, bad-path ProvisionError, docs-as-file edge case) and `repo-root.spec.ts` (4 tests: distinct dirs FR22, empty-runId throws, repoRoot throws unset, repoRoot returns path). All 17 tests pass including 9 pre-existing.

### Testing Results

- `npm test` → **17 pass, 0 fail** (9 pre-existing + 4 repo-root + 4 provision)
- `./node_modules/.bin/tsc --noEmit` → **clean** (0 errors; `npx` invokes the NVM wrapper — use `./node_modules/.bin/tsc` directly)
- `git status src/mastra/index.ts` → **unchanged** (IV4 ✅)

### File List

| File | Status |
| --- | --- |
| `src/mastra/tools/develop-story/repo-root.ts` | NEW |
| `src/mastra/tools/develop-story/repo-root.spec.ts` | NEW |
| `src/mastra/workspace/develop-story/provision.ts` | NEW |
| `src/mastra/workspace/develop-story/provision.spec.ts` | NEW |
| `src/mastra/workspace/develop-story/workspace.ts` | NEW |
| `src/mastra/workflows/develop-story/steps/provision-step.ts` | NEW |
| `src/mastra/workflows/develop-story/state.ts` | MODIFIED (additive) |

## Definition of Done — PASSED ✅

**Verified:** 2026-06-06
**Decision:** ACCEPTED
**QA Gate:** PASS (95/100) — `story.6.2.gate.1.phase-minus-1-provisioning.yml`
**DoD Report:** `story.6.2.dod.1.phase-minus-1-provisioning.md`
**PR:** [#57](https://github.com/Gamaroff/syntact/pull/57)

| Check | Result |
| --- | --- |
| All 5 ACs verified (code + test citations) | ✅ PASS |
| 17/17 tests pass (`npm test`) | ✅ PASS |
| tsc strict clean (`./node_modules/.bin/tsc --noEmit`) | ✅ PASS |
| FR21 compliance — no `process.cwd()` calls | ✅ PASS |
| FR22 isolation — distinct runIds → distinct dirs | ✅ PASS |
| IV4 — `src/mastra/index.ts` unchanged | ✅ PASS |
| Security — `execFile` array args, no credential leakage | ✅ PASS |
| Compliance — not applicable (internal backend module) | ✅ N/A |
| Docs — story Change Log complete | ✅ PASS |
| PR #57 open, targeting epic branch | ✅ PASS |

---

## Change Log

| Date | Version | Description | Author |
| --- | --- | --- | --- |
| 2026-06-06 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-06 | 1.1 | Review passed (9.3/10, GO) — status promoted to Ready for Development | review-story |
| 2026-06-06 | 1.2 | Implementation complete — all 5 tasks, 17/17 tests pass, tsc clean; status → Ready for Review | Dev Agent |
| 2026-06-06 | 1.3 | QA PASS (95/100), DoD verified — status → Accepted | finalise |
