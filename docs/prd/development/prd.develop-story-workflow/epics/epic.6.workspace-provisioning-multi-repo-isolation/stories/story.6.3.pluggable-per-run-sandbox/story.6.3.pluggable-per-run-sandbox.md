---
epic: epic.6.workspace-provisioning-multi-repo-isolation
epic_number: 6
story_number: 3
title: "Pluggable per-run sandbox"
status: "accepted"
priority: "High"
estimated_effort_hours: 8
created: 2026-06-06
updated: 2026-06-06
completed_date: 2026-06-06
prd_source: "prd.develop-story-workflow.md (relative Story 0.3)"
story_type: "backend / framework substrate"
risk_level: "medium"
dependencies: ["story.6.2.phase-minus-1-provisioning"]
github_issue: 53
pr_number: 58
---

# Story 6.3: Pluggable per-run sandbox

> **GitHub Issue:** [#53](https://github.com/Gamaroff/syntact/issues/53) · **Parent epic:** [#42](https://github.com/Gamaroff/syntact/issues/42) · **Builds on:** Story 6.2 (Phase -1 provisioning — `workingDir` + `repoRoot` accessor)

## Status

accepted

**Review**: ✅ All review recommendations from `story.6.3.review.1.pluggable-per-run-sandbox.md` implemented 2026-06-06.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.6.3.qa.1.pluggable-per-run-sandbox.md`
**Gate File**: `story.6.3.gate.1.pluggable-per-run-sandbox.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** AC1–AC3 met; IV1–IV5 verified
✅ **Unit Tests:** 22/22 passing (6 new sandbox tests — local exec, remote-stub routing, spy-no-host, error paths)
✅ **PR:** #58 → epic branch; `tsc --noEmit` clean; `index.ts` unchanged (IV4)
✅ **Documentation:** Story Change Log + File List + QA Handoff complete; CHANGELOG.md N/A (internal framework module)
✅ **Security Review:** PASS — NFR9 command-execution seam confines target-repo exec to the sandbox, never the host (spy-verified); no secrets
✅ **Compliance Review:** N/A — headless backend/framework substrate (no UI/PII/payments/healthcare)

**Detailed Verification Log:** See `story.6.3.dod.1.pluggable-per-run-sandbox.md`.

**Story marked as ACCEPTED on:** 2026-06-06

## Story

**As a** framework operator,
**I want** all target-repo command execution confined to a per-run sandbox bound to the clone,
**so that** untrusted repo code can never run in the Mastra host process.

## Acceptance Criteria

1. **A sandbox abstraction binds to `workingDir` and carries `sandboxId`.** A per-run sandbox factory
   constructs a `WorkspaceSandbox` bound to the provisioned `state.workingDir` (the 6.2 clone root). The
   bound sandbox exposes a stable `id` which is written to `state.sandboxId` (and the live handle to
   `requestContext`) so downstream stages and edit/test tools resolve the same sandbox for the run.
   [Source: prd.develop-story-workflow.md#NFR9]
   [Source: prd.develop-story-workflow.md#state-model (new — sandbox `sandboxId`)]
   [Source: prd.develop-story-workflow.md#integration-approach (Workspace/provisioning (Phase -1))]

2. **`LocalSandbox` is the default (trusted repos); the interface allows a remote sandbox to be selected
   per run without code change (NFR9).** The factory selects a provider — defaulting to `local`
   (`new LocalSandbox({ workingDirectory })`) — but is driven by a provider key (run input / env, e.g.
   `SYNTACT_SANDBOX_PROVIDER`) so a remote sandbox (E2B/Modal/Daytona/Blaxel) can be swapped in **per run
   without changing call sites**. A `WorkspaceSandbox`-conforming stub "remote" provider proves the
   abstraction is provider-agnostic (no remote SDK dependency is added in this story — those are deferred
   deps). [Source: prd.develop-story-workflow.md#NFR9]
   [Source: prd.develop-story-workflow.md#technical-summary (Workspace/sandbox: already installed; remote-sandbox SDK only if/when untrusted repos are targeted)]

3. **All target-repo command execution (tests/build/install) goes through the sandbox, never the host
   process.** A single command-execution seam (`runRepoCommand(sandbox, command, args, opts)`) routes every
   target-repo command through `sandbox.executeCommand(...)`. No target-repo `tests`/`build`/`install`/lint
   command is executed via host `node:child_process`. (The 6.2 *clone* stays a host-side trusted git
   invocation by design — only target-repo **code** execution is confined to the sandbox per NFR9.)
   [Source: prd.develop-story-workflow.md#NFR9]
   [Source: prd.develop-story-workflow.md#integration-approach (All target-repo code execution … runs in the sandbox, never the host process)]

**Integration Verification:**

- **IV1:** A fixture command (`node -e …`, no network, no auth) runs in a `LocalSandbox` bound to a
  temp `workingDir` and returns a `CommandResult` (`exitCode: 0`, expected `stdout`), executed with the
  clone as its working directory.
- **IV2:** Selecting the stub "remote" provider through the same factory routes the identical command
  through the same `WorkspaceSandbox.executeCommand` interface and returns the same `CommandResult` shape —
  no call-site change (NFR9 swap-without-code-change).
- **IV3:** `runRepoCommand` invokes `sandbox.executeCommand` and never spawns target-repo code on the host
  (verified with a spy sandbox); the bound sandbox exposes a non-empty `id` (→ `sandboxId`).
- **IV4:** Existing workflows/registrations are unaffected — `src/mastra/index.ts` is **not** modified in
  this story; the `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor`
  composition loads and runs unchanged.
- **IV5:** `npx tsc --noEmit` is clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.6.3.plan.pluggable-per-run-sandbox.md](story.6.3.plan.pluggable-per-run-sandbox.md)

- [x] **Task 1: Implement the pluggable per-run sandbox module** (AC: 1, 2)
  - [x] Create `src/mastra/workspace/develop-story/sandbox.ts` exporting `createRunSandbox({ workingDir,
        provider? })` returning a `WorkspaceSandbox`; default provider `local` →
        `new LocalSandbox({ workingDirectory: workingDir })` [Source: prd.develop-story-workflow.md#code-organization-and-standards]
  - [x] Resolve the provider key from the argument else `process.env.SYNTACT_SANDBOX_PROVIDER` else
        `'local'` — the per-run swap seam (config, not code) [Source: prd.develop-story-workflow.md#NFR9]
  - [x] Export a `SandboxProvider` union (`'local' | 'remote-stub'`, extensible) and a `StubRemoteSandbox`
        class implementing `WorkspaceSandbox` (`id`/`name`/`provider`/`executeCommand`) to prove the
        interface is provider-agnostic — **no remote SDK dependency** [Source: prd.develop-story-workflow.md#technical-summary]
  - [x] Import `LocalSandbox` (+ types `WorkspaceSandbox`, `CommandResult`, `ExecuteCommandOptions`) from
        `@mastra/core/workspace`; keep the module free of **relative** imports so it stays node:test-runnable
        [Source: architecture/concepts/coding-standards.md#modules-imports]

- [x] **Task 2: Implement the single command-execution seam** (AC: 3)
  - [x] Add `runRepoCommand(sandbox, command, args?, opts?)` to `sandbox.ts` that delegates **only** to
        `sandbox.executeCommand(...)` — never `node:child_process`; throw a clear `Error` if the selected
        provider does not implement `executeCommand` [Source: prd.develop-story-workflow.md#NFR9]
  - [x] Document the seam as the single entry point all later edit/test/build/install tooling must call
        (target-repo code never runs on the host) [Source: prd.develop-story-workflow.md#integration-approach]

- [x] **Task 3: Implement the deterministic bind-sandbox step** (AC: 1)
  - [x] Create `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts` via `createStep({ id,
        description, inputSchema, outputSchema, stateSchema, execute })` [Source: architecture/concepts/coding-standards.md#workflows]
  - [x] `inputSchema` reads the provisioned `workingDir` (from the 6.2 provision step's success payload or
        `state.workingDir`); `outputSchema` = `discriminatedUnion('ok', [{ ok: true, sandboxId }, { ok:
        false, blockingIssues }])` mirroring 6.1/6.2
        [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md]
  - [x] `execute` resolves `workingDir` (via `repoRoot(requestContext)` or `state.workingDir`), calls
        `createRunSandbox`, `await sandbox.start?.()`, then on success `await setState({ ...state,
        sandboxId: sandbox.id })`, `requestContext.set('sandbox', sandbox)`, returns `{ ok: true, sandboxId
        }` [Source: prd.develop-story-workflow.md#FR21]
  - [x] On a construction/start failure (e.g. remote provider unavailable) catch and return `{ ok: false,
        blockingIssues: [err.message] }` — do not rethrow (clean-halt contract)
  - [x] Validate `inputData`/state presence at the top of `execute` (coding standard)

- [x] **Task 4: Extend the state schema additively** (AC: 1)
  - [x] In `src/mastra/workflows/develop-story/state.ts` add
        `sandboxId: z.string().optional().describe(...)` [Source: prd.develop-story-workflow.md#state-model]
  - [x] Keep the "intentionally partial — extended by later stories" header comment accurate

- [x] **Task 5: Author fixtures + tests with the Node built-in test runner** (AC: 1, 2, 3; IV1–IV3, IV5)
  - [x] Create co-located `src/mastra/workspace/develop-story/sandbox.spec.ts` (`node:test` +
        `node:assert/strict`); create a temp `workingDir` at test time (`fs.mkdtemp`), clean up in
        `after`/`afterEach` [Source: architecture/concepts/tech-stack.md#tooling-ops]
  - [x] IV1: `createRunSandbox({ workingDir })` → `start()` → `runRepoCommand(sandbox, 'node', ['-e',
        'process.stdout.write("sandbox-ok")'])` asserts `exitCode === 0` and `stdout` contains `sandbox-ok`
  - [x] IV2: `createRunSandbox({ workingDir, provider: 'remote-stub' })` runs the same command through the
        same interface and returns a `CommandResult`-shaped object (same call site)
  - [x] IV3: a spy `WorkspaceSandbox` records `executeCommand` calls — assert `runRepoCommand` calls it and
        nothing else; assert `sandbox.id` is a non-empty string
  - [x] Spec imports sources with explicit `.ts` extension (the documented spec-only exception;
        `allowImportingTsExtensions: true` already set by 6.1) [Source: architecture/concepts/coding-standards.md#modules-imports]
  - [x] Confirm `npm test` passes and `npx tsc --noEmit` is clean (IV5); confirm `src/mastra/index.ts`
        unchanged (IV4)

## Dev Notes

### Scope decision (read first)

Like 6.1 and 6.2, this story delivers **importable modules + tests only** — it does **not** assemble or
register a `createWorkflow(...).commit()` pipeline, and does **not** modify `src/mastra/index.ts` (IV4).
The sandbox factory (`sandbox.ts`), the `runRepoCommand` seam, the `bind-sandbox-step.ts`, and the
additive `sandboxId` state field are produced as standalone modules. Full workflow assembly and the
additive registration belong to the **Workflow Foundation** epic (global Epic 12). This honours the epic
guidance that "the `Workspace`, sandbox, and credential resolver are introduced only in the story that
first needs them." [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#stories-breakdown]

**Deliberate scope boundaries (each owned by a sibling):**

- **Clone routing stays host-side (6.2 decision, not re-homed here).** NFR9 confines target-repo **code**
  execution (tests/build/install/lint) to the sandbox. The `git clone` itself is a trusted, deterministic
  host-side git invocation (6.2) and is **not** moved into the sandbox by this story. 6.3 introduces the
  sandbox command-execution path for *target-repo* commands only.
  [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (Scope decision)]
  [Source: prd.develop-story-workflow.md#NFR9]
- **Credentials / auth → Story 6.4.** No `credentialsRef` resolution or secret handling occurs here; the
  sandbox runs offline fixture commands. [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-6.4-gitauth--credentials-resolver]
- **Re-attach on resume → Story 6.5.** This story *binds* a fresh sandbox; re-attaching/re-provisioning a
  sandbox after a cold resume (FR12a) is 6.5. [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-6.5-re-materialize-on-resume-gate]
- **Teardown / orphan GC → Story 6.6.** This story may `start()` a sandbox; terminal-state teardown
  (`destroy()`) via `onFinish`/`onError` and the TTL sweeper are 6.6.
  [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-6.6-working-dir--sandbox-cleanup--orphan-gc]

### Dependency note (read second)

This story **depends on Story 6.2** (`workingDir` + `provisioned` state fields, the `repoRoot(requestContext)`
accessor, and the `workspace/develop-story/` + `tools/develop-story/` directories). **6.2 is now `accepted`
(merged) and its modules are on disk** — confirmed present: `src/mastra/tools/develop-story/repo-root.ts`
(exports `repoRoot(requestContext)` / `workingDirFor(runId)` / `workspaceRoot()`),
`src/mastra/workspace/develop-story/{workspace,provision}.ts`, and
`src/mastra/workflows/develop-story/state.ts` (with the `workingDir` + `provisioned` fields). **6.3 is
therefore unblocked.** The bind step's resolution of `workingDir` can be wired against the live 6.2 accessor
and state field; the `sandbox.ts` helper + tests remain independently buildable.
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-flow]
[Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (status: accepted)]

### Architectural note — sandbox is per-run-constructed, not a Workspace resolver

The Mastra `Workspace` API accepts a **filesystem resolver** (`({ requestContext }) => WorkspaceFilesystem`)
but the **`sandbox` is a single static instance**, not a per-request resolver
[Source: node_modules/@mastra/core/dist/workspace/workspace.d.ts (`WorkspaceConfig.sandbox: TSandbox`)]. So
true *per-run* binding keyed by `runId`/`workingDir` (FR22 isolation) is achieved by **constructing the
sandbox per run** (bound to that run's `workingDir`) in the bind step — not by relying on the single sandbox
the 6.2 `workspace.ts` factory carries. The Workspace-carried `LocalSandbox` from 6.2 is the trusted-local
default placeholder; 6.3's `createRunSandbox` is the real per-run seam, and `sandboxId` records the
constructed instance for reattach/teardown (6.5/6.6).
[Source: prd.develop-story-workflow.md#state-model (sandboxId: "set when a sandbox is provisioned; used to reattach/tear down")]

### Previous Story Insights

From Story 6.1 (accepted, PR #51) and Story 6.2 (drafted) — carry these forward:
- **Discriminated-`outputSchema` halt pattern.** Steps return `z.discriminatedUnion('ok', [{ ok: true, … },
  { ok: false, blockingIssues }])` and **catch** their typed error rather than rethrowing — reuse this for
  the bind step's construction-failure path. Keep the success variant explicit (`{ ok: true, sandboxId }`)
  — the 6.1 QA cycle turned on the success-variant shape. [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.qa.1.run-input-contract-repo-url-parsing.md]
- **`execute` context shape (verified against `@mastra/core@1.38.0`).** Use `state` + `await setState(...)`
  (not `getState()`); `runId`, `requestContext`, `logger`, `mastra` are all on the step execute context.
  [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (Previous Story Insights)]
- **Node test-runner relative-import caveat.** Node's native type-stripping needs explicit `.ts` extensions
  on **relative** specifiers in files it executes directly; package imports (`@mastra/core/workspace`) and
  **type-only** imports need none. **Mitigation here:** keep `sandbox.ts` (factory + `runRepoCommand` +
  stub) free of relative imports so it IS node:test-covered; the thin `bind-sandbox-step.ts` (relative
  imports to `state.ts` / `sandbox.ts` / `repo-root.ts`) is `tsc --noEmit`-covered only.
  [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (Previous Story Insights)]
- `allowImportingTsExtensions: true` is already in `tsconfig.json` (added by 6.1) — no tsconfig change
  needed. [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.implementation.1.run-input-contract-repo-url-parsing-initial-run.md]

### Data Models

The state field **added** by this story (additive to the 6.1/6.2 partial schema):

| State field | Type | Source |
| --- | --- | --- |
| `sandboxId` | `string?` (optional) | set when the per-run sandbox is provisioned; drives reattach (6.5) / teardown (6.6) |

[Source: prd.develop-story-workflow.md#state-model (new — sandbox)]

Existing fields read by this story: `workingDir` (from 6.2 — the sandbox binds to it). All 6.1/6.2 fields
are unchanged.

### API Specifications

No tracker/external HTTP API in this story. The one external surface is **shell command execution via the
sandbox** (`sandbox.executeCommand`), exercised against an **offline `node -e` fixture** in tests (no
network, no auth).

**Mastra `@mastra/core/workspace` — verified against the installed `1.38.0` dist:**

- `WorkspaceSandbox` interface — `readonly id: string`, `readonly name: string`, `readonly provider:
  string`; optional `executeCommand(command: string, args?: string[], options?: ExecuteCommandOptions):
  Promise<CommandResult>`; optional lifecycle `start()`/`stop()`/`destroy()`/`isReady()`/`getInfo()`.
  [Source: node_modules/@mastra/core/dist/workspace/sandbox/sandbox.d.ts]
- `new LocalSandbox({ workingDirectory?, id?, env?, timeout?, isolation? })` — binds command execution to
  `workingDirectory`; exposes `id`/`name = 'LocalSandbox'`/`provider = 'local'`; implements
  `executeCommand` (default spawn+wait from the `MastraSandbox` base), `start()` (creates the working dir),
  `destroy()`. `isolation` defaults to `'none'` (direct host exec for the trusted-local default).
  [Source: node_modules/@mastra/core/dist/workspace/sandbox/local-sandbox.d.ts]
  [Source: node_modules/@mastra/core/dist/workspace/sandbox/mastra-sandbox.d.ts (default executeCommand)]
- `CommandResult extends ExecutionResult` — `{ success, exitCode, stdout, stderr, executionTimeMs,
  timedOut?, killed?, command?, args? }`. `ExecuteCommandOptions` — `{ timeout?, env?, cwd?, onStdout?,
  onStderr?, abortSignal?, maxRetainedBytes? }`. [Source: node_modules/@mastra/core/dist/workspace/sandbox/types.d.ts]
- Subpath barrel exports the values `LocalSandbox` / `MastraSandbox` and the **types** `WorkspaceSandbox`,
  `CommandResult`, `ExecuteCommandOptions`, `SandboxInfo`. [Source: node_modules/@mastra/core/dist/workspace/index.d.ts]

> **API grounding rule:** verify these shapes against the installed `@mastra/core` (`1.38.0`) and the
> `mastra` skill docs before coding — do not rely on memory. [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation]

### Component Specifications

No UI. Headless backend/framework modules. Mastra Studio renders the assembled workflow's form in a later
epic — out of scope here.

### File Locations

New files (all additive; nothing existing is modified except the additive `state.ts` field):

```
src/mastra/
├── workflows/develop-story/
│   ├── state.ts                      # MODIFIED — add sandboxId field
│   └── steps/
│       └── bind-sandbox-step.ts      # NEW — bind per-run sandbox (thin; tsc-checked)
└── workspace/develop-story/          # created by 6.2; this story adds:
    ├── sandbox.ts                    # NEW — createRunSandbox / runRepoCommand / StubRemoteSandbox
    └── sandbox.spec.ts               # NEW — node:test (local exec / stub-remote routing / spy-no-host)
```

- `sandbox.ts` is the PRD code-org's planned `workspace/develop-story/sandbox.ts` ("pluggable per-run
  sandbox (LocalSandbox default, remote swap-in)") — this story creates it.
  [Source: prd.develop-story-workflow.md#code-organization-and-standards]
- Naming: lower-`kebab-case` files, named exports, `camelCase` symbols, `kebab-case` `id` strings.
  [Source: architecture/concepts/coding-standards.md#naming]

### Testing

- **Framework:** Node's built-in test runner (`node:test` + `node:assert/strict`) — no new dependency
  (Node `>=22.13`). Reuse the `npm test` script wired by 6.1
  (`node --experimental-strip-types --test "src/**/*.spec.ts"`).
  [Source: architecture/concepts/tech-stack.md#tooling-ops]
- **Location:** co-located `sandbox.spec.ts` beside `sandbox.ts`.
- **Fixture strategy (offline, deterministic):** create the `workingDir` at test time with
  `fs.mkdtemp(path.join(os.tmpdir(), 'syntact-sandbox-'))`; run `node -e` (guaranteed present, no network)
  as the fixture command; clean up temp dirs and call `sandbox.destroy?.()` in an `after`/`afterEach` hook.
- **Spec-only `.ts`-extension exception:** spec imports sources with explicit `.ts`
  (`import { createRunSandbox } from './sandbox.ts'`); production modules keep extensionless imports.
  `sandbox.ts` must avoid **relative** imports (use `@mastra/core/workspace` + `node:*` + type-only) so Node
  can run the spec. [Source: architecture/concepts/coding-standards.md#modules-imports]
- **Coverage:** no `testing-strategy.md` exists; the PRD scopes coverage thresholds as *target-repo policy,
  not framework constants* — verification = the fixtures pass + `tsc --noEmit` clean.
  [Source: prd.develop-story-workflow.md#FR6]
- **Bind-step note:** `bind-sandbox-step.ts` imports `@mastra/core/workflows` + relative modules, so (per
  the 6.1/6.2 caveat) it is **not** unit-run by node:test; its type contract is enforced by `tsc --noEmit`.
  The behaviour it wraps (factory + seam) is fully covered by `sandbox.spec.ts`.

### Manual Testing Steps

**Prerequisites**:
- Repo cloned; `npm install` done; Node `>=22.13` active.
- 6.2 modules present on disk (Task 3 wiring depends on them). No app server needed — headless modules
  verified via the test runner + type-checker.

**Navigation Path**:
1. Terminal at repo root → run the type-check and the test suite (no UI/Studio surface; the workflow is not
   yet assembled or registered).

**Verification Steps**:
- **AC1 / IV3**: `npm test` → `sandbox.spec.ts` asserts the bound sandbox exposes a non-empty `id` and that
  `runRepoCommand` routes only through `executeCommand` (spy sandbox).
- **AC2 / IV1 / IV2**: the local-provider test runs `node -e` in a temp `workingDir` and asserts
  `exitCode 0` + expected `stdout`; the `remote-stub` provider test runs the same command through the same
  interface and returns the same `CommandResult` shape.
- **AC3 / IV3**: assert no host `child_process` execution of target-repo code — `runRepoCommand` calls
  `sandbox.executeCommand` exclusively.
- **AC1 (state)**: open `state.ts` → confirm `sandboxId` field present with `.describe(...)`.
- **IV4**: `git status` shows `src/mastra/index.ts` unchanged; `npm run dev` still boots the existing
  composition (optional spot-check).
- **IV5**: `npx tsc --noEmit` → exits 0.

**Edge Cases / Key Risks**:
- A selected provider that does **not** implement `executeCommand` (optional in the interface) → `runRepoCommand`
  must throw a clear `Error`, not call `undefined`.
- `LocalSandbox.start()` must run before `executeCommand` (it creates `workingDirectory`); a missing/relative
  `workingDir` must surface clearly, not silently exec in the wrong dir.
- `isolation` defaults to `'none'` (direct host exec) — acceptable for the **trusted-local default** only;
  the story's IV must not assume native OS isolation is active (untrusted repos require a remote provider).
- The `remote-stub` provider must be a real `WorkspaceSandbox` (offline, no SDK) — it proves *routing*, not
  remote execution; do not let it shell out to the host beyond the deterministic fixture.

### Rollback Plan

- **What to revert**: the new files `src/mastra/workspace/develop-story/sandbox.ts` (+ `sandbox.spec.ts`),
  `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts`, and the additive `sandboxId` field in
  `state.ts`.
- **Revert steps**: `git revert` the story PR (or delete the new files and remove the one state field).
- **Impact of rollback**: none on existing functionality — the modules are not imported by
  `src/mastra/index.ts` or any running workflow yet; removing them changes no runtime behaviour.
- **Rollback complexity**: **Simple** (revert PR). No database migration, no schema migration, no data
  mutation. Any sandbox started during tests is `destroy()`-ed in the test hook; stray per-run dirs are
  reclaimed by the (future) Story 6.6 TTL GC. [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#risk-mitigation]

### Technical Constraints

- **Runtime / modules**: native ESM (`type: module`); `import`/`export` only; relative imports extensionless
  in production modules (`moduleResolution: bundler`). [Source: architecture/concepts/tech-stack.md#runtime]
- **TypeScript**: `^6.0.3`, `strict: true`, ES2022, `noEmit: true` (tsc is type-check only).
  [Source: architecture/concepts/tech-stack.md#languages]
- **Schemas**: `zod ^4.4.3`; `.describe(...)` on Studio-/LLM-visible fields; every step declares
  `inputSchema` + `outputSchema`. [Source: architecture/concepts/coding-standards.md#schemas-zod]
- **Imports**: `createStep` from `@mastra/core/workflows`; `LocalSandbox` + sandbox types from
  `@mastra/core/workspace`. [Source: architecture/concepts/coding-standards.md#modules-imports]
- **No `process.cwd()`**: the sandbox binds to `state.workingDir` / `repoRoot(requestContext)` (FR21), never
  `process.cwd()`. [Source: prd.develop-story-workflow.md#FR21]
- **Security / sandbox (the core of this story)**: target-repo command execution (tests/build/install/lint)
  MUST go through the sandbox, never the host process; the `LocalSandbox`/host default is gated to **trusted**
  repos; untrusted repos require a remote provider swapped in per run without code change (NFR9). No secrets:
  the fixture commands are unauthenticated; `credentialsRef` resolution is 6.4.
  [Source: prd.develop-story-workflow.md#NFR9]
- **Error handling**: throw `Error` with a clear, secret-free message on a bad provider / missing
  `executeCommand`; the bind step catches construction/start failures and returns the blocking variant.
  [Source: architecture/concepts/coding-standards.md#tools]

### Flow

```yaml
---
title: Story 6.3 — bind per-run sandbox + route target-repo command execution
type: Sequence (sequenceDiagram)
assumptions: >
  The bind step runs after 6.2's provision step. It constructs a per-run sandbox bound to
  state.workingDir (LocalSandbox default; provider key selects a remote swap-in per NFR9),
  starts it, and writes sandboxId to state + the live handle to requestContext. All later
  target-repo command execution flows through runRepoCommand → sandbox.executeCommand, never
  host child_process. Clone (6.2), credentials (6.4), re-attach (6.5), teardown (6.6) are out
  of scope.
---
```

```mermaid
sequenceDiagram
    participant WF as Workflow (Phase -1)
    participant Step as bind-sandbox-step.execute
    participant Fac as sandbox.ts (createRunSandbox)
    participant SB as WorkspaceSandbox (Local | remote-stub)
    participant State as state + requestContext
    participant Tools as later edit/test/build tools

    WF->>Step: execute({ state.workingDir, runId, requestContext })
    Step->>Fac: createRunSandbox({ workingDir, provider })
    alt provider construction/start fails
        Fac-->>Step: throw Error
        Step-->>WF: { ok: false, blockingIssues } (clean HALT)
    else sandbox bound
        Fac-->>Step: sandbox (id, executeCommand)
        Step->>SB: await sandbox.start()
        Step->>State: setState({ sandboxId: sandbox.id }); requestContext.set('sandbox', sandbox)
        Step-->>WF: { ok: true, sandboxId } → proceed
        Note over Tools,SB: from here, every target-repo command…
        Tools->>SB: runRepoCommand(sandbox, 'npm', ['test'])  →  sandbox.executeCommand(...)
        SB-->>Tools: CommandResult (never host child_process)
    end
```

**Architectural assumptions:** the bind step is the Phase -1 seam following 6.2's provision step; the bound
sandbox (recorded as `sandboxId`) is the single execution surface for all target-repo code (NFR9). The
provider is selectable per run (config, not code) so a remote sandbox swaps in for untrusted repos with no
call-site change. The clean-halt path returns a structured blocking outcome the assembled workflow (Workflow
Foundation epic) converts into a `bail()`/HALT.

## QA Handoff

**Completed**: 2026-06-06
**Developer**: develop-story pipeline (Claude)
**Branch**: feature/story.6.3.pluggable-per-run-sandbox
**PR**: [to be added at Step 4]

### Summary of Changes

Delivered the pluggable per-run sandbox as standalone, importable modules + tests — no workflow
assembly, no `src/mastra/index.ts` change (IV4 honoured). Four files:

- **NEW `src/mastra/workspace/develop-story/sandbox.ts`** — `createRunSandbox({ workingDir, provider? })`
  factory (default `local` → `new LocalSandbox({ workingDirectory })`; provider resolved from arg → env
  `SYNTACT_SANDBOX_PROVIDER` → `'local'`); `runRepoCommand(sandbox, command, args?, opts?)` single
  command-execution seam delegating only to `sandbox.executeCommand` (throws a clear `Error` if the
  provider lacks it); `SandboxProvider` union (`'local' | 'remote-stub'`); `StubRemoteSandbox` — an
  offline `WorkspaceSandbox` that advertises `provider='remote-stub'` while delegating to an internal
  `LocalSandbox`, proving the abstraction is provider-agnostic with **no remote SDK dependency**. The
  module has **no relative imports** so it is node:test-runnable.
- **NEW `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts`** — `createStep` mirroring the
  6.1/6.2 discriminated-`outputSchema` halt pattern; resolves `workingDir` (state/input → `repoRoot()`),
  constructs + `start()`s the sandbox, writes `state.sandboxId`, stashes the live handle on
  `requestContext('sandbox')`, returns `{ ok: true, sandboxId }`. `repoRoot()` is called **inside** the
  try (it throws when unset) so the clean-halt contract returns `{ ok: false, blockingIssues }`.
- **MODIFIED `src/mastra/workflows/develop-story/state.ts`** — additive `sandboxId: z.string().optional()`
  field; partial-schema header comment updated to "repo + workspace + sandbox fields".
- **NEW `src/mastra/workspace/develop-story/sandbox.spec.ts`** — `node:test`, explicit `.ts` imports,
  `mkdtemp` temp `workingDir`, `after` cleanup.

**Implementation decision affecting testing:** `WorkspaceSandbox` (via the `Lifecycle` base) requires a
mutable `status: ProviderStatus` member in addition to `id`/`name`/`provider`. The stub delegates `status`
(get/set) to its inner `LocalSandbox`, and asserts `inner.executeCommand!` (typed optional on the
interface, always present on `LocalSandbox`). This surfaced under `tsc --noEmit` (the node:test runner
strips types and did not), so both gates were run.

### Testing Instructions for QA

1. `npm test` → all tests pass, including the 6 new sandbox tests (IV1/IV2/IV3 + 2 error-path tests).
2. `npx tsc --noEmit` → exits 0 (IV5).
3. `git status src/mastra/index.ts` → empty (IV4 — index unchanged).
4. Inspect `state.ts` → `sandboxId` field present with `.describe(...)` (AC1 state).

### Areas Requiring Special Attention

- **NFR9 seam:** `runRepoCommand` is the ONLY target-repo command path — it never touches
  `node:child_process`; IV3's spy confirms it routes exclusively through `executeCommand`.
- **Provider swap:** `remote-stub` runs the identical command through the same interface with no call-site
  change (IV2) — the swap-without-code-change proof.
- **bind-sandbox-step** has relative imports, so it is `tsc --noEmit`-checked only (not node:test-run), per
  the 6.1/6.2 caveat; its wrapped behaviour (factory + seam) is fully covered by `sandbox.spec.ts`.

### Known Limitations

- `LocalSandbox` `isolation` defaults to `'none'` (direct host exec) — acceptable for the trusted-local
  default only; untrusted repos require a real remote provider (deferred, NFR9).
- Credentials/auth (6.4), re-attach on resume (6.5), teardown/orphan GC (6.6) are out of scope by design.
- No workflow assembly or `index.ts` registration (Workflow Foundation epic).

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing
- [x] Integration tests passing (if applicable) — IV1–IV3 covered by node:test
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [x] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-06
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.6.3.qa.1.pluggable-per-run-sandbox.md](./story.6.3.qa.1.pluggable-per-run-sandbox.md)
- **Gate File**: [story.6.3.gate.1.pluggable-per-run-sandbox.yml](./story.6.3.gate.1.pluggable-per-run-sandbox.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1–IV5)
- **Tests Executed**: 22 (6 new sandbox tests)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. NFR9 command-execution seam verified (spy-confirmed exclusive routing through `executeCommand`); `index.ts` unchanged (IV4); `tsc --noEmit` clean (IV5).

## QA Report

[Link to QA report will be added here when QA testing is complete]

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date | Version | Description | Author |
| --- | --- | --- | --- |
| 2026-06-06 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-06 | 1.1 | Review: refreshed stale dependency note (6.2 now accepted + on disk) | Review-Story |
| 2026-06-06 | 1.2 | Review: plan refinements — bind-step `workingDir` resolution inside try (clean-halt safety); dropped deprecated `isReady()` from stub | Review-Story |
| 2026-06-06 | 1.3 | Review passed (9/10) — status promoted Draft → Ready for Development | Review-Story |
| 2026-06-06 | 1.4 | Implemented Tasks 1–5: sandbox.ts (factory/seam/stub), bind-sandbox-step.ts, additive `sandboxId` state field, sandbox.spec.ts. All 22 tests pass; `tsc --noEmit` clean; index.ts unchanged. Status → Ready for Review | develop-story |
