---
epic: epic.7.deterministic-tool-layer
epic_number: 7
story_number: 1
title: "Branch tool (guarded epic-branch ensure + story-branch create)"
status: "accepted"
priority: "High"
prd_source: "prd.develop-story-workflow.md (relative Story 2.1)"
story_type: "backend / deterministic tool"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-07
updated: 2026-06-07
completed_date: 2026-06-07
pr_number: 68
dependencies:
  - "story.6.2.phase-minus-1-provisioning"
github_issue: 63
---

# Story 7.1: Branch tool (guarded epic-branch ensure + story-branch create)

| Field | Value |
|-------|-------|
| GitHub Issue | [#63](https://github.com/Gamaroff/syntact/issues/63) |
| Parent Epic | [#43](https://github.com/Gamaroff/syntact/issues/43) |

## Status

Accepted

**Review**: ✅ Optional recommendations from `story.7.1.review.1.branch-tool.md` implemented 2026-06-07
**QA**: ✅ PASS (100/100) — `story.7.1.gate.1.branch-tool.yml` (2026-06-07)
**DoD**: ✅ Accepted 2026-06-07 — `story.7.1.dod.1.branch-tool.md`

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.7.1.qa.1.branch-tool.md`
**Gate File**: `story.7.1.gate.1.branch-tool.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 5/5 met (+ 3/3 IVs) — full test coverage in `branch.spec.ts`
✅ **Unit Tests:** 68/68 passing (branch suite = 7); `tsc --noEmit` exit 0
✅ **PR:** #68 → `feature/epic.7.deterministic-tool-layer` (QA gate PASS = pipeline acceptance; human review pending merge)
✅ **Documentation:** Story QA Handoff + Change Log updated (external API docs N/A — internal tool)
✅ **Security:** PASS — no secrets, validated inputs, secret-free errors
⚠️ **Compliance:** N/A — no GDPR/PCI/WCAG surface for a backend git-plumbing tool
✅ **NFRs:** Performance / Reliability / Maintainability all PASS

**IV3 confirmed:** `src/mastra/index.ts` unchanged (additive only; wiring deferred to Epic 10).

**Detailed Verification Log:** See `story.7.1.dod.1.branch-tool.md` for complete evidence and citations.

**Story marked as ACCEPTED on:** 2026-06-07

## Story

**As a** workflow author,
**I want** a deterministic tool that ensures the parent epic branch exists and creates the story branch from it,
**so that** branching follows `git-strategy.md` (CR5) idempotently against the per-run clone.

## Acceptance Criteria

1. **Given** a resolved story (epic/story IDs + epic branch name) inside `state.workingDir`, **when** the branch tool runs, **then** it idempotently creates/checks out branches in the clone per `git-strategy.md` / CR5.
2. The epic branch `feature/epic.{n}.{name}` is ensured from `baseBranch` (the integration / `develop` branch sourced from input/state — **not** a hard-coded `develop` literal).
3. The story branch `feature/story.{epic}.{story}.{name}` (matching the story filename on disk) is created from the **epic branch**.
4. Story branches are **never** based on `develop` — the story branch start-point is always the epic branch ref.
5. The tool is safe under a pre-existing branch (re-run is a no-op; existing branches untouched) and returns the resolved story branch name to state.

**Integration Verification:**

- **IV1:** A re-run against a repo where both branches already exist is a no-op; existing branches are untouched (no force, no reset).
- **IV2:** The epic branch uses the `feature/epic.*` prefix — the legacy `epic/epic.*` prefix is rejected.
- **IV3:** `tsc --noEmit` is clean; existing workflows / `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** branch deletion is manual and documented (see Rollback Plan).

## Tasks / Subtasks

> Detailed implementation guide: [story.7.1.plan.branch-tool.md](story.7.1.plan.branch-tool.md)

- [x] **Task 1: Core branch module — relative-import-free, injectable git runner** (AC: 1, 2, 3, 4, 5)
  - [x] Create `src/mastra/tools/develop-story/branch.ts` with an injectable `GitRunner` type and a `defaultGitRunner` over `node:child_process` `execFile('git', args, { cwd })`. Adopt the injectable-runner + `defaultGitRunner` *pattern* from `provision.ts` (whose own runner is `(args) => Promise<void>`), but the `cwd`-aware shape `(args: string[], cwd: string) => Promise<{ stdout: string; stderr: string }>` comes from `rematerialize-gate-step.ts`'s injected `git` runner [Source: src/mastra/workspace/develop-story/provision.ts:22-26 (pattern); src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18 (cwd-aware shape)]
  - [x] Implement `branchExists(name, cwd, runGit)` via `git show-ref --verify --quiet refs/heads/<name>` — returns boolean, catches the non-zero exit (absent ⇒ `false`, never throws on a clean "missing") [Source: docs/development/git-strategy.md#1B-branching-standard]
  - [x] Implement `ensureBranches({ epicBranch, storyBranch, baseBranch, workingDir, runGit })`: ensure epic branch from `baseBranch` if missing (`git branch <epicBranch> <baseBranch>`), then create the story branch **from the epic branch ref** (`git checkout -b <storyBranch> <epicBranch>`) if missing, else checkout the existing story branch (`git checkout <storyBranch>`)
  - [x] Add a prefix guard: reject `epicBranch` not starting with `feature/epic.` and `storyBranch` not starting with `feature/story.` (throws `BranchToolError` — rejects the legacy `epic/epic.*` prefix, IV2)
  - [x] Keep `branch.ts` **relative-import-free** (define `BranchToolError` locally; do not import from sibling modules) so its co-located spec runs under `node --experimental-strip-types --test` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7]
- [x] **Task 2: Optional branch-name constructor helpers** (AC: 2, 3)
  - [x] Add pure helpers `epicBranchName({ epic, name })` → `feature/epic.{epic}.{name}` and `storyBranchName({ epic, story, name })` → `feature/story.{epic}.{story}.{name}` for callers that hold IDs rather than pre-built names (the resolver's concern stays upstream) [Source: docs/development/git-strategy.md#quick-reference-table]
- [x] **Task 3: createTool wrapper (tsc-only, wires the real seam)** (AC: 1, 5)
  - [x] Create `src/mastra/tools/develop-story/branch-tool.ts` exporting `branchTool = createTool({ id: 'ensure-branches', ... })` with zod `inputSchema` (`epicBranch`, `storyBranch`, `baseBranch` default `'develop'`) and `outputSchema` (`epicBranch`, `storyBranch`, `baseBranch`, `createdEpicBranch`, `createdStoryBranch`) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]
  - [x] In `execute`, resolve the clone root via `repoRoot(requestContext)` (do **not** read `requestContext.get('workingDir')` directly; do **not** use `process.cwd()`) and delegate to `ensureBranches` with the default git runner [Source: src/mastra/tools/develop-story/repo-root.ts:18-28; epic FR21]
- [x] **Task 4: Co-located unit tests (`node:test`)** (AC: 1, 2, 3, 4, 5; IV1, IV2)
  - [x] Create `src/mastra/tools/develop-story/branch.spec.ts` driving `ensureBranches` against a **real temporary git repo fixture** (init bare/working repo in `os.tmpdir()`, mirroring `re-materialize.spec.ts`) — assert: epic branch created from base; story branch created from epic (verify merge-base/parent is the epic branch, not `develop`); re-run is a no-op (IV1); legacy `epic/` prefix throws (IV2); helper name construction [Source: src/mastra/workspace/develop-story/re-materialize.spec.ts:40-55]
  - [x] Import the module under test with the `.ts` extension (`from './branch.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/repo-root.spec.ts:3]
- [x] **Task 5: Verification** (AC: 1-5; IV3)
  - [x] Run `npm test` (all specs green, including the new branch suite) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change

## Dev Notes

### Previous Story Insights

This is the **first story of Epic 7**; there is no prior Epic 7 story. The closest reference scaffolds come from **Epic 6 (Workspace Provisioning)**, now on disk:

- **Re-rooting seam (reuse, do not re-implement):** `repoRoot(requestContext)` in `src/mastra/tools/develop-story/repo-root.ts` is the single FR21 seam. Every tool resolves `workingDir` through it and **never** reads `requestContext.get('workingDir')` independently or touches `process.cwd()` [Source: epic.7 §Integration points; src/mastra/tools/develop-story/repo-root.ts:18-28].
- **Injectable git runner pattern (mirror it):** `provision.ts` defines `GitRunner = (args) => Promise<void>` with a `defaultGitRunner` over `execFile('git', args)`, and the wrapping step injects a `cwd`-aware runner (`git(args, cwd)` returning `{ stdout, stderr }`). Tests pass a spy or run real `git` against a `file://` / tmp fixture [Source: src/mastra/workspace/develop-story/provision.ts:22-40; src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18].
- **Relative-import-free + injected deps for `node:test`:** modules that have co-located specs (`git-auth.ts`, `provision.ts`, `cleanup.ts`) avoid runtime relative imports — they define their error classes locally and inject collaborators — so Node's native type-stripping test runner can execute them directly. Apply the same to `branch.ts` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7].

### Data Models / State

- The story branch result is written to **`state.storyBranch`** (`feature/story.{epic}.{story}.{name}`). The field already exists on the develop-story state schema and is documented as "Written by the create-branch stage … first read by the re-materialize gate to restore the in-progress checkout on resume (FR12a)" — this tool is that create-branch stage's mechanical core [Source: src/mastra/workflows/develop-story/state.ts:24-31].
- `baseBranch` is an existing state field defaulting to `'develop'` (`z.string().default('develop')`) — the tool **reads** this value; it does not hard-code the literal (AC2) [Source: src/mastra/workflows/develop-story/state.ts:11].
- This story ships the **importable tool only**. Wiring into a workflow / the composition root is the consuming control-flow epic's job (global **Epic 10 — Control Flow & Loops**), exactly as the Epic 6 modules sit on disk un-wired into the constructor. Therefore `src/mastra/index.ts` is **not** edited here (IV3) [Source: epic.7 §Enhancement Details "purely additive"; docs/architecture/concepts/source-tree.md#registration].

### API / Tool Specification

`createTool` shape (canonical minimal form is `weather-tool.ts`) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]:

```ts
export const branchTool = createTool({
  id: 'ensure-branches',
  description: 'Ensure the epic branch exists and create/checkout the story branch from it (idempotent, per git-strategy CR5).',
  inputSchema: z.object({
    epicBranch: z.string().describe('feature/epic.{n}.{name} — ensured/created from baseBranch'),
    storyBranch: z.string().describe('feature/story.{epic}.{story}.{name} — matches the story filename; created from the epic branch'),
    baseBranch: z.string().default('develop').describe('Integration branch the epic branch is cut from (read from state; never a hard-coded literal at the git layer)'),
  }),
  outputSchema: z.object({
    epicBranch: z.string(),
    storyBranch: z.string(),
    baseBranch: z.string(),
    createdEpicBranch: z.boolean().describe('true if the epic branch was created this run; false if it already existed'),
    createdStoryBranch: z.boolean().describe('true if the story branch was created this run; false if it already existed'),
  }),
  execute: async (input, { requestContext }) => { /* resolve repoRoot, delegate to ensureBranches */ },
});
```

- `@mastra/core@1.38.0` `execute` receives validated input as the first arg; the request context is on the second arg [Source: src/mastra/tools/weather-tool.ts:15-18].
- Throw `Error` (a local `BranchToolError`) with a clear, secret-free message on unrecoverable conditions (e.g. legacy prefix, missing base branch) [Source: docs/architecture/concepts/coding-standards.md#tools].

### Git command sequence (CR5 / git-strategy.md)

The branching rules this tool encodes (CR5 is **Epic 7's** constraint id for this idempotent-branching requirement; the branching rules themselves live in git-strategy §1B) [Source: docs/development/git-strategy.md#phase-1b-epic--story-based-feature-development-branching-standard; #4-quick-reference-table; v3.1 NOTE (June 2026)]:

| Branch | Source | Naming | Rule |
| --- | --- | --- | --- |
| Epic | `develop` (= `baseBranch`) | `feature/epic.<n>.<name>` | Created from `develop` if it does not already exist; `feature/` prefix (v3.1 — **not** legacy `epic/`) |
| Story | **Epic branch** | `feature/story.<epic>.<story>.<name>` | MUST NOT be branched from `develop`; checked out from the parent epic branch |

Deterministic command plan (all run with `cwd: workingDir`):

1. **Existence check** — `git show-ref --verify --quiet refs/heads/<branch>` → exit 0 = exists, non-zero = absent (catch ⇒ `false`).
2. **Ensure epic branch** — if absent: `git branch <epicBranch> <baseBranch>` (create without disturbing the current checkout). If present: untouched (no-op) → `createdEpicBranch=false`.
3. **Create/checkout story branch** — assert the epic branch now exists (else throw — **never** fall back to `develop`). If story branch absent: `git checkout -b <storyBranch> <epicBranch>`. If present: `git checkout <storyBranch>` (safe under pre-existing branch) → `createdStoryBranch=false`.

> **Host git vs sandbox:** branch creation is git plumbing (local repo metadata), not target-repo code execution, so it runs via host `git` with `cwd: workingDir` — the same path `provision.ts` / `rematerialize-gate-step.ts` use for clone/fetch/checkout. NFR9's "untrusted repo code runs only in the sandbox" applies to repo build/test/lint commands, not git refs management [Source: src/mastra/workspace/develop-story/sandbox.ts:49-66; src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:15-18].

### Flow

```yaml
title: Story 7.1 — Branch tool idempotent ensure
type: flowchart
assumptions: >
  workingDir is a present clone (Epic 6 Phase -1 ran). baseBranch exists locally
  (clone is --single-branch --branch baseBranch). Branch refs are local metadata;
  push of the new branches is Story 7.2's concern, not this tool's.
```

```mermaid
flowchart TD
    A["branchTool.execute(input)"] --> B["repoRoot(requestContext) → workingDir"]
    B --> C{"epicBranch starts feature/epic.<br/>storyBranch starts feature/story.?"}
    C -- no --> X["throw BranchToolError<br/>(legacy/invalid prefix — IV2)"]
    C -- yes --> D{"epic branch exists?"}
    D -- yes --> F["createdEpicBranch = false"]
    D -- no --> E["git branch epicBranch baseBranch<br/>createdEpicBranch = true"]
    E --> G
    F --> G{"story branch exists?"}
    G -- yes --> H["git checkout storyBranch<br/>createdStoryBranch = false (no-op safe)"]
    G -- no --> I["git checkout -b storyBranch epicBranch<br/>(start-point = epic, NEVER develop)<br/>createdStoryBranch = true"]
    H --> Z["return { epicBranch, storyBranch, baseBranch, created* } → state.storyBranch"]
    I --> Z
```

**Architectural assumptions:** The tool is idempotent because every mutating command is guarded by an existence check, so a re-run reaches only the `false`/checkout no-op branches (IV1). The story branch's start-point is *always* the epic branch ref, structurally guaranteeing AC4 (never based on `develop`).

### File Locations

[Source: docs/architecture/concepts/source-tree.md#where-things-go; existing `src/mastra/tools/develop-story/` layout]

- `src/mastra/tools/develop-story/branch.ts` — core logic (relative-import-free, injectable runner, error class, helpers)
- `src/mastra/tools/develop-story/branch.spec.ts` — co-located `node:test` suite
- `src/mastra/tools/develop-story/branch-tool.ts` — thin `createTool` wrapper (tsc-only; wires `repoRoot` + default git runner)
- **No change** to `src/mastra/index.ts` (wiring deferred to Epic 10)

> **Naming note:** existing develop-story tool modules use bare names (`repo-root.ts`, `git-auth.ts`) rather than the `*-tool.ts` suffix; the `createTool` export wrapper here is named `branch-tool.ts` to make the tool boundary explicit, with the logic in `branch.ts`. This mirrors the `provision.ts` (logic) + step-wrapper split already in the codebase.

### Testing Requirements

[Source: package.json#scripts.test; src/mastra/workspace/develop-story/re-materialize.spec.ts; src/mastra/tools/develop-story/repo-root.spec.ts]

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. No Jest/Vitest — Node's native test runner only.
- **Co-location:** the spec sits beside the source (`branch.spec.ts` next to `branch.ts`); import the SUT with the `.ts` extension (`from './branch.ts'`).
- **Type-stripping constraint:** because `branch.spec.ts` runs under `--experimental-strip-types`, the module it imports (`branch.ts`) must stay relative-import-free (inject collaborators, define errors locally). Do **not** unit-test `branch-tool.ts` under `node:test` (it imports `@mastra/core` + relative `repo-root`); the `createTool` wrapper is covered by `tsc --noEmit` only — same boundary the codebase already draws (logic = tested module; wrapper = tsc-only).
- **Fixtures:** drive `ensureBranches` against a real temporary git repo created in `os.tmpdir()` with `execFileSync('git', …, { cwd })`, following `re-materialize.spec.ts:40-55`. Assert the story branch's parentage points at the epic branch (e.g. `git merge-base --is-ancestor <epicBranch> <storyBranch>` or compare `rev-parse`), proving AC4.

### Manual Testing Steps

This is a headless deterministic tool (no UI). "Manual" verification is a scratch-fixture run.

**Prerequisites:** Node ≥22.13, repo deps installed (`npm ci`), `git` on PATH.

**Verification Steps (scratch fixture):**
1. Create a temp repo: `d=$(mktemp -d); git -C "$d" init -q; git -C "$d" commit -q --allow-empty -m init; git -C "$d" branch -m develop`
2. **AC2/AC3:** Call `ensureBranches({ epicBranch:'feature/epic.7.deterministic-tool-layer', storyBranch:'feature/story.7.1.branch-tool', baseBranch:'develop', workingDir:d, runGit:defaultGitRunner })` → expect both branches created; `git -C "$d" branch` lists both with `feature/` prefix; current branch = the story branch.
3. **AC4:** `git -C "$d" merge-base --is-ancestor feature/epic.7.deterministic-tool-layer feature/story.7.1.branch-tool` → exit 0 (story descends from epic, not `develop`).
4. **AC5/IV1:** Re-run the same call → returns `createdEpicBranch:false, createdStoryBranch:false`; `git -C "$d" branch` unchanged.
5. **IV2:** Call with `epicBranch:'epic/epic.7.deterministic-tool-layer'` → throws `BranchToolError` (legacy prefix rejected).

**Edge Cases / Key Risks:**
- Calling against the framework cwd instead of the clone (guard: only `repoRoot(requestContext)` supplies `workingDir`; no `process.cwd()`).
- `baseBranch` missing locally (single-branch clone narrows to `baseBranch`, so it is present; if absent, the `git branch` fails loudly rather than silently using `develop`).

### Rollback Plan

- **What to revert:** the three new files (`branch.ts`, `branch.spec.ts`, `branch-tool.ts`). No shared state, no migration, no `index.ts` change.
- **Revert steps:** `git revert` / delete the PR; remove the three files. Any branches the tool created in a *per-run clone* are discarded with that ephemeral clone (per-`runId` isolation, FR22).
- **Branch deletion (manual, documented):** to undo branches created in a persisted clone — `git branch -D feature/story.{epic}.{story}.{name}` and (if newly created) `git branch -D feature/epic.{n}.{name}`. The tool never deletes branches; deletion is always a deliberate manual step.
- **Impact of rollback:** the develop-story spine loses its mechanical create-branch step until re-added; no existing feature regresses (the tool is un-wired).
- **Rollback complexity:** Simple (revert PR — additive, importable-only).

### Technical Constraints

[Source: docs/architecture/concepts/tech-stack.md; coding-standards.md]

- **Runtime/Lang:** Node ≥22.13, native ESM, TypeScript `strict`, ES2022, `moduleResolution: bundler` — relative imports **without** extensions in app code (`branch-tool.ts` imports `./branch`, `./repo-root`); spec files use the `.ts` extension.
- **Schemas:** `zod ^4` `inputSchema` + `outputSchema` on the tool, every field `.describe(...)`d.
- **Exports:** named exports only; no default exports; no CommonJS.
- **Secrets:** none read here (push/credential is Story 7.2). Keep all thrown messages secret-free regardless.
- **No new dependency:** git is invoked as a child process; no `simple-git` or similar is added [Source: epic.7 §Technology stack].
- **Verify API shape against the lockfile** (`@mastra/core` → `1.38.0`), not memory [Source: tech-stack.md#frameworks].

## Testing

- Co-located `branch.spec.ts` using `node:test` + `node:assert/strict`, run via `npm test`.
- Real temp-git-repo fixtures (no network); assert idempotency, epic-derived parentage (AC4), and legacy-prefix rejection (IV2).
- `./node_modules/.bin/tsc --noEmit` must exit 0 (covers the `createTool` wrapper).
- `git status src/mastra/index.ts` must show no change (IV3).

## QA Handoff

**Completed**: 2026-06-07
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: feature/story.7.1.branch-tool
**PR**: [to be added at Step 4]

### Summary of Changes

Implemented the deterministic branch tool exactly per the co-located plan (`story.7.1.plan.branch-tool.md`), which was review-vetted at 9.2/10. Three new files, all additive — no edit to `src/mastra/index.ts` (IV3):

- **`src/mastra/tools/develop-story/branch.ts`** — core logic, relative-import-free. Exports: local `BranchToolError`; injectable `GitRunner` type `(args, cwd) => Promise<{stdout, stderr}>` + `defaultGitRunner` over `execFile('git', …)`; pure helpers `epicBranchName` / `storyBranchName`; and `ensureBranches(...)`. Idempotency comes from guarding every mutating git command behind a `branchExists` (`git show-ref --verify --quiet`) check. Prefix guards reject any `epicBranch` not starting with `feature/epic.` and any `storyBranch` not starting with `feature/story.` (IV2). The story branch is **always** created from the epic branch ref (`checkout -b <story> <epic>`) — never from `develop` (AC4), with a structural re-check that throws if the epic branch is somehow still absent.
- **`src/mastra/tools/develop-story/branch-tool.ts`** — thin `createTool({ id: 'ensure-branches' })` wrapper. zod input (`epicBranch`, `storyBranch`, `baseBranch` default `'develop'`) + output (incl. `createdEpicBranch` / `createdStoryBranch`). Resolves the clone root via the FR21 `repoRoot(requestContext)` seam (never `process.cwd()`), guards a missing `requestContext`, and delegates to `ensureBranches`.
- **`src/mastra/tools/develop-story/branch.spec.ts`** — co-located `node:test` suite (7 tests) driving `ensureBranches` against real temp git repos in `os.tmpdir()`.

**Implementation decision (deviation from plan):** the plan claimed `tsc --noEmit` clean, but it surfaced one strict-mode error — `baseBranch` is typed `string | undefined` in `execute` because mastra types execute input from `z.input`, where `.default('develop')` makes the field optional. Fixed with a non-null assertion (`baseBranch: baseBranch!`) justified by the zod default guaranteeing runtime presence; this keeps the single `'develop'` literal in the schema default (no second literal at the git layer, preserving AC2). Also added three spec cases beyond the plan: pre-existing-epic reuse, non-story-prefix rejection, empty-`baseBranch` rejection, plus a current-branch assertion.

### Testing Instructions for QA

1. `npm test` → full suite green (68 tests; the branch suite contributes 7). 
2. `./node_modules/.bin/tsc --noEmit` → exit 0.
3. `git status src/mastra/index.ts` → no change (IV3).
4. Manual scratch-fixture run per the story's "Manual Testing Steps" (AC2/AC3/AC4/AC5/IV1/IV2) against a `mktemp -d` repo on `develop`.

### Areas Requiring Special Attention

- **AC4 (story never based on develop):** verified via `git merge-base --is-ancestor <epic> <story>` in the spec and structurally guaranteed by `checkout -b <story> <epic>` + the post-ensure epic re-check.
- **IV2 (prefix guard):** both epic and story prefixes are guarded; legacy `epic/…` and `story/…` are rejected with `BranchToolError`.
- **Idempotency (AC5/IV1):** re-run returns `created*: false` and leaves the branch list unchanged.
- **The `baseBranch!` assertion** in `branch-tool.ts` — confirm reviewers are comfortable with the rationale (zod default guarantees presence) vs. a `?? 'develop'` fallback (which would duplicate the literal).

### Known Limitations

- `branch-tool.ts` is intentionally **not** unit-tested under `node:test` (it imports `@mastra/core` + a relative module); it is covered by `tsc --noEmit` only — the same logic/wrapper test boundary the codebase already draws.
- The tool is importable-only; wiring into a workflow / composition root is Epic 10's job (IV3 — `index.ts` untouched).
- Push of created branches is Story 7.2's concern; this tool manages local refs only.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing
- [x] Integration tests passing (if applicable) — N/A (deterministic tool; covered by fixture-driven unit tests)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [x] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer (develop-story pipeline)
**Testing Date**: 2026-06-07
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.7.1.qa.1.branch-tool.md](./story.7.1.qa.1.branch-tool.md)
- **Gate File**: [story.7.1.gate.1.branch-tool.yml](./story.7.1.gate.1.branch-tool.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 5/5 (+ 3/3 IVs)
- **Tests Executed**: 68/68 passing (branch suite = 7)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified at any severity. Implementation matches the review-vetted plan and story spec; additive-only (`src/mastra/index.ts` untouched, IV3); `tsc --noEmit` clean.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-07 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-07 | 1.1     | Review #1 (9.2/10, READY) — applied optional sourcing fixes; status → Ready for Development | Review-Story |
| 2026-06-07 | 1.2     | Implemented branch.ts + branch-tool.ts + branch.spec.ts (7 tests). Full suite 68/68 green; `tsc --noEmit` 0; `index.ts` unchanged (IV3). Status → Ready for Review | Dev Agent |
