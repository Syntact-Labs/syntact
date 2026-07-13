---
epic: epic.12.workflow-foundation-and-state-model
epic_number: 12
story_number: 2
title: "Phase-0 resolve tools (story-ref → absolute file + epic/story IDs + epic branch)"
status: "accepted"
priority: "High"
pr_number: 129
completed_date: 2026-06-11
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 1.2)"
story_type: "foundation / resolve-tool completion"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-11
dependencies: ["12.1", "12.5", "6 (global — Workspace Provisioning)"]
github_issue: 125
---

# Story 12.2: Phase-0 resolve tools (story-ref → absolute file + epic/story IDs + epic branch)

| Field | Value |
|-------|-------|
| GitHub Issue | [#125](https://github.com/Gamaroff/syntact/issues/125) |
| Parent Epic | [#48](https://github.com/Gamaroff/syntact/issues/48) |

> **Completion story, not greenfield.** The Phase-0 resolve step is already wired into the spine
> (`develop-story-workflow.ts:104` → `resolveStoryStep`) and a **bare-path stub** exists
> (`steps/resolve-story.ts` — *"Full resolution ships in Epic 12.2"*, `steps/resolve-story-step.ts`).
> The stub accepts only a clone-relative/absolute path and string-parses the IDs; it performs **no**
> glob/fuzzy/issue/Jira-key resolution and **none** of the FR2 status/epic HALT guards (it returns a
> plain `{ ok:false }` without `terminalReason='halt'` or `bail`). **This story's remaining work is to
> complete the resolver** — full ref-form resolution rooted at the clone (FR21) plus every FR2 / R3-2 /
> R3-9 HALT guard — and to wire the step's HALT path through `setState(terminalReason='halt')` + `bail`.
> No step graph is re-shaped; the change is confined to the resolver helper, its wrapper step, and a
> new co-located spec. [Source: epic §"Implementation-state reconciliation (2026-06-11, review #2)";
> src/mastra/workflows/develop-story/steps/resolve-story.ts:13-16]

## Status

Accepted

**Review**: ✅ All review recommendations from `story.12.2.review.1.phase-0-resolve-tools.md` implemented 2026-06-11

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `story.12.2.gate.1.phase-0-resolve-tools.yml`

All Definition of Done criteria verified:

- ✅ **Acceptance Criteria:** AC1–AC6 + IV1–IV3 all covered (19 tests in `resolve-story.spec.ts`).
- ✅ **Tests:** 542/542 strip-types suite; `tsc --noEmit` clean (IV3).
- ✅ **PR:** #129 targets the epic branch.
- ✅ **Documentation:** Dev Agent Record + Change Log complete; CHANGELOG.md N/A (internal workflow change).
- ✅ **Security:** PASS — regex-injection finding verified non-reachable (`classifyRef` gating) and hardened with `escapeRegExp`; no secrets/eval/child_process; FR21 re-rooting rejects out-of-clone paths.
- ✅ **Compliance:** PASS — coding-standards met; `.ts`-extension finding verified false positive (the `@mastra/core` step file is bundler-loaded).

**Detailed Verification Log:** See `story.12.2.dod.1.phase-0-resolve-tools.md`.

**Story marked as ACCEPTED on:** 2026-06-11

## Story

**As a** workflow author,
**I want** a deterministic tool that resolves any story-ref form to an absolute story file plus its
epic/story IDs and epic branch inside the per-run clone,
**so that** the pipeline starts from a confirmed, in-scope story without any agent reasoning.

**Context:** the resolver is the first stage that turns the opaque `storyRef` Run-Input field into a
concrete, in-scope story file. It runs against the **per-run clone** that Epic 6 (Workspace
Provisioning) produces and Phase -1 binds — never the framework repo's own `docs/`. Every lookup
(`grep -rl docs/`, epic/story globs, `${PRD_ROOT}`/`${ARCH_ROOT}` resolution) re-roots at
`state.workingDir` via the FR21 `repoRoot(requestContext)` seam. Because the next stage cuts a branch
and the stage after that touches the tracker, the resolver MUST HALT **before any side-effect** on a
terminal/already-complete or structurally-invalid story.

## Acceptance Criteria

1. **Given** a story-ref in any supported form (absolute path / clone-relative path / directory / bare
   filename / GitHub issue number-or-URL / Jira key) and a provisioned `state.workingDir`, **when** the
   resolve tool runs, **then** it deterministically resolves the ref to an absolute story file **inside
   `state.workingDir`** — all `grep -rl docs/`, epic/story globs, and `${PRD_ROOT}`/`${ARCH_ROOT}`
   resolution rooted at the clone (FR21). **And** from the resolved file it derives `epicId` and
   `storyId` (the `{epic}` and `{story}` number segments — e.g. `12` and `2`), `storyDir` (the
   containing directory), and `epicBranch` = **`feature/epic.{n}.{name}`**
   [Source: prd §FR2 line 217; prd §FR21 line 237; git-strategy.md CR5; state.ts:57-58 — `storyId` is
   the story-number segment, `epicId` the epic segment].
2. **And** it HALTs cleanly if the ref is **unresolved** (no matching story file inside the clone), and
   HALTs if the **parent epic file cannot be located** (the `epic.{n}.{name}.md` for the resolved
   story's epic) [Source: prd §FR2 line 217].
3. **And** it HALTs — **before any branch/tracker side-effect** — if the resolved story is at a
   **terminal/already-complete status** (`Ready for Review`, `accepted`, or `cancelled`) (FR2), reading
   the status via the existing `readStoryStatus` + `normalizeStatus` helpers (deprecated-synonym
   normalization applied **before** gating) [Source: prd §FR2 line 217; src/mastra/tools/develop-story/story-status.ts].
4. **And** it HALTs if the resolved story **lacks an `epic:` frontmatter field** (R3-9) — a HALT that is
   **distinct from, and ordered prior to**, the epic-file-not-found HALT (AC2) — and HALTs on **any
   status outside the recognized lifecycle enum** (`Draft` / `Planned` / `Ready for Development` /
   `In Progress` / `Ready for Review` / `Accepted` / `Cancelled`) as an "unexpected status" (R3-2)
   [Source: prd §FR2 line 217; epic §Story 12.2 AC].
5. **And** a **`Planned`** story is recognized as a valid pre-development status and routed **exactly
   like `Draft`** (the review stage runs, FR5) — it is **neither** an "unexpected status" HALT **nor** a
   terminal/already-complete HALT [Source: prd §FR2 line 217 ("A story at `Planned` … MUST be routed
   exactly like `Draft`")].
6. **And** every HALT is realised deterministically via the codebase's settled mechanism —
   `setState({ ...state, terminalReason: 'halt', currentStage: 'resolve-story' })` **then**
   `bail({ ok:false, blockingIssues })` — so cleanup PRESERVES the snapshot (D2) and no branch/tracker
   side-effect runs [Source: src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts:178-191;
   prd §FR2 "halt before any branch/tracker side-effects"].

**Integration Verification:**

- **IV1** — the resolver runs against a **seed story fixture inside a cloned-repo fixture** with **no
  write side-effects**: an `accepted`-status fixture halts at resolve; a `Planned`-status fixture
  proceeds (routed to review, not halted) [Source: epic §Story 12.2 Integration Verification].
- **IV2** — resolution **never reads the framework repo's own `docs/`** — every lookup is rooted at the
  fixture `workingDir`; a story that exists in the framework `docs/` but not in the clone resolves as
  **unresolved → HALT** (proves the re-rooting, FR21).
- **IV3** — `npx tsc --noEmit` is clean; the existing `weatherAgent` composition loads/runs unchanged
  (CR1 / NFR5).

**Rollback:** revert the changes to `steps/resolve-story.ts` and `steps/resolve-story-step.ts` and
delete the new `steps/resolve-story.spec.ts`. Reverting restores the prior working bare-path stub (no
graph re-shape, no `index.ts` line, no store/migration touched). **Complexity: Simple.**

## Tasks / Subtasks

> Detailed implementation guide: [story.12.2.plan.phase-0-resolve-tools.md](story.12.2.plan.phase-0-resolve-tools.md)

- [x] **Task 1: Classify and resolve every story-ref form to a clone-rooted story file (AC: 1, 2; IV2)**
  - [x] Extend the pure helper `resolveStoryRef(storyRef, workingDir, fsOps)` to classify the ref form:
        absolute path, clone-relative path, directory (resolve to its `story.*.md`), bare filename
        (glob `**/story.*.<name>.md` under `${workingDir}/docs`), GitHub issue (number or URL →
        grep `github_issue:` frontmatter), Jira key (grep `jira_key:` frontmatter)
        [Source: prd §FR2 line 217; src/mastra/workflows/develop-story/steps/resolve-story.ts:36-49]
  - [x] Inject filesystem operations (`glob`/`readdir`, `readFile`, `grep`) as a `fsOps` parameter so
        the helper stays loadable under `node --experimental-strip-types` (mirrors `story-status.ts`'s
        injectable `FileReader`); the wrapper step supplies the real `node:fs` implementations
        [Source: project memory — test-runner-strip-types-constraints; src/mastra/tools/develop-story/story-status.ts:11-13]
  - [x] Root **all** lookups at `workingDir` (passed from `repoRoot(requestContext)`); never reference
        `process.cwd()` or an absolute framework path (FR21) [Source: prd §FR21 line 237; repo-root.ts:22-28]
  - [x] Return `{ ok:false, blockingIssues:[…] }` when no story file matches the ref (unresolved) (AC2)
  - [x] Unit-test each ref form + the unresolved case in `resolve-story.spec.ts`

- [x] **Task 2: Locate the parent epic file and derive identifiers (AC: 1, 2)**
  - [x] From the resolved story file, derive `storyDir` (its containing directory), `epicId`/story
        number (from the `story.{epic}.{story}.` filename pattern — already in the stub), and
        `epicBranch` = `feature/epic.{epicId}.{epic-name}` (epic-name from the `epic.{n}.{name}` path
        segment — already in the stub's `deriveEpicName`) [Source: resolve-story.ts:26-48; git-strategy.md CR5]
  - [x] Locate the parent epic file by globbing `epic.{epicId}.*.md` in the story's grandparent epic
        directory (`storyDir/../../`); HALT with a blocking issue if not found (AC2)
        [Source: prd §FR2 line 217; create-story §grandparent directory rule]
  - [x] Unit-test the epic-file-found and epic-file-missing branches

- [x] **Task 3: Enforce the `epic:`-frontmatter precondition, ordered before epic-file-not-found (AC: 4)**
  - [x] Read the resolved story's frontmatter; if it lacks an `epic:` field, HALT (R3-9) **before** the
        AC2 epic-file lookup — the two HALTs are distinct and this one is prior
        [Source: prd §FR2 line 217 "(a) the resolved story MUST carry an `epic:` frontmatter field … if
        absent, HALT before any side-effect (distinct from, and prior to, the epic-file-not-found HALT)"]
  - [x] Unit-test: a fixture with no `epic:` frontmatter HALTs with the `epic:`-missing message, not the
        epic-not-found message

- [x] **Task 4: Gate on story status — terminal halt, unexpected-status halt, Planned-like-Draft (AC: 3, 4, 5)**
  - [x] Read the status via `readStoryStatus({ storyFileAbs, readFile })` and normalize via the
        already-public `normalizeStatus` (deprecated-synonym map applied first)
        [Source: src/mastra/tools/develop-story/story-status.ts:42-91]
  - [x] Define the recognized lifecycle enum `['draft','planned','ready-for-development','in-progress','ready-for-review','accepted','cancelled']`
        (canonical/hyphenated form) and the terminal subset `['ready-for-review','accepted','cancelled']`
        [Source: prd §FR2 line 217; epic §Story 12.2 AC]
  - [x] HALT (terminal/already-complete) if canonical status ∈ terminal subset (FR2)
  - [x] HALT (unexpected status) if canonical status ∉ recognized enum (R3-2)
  - [x] Route `planned` and `draft` identically — proceed (no halt); cover the `Planned` fixture explicitly (AC5)
  - [x] Unit-test all four status branches: `accepted`→halt, `cancelled`→halt, `Ready for Review`→halt,
        `Frobnicated`→unexpected halt, `Planned`→proceed, `Draft`→proceed, `In Progress`→proceed

- [x] **Task 5: Wire the HALT mechanism in the wrapper step (AC: 6; IV1)**
  - [x] In `resolve-story-step.ts`, on any `{ ok:false }` from the helper, call
        `setState({ ...state, terminalReason: 'halt', currentStage: 'resolve-story' })` **then**
        `bail({ ok:false, blockingIssues })` — destructure `bail` from the `execute` context (as
        `resume-detector-gate-step` does) [Source: resume-detector-gate-step.ts:98, 178-191]
  - [x] On `{ ok:true }`, keep the existing `setState` writing `resolvedStoryFile`, `epicId`, `storyId`,
        `epicBranch`, `storyBranch`, and **add** `storyDir` (the new identity field from Story 12.1)
        [Source: resolve-story-step.ts:49-58; story.12.1 §state-model fields]
  - [x] Extend `resolveStoryOutputSchema` only if the success object gains `storyDir`; keep the
        discriminated-union `{ ok }` contract intact [Source: resolve-story-step.ts:7-16]

- [x] **Task 6: Verify IV1–IV3 and the strip-types constraint (AC: all; IV1-IV3)**
  - [x] `node --experimental-strip-types --test "src/**/resolve-story.spec.ts"` passes (the pure helper
        + injected `fsOps` load without `@mastra/core`) [Source: project memory — test-runner-strip-types-constraints]
  - [x] `npx tsc --noEmit` is clean across the `develop-story` tree (the wrapper step's union output
        still satisfies `.then(detectLiteModeStep)`) (IV3)
  - [x] Confirm **no `.spec.ts` imports `@mastra/core`** — `resolve-story-step.ts` (which does) stays
        spec-free; all decision logic is tested via `resolve-story.ts`
        [Source: resolve-story.ts:6-9; project memory — test-runner-strip-types-constraints]

## Dev Notes

### Previous Story Insights

- **Story 12.1 (skeleton + state schema)** completes `developStoryStateSchema` and adds the `storyDir`
  identity field this story now writes on a successful resolve. 12.2 depends on 12.1 for that field
  [Source: story.12.1 §"Fields to ADD" — `storyDir`].
- **Story 10.1** committed the resolve **stub** and wired `resolveStoryStep` into the spine; the stub's
  own comment names Epic 12.2 as the owner of full resolution + HALT semantics
  [Source: resolve-story.ts:13-16; resolve-story-step.ts:26-28].
- **Story 11.3** established the **settled HALT mechanism** this story reuses verbatim:
  `setState(terminalReason='halt')` **then** `bail({ ok:false, blockingIssues })` — `terminalReason`
  set FIRST so `classifyCleanup` PRESERVES the snapshot (D2), keeping a halted run resumable
  [Source: resume-detector-gate-step.ts:41, 50-53, 178-191].
- **Story 10.2/10.3** built `readStoryStatus` + the public `normalizeStatus` canonicalizer (deprecated
  synonyms → canonical, then lowercase + hyphenate) — this story reuses them for status gating rather
  than re-reading/parsing the status field [Source: story-status.ts:42-91].

### Data Models

This story writes to the existing `developStoryStateSchema` (no schema change of its own — 12.1 owns the
schema) and reuses two pure return contracts:

- **`ResolveStoryResult`** (discriminated union in `resolve-story.ts`) — `{ ok:true; storyFile; epicId;
  storyId; epicBranch }` extended with `storyDir`, vs `{ ok:false; blockingIssues:string[] }`
  [Source: resolve-story.ts:18-20].
- **`StatusResult`** from `readStoryStatus` — `{ status; source; canonicalStatus }`; gating reads
  `canonicalStatus` (never the raw `status`) [Source: story-status.ts:17-27].

**State fields written on success** (all already present after Story 12.1): `resolvedStoryFile`,
`storyDir`, `epicId`, `storyId`, `epicBranch`, `storyBranch`, `currentStage`
[Source: state.ts:43-60; story.12.1 §state-model fields]. **On HALT:** `terminalReason='halt'` +
`currentStage='resolve-story'` [Source: state.ts:32-39].

### API Specifications

No REST/HTTP API. The resolver is invoked structurally as a workflow step. The relevant contracts are:

- **Run-Input `storyRef`** — `string`, "interpreted relative to the per-run clone, never the framework
  cwd" [Source: prd §Run-Input Contract line 300; input-schema.ts:7-12].
- **FR21 seam** — `repoRoot(requestContext)` returns `state.workingDir`, throwing if Phase -1
  provisioning has not run; the step passes its return value to the pure helper as `workingDir`
  [Source: repo-root.ts:18-28].
- **GitHub issue / Jira key resolution is filesystem-based, not tracker-API-based** — the resolver
  greps the clone's `docs/` for `github_issue:`/`jira_key:` frontmatter, so it stays deterministic and
  offline (no tracker call at Phase 0) [Source: prd §FR2 line 217 — resolution is to "an absolute story
  file (per the documentation-standards.md … layout)"].

### File Locations

- **Modify:** `src/mastra/workflows/develop-story/steps/resolve-story.ts` — the pure, node-only resolver
  helper (add ref-form classification, `fsOps` injection, epic-file location, `epic:`-frontmatter and
  status gating). Keep imports to `node:path` + injected ops so it loads under strip-types
  [Source: resolve-story.ts:1-16].
- **Modify:** `src/mastra/workflows/develop-story/steps/resolve-story-step.ts` — wire `bail` +
  `setState(terminalReason='halt')` on `{ ok:false }`; add `storyDir` to the success `setState`
  [Source: resolve-story-step.ts:30-68].
- **Add:** `src/mastra/workflows/develop-story/steps/resolve-story.spec.ts` — co-located `node:test`
  spec for every ref form, every HALT branch, and `Planned`-like-`Draft`; `.ts` import extensions
  required (strip-types ESM) [Source: resume-gate-decision.spec.ts:1-12 — sibling spec pattern].
- **Read-only (reuse, do not edit):** `story-status.ts` (`readStoryStatus`/`normalizeStatus`),
  `repo-root.ts` (`repoRoot`), `develop-story-workflow.ts` (graph — unchanged) [Source: story-status.ts;
  repo-root.ts; develop-story-workflow.ts:104].
- Naming/structure: lower-kebab filenames, named exports, `.ts` import extensions in specs only,
  no default exports, no CommonJS [Source: docs/architecture/concepts/coding-standards.md].

### Resolve & HALT Flow

```mermaid
---
title: Phase-0 resolve — ref resolution + HALT decision order
---
flowchart TD
    A["storyRef + workingDir (FR21)"] --> B{"Classify ref form"}
    B --> C["Resolve to story file<br/>inside workingDir<br/>(path/dir/bare/issue/jira)"]
    C --> D{"Story file found<br/>in clone?"}
    D -- no --> H1["HALT: unresolved ref"]
    D -- yes --> E{"epic: frontmatter<br/>present? (R3-9)"}
    E -- no --> H2["HALT: missing epic: field<br/>(prior to epic-not-found)"]
    E -- yes --> F{"Parent epic file<br/>located?"}
    F -- no --> H3["HALT: parent epic not found"]
    F -- yes --> G{"canonical status"}
    G -- "ready-for-review / accepted / cancelled" --> H4["HALT: terminal/already-complete (FR2)"]
    G -- "not in lifecycle enum" --> H5["HALT: unexpected status (R3-2)"]
    G -- "draft / planned / ready-for-development / in-progress" --> OK["OK → setState identifiers,<br/>continue to detect-lite-mode"]
    H1 & H2 & H3 & H4 & H5 --> Z["setState(terminalReason='halt')<br/>then bail({ ok:false, blockingIssues })<br/>— snapshot PRESERVED (D2), no side-effect"]
```

**Architectural assumptions:** the resolver is purely read-only and resolves every path against the
per-run clone (`workingDir`), so a story present in the framework `docs/` but absent from the clone
HALTs as unresolved. HALT ordering is deliberate — `epic:`-frontmatter (R3-9) is checked before the
epic-file lookup, and all status gating runs only after the story file and its `epic:` field are
confirmed, so no branch/tracker side-effect can precede any guard.

### Testing

- **Spec:** `src/mastra/workflows/develop-story/steps/resolve-story.spec.ts` (co-located `node:test`) —
  exercises every ref form, every HALT branch, and `Planned`-like-`Draft`, driving the pure helper with
  injected `fsOps` (no `@mastra/core` import) [Source: File Locations above].
- **Runner / gates:** `node --experimental-strip-types --test "src/**/resolve-story.spec.ts"` (logic) +
  `npx tsc --noEmit` (types). See **Manual Testing Steps** below for the full AC → step mapping.
- **Constraint:** decision logic is tested **only** via `resolve-story.ts`; `resolve-story-step.ts`
  (which imports `@mastra/core`) stays spec-free
  [Source: project memory — test-runner-strip-types-constraints].

### Manual Testing Steps

**Prerequisites**:
- Repo deps installed; Node ≥22.13; `@mastra/core` resolving to `1.38.0`.
- A cloned-repo **fixture** under a temp `workingDir` carrying a conforming `docs/` tree with seed
  stories at known statuses (`Draft`, `Planned`, `accepted`, `cancelled`, an unrecognized status, and
  one missing the `epic:` frontmatter). This is a headless workflow — verification is via the spec
  runner + `tsc`, not an app screen.

**Navigation Path**:
1. Terminal → `node --experimental-strip-types --test "src/**/resolve-story.spec.ts"` (logic gate).
2. Terminal → `npx tsc --noEmit` (type-check gate).
3. Optional: `mastra dev` → Studio → run `develop-story-workflow` against a fixture `storyRef` and
   confirm the resolve step renders and (for a halt fixture) the run finishes via `bail`.

**Verification Steps**:
- **AC1 (resolution):** spec resolves a path / dir / bare filename / `github_issue` number / Jira key to
  the **same** absolute story file inside `workingDir`, with `epicId`/`storyId`/`storyDir`/`epicBranch`
  derived → expect identical `storyFile` across forms and `epicBranch = feature/epic.{n}.{name}`.
- **AC2 (unresolved / epic-not-found):** an unmatched ref HALTs "unresolved"; a story whose epic file is
  absent HALTs "parent epic not found".
- **AC3 (terminal halt):** `accepted` / `cancelled` / `Ready for Review` fixtures each HALT before any
  side-effect.
- **AC4 (epic: + unexpected status):** a no-`epic:` fixture HALTs with the `epic:`-missing message
  (**not** epic-not-found); a `Frobnicated`-status fixture HALTs "unexpected status".
- **AC5 (Planned):** a `Planned` fixture **proceeds** (no halt), identical to `Draft`.
- **IV2 (re-rooting):** a story present in the framework `docs/` but **not** in the fixture `workingDir`
  HALTs as unresolved → proves no framework-`docs/` read.

**Edge Cases / Key Risks**:
- **HALT ordering:** the `epic:`-frontmatter HALT (R3-9) MUST precede the epic-file-not-found HALT — a
  story missing both must surface the `epic:`-missing message, not epic-not-found.
- **Synonym normalization before gating:** `Ready for QA` → `Ready for Review` (terminal), `Completed`/
  `Ready for Done` → `Accepted` (terminal) — gate on `canonicalStatus`, never the raw string, or a
  deprecated-synonym story slips past the terminal halt [Source: story-status.ts:35-47].
- **`Planned` is NOT terminal and NOT unexpected** — the single most likely misclassification; cover it
  explicitly with its own fixture (AC5).
- **strip-types boundary:** keep `resolve-story.ts` free of `@mastra/core`; the spec imports only the
  pure helper. Putting fs calls directly in the helper (not injected) would still load (node builtins
  are fine) but makes the spec depend on real fixture files — prefer injected `fsOps` for hermetic tests.

### Rollback Plan

- **What to revert:** the edits to `steps/resolve-story.ts` and `steps/resolve-story-step.ts`, and the
  new `steps/resolve-story.spec.ts`.
- **Revert steps:** `git checkout`/`git revert` the two source files; delete the new spec. Reverting
  restores the prior bare-path stub (still functional for path-form refs).
- **Impact of rollback:** the pipeline loses full ref-form resolution and the FR2/R3-2/R3-9 HALT guards
  — a terminal/already-complete or structurally-invalid story would no longer be stopped at Phase 0.
  No shipped happy-path behaviour for a valid path-form `storyRef` regresses.
- **Rollback complexity:** **Simple** (revert two additive edits + delete one spec). No data mutation,
  no migration, no graph re-shape, no `index.ts` change.

### Technical Constraints

- **Read-only at Phase 0:** the resolver performs **no** writes/branches/tracker calls; the only state
  mutation is `setState` (identifiers on success; `terminalReason='halt'` on HALT)
  [Source: epic §Compatibility Requirements "Phase-0 resolve is read-only"; prd §FR2].
- **FR21 re-rooting (load-bearing):** every lookup resolves against `state.workingDir` via
  `repoRoot(requestContext)`; **no** `process.cwd()` and **never** the framework repo's `docs/`
  [Source: prd §FR21 line 237; repo-root.ts:18-28].
- **Strip-types test runner:** `@mastra/core` does not load under `node --experimental-strip-types`; all
  unit-tested logic lives in the pure `resolve-story.ts` (node-only + injected `fsOps`); the
  `createStep` wrapper has no spec [Source: project memory — test-runner-strip-types-constraints;
  resolve-story.ts:6-9].
- **Settled HALT mechanism:** `setState(terminalReason='halt')` FIRST, then `bail(...)` — never a
  `.branch` terminal step (`.branch` rejoins the spine and is not terminal)
  [Source: resume-detector-gate-step.ts:48-53].
- **Status vocabulary is canonical/hyphenated** after `normalizeStatus`; gate on `canonicalStatus`. The
  recognized enum and terminal subset are the FR2 lists, lowercased
  [Source: prd §FR2 line 217; story-status.ts:42-59].
- **Version-pinned API:** `@mastra/core ^1.38.0`; `bail`/`setState` confirmed at this version (Story
  12.5) [Source: tech-stack.md; story.12.5].
- **ESM, ES2022, zod with `.describe()`; no default exports; no CommonJS; no relative-import extensions
  in source** (`.ts` extensions in specs only, for the strip-types ESM resolver)
  [Source: coding-standards.md; resume-gate-decision.spec.ts:2-4].

### Project Structure Notes

- **No graph re-shape:** `resolveStoryStep` is already at Phase 0 in the committed spine
  (`develop-story-workflow.ts:104`); this story only completes the resolver's body and the step's HALT
  wiring. The discriminated-union `{ ok }` output contract is preserved so `.then(detectLiteModeStep)`
  still type-chains [Source: develop-story-workflow.ts:104; resolve-story-step.ts:7-16].
- **`storyDir` ownership:** the field is added to `state.ts` by **Story 12.1**; this story is its first
  **writer** on a successful resolve. If 12.1 has not landed, add `storyDir` to the success `setState`
  only after 12.1 merges (dependency declared) [Source: story.12.1 §"Fields to ADD"].
- **Reuse over reinvention:** status reading/normalization (`readStoryStatus`/`normalizeStatus`) and the
  FR21 seam (`repoRoot`) already exist and MUST be reused — do not re-implement frontmatter parsing or
  re-derive `workingDir` [Source: story-status.ts; repo-root.ts].
- No conflict with `unified-project-structure` — both source files are already at the PRD-specified
  `src/mastra/workflows/develop-story/steps/` path [Source: source-tree.md; resolve-story.ts].

## Change Log

| Date       | Version | Description                                                                                          | Author   |
| ---------- | ------- | ---------------------------------------------------------------------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master (completion story — finish the Phase-0 resolver + HALT guards) | SM Agent |
| 2026-06-11 | 1.1     | Review passed (8.7/10, READY) — AC1 `storyId` corrected to {epic}/{story} number segments, AC1 split, `### Testing` anchor added; status → Ready for Development | Review-Story |
| 2026-06-11 | 1.2     | Completed Phase-0 resolver: full ref-form classification + clone-rooted resolution, `epic:`/epic-file/status HALT guards, settled `bail` wiring, `storyDir` write; new `resolve-story.spec.ts` (19 cases). All gates green. Status → Ready for Review | Dev Agent |
| 2026-06-11 | 1.3     | QA PASS (100/100). DoD verified (4 parallel checks) — security regex-injection finding verified non-reachable + hardened with `escapeRegExp`; compliance `.ts`-extension finding verified false positive. Status → Accepted | Finalise |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (develop-story pipeline, Step 3 /develop)

### Debug Log References

- `node --experimental-strip-types --test "src/**/resolve-story.spec.ts"` → 19/19 pass.
- `node --experimental-strip-types --test "src/**/*.spec.ts"` → 542/542 pass (full suite, no regressions).
- `tsc --noEmit` → clean (IV3).
- Resolved two non-obvious issues during implementation:
  1. The pure helper's import of `story-status` must carry a `.ts` extension (strip-types ESM resolver does not add extensions) — matches the established `develop-loop-check.ts` pattern; the `@mastra/core` step wrapper keeps extensionless imports.
  2. `readdirSync(dir, { withFileTypes: true })` typing — inlined the `for…of` inside the `try` so TS infers the `Dirent[]` overload (avoids a `Dirent<NonSharedBuffer>` mismatch).

### Completion Notes

- **Resolver (`resolve-story.ts`)** rewritten from the bare-path stub into a full Phase-0 resolver:
  ref-form classifier (`abs-path` / `rel-path` / `dir` / `bare` / `gh-issue` / `jira-key`), clone-rooted
  resolution via injected `ResolveFsOps` (`glob` / `readFile` / `grepFrontmatter`), and the FR2/R3-2/R3-9
  HALT guards in the deliberate order: unresolved → missing `epic:` (R3-9) → epic-file-not-found (AC2) →
  terminal status (FR2) → unexpected status (R3-2) → proceed. `planned`/`draft` both fall through to
  success (AC5). Added exported `globToRegExp` / `matchGlob` / `classifyRef` so the real `node:fs` glob
  (step) and the in-memory fake (spec) share one matcher.
- **Wrapper (`resolve-story-step.ts`)** now destructures `bail`, supplies `realFsOps` (recursive `node:fs`
  walk + frontmatter grep), and on any `{ ok:false }` runs the settled HALT `setState({ terminalReason:
  'halt', currentStage:'resolve-story' })` **then** `bail(resolved)` (snapshot preserved, D2). Success path
  writes the new `storyDir` field and adds `storyDir` to `resolveStoryOutputSchema`.
- **Re-rooting (FR21/IV2):** abs/rel/dir paths that escape `workingDir` resolve as unresolved; every glob
  and grep is anchored at `${workingDir}/docs`, so a story present in the framework `docs/` but not in the
  clone HALTs unresolved.
- **No graph re-shape:** `resolveStoryStep` stays wired at `develop-story-workflow.ts` Phase 0; the
  discriminated-union `{ ok }` output contract is preserved so `.then(detectLiteModeStep)` still type-chains.
- Superseded the old 2-arg stub tests in `develop-story-workflow.spec.ts` (now covered comprehensively by
  the dedicated `resolve-story.spec.ts`).

### File List

- **Modified:** `src/mastra/workflows/develop-story/steps/resolve-story.ts` — full resolver (ref classifier, `ResolveFsOps`, `globToRegExp`/`matchGlob`/`classifyRef`, HALT guards, status gating).
- **Modified:** `src/mastra/workflows/develop-story/steps/resolve-story-step.ts` — `bail` + settled-HALT wiring, `realFsOps` (node:fs walk/grep), `storyDir` write + output schema.
- **Added:** `src/mastra/workflows/develop-story/steps/resolve-story.spec.ts` — co-located `node:test` spec, 19 cases (every ref form, every HALT branch, HALT ordering, Planned-like-Draft, IV2 re-rooting).
- **Modified:** `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` — removed the superseded bare-path stub tests + unused `resolveStoryRef` import.

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA (develop-story pipeline, Step 5)
**Testing Date**: 2026-06-11
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.12.2.qa.1.phase-0-resolve-tools.md](./story.12.2.qa.1.phase-0-resolve-tools.md)
- **Gate File**: [story.12.2.gate.1.phase-0-resolve-tools.yml](./story.12.2.gate.1.phase-0-resolve-tools.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (+ IV1–IV3)
- **Tests Executed**: 19 new (`resolve-story.spec.ts`); 542 total strip-types suite; `tsc --noEmit` clean
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues. One LOW/future-hardening note: escape regex metacharacters when interpolating the lookup value into `grepFrontmatter`'s RegExp (safe for current numeric-issue / Jira-key callers).

## QA Report

- **Full Report**: [story.12.2.qa.1.phase-0-resolve-tools.md](./story.12.2.qa.1.phase-0-resolve-tools.md)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
