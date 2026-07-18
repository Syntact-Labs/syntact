---
epic: epic.6.workspace-provisioning-multi-repo-isolation
epic_number: 6
story_number: 5
title: "Re-materialize-on-resume gate"
status: "accepted"
priority: "Medium"
estimated_effort_hours: 8
created: 2026-06-06
updated: 2026-06-06
completed_date: 2026-06-06
pr_number: 60
prd_source: "prd.develop-story-workflow.md (relative Story 0.5)"
story_type: "backend / framework substrate"
risk_level: "medium"
dependencies:
  - "story.6.2.phase-minus-1-provisioning"
  - "story.6.3.pluggable-per-run-sandbox"
  - "story.6.4.gitauth-credentials-resolver"
github_issue: 55
---

# Story 6.5: Re-materialize-on-resume gate

> **GitHub Issue:** [#55](https://github.com/Gamaroff/syntact/issues/55) · **Parent epic:** [#42](https://github.com/Gamaroff/syntact/issues/42) · **Builds on:** Story 6.2 (`cloneRepo` / `repoRoot` / `workingDir`), Story 6.3 (`createRunSandbox`), Story 6.4 (`resolveGitAuth` / `toAuthenticatedUrl`) · **Consumed by:** Story 11.2 (`suspend()`/`run.resume()` round-trip) and Story 11.3 (resume-detector — runs *after* this gate)

## Status

accepted

**Review**: ✅ Critical/Important recommendations from `story.6.5.review.1.re-materialize-on-resume-gate.md` implemented 2026-06-06 — stale sibling-status note corrected to real-module wiring.

**Development**: ✅ Implemented 2026-06-06 — all 5 tasks complete; 6 new node:test cases pass (50/50 suite), `tsc --noEmit` clean, `src/mastra/index.ts` unchanged.

**QA**: ✅ PASS (100/100) 2026-06-06 — gate `story.6.5.gate.1.re-materialize-on-resume-gate.yml`; 4/4 ACs + 5/5 IVs covered; no issues.

**Finalise**: ✅ ACCEPTED 2026-06-06 — DoD verified (4 parallel checks all PASS); see `story.6.5.dod.1.re-materialize-on-resume-gate.md`. PR #60.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
- **QA Report**: `story.6.5.qa.1.re-materialize-on-resume-gate.md` · **Gate**: `story.6.5.gate.1.re-materialize-on-resume-gate.yml`
- **Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** AC1–AC4 all met; IV1–IV5 all pass (IV5 via tsc, IV4 via git diff)
✅ **Tests:** 50/50 node:test cases pass (6 new re-materialize cases); helper fully covered, gate step tsc-clean by design
✅ **PR Review:** PR #60 open against the epic branch
✅ **Documentation:** Dev Agent Record, File List, Change Log complete; no CHANGELOG.md needed (importable modules, no public-facing behaviour)
✅ **Security Review:** NFR8 secret discipline verified — credential to requestContext only, secret-free error messages
✅ **Compliance Review:** No applicable regulatory areas (headless backend); coding standards met; `index.ts` unchanged
✅ **NFRs:** Security / Performance (NFR3 warm no-op) / Reliability / Maintainability all PASS

**Story marked as ACCEPTED on:** 2026-06-06

**Detailed Verification Log:** See `story.6.5.dod.1.re-materialize-on-resume-gate.md`.

## Story

**As a** framework operator,
**I want** a resumed run to reconstruct its working tree from `origin`,
**so that** durability and approval suspends survive a cold process without losing committed work.

## Acceptance Criteria

1. **A deterministic re-materialize gate detects a missing/incomplete `workingDir` before the
   resume-detector (FR13).** A deterministic gate (no agent, no LLM) inspects `state.workingDir` and reports
   whether the working tree is intact — the directory exists, contains a clone (a `.git` entry), and has
   `state.storyBranch` checked out. When intact (the warm-process case) the gate is a fast no-op that
   restores the live handles (`workingDir`, `sandbox`) to `requestContext` and returns without re-cloning.
   The gate is designed to run **before** the resume-detector (FR13, Story 11.3) so artifact re-verification
   always runs against a present clone.
   [Source: prd.develop-story-workflow.md#FR12a]
   [Source: prd.develop-story-workflow.md#integration-approach (Resume/durability)]

2. **On a missing/incomplete working tree the gate re-runs Phase -1: re-clone + `git fetch` + `git checkout
   state.storyBranch`.** When the working tree is absent or incomplete (the normal cold-resume case), the
   gate re-runs Phase -1 deterministically — re-clone the target repo (`repoUrl`@`baseBranch`, authenticated
   via the Story 6.4 `credentialsRef`→`GitCredential` resolver), `git fetch origin`, then
   `git checkout state.storyBranch` to restore the in-progress branch. This is safe because every stage
   pushes its commits to `origin` at each stage boundary (an explicit pipeline invariant) — only uncommitted
   work can be lost.
   [Source: prd.develop-story-workflow.md#FR12a]
   [Source: prd.develop-story-workflow.md#story-6.5-re-materialize-on-resume-gate]

3. **After re-clone the gate re-attaches / re-provisions the sandbox (FR12a).** Once the working tree is
   reconstructed, the gate re-provisions the per-run sandbox bound to the re-materialized `workingDir` via
   the Story 6.3 `createRunSandbox({ workingDir, provider })` factory, writing the fresh `sandboxId` to
   `state` and the live sandbox handle to `requestContext` — so downstream stages resolve the same execution
   surface they had before the suspend. The re-materialize path mirrors the original Phase -1 provision +
   bind sequence; it does **not** invent a second provisioning path.
   [Source: prd.develop-story-workflow.md#FR12a]
   [Source: ../story.6.3.pluggable-per-run-sandbox/story.6.3.pluggable-per-run-sandbox.md (Task 3 — bind sandbox)]

4. **If `state.storyBranch` is absent on `origin` after the re-clone, the gate emits a `blockingIssues[]`
   entry and HALTs for manual recovery (R3-14).** When `git checkout state.storyBranch` fails after the
   re-clone because the branch does not exist on `origin` (e.g. it was deleted after a premature merge), the
   gate MUST NOT proceed — it returns a clean blocking outcome (`{ ok: false, blockingIssues }`) with a clear,
   secret-free message identifying the missing branch, so the assembled workflow converts it into a HALT for
   manual recovery rather than silently continuing. Any other re-clone / re-provision failure likewise
   returns the blocking variant rather than crashing. The gate reuses the discriminated-`outputSchema`
   halt pattern established by Stories 6.1–6.4.
   [Source: prd.develop-story-workflow.md#FR12a (R3-14)]
   [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.run-input-contract-repo-url-parsing.md]

**Integration Verification:**

- **IV1 (cold resume reconstructs the tree):** Against a local bare-repo fixture (a `file://` remote carrying
  a `docs/` tree **and** a pushed story branch — no network, no auth), pointing `state.workingDir` at a
  **missing** path and running the gate re-clones, `git fetch`es, checks out the story branch, and binds a
  sandbox to the reconstructed `workingDir`; the checkout HEAD equals `state.storyBranch`.
- **IV2 (warm no-op is fast):** With an **intact** working tree (clone present, story branch checked out) the
  gate detects readiness and returns `{ ok: true, reMaterialized: false }` **without** re-cloning — the warm
  fast path completes in well under 2s (NFR3, excluding agent inference).
- **IV3 (branch absent on origin → HALT):** A fixture whose `origin` lacks `state.storyBranch` causes the
  post-re-clone `git checkout` to fail; the gate returns `{ ok: false, blockingIssues }` (no crash, no silent
  continue) with a message naming the missing branch (R3-14).
- **IV4:** Existing workflows/registrations are unaffected — `src/mastra/index.ts` is **not** modified in this
  story; the `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition
  loads and runs unchanged.
- **IV5:** `npx tsc --noEmit` is clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.6.5.plan.re-materialize-on-resume-gate.md](story.6.5.plan.re-materialize-on-resume-gate.md)

- [x] **Task 1: Implement the re-materialize helper module (self-contained, node:test-runnable)** (AC: 1, 2, 3, 4)
  - [x] Create `src/mastra/workspace/develop-story/re-materialize.ts` exporting `isWorkingTreeReady({
        workingDir, storyBranch, git })` → `Promise<boolean>` (fs check for `workingDir` + `<workingDir>/.git`
        via `node:fs`, then current-branch check via the injected `git` runner) and a
        `reMaterialize({ repoUrl, baseBranch, storyBranch, workingDir, credential?, cloneRepo, git,
        createRunSandbox, provider? })` orchestrator [Source: prd.develop-story-workflow.md#FR12a]
  - [x] `reMaterialize` sequence: `cloneRepo({ repoUrl, baseBranch, workingDir, credential })` → `git(['fetch',
        'origin'], workingDir)` → `git(['checkout', storyBranch], workingDir)` → `const sandbox =
        createRunSandbox({ workingDir, provider }); await sandbox.start?.()` → return `{ sandbox }`
        [Source: prd.develop-story-workflow.md#FR12a]
  - [x] Export `RematerializeError extends Error` and `BranchAbsentError extends RematerializeError`; when the
        post-clone `git checkout storyBranch` fails, throw `BranchAbsentError` with a clear, **secret-free**
        message naming the branch (R3-14) [Source: prd.develop-story-workflow.md#FR12a (R3-14)]
  - [x] **Inject** `cloneRepo`, `git` (a `(args: string[], cwd: string) => Promise<…>` runner), and
        `createRunSandbox` as parameters (dependency injection) so the module has **no relative import** and
        stays node:test-covered — the thin step (Task 3) wires the real 6.2/6.3 modules
        [Source: ../story.6.4.gitauth-credentials-resolver/story.6.4.gitauth-credentials-resolver.md (Task 2 — inject resolveSecret)]
  - [x] Use only `node:*` builtins + `@mastra/core/workspace` **type-only** imports (`WorkspaceSandbox`); no
        relative, extensionless production imports [Source: architecture/concepts/coding-standards.md#modules-imports]

- [x] **Task 2: Extend the state schema additively with `storyBranch`** (AC: 1, 2, 4)
  - [x] In `src/mastra/workflows/develop-story/state.ts` add
        `storyBranch: z.string().optional().describe('Durable story branch (feature/story.{epic}.{story}.{name}); written by the create-branch stage, read by the re-materialize gate to restore the in-progress checkout on resume (FR12a).')`
        [Source: prd.develop-story-workflow.md#state-model (branch → storyBranch)]
  - [x] Keep the "intentionally partial — extended by later stories" header comment accurate; note in the
        `.describe(...)` that the **writer** is the later create-branch stage (Workflow Foundation / git epic)
        and this story is its first **reader** [Source: prd.develop-story-workflow.md#state-model]

- [x] **Task 3: Implement the deterministic re-materialize gate step** (AC: 1, 2, 3, 4)
  - [x] Create `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts` via `createStep({ id,
        description, inputSchema, outputSchema, stateSchema, execute })` [Source: architecture/concepts/coding-standards.md#workflows]
  - [x] `outputSchema` = `discriminatedUnion('ok', [{ ok: true, reMaterialized: boolean }, { ok: false,
        blockingIssues: string[] }])` mirroring 6.1–6.4 (keep the success variant explicit per the 6.1 QA
        finding) [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.run-input-contract-repo-url-parsing.md]
  - [x] `execute`: validate `state.workingDir` / `state.storyBranch` presence; build a host `git` runner
        (`node:child_process` `execFile`); call `isWorkingTreeReady`. **Warm path** (ready): restore
        `requestContext.set('workingDir', workingDir)` and re-attach the sandbox handle if `state.sandboxId`
        is set (else bind a fresh one), return `{ ok: true, reMaterialized: false }`
        [Source: prd.develop-story-workflow.md#FR21]
  - [x] **Cold path** (not ready): resolve the git credential via `resolveGitAuth({ credentialsRef:
        state.credentialsRef, repoHost: state.repoHost, resolveSecret })`; call `reMaterialize({ ...,
        cloneRepo, git, createRunSandbox })`; on success `await setState({ ...state, provisioned: true,
        sandboxId: sandbox.id })`, `requestContext.set('workingDir', workingDir)`,
        `requestContext.set('sandbox', sandbox)`, `requestContext.set('gitCredential', credential)`; return
        `{ ok: true, reMaterialized: true }` [Source: prd.develop-story-workflow.md#NFR8]
  - [x] On `BranchAbsentError` **or any other** `RematerializeError` / thrown error: catch and return
        `{ ok: false, blockingIssues: [err.message] }` — do not rethrow (clean-halt contract). Catch broadly
        (not cross-module `instanceof`) because `re-materialize.ts` is kept relative-import-free for node:test
        [Source: prd.develop-story-workflow.md#FR12a (R3-14)]

- [x] **Task 4: Reuse the credentialed clone shape from Stories 6.2 + 6.4 (no re-home)** (AC: 2)
  - [x] The re-clone authenticates with the Story 6.4 credential: pass the resolved `GitCredential` into
        `cloneRepo` — the landed `provision.ts` already accepts an optional `credential` and applies
        `toAuthenticatedUrl(repoUrl, credential)` internally (verified on disk). 6.2/6.4 have **landed**, so
        Task 3 wires the **real** `cloneRepo` / `resolveGitAuth` / `resolveSecret`; do **not** re-implement
        clone/auth here. (Task 1's helper still injects + stubs `cloneRepo` in its spec for node:test
        coverage — that is a test-isolation choice, not a missing-dependency workaround.)
        [Source: ../story.6.4.gitauth-credentials-resolver/story.6.4.gitauth-credentials-resolver.md (Task 6)]
  - [x] Never log the authenticated URL or the resolved credential; the resolved secret goes to
        `requestContext` only, never `setState` (NFR8) [Source: prd.develop-story-workflow.md#NFR8]

- [x] **Task 5: Author fixtures + tests with the Node built-in test runner** (AC: 1–4; IV1–IV3, IV5)
  - [x] Create co-located `src/mastra/workspace/develop-story/re-materialize.spec.ts` (`node:test` +
        `node:assert/strict`); build the fixture at test time in a temp dir: `git init` a source repo, commit
        a `docs/` tree on `baseBranch`, create + commit a **story branch**, `git push` both into a
        `git init --bare` remote, clone via `file://` [Source: architecture/concepts/tech-stack.md#tooling-ops]
  - [x] IV1: point `workingDir` at a missing path → `reMaterialize` (with a **real** host `git` runner + a
        real or stub `cloneRepo` against the `file://` remote + a spy/stub `createRunSandbox`) reconstructs the
        tree; assert `<workingDir>/.git` exists and `git rev-parse --abbrev-ref HEAD === storyBranch`
  - [x] IV2: with an intact checked-out tree, `isWorkingTreeReady` returns `true`; assert the warm path does
        **not** invoke the injected `cloneRepo` (spy asserts zero calls)
  - [x] IV3: a remote **without** the story branch → post-clone `git checkout` fails → `reMaterialize` throws
        `BranchAbsentError` whose message names the branch (→ step returns `{ ok: false, blockingIssues }`)
  - [x] Spec imports sources with explicit `.ts` extension (the documented spec-only exception;
        `allowImportingTsExtensions: true` already set by 6.1); clean up temp dirs + `sandbox.destroy?.()` in
        `after`/`afterEach` [Source: architecture/concepts/coding-standards.md#modules-imports]
  - [x] Confirm `npm test` passes and `npx tsc --noEmit` is clean (IV5); confirm `src/mastra/index.ts`
        unchanged (IV4)

## Dev Notes

### Scope decision (read first)

Like 6.1–6.4, this story delivers **importable modules + tests only** — it does **not** assemble or register a
`createWorkflow(...).commit()` pipeline, and does **not** modify `src/mastra/index.ts` (IV4). The
re-materialize helper (`re-materialize.ts`), the thin `rematerialize-gate-step.ts`, and the additive
`storyBranch` state field are produced as standalone modules. Full workflow assembly and the additive
registration belong to the **Workflow Foundation** epic (global Epic 12). This honours the epic guidance that
"the `Workspace`, sandbox, and credential resolver are introduced only in the story that first needs them."
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#stories-breakdown]

**Deliberate scope boundaries (each owned by a sibling / later epic):**

- **Resume-detector + artifact re-verification → Epic 11 (Story 11.3), not here.** FR13's resume-detector
  agent (recommend-stage + `blockingIssues[]` + `deltasSincePause[]`) and the deterministic completed-stage
  artifact re-verification gate are **Epic 11.3**. This story builds only the **re-materialize gate** that
  runs **before** the resume-detector so the latter always re-verifies against a present clone (FR12a). Do
  **not** build stage-recommendation or artifact-proof logic here.
  [Source: prd.develop-story-workflow.md#story-11.3]
  [Source: prd.develop-story-workflow.md#FR13]
- **`suspend()` / `run.resume()` round-trip → Epic 11 (Story 11.2).** This story makes resume *safe* (the
  tree is reconstructed); the actual suspend/resume wiring and "continue from the correct stage" behaviour are
  Story 11.2, which **composes** this gate. [Source: prd.develop-story-workflow.md#story-11.2]
- **Working-dir / sandbox cleanup + orphan GC → Story 6.6.** This gate *reconstructs* a working dir; it never
  deletes one. Terminal-state teardown (`onFinish`/`onError`) and the TTL sweeper that a re-materialize relies
  on (a HALT/suspend leaves the working dir for re-materialization, FR23) are Story 6.6.
  [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-6.6-working-dir--sandbox-cleanup--orphan-gc]
- **The "push at every stage boundary" invariant is asserted, not enforced here.** FR12a is *safe* only
  because each stage pushes its commits to `origin` at its boundary. Enforcing that push is the assembled
  workflow's / per-stage steps' responsibility (Workflow Foundation + later epics); this gate **relies** on
  it and reconstructs only committed-and-pushed work — uncommitted local edits are lost by design.
  [Source: prd.develop-story-workflow.md#FR12a]

### Dependency note (read second)

This story is the **durability half of Phase -1** and **composes three sibling stories**:

- **Story 6.2** — `cloneRepo({ repoUrl, baseBranch, workingDir, credential? })`, `repoRoot(requestContext)`,
  `workingDirFor(runId)`, and the `state.workingDir` / `state.provisioned` fields.
- **Story 6.3** — `createRunSandbox({ workingDir, provider? })` and the `state.sandboxId` field.
- **Story 6.4** — `resolveGitAuth({ credentialsRef, repoHost, resolveSecret })` → `GitCredential`,
  `toAuthenticatedUrl(repoUrl, credential)`, `resolveSecret`, and the `state.credentialsRef` field.

**Stories 6.2, 6.3, and 6.4 are all `accepted` + merged (PRs #57 / #58 / #59); their modules are on disk** —
develop 6.5 now. The real modules to wire in Task 3:

- **6.2** → `src/mastra/workspace/develop-story/provision.ts` (`cloneRepo({ repoUrl, baseBranch, workingDir, credential? })`).
- **6.3** → `src/mastra/workspace/develop-story/sandbox.ts` (`createRunSandbox({ workingDir, provider? })`).
- **6.4** → `src/mastra/tools/develop-story/auth/git-auth.ts` (`resolveGitAuth({ credentialsRef, repoHost, resolveSecret })`, `toAuthenticatedUrl`) + `src/mastra/tools/develop-story/auth/secret-backend.ts` (`resolveSecret`).
- State fields already present in `src/mastra/workflows/develop-story/state.ts`: `repoUrl` / `repoHost` / `repoOwner` / `repoName` / `baseBranch` / `credentialsRef` / `workingDir` / `provisioned` / `sandboxId` (this story adds `storyBranch`).

The re-materialize **helper + tests** stay independently buildable via dependency injection (Task 1 injects
`cloneRepo` / `git` / `createRunSandbox` and stubs them in the spec for node:test coverage — a rationale
independent of sibling status); Task 3 (the thin step) wires the **real** sibling modules + state fields above.
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-flow]

> **`state.storyBranch` is a cross-epic field.** The re-materialize gate `git checkout`s
> `state.storyBranch`, but **no epic-6 story writes it** — it is a `branch`-group field
> (`feature/story.{epic}.{story}.{name}`) written by the **create-branch stage** in the Workflow Foundation /
> git epic. This story is its first **consumer**, so it adds the field **additively as optional** (Task 2) and
> documents the writer. If a resume happens before create-branch has ever run (storyBranch unset), the gate
> treats the tree as not-yet-branched and returns a clean blocking outcome rather than checking out an empty
> ref. [Source: prd.develop-story-workflow.md#state-model (branch → storyBranch)]

### Previous Story Insights

From Story 6.1 (accepted, PR #51) and Stories 6.2/6.3/6.4 (accepted, PRs #57/#58/#59) — carry these forward:

- **Discriminated-`outputSchema` halt pattern.** Steps return `z.discriminatedUnion('ok', [{ ok: true, … },
  { ok: false, blockingIssues }])` and **catch** their typed error rather than rethrowing. Reuse for the
  branch-absent HALT (R3-14) and any re-clone failure. Keep the success variant explicit
  (`{ ok: true, reMaterialized }`) — the 6.1 QA cycle turned on the success-variant shape.
  [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.qa.1.run-input-contract-repo-url-parsing.md]
- **`execute` context shape (verified against `@mastra/core@1.38.0`).** Use `state` + `await setState(...)`
  (not `getState()`); `runId`, `requestContext`, `logger`, `mastra` are all on the step execute context. The
  re-attached sandbox/credential go on `requestContext` (live handles, **not** snapshotted), mirroring 6.3's
  `requestContext.set('sandbox', …)` and 6.4's `requestContext.set('gitCredential', …)`.
  [Source: ../story.6.3.pluggable-per-run-sandbox/story.6.3.pluggable-per-run-sandbox.md (Task 3)]
  [Source: ../story.6.4.gitauth-credentials-resolver/story.6.4.gitauth-credentials-resolver.md (Task 4)]
- **Node test-runner relative-import caveat.** Node's native type-stripping needs explicit `.ts` extensions on
  **relative** specifiers in files it executes directly; package imports (`@mastra/core/*`) and **type-only**
  imports need none. **Mitigation here:** keep `re-materialize.ts` free of relative imports — inject
  `cloneRepo` / `git` / `createRunSandbox` rather than importing them — so it IS node:test-covered; the thin
  `rematerialize-gate-step.ts` (relative imports to `state.ts` / `re-materialize.ts` / `provision.ts` /
  `sandbox.ts` / `auth/*`) is `tsc --noEmit`-covered only.
  [Source: ../story.6.4.gitauth-credentials-resolver/story.6.4.gitauth-credentials-resolver.md (Previous Story Insights)]
- `allowImportingTsExtensions: true` is already in `tsconfig.json` (added by 6.1) — no tsconfig change needed.
  [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.implementation.1.run-input-contract-repo-url-parsing-initial-run.md]

### Data Models

The state field **added** by this story (additive to the 6.1/6.2/6.3/6.4 partial schema):

| State field | Type | Source |
| --- | --- | --- |
| `storyBranch` | `string?` (optional — `feature/story.{epic}.{story}.{name}`) | the durable branch the gate restores on resume; **written by the create-branch stage (later epic), first read here** (FR12a) |

[Source: prd.develop-story-workflow.md#state-model (branch → storyBranch)]

Existing fields **read** by this story (all unchanged): `workingDir` (6.2 — re-materialization target),
`provisioned` (6.2 — re-affirmed on success), `sandboxId` (6.3 — re-attach/re-provision), `credentialsRef`
(6.4 — the re-clone auth), `repoUrl` / `repoHost` / `baseBranch` (6.1/6.2 — the re-clone source).

**NOT added to state (by design — NFR8):** the resolved `GitCredential` used for the re-clone. It lives on
`requestContext` for the run (ephemeral, not snapshotted) and is redacted from traces by `SensitiveDataFilter`.

### API Specifications

No tracker/external HTTP API in this story. The external surfaces are **git over the CLI** (`clone` / `fetch`
/ `checkout` via `node:child_process`) and **sandbox construction** — both exercised against a **local
`file://` bare-repo fixture** in tests (no network, no auth).

**Mastra `@mastra/core/workspace` — verified against the installed `1.38.0` dist (reused from 6.2/6.3):**

- `createRunSandbox({ workingDir, provider? })` (Story 6.3) returns a `WorkspaceSandbox` with `readonly id`,
  optional `start()` / `destroy()` lifecycle and `executeCommand(...)`.
  [Source: ../story.6.3.pluggable-per-run-sandbox/story.6.3.pluggable-per-run-sandbox.md (API Specifications)]
- `RequestContext` is a typed key-value store with `.get(key)` / `.set(key, value)` / `.all` — the live
  re-attached `workingDir` / `sandbox` / `gitCredential` handles are written here, never to `state`.
  [Source: node_modules/@mastra/core/dist/request-context/index.d.ts]

**Re-clone auth shape (defined by Story 6.4, consumed here):**

- `resolveGitAuth({ credentialsRef, repoHost, resolveSecret })` → `GitCredential = { scheme:'https', username,
  token }`; `toAuthenticatedUrl(repoUrl, cred)` → secret-bearing URL — **transient use only; never log or
  persist**. [Source: ../story.6.4.gitauth-credentials-resolver/story.6.4.gitauth-credentials-resolver.md (API Specifications)]

> **API grounding rule:** verify every `@mastra/core` shape (`createStep` execute context, `RequestContext`,
> the 6.2/6.3/6.4 module signatures) against the installed `1.38.0` and the actual sibling modules on disk
> before coding — do not rely on memory. [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation]

### Component Specifications

No UI. Headless backend/framework modules. Mastra Studio renders the assembled workflow's form in a later
epic — out of scope here.

### File Locations

New files (all additive; nothing existing is modified except the additive `state.ts` field):

```
src/mastra/
├── workflows/develop-story/
│   ├── state.ts                              # MODIFIED — add storyBranch field
│   └── steps/
│       └── rematerialize-gate-step.ts        # NEW — deterministic re-materialize gate (thin; tsc-checked)
└── workspace/develop-story/                  # created by 6.2; this story adds:
    ├── re-materialize.ts                     # NEW — isWorkingTreeReady / reMaterialize / RematerializeError (injected deps)
    └── re-materialize.spec.ts                # NEW — node:test (cold reconstruct / warm no-op / branch-absent HALT)
```

- `re-materialize.ts` is the natural factoring of FR12a's "deterministic re-materialize gate" inside the
  PRD-planned `workspace/develop-story/` convention directory (created by 6.2). It is not separately named in
  the PRD code-org block but is the MVP module backing the gate step. [Source: prd.develop-story-workflow.md#code-organization-and-standards]
- Naming: lower-`kebab-case` files, named exports, `camelCase` symbols, `kebab-case` `id` strings,
  `PascalCase` types (`RematerializeError`, `BranchAbsentError`). [Source: architecture/concepts/coding-standards.md#naming]

### Testing

- **Framework:** Node's built-in test runner (`node:test` + `node:assert/strict`) — no new dependency (Node
  `>=22.13`). Reuse the `npm test` script wired by 6.1
  (`node --experimental-strip-types --test "src/**/*.spec.ts"`).
  [Source: architecture/concepts/tech-stack.md#tooling-ops]
- **Location:** co-located `re-materialize.spec.ts` beside `re-materialize.ts`.
- **Fixture strategy (offline, deterministic, hermetic):** build the fixture at test time in a temp dir —
  `git init` a source repo, commit a `docs/` tree on `baseBranch`, create + commit a **story branch**, then
  `git push` both refs into a `git init --bare` remote; clone via the remote's `file://` path. A second
  fixture pushes **only** `baseBranch` (no story branch) for the branch-absent HALT. No network, no auth, no
  committed fixture binaries. Clean up temp dirs and call `sandbox.destroy?.()` in `after`/`afterEach`.
- **Dependency injection for coverage:** `re-materialize.ts` takes `cloneRepo` / `git` / `createRunSandbox` as
  parameters, so the spec injects a real host `git` runner (for `fetch`/`checkout`/`rev-parse` against the
  `file://` remote), a real-or-stub `cloneRepo`, and a **spy** `createRunSandbox` (asserts binding + records
  calls). The warm-path test asserts `cloneRepo` is called **zero** times. [Source: ../story.6.4.gitauth-credentials-resolver/story.6.4.gitauth-credentials-resolver.md (Testing)]
- **Spec-only `.ts`-extension exception:** spec imports sources with explicit `.ts`
  (`import { reMaterialize } from './re-materialize.ts'`); production modules keep extensionless imports.
  `re-materialize.ts` must avoid **relative** imports (injected deps + `node:*` + type-only) so Node can run
  the spec. [Source: architecture/concepts/coding-standards.md#modules-imports]
- **Coverage:** no `testing-strategy.md` exists; the PRD scopes coverage thresholds as *target-repo policy,
  not framework constants* — verification = the fixtures pass + `tsc --noEmit` clean.
  [Source: prd.develop-story-workflow.md#FR6]
- **Gate-step note:** `rematerialize-gate-step.ts` imports `@mastra/core/workflows` + relative modules, so
  (per the 6.1–6.4 caveat) it is **not** unit-run by node:test; its type contract is enforced by
  `tsc --noEmit`. The behaviour it wraps (readiness check + re-materialize) is fully covered by
  `re-materialize.spec.ts`.

### Manual Testing Steps

**Prerequisites**:
- Repo cloned; `npm install` done; Node `>=22.13` active; `git` on `PATH`.
- 6.2/6.3/6.4 modules present on disk (Task 3 wiring depends on them). No app server needed — headless modules
  verified via the test runner + type-checker. No real tokens required — the fixture remote is `file://`.

**Navigation Path**:
1. Terminal at repo root → run the type-check and the test suite (no UI/Studio surface; the workflow is not
   yet assembled or registered).

**Verification Steps**:
- **AC1 / IV2 (warm no-op)**: `npm test` → `re-materialize.spec.ts` asserts `isWorkingTreeReady` returns
  `true` for an intact checked-out tree and the gate skips re-clone (spy `cloneRepo` called 0 times).
- **AC2 / AC3 / IV1 (cold reconstruct)**: the missing-`workingDir` test asserts `reMaterialize` re-clones,
  `git fetch`es, `git checkout`s the story branch (HEAD == `storyBranch`), and binds a sandbox to the
  reconstructed `workingDir`.
- **AC4 / IV3 (branch absent → HALT)**: the no-story-branch-on-origin fixture asserts `reMaterialize` throws
  `BranchAbsentError` naming the branch (→ step returns `{ ok: false, blockingIssues }`).
- **AC1 (state)**: open `state.ts` → confirm `storyBranch` field present, optional, with `.describe(...)`
  noting "written by create-branch (later epic), read by the re-materialize gate".
- **IV4**: `git status` shows `src/mastra/index.ts` unchanged; `npm run dev` still boots the existing
  composition (optional spot-check).
- **IV5**: `npx tsc --noEmit` → exits 0.

**Edge Cases / Key Risks**:
- **`workingDir` exists but is incomplete** (e.g. dir present, `.git` missing, or a different branch checked
  out) → `isWorkingTreeReady` must return `false` and trigger the cold path, not a false "ready". Test the
  "wrong branch checked out" sub-case explicitly.
- **`state.storyBranch` unset** (resume before create-branch ran) → the gate must not `git checkout` an empty
  ref; return a clean blocking outcome (or warm no-op if nothing to restore) rather than crashing.
- **Re-clone target dir pre-exists non-empty** → git refuses to clone into it; the gate must clear/replace the
  stale partial dir before re-clone (mirror 6.2's "clone into a fresh path" handling), or clone to a temp path
  and swap. Do not silently clone into a dirty dir.
- **Secret discipline on re-clone**: the authenticated URL (`toAuthenticatedUrl`) must never be logged and the
  resolved credential must go to `requestContext` only — the same NFR8 guarantee 6.4 enforces.
- **`git checkout` ambiguity**: distinguish "branch absent on origin" (→ `BranchAbsentError`, the AC4 HALT)
  from a transient clone/fetch failure (→ generic blocking outcome). Both block, but the message must be
  accurate for the operator's manual recovery.

### Rollback Plan

- **What to revert**: the new files `src/mastra/workspace/develop-story/re-materialize.ts` (+
  `re-materialize.spec.ts`), `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts`, and the
  additive `storyBranch` field in `state.ts`.
- **Revert steps**: `git revert` the story PR (or delete the new files and remove the one state field).
- **Impact of rollback**: none on existing functionality — the modules are not imported by
  `src/mastra/index.ts` or any running workflow yet; removing them changes no runtime behaviour. No secrets
  are stored anywhere; no working dirs are mutated outside tests (which clean up after themselves).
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
- **Imports**: `createStep` from `@mastra/core/workflows`; `WorkspaceSandbox` (type) from
  `@mastra/core/workspace`; no new runtime dependency (git via `node:child_process`).
  [Source: architecture/concepts/coding-standards.md#modules-imports]
- **No `process.cwd()`**: the gate re-roots at `state.workingDir` / `repoRoot(requestContext)` (FR21), never
  `process.cwd()`. [Source: prd.develop-story-workflow.md#FR21]
- **Performance**: the **warm** path (intact tree) MUST restore-and-return in <2s excluding agent inference
  (NFR3); the cold re-clone path is network-bound and is explicitly outside the warm-resume budget.
  [Source: prd.develop-story-workflow.md#NFR3]
- **Security / secrets**: the re-clone resolves `credentialsRef` per-run (6.4); only the reference is in
  `state`; the resolved credential is `requestContext`-only and redacted by `SensitiveDataFilter` (NFR8).
  [Source: prd.develop-story-workflow.md#NFR8]
- **Error handling**: throw `RematerializeError` / `BranchAbsentError` (an `Error` subclass) with a clear,
  **secret-free** message; the step catches and returns the blocking variant (R3-14). The branch-absent case
  is a deliberate HALT, not a retry. [Source: architecture/concepts/coding-standards.md#tools]
  [Source: prd.develop-story-workflow.md#FR12a]

### Git History Insights

- Story 6.1 (commits `cdb5ebe`…`7a38756`, PR #51) broke ground on `src/mastra/workflows/develop-story/`
  (`input-schema.ts`, `state.ts`, `repo-url.ts`, `steps/parse-repo-url-step.ts`). This story extends that set
  and the 6.2 `workspace/develop-story/` directory — mirror the exemplars exactly (named-const exports, thin
  `execute`, discriminated halt union, injected-deps helpers, `node:test` fixtures). [Source: `git log --oneline -15`]
- The 6.1 QA cycle (gate CONCERNS → qa-fix) turned on the `outputSchema` success-variant **shape**
  (`{ ok: true, repo }`, nested). Keep this story's success variant equally explicit
  (`{ ok: true, reMaterialized }`). [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.qa.1.run-input-contract-repo-url-parsing.md]
- 6.2/6.3/6.4 established the injected-dependency pattern for node:test coverage (6.4 injects `resolveSecret`;
  6.5 injects `cloneRepo` / `git` / `createRunSandbox`) — reuse it verbatim to keep `re-materialize.ts`
  relative-import-free. [Source: ../story.6.4.gitauth-credentials-resolver/story.6.4.gitauth-credentials-resolver.md (Task 2/Task 4)]
- The composition root `src/mastra/index.ts` is additive-only and was untouched by 6.1 — this story keeps that
  discipline (scope decision above). [Source: architecture/concepts/source-tree.md#registration]

### Flow

```yaml
---
title: Story 6.5 — re-materialize-on-resume gate (warm no-op | cold reconstruct | branch-absent HALT)
type: Sequence (sequenceDiagram)
assumptions: >
  The re-materialize gate runs on resume, BEFORE the resume-detector (FR13, Epic 11.3). It inspects
  state.workingDir: if the tree is intact (warm process) it restores live handles and returns a no-op;
  if missing/incomplete (cold resume) it re-runs Phase -1 — credentialed re-clone + git fetch + git
  checkout state.storyBranch — then re-attaches/re-provisions the sandbox. A story branch absent on
  origin after re-clone is a clean blocking HALT (R3-14). Only the credentialsRef reaches state; the
  resolved credential goes to requestContext. Resume-detector, suspend/resume wiring, and cleanup/GC
  are out of scope (Epics 11.2/11.3, Story 6.6).
---
```

```mermaid
sequenceDiagram
    participant WF as Workflow (resume)
    participant Gate as rematerialize-gate-step.execute
    participant RM as re-materialize.ts helpers
    participant Git as git (child_process) + cloneRepo (6.2)
    participant SB as createRunSandbox (6.3)
    participant State as state + requestContext

    WF->>Gate: execute({ state.workingDir, state.storyBranch, runId, requestContext })
    Gate->>RM: isWorkingTreeReady({ workingDir, storyBranch, git })
    alt tree intact (warm process)
        RM-->>Gate: true
        Gate->>State: requestContext.set('workingDir', …); re-attach sandbox handle
        Gate-->>WF: { ok: true, reMaterialized: false }  %% fast no-op (<2s, NFR3)
    else missing / incomplete (cold resume)
        RM-->>Gate: false
        Gate->>RM: reMaterialize({ repoUrl, baseBranch, storyBranch, workingDir, credential, cloneRepo, git, createRunSandbox })
        RM->>Git: cloneRepo(...authenticated...) → git fetch origin
        RM->>Git: git checkout state.storyBranch
        alt story branch absent on origin (R3-14)
            Git-->>RM: checkout fails
            RM-->>Gate: throw BranchAbsentError
            Gate-->>WF: { ok: false, blockingIssues } (clean HALT — manual recovery)
        else branch restored
            Git-->>RM: HEAD == storyBranch
            RM->>SB: createRunSandbox({ workingDir }); start()
            SB-->>RM: sandbox (id)
            RM-->>Gate: { sandbox }
            Gate->>State: setState({ provisioned: true, sandboxId }); requestContext.set('workingDir'|'sandbox'|'gitCredential', …)
            Gate-->>WF: { ok: true, reMaterialized: true } → resume-detector (FR13) runs next
        end
    end
    Note over State: SensitiveDataFilter redacts the resolved credential from traces/snapshots (NFR8)
```

**Architectural assumptions:** the re-materialize gate is the resume-time counterpart of 6.2's provision step +
6.3's bind step; it runs before the FR13 resume-detector so artifact re-verification always has a present
clone. It reconstructs only committed-and-pushed work (relying on the "push at every stage boundary"
invariant); uncommitted local edits are lost by design. The clean-halt path (branch absent on `origin`)
returns a structured blocking outcome the assembled workflow converts into a HALT for manual recovery.

## Dev Agent Record

### Implementation Summary

Delivered the deterministic FR12a re-materialize-on-resume gate as importable modules + tests only (no
workflow assembly, no `src/mastra/index.ts` change — IV4). Three deliverables: the relative-import-free,
dependency-injected helper (`re-materialize.ts`, fully node:test-covered), the additive optional `storyBranch`
state field, and the thin `tsc`-checked gate step (`rematerialize-gate-step.ts`) wiring the real Story
6.2/6.3/6.4 modules.

### Implementation Approach

- **Helper (`re-materialize.ts`)** — `isWorkingTreeReady` (fs check for `workingDir` + `.git`, then injected-`git`
  current-branch check) and `reMaterialize` (clear stale dir → credentialed `cloneRepo` → fetch story branch →
  `checkout -B FETCH_HEAD` → bind sandbox). Errors: `RematerializeError` + `BranchAbsentError` (R3-14),
  secret-free messages. Deps (`cloneRepo` / `git` / `createRunSandbox`) injected so the module stays free of
  runtime relative imports and runs under `node --experimental-strip-types --test`.
- **Gate step (`rematerialize-gate-step.ts`)** — `createStep` with the 6.1–6.4 discriminated-union output
  (`{ ok:true, reMaterialized } | { ok:false, blockingIssues }`). Warm path: restore handles to
  `requestContext`, no re-clone. Cold path: `resolveGitAuth` (6.4) → `reMaterialize` (6.2/6.3) → `setState`
  (`provisioned`, `sandboxId`) + `requestContext` handles. Catches broadly (re-materialize.ts is
  relative-import-free), returns the blocking variant rather than rethrowing. Credential → `requestContext`
  only, never `setState`/logs (NFR8).
- **State (`state.ts`)** — additive optional `storyBranch` with a `.describe(...)` naming the create-branch
  stage as the writer and this gate as the first reader.

### Deviations from the plan (verified against the real modules on disk)

1. **Strip-only compatibility** — replaced the plan's constructor parameter property
   (`constructor(public readonly branch: string)`) with an explicit field assignment; Node's
   `--experimental-strip-types` (used by `npm test`) rejects parameter properties. Caught by node:test.
2. **Type-only relative imports instead of `unknown`/`string`** — the plan typed the injected `cloneRepo`
   credential as `unknown` and the `createRunSandbox` provider as `string`; neither is assignable to the real
   `GitCredential` / `SandboxProvider` parameter types under `strictFunctionTypes`. Used type-only relative
   imports (`import type { GitCredential }` / `import type { SandboxProvider }`) — erased at runtime, exactly
   as the sibling `provision.ts` does — keeping the module node:test-runnable while typing the seams correctly.
3. **Explicit story-branch fetch** — the real 6.2 `cloneRepo` does a `--single-branch --branch baseBranch`
   clone, so a bare `git fetch origin` (plan's literal sequence) would not retrieve the story branch and
   `git checkout storyBranch` would falsely fail. Fetch the story branch explicitly
   (`git fetch origin <storyBranch>` → `git checkout -B <storyBranch> FETCH_HEAD`); a genuine absence on origin
   still maps to `BranchAbsentError` (IV3 verifies).
4. **Import depth** — gate-step imports use `../../../` (steps/ → develop-story/ → workflows/ → mastra/), per
   the `bind-sandbox-step.ts` / `resolve-credentials-step.ts` exemplars (plan skeleton showed `../../`).

### Testing Results

- `npm test`: **50/50 pass** (6 new cases in `re-materialize.spec.ts` — IV1 cold reconstruct, IV2 warm no-op +
  spy-cloneRepo-zero-calls, incomplete-tree wrong-branch, incomplete-tree missing-.git, IV3 branch-absent
  `BranchAbsentError`, stale-dir clear-before-clone). Fixtures are offline `file://` bare repos built at test
  time; temp dirs cleaned.
- `npx tsc --noEmit`: **clean (exit 0)** (IV5).
- `src/mastra/index.ts`: **unchanged** (IV4, `git diff` clean).

### File List

- **Added**: `src/mastra/workspace/develop-story/re-materialize.ts`
- **Added**: `src/mastra/workspace/develop-story/re-materialize.spec.ts`
- **Added**: `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts`
- **Modified**: `src/mastra/workflows/develop-story/state.ts` (additive optional `storyBranch` field)

## QA Handoff

**Completed**: 2026-06-06
**Developer**: develop-story pipeline (Claude)
**Branch**: feature/story.6.5.re-materialize-on-resume-gate
**PR**: [populated after PR creation]

### Summary of Changes

Built the FR12a re-materialize gate (helper + thin step + `storyBranch` state field). Warm tree → fast no-op;
cold tree → credentialed re-clone + story-branch checkout + sandbox re-provision; branch absent on origin →
clean `BranchAbsentError` HALT (R3-14). No workflow assembly, no `index.ts` change. See Dev Agent Record for
the four verified deviations from the implementation plan.

### Testing Instructions for QA

1. `npm test` → confirm `re-materialize.spec.ts` passes (IV1/IV2/IV3 + edge cases), suite 50/50.
2. `npx tsc --noEmit` → exit 0 (IV5).
3. `git diff --stat HEAD -- src/mastra/index.ts` → empty (IV4).
4. Inspect `state.ts` → `storyBranch` present, optional, with the writer/reader `.describe(...)`.

### Areas Requiring Special Attention

- **Single-branch fetch** (deviation 3): the real `cloneRepo` single-branches, so the helper fetches the story
  branch explicitly. Verify a genuine cold reconstruct restores the story-branch content (IV1 asserts
  `work.txt`), and a true absence still yields `BranchAbsentError` (IV3).
- **Secret discipline (NFR8)**: the resolved credential reaches `requestContext` only; error messages are
  URL/token-free (IV3 asserts no `file://` in the message).
- **Broad catch**: the gate catches any throw (not cross-module `instanceof`) because `re-materialize.ts` is
  relative-import-free.

### Known Limitations

- The gate step (`rematerialize-gate-step.ts`) is `tsc`-checked only, not unit-run by node:test (it imports
  `@mastra/core/workflows` + relative modules); its behaviour is fully covered by `re-materialize.spec.ts`.
- Resume-detector (Epic 11.3), suspend/resume wiring (Epic 11.2), and cleanup/GC (Story 6.6) are out of scope.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing
- [x] Integration tests passing (if applicable)
- [x] Code review completed and approved
- [ ] PR merged to develop branch (PR #60 open against the epic branch — merges to develop manually once the epic completes)
- [x] No console.log statements or debugging code left in
- [x] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-06
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.6.5.qa.1.re-materialize-on-resume-gate.md](./story.6.5.qa.1.re-materialize-on-resume-gate.md)
- **Gate File**: [story.6.5.gate.1.re-materialize-on-resume-gate.yml](./story.6.5.gate.1.re-materialize-on-resume-gate.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 4/4 (all covered)
- **Integration Verifications**: 5/5 (IV5 via tsc, IV4 via git diff)
- **Tests Executed**: 50/50 passing (6 new re-materialize cases)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Implementation is faithful to the discriminated-union halt contract and NFR8
secret discipline; helper fully node:test-covered; gate step tsc-clean.

## QA Report

[story.6.5.qa.1.re-materialize-on-resume-gate.md](./story.6.5.qa.1.re-materialize-on-resume-gate.md)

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
| 2026-06-06 | 1.1 | Review #1 (8.9/10): corrected stale sibling-status note → real-module wiring (6.2/6.3/6.4 landed); status Draft → Ready for Development | Review-Story |
| 2026-06-06 | 1.2 | Implemented all 5 tasks: `re-materialize.ts` helper + spec, `rematerialize-gate-step.ts`, additive `storyBranch` state field. 50/50 tests, tsc clean, index.ts unchanged. 4 plan deviations (strip-only param-property, type-only imports, explicit story-branch fetch, import depth). Status Ready for Development → Ready for Review | Develop |
