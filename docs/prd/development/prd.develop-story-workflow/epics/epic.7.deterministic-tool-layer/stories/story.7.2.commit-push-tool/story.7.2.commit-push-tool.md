---
epic: epic.7.deterministic-tool-layer
epic_number: 7
story_number: 2
title: "Commit & push tool"
status: "accepted"
priority: "High"
prd_source: "prd.develop-story-workflow.md (relative Story 2.2)"
story_type: "backend / deterministic tool"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-07
updated: 2026-06-07
completed_date: 2026-06-07
pr_number: 69
dependencies:
  - "story.6.4.gitauth-credentials-resolver"
  - "story.7.1.branch-tool"
github_issue: 64
---

# Story 7.2: Commit & push tool

| Field | Value |
|-------|-------|
| GitHub Issue | [#64](https://github.com/Gamaroff/syntact/issues/64) |
| Parent Epic | [#43](https://github.com/Gamaroff/syntact/issues/43) |

## Status

Accepted

**Review**: ✅ All review recommendations from `story.7.2.review.1.commit-push-tool.md` implemented 2026-06-07
**Development**: ✅ Implemented 2026-06-07 — 3 files created, 9 unit tests + 77/77 suite green, `tsc --noEmit` clean, `src/mastra/index.ts` unchanged (IV3)
**QA**: ✅ PASS 100/100 (`story.7.2.gate.1.commit-push-tool.yml`)
**Accepted**: ✅ 2026-06-07 — DoD verified (`story.7.2.dod.1.commit-push-tool.md`)

## Story

**As a** workflow author,
**I want** a deterministic tool that stages intended changes, commits them as a Conventional Commit, and pushes to `origin`,
**so that** every stage boundary is durably committed using the per-run resolved credential.

## Acceptance Criteria

1. **Given** a working tree in the clone with changes to commit, **when** the commit & push tool runs, **then** it stages the intended changes **excluding the in-progress implementation report** (`story.{epic}.{story}.implementation.{N}.md`, `type=implementation` per CR6 / naming-conventions).
2. The commit message is a valid Conventional Commit per `git-strategy.md` / CR5 — `<type>(<scope>): <description>` with `<type>` drawn from the allowed set (`feat | fix | docs | style | refactor | perf | test | chore | ci | build`); an invalid type or empty description is rejected before any git mutation.
3. The change is committed in the clone (`git commit`) and pushed to `origin` using the **`GitAuth`-resolved credential** (global Story 6.4, Epic 6) read from `requestContext.get('gitCredential')` — the tool **never** re-resolves the secret and **never** logs the token or the authenticated URL (NFR8).
4. The tool returns the **commit hash** (`git rev-parse HEAD`) to state, along with the validated commit message and the pushed branch name.
5. The tool is rooted at the per-run clone via `repoRoot(requestContext)` (FR21) and runs `git` with `cwd: workingDir` — it never reads `process.cwd()`; a `dryRun` flag skips the network push (verifying staging + commit + message validation without pushing) for fixture testing.
6. **Given** the stage step produced **no staged changes** (empty working tree, or every change excluded), **when** the tool reaches the commit step, **then** it raises a clear `CommitToolError` (`"No staged changes to commit"`) **before** invoking `git commit` — never surfacing a raw git failure.

**Integration Verification:**

- **IV1:** The dry-run path is verified on a scratch branch in a **cloned-repo fixture** — staging excludes the implementation report, the commit lands, and the push is skipped (`dryRun: true`) so no network is required.
- **IV2:** The assembled commit message validates against the Conventional-Commit format (allowed-type regex); a disallowed type (e.g. `wip(scope): …`) throws `CommitToolError` before any git mutation.
- **IV3:** `tsc --noEmit` is clean; existing workflows / `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** the commit/push is the durable side-effect; undo is a manual `git revert` / branch reset in the persisted clone (see Rollback Plan). The tool itself is importable-only and removed by deleting its files.

## Tasks / Subtasks

> Detailed implementation guide: [story.7.2.plan.commit-push-tool.md](story.7.2.plan.commit-push-tool.md)

- [x] **Task 1: Core commit module — relative-import-free, injectable git runner** (AC: 1, 2, 3, 4, 5)
  - [x] Create `src/mastra/tools/develop-story/commit.ts` with an injectable `GitRunner` type returning `{ stdout: string; stderr: string }` (mirror the `git(args, cwd)` runner in `rematerialize-gate-step.ts`, **not** `provision.ts`'s `void`-returning variant — this tool needs stdout to read the commit hash) and a `defaultGitRunner` over `node:child_process` `execFile('git', args, { cwd })` [Source: src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18]
  - [x] Define a local `CommitToolError extends Error` (do **not** import from sibling modules) — relative-import-free so the co-located spec runs under `node --experimental-strip-types --test` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7]
  - [x] Keep `commit.ts` relative-import-free; `GitCredential` is imported **type-only** (`import type { GitCredential } from './auth/git-auth'`) — erased at runtime, exactly as `provision.ts` does it [Source: src/mastra/workspace/develop-story/provision.ts:5-7]
- [x] **Task 2: Conventional-Commit message build + validation** (AC: 2)
  - [x] Implement `ALLOWED_TYPES` = `['feat','fix','docs','style','refactor','perf','test','chore','ci','build']` and `validateConventionalCommit(message)` — regex `^(feat|fix|docs|style|refactor|perf|test|chore|ci|build)(\([a-z0-9-]+\))?(!)?: .+` (throws `CommitToolError` on mismatch) [Source: docs/development/git-strategy.md#commit-message-convention]
  - [x] Implement `buildCommitMessage({ type, scope, description, body?, footer? })` → assembles `<type>(<scope>): <description>` (scope optional → `<type>: <description>`), trims, then runs it through `validateConventionalCommit` before returning (reject empty description / disallowed type early) [Source: docs/development/git-strategy.md#format]
- [x] **Task 3: Stage-with-exclusion + commit + push core** (AC: 1, 3, 4, 5, 6)
  - [x] Implement `stageChanges({ workingDir, reportPath?, runGit })`: stage intended changes excluding the in-progress implementation report via a git pathspec — `git add -A -- . ':(exclude)<reportPathspec>'`, where `reportPathspec` defaults to the CR6 implementation-report glob `*.implementation.*.md` (or the explicit `reportPath` when supplied) [Source: docs/development/naming-conventions.md#workflow-extension-cr6-note]
  - [x] Implement `commitAndPush({ workingDir, message, branch, credential?, remote='origin', dryRun=false, runGit })`: `git commit -m <message>`; resolve the commit hash with `git rev-parse HEAD`; when `dryRun` is false, push to the **credential-bearing remote URL** built inline (mirror `provision.ts`'s `authenticatedCloneUrl` — keep the shaper inline so the module stays relative-import-free; the spec asserts parity with `toAuthenticatedUrl`) via `git push <authedUrl> HEAD:<branch>`; when `dryRun` is true, skip the push entirely [Source: src/mastra/workspace/develop-story/provision.ts:44-52; src/mastra/tools/develop-story/auth/git-auth.ts:66-75]
  - [x] **Empty-staging guard (AC6):** before `git commit`, assert there are staged changes (`git diff --cached --name-only` non-empty) and throw `CommitToolError('No staged changes to commit')` otherwise — surface a clear error rather than a raw git failure when nothing remains after the report exclusion
  - [x] **Secret hygiene (NFR8):** scrub any thrown error so the token / authenticated URL never appears in the message — mirror `provision.ts`'s catch-and-redact on the clone path. **Note:** the inline `scrub()` uses a URL-pattern regex (`https?://[^@\s]+@` → `https://***@`) rather than `provision.ts`'s split-on-literal-`credential.token`; both satisfy NFR8 and the regex needs no credential in scope — this divergence is intentional [Source: src/mastra/workspace/develop-story/provision.ts (clone catch block); docs/architecture/concepts/coding-standards.md#anti-patterns]
- [x] **Task 4: createTool wrapper (tsc-only, wires the real seam + credential)** (AC: 3, 4, 5)
  - [x] Create `src/mastra/tools/develop-story/commit-push-tool.ts` exporting `commitPushTool = createTool({ id: 'commit-and-push', ... })` with zod `inputSchema` (`type`, `scope` optional, `description`, `branch`, `reportPath` optional, `dryRun` default `false`) and `outputSchema` (`commitHash`, `message`, `branch`, `pushed`) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]
  - [x] In `execute`, resolve the clone via `repoRoot(requestContext)` and read the resolved credential via `requestContext.get('gitCredential')` (set by the re-materialize / provisioning gate — **do not** call `resolveGitAuth` / `resolveSecret` here); delegate to `buildCommitMessage` → `stageChanges` → `commitAndPush` with the default git runner [Source: src/mastra/tools/develop-story/repo-root.ts:18-28; src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:88]
- [x] **Task 5: Co-located unit tests (`node:test`)** (AC: 1, 2, 3, 4, 5; IV1, IV2)
  - [x] Create `src/mastra/tools/develop-story/commit.spec.ts` driving the core against a **real temporary git repo fixture** (init repo + an `origin` bare/`file://` remote in `os.tmpdir()`, mirroring `re-materialize.spec.ts` / `provision.spec.ts`) — assert: staging excludes the implementation report at its **real nested depth** (write it under a `docs/prd/.../stories/story.7.2.commit-push-tool/story.7.2.implementation.1.md` path, not flat at the repo root — the report only ever lives nested per CR6, so the test must prove the `*.implementation.*.md` pathspec matches across `/`) (IV1); commit message validation rejects a disallowed type (IV2); `dryRun:true` commits without pushing; commit hash is returned; the inline authed-URL shaper matches `toAuthenticatedUrl` (parity, no silent divergence) [Source: src/mastra/workspace/develop-story/provision.spec.ts; src/mastra/workspace/develop-story/re-materialize.spec.ts:40-55]
  - [x] Import the SUT with the `.ts` extension (`from './commit.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/repo-root.spec.ts:3]
- [x] **Task 6: Verification** (AC: 1-5; IV3)
  - [x] Run `npm test` (all specs green, including the new commit suite) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change

## Dev Notes

### Previous Story Insights

This is the **second story of Epic 7**; Story 7.1 (branch tool) establishes the pattern this story repeats almost verbatim. Carry these decisions forward:

- **Module split (mirror 7.1):** logic in a bare-named, relative-import-free module (`commit.ts`) with a co-located `node:test` spec; a thin `createTool` wrapper (`commit-push-tool.ts`, tsc-only) that wires `repoRoot` + the default git runner. The wrapper is **not** unit-tested under `node:test` (it imports `@mastra/core` + relative `repo-root`) [Source: story.7.1.branch-tool.md#testing-requirements].
- **Re-rooting seam (reuse, do not re-implement):** `repoRoot(requestContext)` is the single FR21 seam. Resolve `workingDir` through it; never read `requestContext.get('workingDir')` independently or touch `process.cwd()` [Source: src/mastra/tools/develop-story/repo-root.ts:18-28].
- **Injectable git runner — use the stdout-returning variant:** 7.1 could use `provision.ts`'s `void`-returning `GitRunner`, but this tool must read `git rev-parse HEAD`, so mirror `rematerialize-gate-step.ts`'s `git(args, cwd) => Promise<{ stdout, stderr }>` instead [Source: src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18].
- **`@mastra/core@1.38.0` signature:** `execute` receives validated input as the first arg; the request context is on the second arg. Coding-standards still names the pinned version as `1.36.0` — **verify the API shape against the lockfile (`1.38.0`), not memory** [Source: src/mastra/tools/weather-tool.ts:15-18; docs/architecture/concepts/coding-standards.md (anti-patterns)].

### Data Models / State

- The commit hash result is the durable proof-of-commit for the stage boundary; it is returned to the workflow as `commitHash`. The develop-story `state.ts` is a documented **partial port** ("Later stories extend this schema additively") — there is no `commitHash` / `reportPath` field on it yet. This story ships the **importable tool only** and does not edit `state.ts`; the consuming control-flow epic (global **Epic 10**) wires the output into state [Source: src/mastra/workflows/develop-story/state.ts:3-5].
- The **in-progress implementation report** to exclude is `story.{epic}.{story}.implementation.{N}.md` (`type=implementation`), the CR6 workflow-extension artifact co-located in the story directory; the naming doc ties it to `state.reportPath` (a field a later story adds). The tool accepts an explicit `reportPath` and otherwise excludes by the `*.implementation.*.md` glob [Source: docs/development/naming-conventions.md#workflow-extension-cr6-note].
- The push **credential** is the `GitCredential` from Story 6.4, placed on the request context by the provisioning / re-materialize gate as `requestContext.set('gitCredential', credential)` — "ephemeral — never snapshotted (NFR8)". The tool **reads** it from there; it does not call `resolveGitAuth` / `resolveSecret` itself [Source: src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:74,88].

### API / Tool Specification

`createTool` shape (canonical minimal form is `weather-tool.ts`) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]:

```ts
export const commitPushTool = createTool({
  id: 'commit-and-push',
  description: 'Stage intended changes (excluding the in-progress implementation report), commit as a Conventional Commit, and push to origin using the per-run resolved credential (CR5).',
  inputSchema: z.object({
    type: z.string().describe('Conventional Commit type — one of feat|fix|docs|style|refactor|perf|test|chore|ci|build'),
    scope: z.string().optional().describe('Optional commit scope, e.g. "story.7.2" or a module name'),
    description: z.string().describe('Imperative, lower-case commit description (the <description> after the colon)'),
    branch: z.string().describe('Branch to push (typically the story branch from Story 7.1)'),
    reportPath: z.string().optional().describe('Path (relative to the clone) of the in-progress implementation report to exclude from staging; defaults to the *.implementation.*.md glob'),
    dryRun: z.boolean().default(false).describe('When true, stage + commit + validate but skip the network push (fixture/test path)'),
  }),
  outputSchema: z.object({
    commitHash: z.string().describe('git rev-parse HEAD after the commit'),
    message: z.string().describe('The validated Conventional-Commit message that was committed'),
    branch: z.string(),
    pushed: z.boolean().describe('false when dryRun skipped the push'),
  }),
  execute: async (input, { requestContext }) => { /* repoRoot, read gitCredential, build → stage → commit/push */ },
});
```

- Throw a local `CommitToolError` (a plain `Error` subclass) with a **secret-free** message on unrecoverable conditions (disallowed type, empty description, push failure) [Source: docs/architecture/concepts/coding-standards.md#tools; src/mastra/tools/develop-story/auth/git-auth.ts:26-31].

### Conventional Commit rules (CR5 / git-strategy.md)

The format this tool encodes [Source: docs/development/git-strategy.md#commit-message-convention]:

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

| Field | Rule |
| --- | --- |
| `<type>` | One of `feat, fix, docs, style, refactor, perf, test, chore, ci, build`. Anything else → `CommitToolError`. |
| `<scope>` | Optional; lowercase, hyphen-separated component/module name (`auth`, `user`, `story-7-2`). Omitted ⇒ `<type>: <description>`. |
| `<description>` | Required, non-empty; imperative mood, lowercase, no trailing period. |

Validation regex: `^(feat|fix|docs|style|refactor|perf|test|chore|ci|build)(\([a-z0-9-]+\))?(!)?: .+`

### Git command sequence

Deterministic command plan (all run with `cwd: workingDir`):

1. **Build + validate message** (pure, no git) — assemble `<type>(<scope>): <description>`; reject disallowed type / empty description **before** any git mutation (IV2).
2. **Stage with exclusion** — `git add -A -- . ':(exclude)<reportPathspec>'` (default `*.implementation.*.md`) so the in-progress report is never committed (AC1).
3. **Commit** — `git commit -m <message>` (the validated Conventional Commit).
4. **Resolve hash** — `git rev-parse HEAD` → `commitHash` (AC4).
5. **Push** (skipped when `dryRun`) — build the credential-bearing remote URL inline (mirror `provision.ts`) and `git push <authedUrl> HEAD:<branch>`; scrub the token from any error (NFR8) (AC3).

> **Host git vs sandbox:** commit/push is git plumbing against local repo metadata + the remote, not target-repo *code* execution, so it runs via host `git` with `cwd: workingDir` — the same path `provision.ts` / `rematerialize-gate-step.ts` use for clone/fetch/push. NFR9's "untrusted repo code runs only in the sandbox" applies to repo build/test/lint commands, not git ref/commit management [Source: src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:15-18].

### Flow

```yaml
title: Story 7.2 — Commit & push tool
type: flowchart
assumptions: >
  workingDir is a present clone (Epic 6 Phase -1 ran) with a story branch checked
  out (Story 7.1). The git credential (Story 6.4) is on requestContext as
  'gitCredential'. origin is the clone's configured remote. dryRun short-circuits
  the network push for fixture tests.
```

```mermaid
flowchart TD
    A["commitPushTool.execute(input)"] --> B["repoRoot(requestContext) → workingDir"]
    B --> C["buildCommitMessage(type, scope, description)"]
    C --> D{"valid Conventional Commit?<br/>(allowed type + non-empty desc)"}
    D -- no --> X["throw CommitToolError<br/>(invalid type/empty desc — IV2)"]
    D -- yes --> E["git add -A -- . ':(exclude)*.implementation.*.md'<br/>(report excluded — AC1)"]
    E --> F["git commit -m message"]
    F --> G["git rev-parse HEAD → commitHash"]
    G --> H{"dryRun?"}
    H -- yes --> Z["return { commitHash, message, branch, pushed:false }"]
    H -- no --> I["git push authedUrl HEAD:branch<br/>(credential from requestContext; token scrubbed on error — NFR8)"]
    I --> Z2["return { commitHash, message, branch, pushed:true }"]
```

**Architectural assumptions:** Message validation runs *before* any git mutation, so an invalid commit can never leave a partial state (IV2). The push is the only network/secret-bearing step and is fully bypassed by `dryRun`, making the core unit-testable against a local fixture without credentials or network (IV1).

### File Locations

[Source: docs/architecture/concepts/source-tree.md; existing `src/mastra/tools/develop-story/` layout; story.7.1.branch-tool.md#file-locations]

- `src/mastra/tools/develop-story/commit.ts` — core logic (relative-import-free, injectable stdout-returning runner, `CommitToolError`, message build/validate, stage/commit/push)
- `src/mastra/tools/develop-story/commit.spec.ts` — co-located `node:test` suite
- `src/mastra/tools/develop-story/commit-push-tool.ts` — thin `createTool` wrapper (tsc-only; wires `repoRoot` + `gitCredential` + default git runner)
- **No change** to `src/mastra/index.ts` (wiring deferred to Epic 10)

> **Naming note:** matches the 7.1 convention — logic in a bare-named module (`commit.ts`), the `createTool` export in `commit-push-tool.ts` to make the tool boundary explicit. Mirrors `provision.ts` (logic) + step-wrapper split.

### Testing Requirements

[Source: package.json#scripts.test; src/mastra/workspace/develop-story/provision.spec.ts; src/mastra/tools/develop-story/repo-root.spec.ts; story.7.1.branch-tool.md#testing-requirements]

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. No Jest/Vitest — Node's native test runner only.
- **Co-location:** `commit.spec.ts` beside `commit.ts`; import the SUT with the `.ts` extension (`from './commit.ts'`).
- **Type-stripping constraint:** because `commit.spec.ts` runs under `--experimental-strip-types`, `commit.ts` must stay relative-import-free (inject the runner, define `CommitToolError` locally, import `GitCredential` type-only). Do **not** unit-test `commit-push-tool.ts` under `node:test` (it imports `@mastra/core` + relative `repo-root`); the wrapper is covered by `tsc --noEmit` only.
- **Fixtures:** drive the core against a real temp git repo with a `file://` / bare `origin` remote created in `os.tmpdir()` with `execFileSync('git', …, { cwd })`, following `provision.spec.ts` / `re-materialize.spec.ts:40-55`. Assert: (a) the implementation report — written at its **real nested path** (e.g. `docs/prd/.../stories/story.7.2.commit-push-tool/story.7.2.implementation.1.md`, **not** flat at the repo root) — is **not** staged/committed, proving the `*.implementation.*.md` pathspec excludes across directory separators (AC1); (b) a disallowed type throws (IV2); (c) `dryRun:true` produces a commit + hash with no push; (d) a real `dryRun:false` push against the local `file://` remote lands a ref (or, if avoiding the authed-URL path, assert the inline shaper equals `toAuthenticatedUrl`); (e) an empty staging set throws `CommitToolError('No staged changes to commit')` (AC6).

### Manual Testing Steps

This is a headless deterministic tool (no UI). "Manual" verification is a scratch-fixture run.

**Prerequisites:** Node ≥22.13, repo deps installed (`npm ci`), `git` on PATH.

**Verification Steps (scratch fixture):**
1. Create a temp repo + bare origin:
   `d=$(mktemp -d); o=$(mktemp -d); git init -q --bare "$o"; git -C "$d" init -q; git -C "$d" commit -q --allow-empty -m init; git -C "$d" branch -m feature/story.7.2.commit-push-tool; git -C "$d" remote add origin "$o"`
2. Add tracked changes + an implementation report **at its real nested depth**: write `app.ts` at the repo root and the report under the story directory, e.g. `mkdir -p "$d/docs/prd/dev/epics/epic.7/stories/story.7.2.commit-push-tool" && : > "$d/docs/prd/dev/epics/epic.7/stories/story.7.2.commit-push-tool/story.7.2.implementation.1.md"`. (Nesting matters — the report never sits flat at the repo root, so this is what proves the `*.implementation.*.md` pathspec excludes across `/`.)
3. **AC1/AC2/AC4/AC5 (dry run):** call the core `commitAndPush`/`stageChanges` with `type:'feat', scope:'story-7-2', description:'add commit-push tool', branch:'feature/story.7.2.commit-push-tool', dryRun:true` → expect a commit hash returned; `git -C "$d" show --stat HEAD` lists `app.ts` but **not** the nested `…/story.7.2.implementation.1.md`; no ref pushed to `$o`.
4. **AC3 (real push):** because step 3 already committed, **add a fresh change first** (e.g. append a line to `app.ts`) — otherwise the empty-staging guard (AC6) fires — then run with `dryRun:false` (no credential needed for a local `file://` remote) → `git -C "$o" log --oneline` shows the commit on the branch.
5. **IV2:** call `buildCommitMessage({ type:'wip', description:'x' })` → throws `CommitToolError` (disallowed type).
6. **AC6 (empty staging):** in a clone with nothing to stage (or whose only change is the excluded report), call `stageChanges` then `commitAndPush` → throws `CommitToolError('No staged changes to commit')` before any `git commit`.

**Edge Cases / Key Risks:**
- Running against the framework cwd instead of the clone (guard: only `repoRoot(requestContext)` supplies `workingDir`; no `process.cwd()`).
- Token leakage in an error message on push failure (guard: scrub the authed URL from any thrown error — NFR8, mirroring `provision.ts`).
- Empty staging (nothing to commit) — decide and document behaviour: a `git commit` with no staged changes fails; surface a clear `CommitToolError` ("no changes to commit") rather than a raw git error.

### Rollback Plan

- **What to revert:** the three new files (`commit.ts`, `commit.spec.ts`, `commit-push-tool.ts`). No shared state, no migration, no `index.ts` change.
- **Revert steps:** `git revert` / delete the PR; remove the three files.
- **Impact of rollback:** the develop-story spine loses its mechanical commit/push step until re-added; no existing feature regresses (the tool is un-wired).
- **Undoing a commit/push the tool produced (manual, documented):** the commit/push is the durable side-effect — to undo a pushed commit in a persisted clone, `git revert <commitHash>` (preferred, preserves history) or `git reset --hard <prev>` + `git push --force-with-lease` (destructive; only on a story branch you own). In an ephemeral per-run clone the commit is discarded with the clone (per-`runId` isolation, FR22).
- **Rollback complexity:** Simple to remove the tool (additive, importable-only); Moderate to undo a *pushed* commit (requires a deliberate manual revert).

### Technical Constraints

[Source: docs/architecture/concepts/tech-stack.md; coding-standards.md]

- **Runtime/Lang:** Node ≥22.13, native ESM, TypeScript `strict`, ES2022, `moduleResolution: bundler` — relative imports **without** extensions in app code (`commit-push-tool.ts` imports `./commit`, `./repo-root`); spec files use the `.ts` extension.
- **Schemas:** `zod ^4` `inputSchema` + `outputSchema` on the tool, every field `.describe(...)`d.
- **Exports:** named exports only; no default exports; no CommonJS.
- **Secrets (NFR8):** the credential is read from `requestContext` only — never `setState`, never logged. Any error message (especially on push) MUST be scrubbed of the token / authenticated URL. The tool does not resolve secrets itself.
- **No new dependency:** git is invoked as a child process; no `simple-git` or similar is added [Source: epic.7 §Technology stack].
- **Verify API shape against the lockfile** (`@mastra/core` → `1.38.0`), not memory [Source: docs/architecture/concepts/coding-standards.md (anti-patterns)].

## Testing

- Co-located `commit.spec.ts` using `node:test` + `node:assert/strict`, run via `npm test`.
- Real temp-git-repo fixtures with a `file://` / bare `origin` (no network); assert report exclusion at the **real nested report depth** (AC1), Conventional-Commit validation (IV2), dry-run commit + hash (IV1), the empty-staging guard (AC6), and inline authed-URL parity with `toAuthenticatedUrl`.
- `./node_modules/.bin/tsc --noEmit` must exit 0 (covers the `createTool` wrapper).
- `git status src/mastra/index.ts` must show no change (IV3).

## QA Handoff

**Completed**: 2026-06-07
**Developer**: develop-story pipeline (Claude)
**Branch**: feature/story.7.2.commit-push-tool
**PR**: (created in pipeline Step 4)

### Summary of Changes

Three new files under `src/mastra/tools/develop-story/`, mirroring the Story 7.1 split:

- **`commit.ts`** — relative-import-free core. Injectable stdout-returning `GitRunner` + `defaultGitRunner`; local `CommitToolError`; `ALLOWED_TYPES` + `validateConventionalCommit` (regex per CR5) + `buildCommitMessage` (assembles & validates before returning, rejecting disallowed type / empty description before any git mutation — IV2); `stageChanges` (`git add -A -- . ':(exclude)*.implementation.*.md'`, override via `reportPath`); `commitAndPush` (empty-staging guard via `git diff --cached --name-only` → `CommitToolError('No staged changes to commit')` before commit; `git rev-parse HEAD` → `commitHash`; push skipped on `dryRun`; token scrubbed from any push error via URL-pattern regex — NFR8). `GitCredential` imported **type-only**. The inline authed-URL shaper `authenticatedRemoteUrl` is `export`ed solely so the spec can assert byte-for-byte parity with `git-auth.toAuthenticatedUrl`.
- **`commit-push-tool.ts`** — thin `createTool` wrapper (`id: 'commit-and-push'`), zod input/output schemas with `.describe()`. `execute` resolves the clone via `repoRoot(requestContext)` (FR21 seam) and **reads** the credential via `requestContext.get('gitCredential')` — never re-resolves the secret; delegates `buildCommitMessage` → `stageChanges` → `commitAndPush`.
- **`commit.spec.ts`** — 9 `node:test` cases against a real temp git repo + bare `origin` in `os.tmpdir()`.

**Key implementation decision:** the plan's `commit.ts` snippet imported `GitCredential` from `../auth/git-auth` (wrong — that resolves to `tools/auth/`); the actual auth module is at `develop-story/auth/git-auth`, so both `commit.ts` (type-only) and the wrapper use `./auth/git-auth`. Caught by the spec's runtime import + `tsc`.

### Testing Instructions for QA

- `npm test` → 77/77 pass (9 new in `commit.spec.ts`).
- `./node_modules/.bin/tsc --noEmit` → exit 0.
- `git status --porcelain src/mastra/index.ts` → empty (IV3 — composition root untouched).
- Manual scratch-fixture steps in the story's *Manual Testing Steps* section remain valid.

### Areas Requiring Special Attention

- **Report exclusion across `/`:** the spec writes the report at its real nested depth (`docs/prd/.../stories/.../story.7.2.implementation.1.md`) to prove `:(exclude)*.implementation.*.md` matches across directory separators — not just flat at the repo root.
- **Credential branch of `commitAndPush`** (remote get-url → `authenticatedRemoteUrl` → push) is covered by (a) a real local push via the no-credential `else` branch and (b) a unit parity assertion on `authenticatedRemoteUrl`; it is not exercised end-to-end against a real authed remote (no network in fixtures), matching the plan's stated approach.
- **NFR8:** push errors are scrubbed; the token is never logged and the credential is read-only from the request context.

### Known Limitations

- Tool is **importable-only** — not wired into `src/mastra/index.ts` (deferred to Epic 10 per AC/IV3).
- `state.ts` is not edited (no `commitHash`/`reportPath` field yet — additive in a later story).

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing
- [x] Integration tests passing (if applicable) — N/A (deterministic tool; fixture tests cover integration)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [x] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer (develop-story Step 5)
**Testing Date**: 2026-06-07
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.7.2.qa.1.commit-push-tool.md](./story.7.2.qa.1.commit-push-tool.md)
- **Gate File**: [story.7.2.gate.1.commit-push-tool.yml](./story.7.2.gate.1.commit-push-tool.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (+ IV1/IV2 full, IV3 tooling-verified)
- **Tests Executed**: 9 new (77/77 suite)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues. One LOW informational note: the credential push branch is covered by an authed-URL parity unit test + a no-credential local push rather than an end-to-end authed-remote integration test (deliberate — fixtures have no network).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `story.7.2.gate.1.commit-push-tool.yml`

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 6/6 met (IV1/IV2 full; IV3 tooling-verified — tsc clean, `index.ts` unchanged)
✅ **Unit Tests:** 9 co-located `node:test` cases; `npm test` → 77/77; `tsc --noEmit` exit 0
✅ **PR:** #69 → epic branch `feature/epic.7.deterministic-tool-layer`
✅ **Documentation:** Story Change Log + Dev Agent Record complete (repo CHANGELOG N/A — un-wired additive tool)
✅ **Security Review:** PASS — credential read-only from requestContext, token scrubbed (NFR8), no hardcoded secrets
✅ **Compliance Review:** N/A — headless backend tool (no GDPR/WCAG/PCI domains)

**Detailed Verification Log:** See [story.7.2.dod.1.commit-push-tool.md](./story.7.2.dod.1.commit-push-tool.md).

**Story marked as ACCEPTED on:** 2026-06-07

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-07 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-07 | 1.1     | Review #1 (READY, 9/10) — added AC6 (empty-staging guard); IV1 fixture now exercises the report at its real nested depth; scrub-parity divergence documented; manual steps 4/6 corrected | Review-Story |
| 2026-06-07 | 1.2     | Review passed — status promoted Draft → Ready for Development | Review-Story |
| 2026-06-07 | 1.3     | Implemented all 6 tasks — `commit.ts`, `commit-push-tool.ts`, `commit.spec.ts` created; 9 new unit tests + 77/77 suite green; `tsc --noEmit` clean; `index.ts` unchanged (IV3). Status → Ready for Review. | develop-story |
| 2026-06-07 | 1.4     | QA gate PASS (100/100); DoD verified → status **accepted**. | develop-story (finalise) |
