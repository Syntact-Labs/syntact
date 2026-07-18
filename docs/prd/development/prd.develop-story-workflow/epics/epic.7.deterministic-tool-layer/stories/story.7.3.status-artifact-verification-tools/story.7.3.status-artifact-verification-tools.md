---
epic: epic.7.deterministic-tool-layer
epic_number: 7
story_number: 3
title: "Status & artifact-verification tools"
status: "accepted"
priority: "High"
prd_source: "prd.develop-story-workflow.md (relative Story 2.3)"
story_type: "backend / deterministic tool"
risk_level: "low"
estimated_effort_hours: 4
created: 2026-06-07
updated: 2026-06-07
completed_date: 2026-06-07
pr_number: 70
dependencies:
  - "story.6.2.phase-minus-1-provisioning"
github_issue: 65
---

# Story 7.3: Status & artifact-verification tools

**Status**: Accepted
**Review**: ✅ Reviewed 2026-06-07 — READY TO IMPLEMENT (9.7/10, 0 critical / 0 important). See `story.7.3.review.1.status-artifact-verification-tools.md`.

| Field | Value |
|-------|-------|
| GitHub Issue | [#65](https://github.com/Gamaroff/syntact/issues/65) |
| Parent Epic | [#43](https://github.com/Gamaroff/syntact/issues/43) |

## Status

Accepted

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.7.3.qa.1.status-artifact-verification-tools.md`
**Gate File**: `story.7.3.gate.1.status-artifact-verification-tools.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 5/5 met (AC1–AC5); IV1–IV3 verified
✅ **Unit Tests:** 85/85 passing (8 new across `artifacts.spec.ts` + `story-status.spec.ts`); `tsc --noEmit` exit 0
✅ **PR Review:** PR #70 → `feature/epic.7.deterministic-tool-layer`; QA gate PASS
✅ **Documentation:** Story File List / Change Log updated; `naming-conventions.md` + `coding-standards.md` fixes
✅ **Security Review:** PASS — read-only, no secrets/network/git/mutation; clone-confined via `repoRoot` (FR21)
✅ **Compliance Review:** N/A — headless backend tool (no GDPR/PCI/WCAG surface)
✅ **IV3:** `src/mastra/index.ts` unchanged (additive, importable-only)

**Story marked as ACCEPTED on:** 2026-06-07

**Detailed Verification Log:** See [story.7.3.dod.1.status-artifact-verification-tools.md](./story.7.3.dod.1.status-artifact-verification-tools.md).

## Story

**As a** workflow author,
**I want** deterministic tools that read a story's status and assert the existence of its pipeline artifacts,
**so that** the skip and resume gates can decide deterministically what work is already done.

## Acceptance Criteria

1. **Given** a story document co-located under `state.workingDir` (the per-run clone), **when** the status tool runs, **then** it reads the story's `status` from the YAML frontmatter (`status: "<value>"`) of the resolved story file, falling back to the `## Status` body section when frontmatter is absent, and returns the normalised status string (and a `source` discriminator: `frontmatter | body | none`) — a missing story file is a clear `ArtifactToolError`, never a silent empty result.
2. **Given** a story directory under `state.workingDir`, **when** the artifact-verification tool runs, **then** it asserts the existence of `review`, `qa`, `gate`, and `dod` artifacts matched by the canonical CR6 pattern `story.{epic}.{story}.{type}.{num}.{name}.{ext}` — specifically `.review.{num}.…md`, `.qa.{num}.…md`, `.gate.{num}.…yml`, and `.dod.{num}.…md` — with `{num}` a positive integer and the extension matching the type (gate ⇒ `.yml`, the rest ⇒ `.md`).
3. The artifact-verification tool exposes, per artifact type, the existence signal and the supporting detail the skip / resume gates need: `exists` (boolean), `count` (how many `{num}` instances were found), `latestNum` (highest `{num}`, or `null`), and the matched `files` (basenames) — so a downstream gate can decide "review done", "QA run at least once", "gate present", "DoD finalised" without re-scanning.
4. Both tools are rooted at the per-run clone via `repoRoot(requestContext)` (FR21); resolution is anchored at the clone, **never** the framework `process.cwd()` / `docs/` — given the story directory path **relative to the clone**, the tools join it onto `repoRoot` and read only inside the clone.
5. Both tools are pure filesystem reads — no git, no network, no credential, no mutation — and add **no new dependency**: frontmatter is parsed with a small line/regex scan (no YAML library) and artifacts are matched by reading the directory and testing basenames against the CR6 regexes.

**Integration Verification:**

- **IV1:** A fixture story directory **with** `review.1` / `qa.1` / `qa.2` / `gate.2` / `dod.1` artifacts resolves the documented existence flags and counts (`qa.count === 2`, `qa.latestNum === 2`, `gate.exists === true`, `dod.exists === true`), and a fixture **without** any artifacts resolves every `exists` to `false`, `count` to `0`, `latestNum` to `null` — without throwing.
- **IV2:** Status resolution is rooted at the clone: a status tool pointed at a clone fixture reads that clone's story file (not the framework `docs/`); a `status: "Done"` frontmatter fixture returns `Done`/`source: frontmatter`, a frontmatter-less fixture with a `## Status\n\nDraft` body returns `Draft`/`source: body`, and a missing story file throws `ArtifactToolError`.
- **IV3:** `tsc --noEmit` is clean; existing workflows / `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** the tools are importable-only, read-only, and side-effect-free; undo is deleting their files. No state, migration, or `index.ts` change to reverse (see Rollback Plan).

## Tasks / Subtasks

> Detailed implementation guide: [story.7.3.plan.status-artifact-verification-tools.md](story.7.3.plan.status-artifact-verification-tools.md)

- [x] **Task 1: Core artifact module — relative-import-free, injectable fs reader** (AC: 2, 3, 4, 5)
  - [x] Create `src/mastra/tools/develop-story/artifacts.ts` with an injectable `DirReader` type (`(dir: string) => string[]`) defaulting to a `node:fs` `readdirSync` reader, so the co-located spec can drive it with an in-memory list or a real temp dir [Source: src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18 (injectable-runner pattern)]
  - [x] Define a local `ArtifactToolError extends Error` (do **not** import from sibling modules) — relative-import-free so the co-located spec runs under `node --experimental-strip-types --test` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7]
  - [x] Keep `artifacts.ts` relative-import-free (no cross-module relative imports; `node:fs` / `node:path` only) so type-stripping holds [Source: story.7.2.commit-push-tool.md#testing-requirements]
- [x] **Task 2: CR6 artifact-pattern matching** (AC: 2, 3)
  - [x] Implement `artifactRegex(epic, story, type, ext)` building the canonical CR6 matcher `^story\.{epic}\.{story}\.{type}\.(\d+)\..+\.{ext}$` (capturing `{num}`), with `epic`/`story` regex-escaped; cover the four pipeline types — `review`→`md`, `qa`→`md`, `gate`→`yml`, `dod`→`md` [Source: docs/development/naming-conventions.md#story-artifact-naming-complete-canonical-pattern]
  - [x] Implement `verifyArtifacts({ storyDirAbs, epic, story, readDir })` → reads the directory, matches each basename against the four type regexes, and returns `{ review, qa, gate, dod }` where each entry is `{ exists, count, latestNum, files }` (`latestNum` = max captured `{num}`, `null` when none) [Source: docs/development/naming-conventions.md#example--full-lifecycle-for-story-3121]
  - [x] A missing/empty directory is **not** an error here — it resolves every type to `{ exists:false, count:0, latestNum:null, files:[] }` (IV1 absent case) [Source: epic.7.deterministic-tool-layer.md#story-73-status--artifact-verification-tools]
- [x] **Task 3: Core status module — frontmatter + body fallback** (AC: 1, 4, 5)
  - [x] Create `src/mastra/tools/develop-story/story-status.ts` (relative-import-free; injectable `FileReader = (file: string) => string` over `node:fs` `readFileSync`) exporting `readStoryStatus({ storyFileAbs, readFile })` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7]
  - [x] Parse the YAML frontmatter block (between the leading `---` fences) for a `status:` line — strip surrounding quotes — returning `{ status, source: 'frontmatter' }`; reuse the same local `ArtifactToolError` shape (define locally, no cross-import) [Source: story.7.2.commit-push-tool.md#story (frontmatter shape); story.7.1.branch-tool.md (frontmatter shape)]
  - [x] Fallback: when no frontmatter `status:`, scan for a `## Status` heading and take the first non-blank line beneath it → `{ status, source: 'body' }`; when neither is present return `{ status: null, source: 'none' }`; a non-existent file throws `ArtifactToolError` (AC1) [Source: docs/prd/.../stories/story.6.6.*/story.6.6.cleanup-orphan-gc.md (## Status body convention)]
- [x] **Task 4: createTool wrappers (tsc-only, wire the real seam)** (AC: 1, 2, 3, 4)
  - [x] Create `src/mastra/tools/develop-story/artifact-verification-tool.ts` exporting `artifactVerificationTool = createTool({ id: 'verify-story-artifacts', ... })` with zod `inputSchema` (`epic`, `story`, `storyDir` — path relative to clone) and `outputSchema` (`storyDir`, `artifacts: { review, qa, gate, dod }` each `{ exists, count, latestNum, files }`); in `execute`, resolve the clone via `repoRoot(requestContext)`, `path.join(repoRoot, storyDir)`, and delegate to `verifyArtifacts` with the default reader [Source: src/mastra/tools/weather-tool.ts:4-21; src/mastra/tools/develop-story/repo-root.ts:18-28]
  - [x] Create `src/mastra/tools/develop-story/story-status-tool.ts` exporting `storyStatusTool = createTool({ id: 'read-story-status', ... })` with zod `inputSchema` (`storyFile` — path relative to clone) and `outputSchema` (`status` nullable, `source` enum `frontmatter|body|none`, `storyFile`); in `execute`, resolve via `repoRoot`, `path.join`, delegate to `readStoryStatus` [Source: src/mastra/tools/weather-tool.ts:4-21; src/mastra/tools/develop-story/repo-root.ts:18-28]
- [x] **Task 5: Co-located unit tests (`node:test`)** (AC: 1, 2, 3, 4, 5; IV1, IV2)
  - [x] Create `src/mastra/tools/develop-story/artifacts.spec.ts` — drive `verifyArtifacts` with an injected `readDir` returning a CR6 artifact listing (`story.7.3.review.1.x.md`, `.qa.1.x.md`, `.qa.2.x.md`, `.gate.2.x.yml`, `.dod.1.x.md`) → assert `qa.count===2`, `qa.latestNum===2`, `gate.exists`, `dod.exists`, `review.exists` (IV1 present); and with an empty listing → every `exists===false`, `count===0`, `latestNum===null` (IV1 absent); assert a `.gate.1.x.md` (wrong ext) does **not** match the gate type [Source: src/mastra/tools/develop-story/repo-root.spec.ts:1-3 (node:test + `.ts` import)]
  - [x] Create `src/mastra/tools/develop-story/story-status.spec.ts` — drive `readStoryStatus` with an injected `readFile`: a `---\nstatus: "Done"\n---` string → `Done`/`frontmatter`; a body-only `## Status\n\nDraft` string → `Draft`/`body`; a throwing reader (ENOENT) → `ArtifactToolError` (IV2 / AC1) [Source: src/mastra/tools/develop-story/repo-root.spec.ts:15-23 (throws assertion)]
  - [x] Import each SUT with the `.ts` extension (`from './artifacts.ts'`, `from './story-status.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/repo-root.spec.ts:3]
- [x] **Task 6: Verification** (AC: 1-5; IV3)
  - [x] Run `npm test` (all specs green, including the two new suites) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change

## Dev Notes

### Previous Story Insights

This is the **third story of Epic 7**; Stories 7.1 (branch tool) and 7.2 (commit & push tool) establish the module/wrapper split this story repeats. Carry these decisions forward:

- **Module split (mirror 7.1 / 7.2):** logic lives in bare-named, relative-import-free modules (`artifacts.ts`, `story-status.ts`) each with a co-located `node:test` spec; thin `createTool` wrappers (`artifact-verification-tool.ts`, `story-status-tool.ts`, tsc-only) wire `repoRoot` + the default reader. The wrappers are **not** unit-tested under `node:test` (they import `@mastra/core` + relative `repo-root`); they are covered by `tsc --noEmit` only [Source: story.7.2.commit-push-tool.md#testing-requirements].
- **Re-rooting seam (reuse, do not re-implement):** `repoRoot(requestContext)` is the single FR21 seam. Resolve `workingDir` through it; never read `requestContext.get('workingDir')` independently or touch `process.cwd()` [Source: src/mastra/tools/develop-story/repo-root.ts:18-28].
- **Injectable dependency for testability:** 7.1/7.2 inject the git runner; this story has no git, so it injects the **filesystem reader** instead (`DirReader` / `FileReader`) — the same pattern (default impl over `node:` builtins, overridable in the spec) keeps the core pure and the spec hermetic [Source: src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18].
- **`@mastra/core@1.38.0` signature:** `execute` receives validated input as the first arg; the request context is on the second arg. Coding-standards still names the pinned version as `1.36.0` — **verify the API shape against the lockfile (`1.38.0`), not memory** [Source: src/mastra/tools/weather-tool.ts:15-18; docs/architecture/concepts/coding-standards.md (anti-patterns)].
- **No new dependency:** the codebase ships no YAML parser (only `@mastra/*` + `zod`); parse the `status:` frontmatter line with a small regex rather than adding `js-yaml` [Source: package.json#dependencies].

### Data Models / State

- This story ships **importable read-only tools only** and does **not** edit `state.ts`. The develop-story `state.ts` is a documented **partial port** ("Later stories extend this schema additively") — it carries `workingDir` (the re-rooting anchor this story reads through) but no artifact/status result fields yet. The consuming control-flow / resume epics (global **Epic 10** / **Epic 11**) wire these tools' outputs into state and the skip/resume gates [Source: src/mastra/workflows/develop-story/state.ts:3-5,18].
- **CR6 canonical artifact pattern** — the shape this story matches against [Source: docs/development/naming-conventions.md#story-artifact-naming-complete-canonical-pattern]:

  ```
  story.{epic}.{story}.{type}.{num}.{name}.{ext}
  ```

  | Type segment   | Extension | Meaning (consumed by gate) |
  | -------------- | --------- | -------------------------- |
  | `.review.{num}.` | `.md`   | Story review report (review-story) — "review done" |
  | `.qa.{num}.`     | `.md`   | QA review report (qa-review) — "QA run ≥1×" |
  | `.gate.{num}.`   | `.yml`  | Quality-gate decision (PASS/FAIL/CONCERNS) — "gate present" |
  | `.dod.{num}.`    | `.md`   | Definition-of-Done verification (finalise) — "DoD finalised" |

  `{num}` starts at 1 and increments per re-run; all types co-locate in the story's own subdirectory; there is no centralised QA directory [Source: docs/development/naming-conventions.md#rules].

  > **Note on `review`:** the canonical CR6 table in `naming-conventions.md` enumerates `qa | gate | bug | risk | test-design | dod`; the `review` type is a real, in-use sibling artifact produced by `review-story` (e.g. `story.6.6.review.1.cleanup-orphan-gc.md` in the completed Epic 6 stories) following the identical pattern. This story matches it because the epic AC names "review / qa / gate / dod" explicitly [Source: docs/prd/.../epics/epic.6.*/stories/story.6.6.*/ (review.1 artifact present); epic.7.deterministic-tool-layer.md#story-73-status--artifact-verification-tools].

- **Story status** is read from the story document's YAML frontmatter `status:` field (e.g. `status: "Draft"` in 7.1/7.2) with a `## Status` body-section fallback (the convention completed stories also carry). The value is returned verbatim (trimmed, de-quoted); interpretation (`Done` ⇒ skip) belongs to the downstream gate, not this tool [Source: story.7.1.branch-tool.md (frontmatter); story.7.2.commit-push-tool.md#status].

### API / Tool Specification

`createTool` shape (canonical minimal form is `weather-tool.ts`) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]:

```ts
export const artifactVerificationTool = createTool({
  id: 'verify-story-artifacts',
  description: 'Assert the existence of a story\'s pipeline artifacts (review/qa/gate/dod) by the CR6 canonical naming pattern, rooted at the per-run clone, for the skip/resume gates.',
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "3"'),
    storyDir: z.string().describe('Story directory path RELATIVE to the clone root (where artifacts co-locate)'),
  }),
  outputSchema: z.object({
    storyDir: z.string(),
    artifacts: z.object({
      review: artifactSignalSchema,
      qa: artifactSignalSchema,
      gate: artifactSignalSchema,
      dod: artifactSignalSchema,
    }),
  }),
  execute: async ({ epic, story, storyDir }, { requestContext }) => { /* repoRoot, join, verifyArtifacts */ },
});

// artifactSignalSchema = z.object({
//   exists: z.boolean(), count: z.number().int(),
//   latestNum: z.number().int().nullable(), files: z.array(z.string()),
// })

export const storyStatusTool = createTool({
  id: 'read-story-status',
  description: 'Read a story document\'s status from YAML frontmatter (with ## Status body fallback), rooted at the per-run clone, for the skip gate.',
  inputSchema: z.object({
    storyFile: z.string().describe('Story document path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    storyFile: z.string(),
    status: z.string().nullable().describe('Verbatim status string, or null when neither frontmatter nor a ## Status body section is present'),
    source: z.enum(['frontmatter', 'body', 'none']).describe('Where the status was resolved from'),
  }),
  execute: async ({ storyFile }, { requestContext }) => { /* repoRoot, join, readStoryStatus */ },
});
```

- Throw a local `ArtifactToolError` (a plain `Error` subclass) with a clear message on a missing story file (status tool); a missing artifact directory is **not** an error (verification tool resolves all-false) [Source: docs/architecture/concepts/coding-standards.md#tools; src/mastra/tools/develop-story/auth/git-auth.ts:26-31].

### Flow

```yaml
title: Story 7.3 — Status & artifact-verification tools
type: flowchart
assumptions: >
  workingDir is a present clone (Epic 6 Phase -1 ran). storyDir / storyFile are
  paths RELATIVE to the clone root, supplied by the control-flow caller. Both
  tools are pure read-only filesystem operations — no git, no network, no
  credential, no mutation. A missing artifact directory yields all-false; a
  missing story file (status tool) throws ArtifactToolError.
```

```mermaid
flowchart TD
    A["tool.execute(input)"] --> B["repoRoot(requestContext) → cloneRoot"]
    B --> C{"which tool?"}

    C -- "verify-story-artifacts" --> D["path.join(cloneRoot, storyDir)"]
    D --> E["readDir(dir) — missing/empty ⇒ []"]
    E --> F["match basenames vs CR6 regex per type<br/>review·md / qa·md / gate·yml / dod·md"]
    F --> G["return { review, qa, gate, dod }<br/>each { exists, count, latestNum, files }"]

    C -- "read-story-status" --> H["path.join(cloneRoot, storyFile)"]
    H --> I{"file exists?"}
    I -- no --> X["throw ArtifactToolError (AC1)"]
    I -- yes --> J{"frontmatter status:?"}
    J -- yes --> K["return { status, source:'frontmatter' }"]
    J -- no --> L{"## Status body?"}
    L -- yes --> M["return { status, source:'body' }"]
    L -- no --> N["return { status:null, source:'none' }"]
```

**Architectural assumptions:** Both tools are read-only and side-effect-free, so they are safe to call from a skip gate before any mutation and idempotent on re-run. The verification tool deliberately treats a missing directory as "nothing done yet" (all-false) rather than an error — that is the gate's normal pre-work state; only the status tool's missing-file is an error, because a story the pipeline is processing must exist.

### File Locations

[Source: docs/architecture/concepts/source-tree.md#where-things-go; existing `src/mastra/tools/develop-story/` layout; story.7.1.branch-tool.md#file-locations; story.7.2.commit-push-tool.md#file-locations]

- `src/mastra/tools/develop-story/artifacts.ts` — core artifact logic (relative-import-free, injectable `DirReader`, `ArtifactToolError`, CR6 regex builder, `verifyArtifacts`)
- `src/mastra/tools/develop-story/artifacts.spec.ts` — co-located `node:test` suite
- `src/mastra/tools/develop-story/artifact-verification-tool.ts` — thin `createTool` wrapper (tsc-only; wires `repoRoot` + default reader)
- `src/mastra/tools/develop-story/story-status.ts` — core status logic (relative-import-free, injectable `FileReader`, frontmatter + body parse, `ArtifactToolError`)
- `src/mastra/tools/develop-story/story-status.spec.ts` — co-located `node:test` suite
- `src/mastra/tools/develop-story/story-status-tool.ts` — thin `createTool` wrapper (tsc-only; wires `repoRoot` + default reader)
- **No change** to `src/mastra/index.ts` (wiring deferred to Epic 10)

> **Naming note:** matches the 7.1 / 7.2 convention — logic in bare-named modules (`artifacts.ts`, `story-status.ts`), the `createTool` exports in `*-tool.ts` to make the tool boundary explicit. Mirrors the existing `provision.ts` (logic) + step-wrapper split and the source-tree rule "a tool → `src/mastra/tools/<name>-tool.ts`".

### Testing Requirements

[Source: package.json#scripts.test; src/mastra/tools/develop-story/repo-root.spec.ts; story.7.2.commit-push-tool.md#testing-requirements]

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. No Jest/Vitest — Node's native test runner only.
- **Co-location:** `artifacts.spec.ts` beside `artifacts.ts`, `story-status.spec.ts` beside `story-status.ts`; import each SUT with the `.ts` extension (`from './artifacts.ts'`, `from './story-status.ts'`).
- **Type-stripping constraint:** because the specs run under `--experimental-strip-types`, `artifacts.ts` and `story-status.ts` must stay relative-import-free (inject the reader, define `ArtifactToolError` locally, `node:` builtins only). Do **not** unit-test the `*-tool.ts` wrappers under `node:test` (they import `@mastra/core` + relative `repo-root`); they are covered by `tsc --noEmit` only.
- **Fixtures — prefer injected readers (no real disk needed):** drive `verifyArtifacts` with an injected `DirReader` returning a fixed basename list, and `readStoryStatus` with an injected `FileReader` returning a fixed string — fully hermetic, no temp dirs. (A real `mkdtempSync` temp-dir variant is acceptable but unnecessary for these pure-fs cores, unlike the git-fixture stories 7.1/7.2.) Assert: artifact counts/latestNum/exists for present & absent listings (IV1); wrong-ext non-match (`.gate.1.x.md` ⇒ gate not matched); frontmatter vs body status resolution and the missing-file throw (IV2 / AC1) [Source: src/mastra/tools/develop-story/repo-root.spec.ts (pure injected-context style)].

### Manual Testing Steps

This is a headless deterministic tool pair (no UI). "Manual" verification is a scratch-fixture run of the cores.

**Prerequisites:** Node ≥22.13, repo deps installed (`npm ci`).

**Verification Steps (scratch fixture):**
1. Create a temp story dir with CR6 artifacts:
   `d=$(mktemp -d); : > "$d/story.7.3.review.1.x.md"; : > "$d/story.7.3.qa.1.x.md"; : > "$d/story.7.3.qa.2.x.md"; : > "$d/story.7.3.gate.2.x.yml"; : > "$d/story.7.3.dod.1.x.md"`
2. **AC2/AC3 (present):** call `verifyArtifacts({ storyDirAbs: d, epic: '7', story: '3' })` → expect `qa.count===2`, `qa.latestNum===2`, `review.exists`, `gate.exists`, `dod.exists` all true.
3. **AC2/AC3 (absent):** call against an empty `mktemp -d` → every type `{ exists:false, count:0, latestNum:null, files:[] }`; no throw.
4. **AC1 (frontmatter):** write `---\nstatus: "Done"\n---\n# x` to a file and call `readStoryStatus` → `{ status:'Done', source:'frontmatter' }`.
5. **AC1 (body fallback):** write `# x\n\n## Status\n\nDraft\n` (no frontmatter) → `{ status:'Draft', source:'body' }`.
6. **AC1 (missing):** call `readStoryStatus` on a non-existent path → throws `ArtifactToolError`.

**Edge Cases / Key Risks:**
- Running against the framework cwd / `docs/` instead of the clone (guard: only `repoRoot(requestContext)` + `path.join` supplies the absolute base; no `process.cwd()`; inputs are clone-relative).
- A `gate` written with the wrong extension (`.md` instead of `.yml`) must **not** count as a gate — the regex pins `gate`→`yml` (and `review/qa/dod`→`md`) so a mistyped artifact is not falsely "done".
- Non-incrementing or gappy `{num}` (e.g. only `qa.2`, no `qa.1`): `latestNum` is the max found, `count` is the number of matches — document that `latestNum` (not `count`) is the gate's cycle signal.
- Frontmatter `status` value with or without quotes (`status: Draft` vs `status: "Draft"`) — both must de-quote to the same string.

### Rollback Plan

- **What to revert:** the six new files (`artifacts.ts`, `artifacts.spec.ts`, `artifact-verification-tool.ts`, `story-status.ts`, `story-status.spec.ts`, `story-status-tool.ts`). No shared state, no migration, no `index.ts` change.
- **Revert steps:** `git revert` / delete the PR; remove the six files.
- **Impact of rollback:** the develop-story spine loses its deterministic status/artifact-existence signals until re-added; the skip/resume gates (Epic 10/11) cannot consult real artifact state. No existing feature regresses (the tools are un-wired and read-only).
- **Rollback complexity:** Simple — the tools are additive, read-only, and side-effect-free; there is nothing mutated to undo.

### Technical Constraints

[Source: docs/architecture/concepts/tech-stack.md; coding-standards.md]

- **Runtime/Lang:** Node ≥22.13, native ESM, TypeScript `strict`, ES2022, `moduleResolution: bundler` — relative imports **without** extensions in app code (`artifact-verification-tool.ts` imports `./artifacts`, `./repo-root`); spec files use the `.ts` extension.
- **Schemas:** `zod ^4` `inputSchema` + `outputSchema` on each tool, every field `.describe(...)`d.
- **Exports:** named exports only; no default exports; no CommonJS.
- **Read-only / no secrets:** these tools perform pure filesystem reads — no git, no network, no credential, no mutation; nothing to scrub or log.
- **No new dependency:** frontmatter is parsed with a regex (no `js-yaml`); the directory is read with `node:fs` `readdirSync` [Source: package.json#dependencies; epic.7 §Technology stack].
- **Verify API shape against the lockfile** (`@mastra/core` → `1.38.0`), not memory [Source: docs/architecture/concepts/coding-standards.md (anti-patterns)].

## Testing

- Co-located `artifacts.spec.ts` and `story-status.spec.ts` using `node:test` + `node:assert/strict`, run via `npm test`.
- Injected-reader fixtures (no network, no real disk needed); assert artifact existence/count/latestNum for present & absent listings (IV1), wrong-extension non-match, and frontmatter-vs-body status resolution plus the missing-file throw (IV2 / AC1).
- `./node_modules/.bin/tsc --noEmit` must exit 0 (covers the `createTool` wrappers).
- `git status src/mastra/index.ts` must show no change (IV3).

## QA Handoff

**Completed**: 2026-06-07
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: feature/story.7.3.status-artifact-verification-tools
**PR**: [to be added in Step 4]

### Summary of Changes

Six new, additive, read-only files under `src/mastra/tools/develop-story/`, mirroring the 7.1/7.2 core-module + thin-wrapper split:

- **`artifacts.ts`** — `verifyArtifacts({ storyDirAbs, epic, story, readDir })` asserts CR6 artifact existence (review/qa/gate/dod). `artifactRegex` builds `^story\.{epic}\.{story}\.{type}\.(\d+)\..+\.{ext}$` with `gate`→`yml` and the rest →`md`. Injectable `DirReader` (default `readdirSync`, missing dir ⇒ `[]`). Local `ArtifactToolError`. Returns `{ exists, count, latestNum, files }` per type.
- **`story-status.ts`** — `readStoryStatus({ storyFileAbs, readFile })` reads frontmatter `status:` (de-quoted), falls back to the `## Status` body section, else `{ status:null, source:'none' }`. A missing file throws `ArtifactToolError` (AC1). Injectable `FileReader`. No YAML dependency — regex parse only.
- **`artifact-verification-tool.ts`** / **`story-status-tool.ts`** — thin `createTool` wrappers wiring `repoRoot(requestContext)` + `path.join` (the single FR21 seam, never `process.cwd()`). Full zod input/output schemas. tsc-only.
- **`artifacts.spec.ts`** / **`story-status.spec.ts`** — co-located `node:test` suites using injected readers (hermetic, no temp dirs).

**Implementation decisions:** added a defensive `if (!requestContext)` guard in each wrapper `execute` to mirror the established 7.1/7.2 house style (the plan omitted it). No edit to `src/mastra/index.ts` (wiring deferred to Epic 10 — IV3 holds).

### Testing Instructions for QA

1. `npm test` → all suites green incl. the two new ones (8 new tests).
2. `./node_modules/.bin/tsc --noEmit` → exit 0 (covers the wrappers).
3. `git status src/mastra/index.ts` → no change (IV3).
4. Optional scratch-fixture run per the story's "Manual Testing Steps".

### Areas Requiring Special Attention

- **Gate extension pinning** — `.gate.{num}.x.md` must NOT match the gate type (only `.yml`). Covered by `artifactRegex: gate is pinned to .yml`.
- **Gappy `{num}`** — `latestNum` is `Math.max` of captured nums (not `count`); a `qa.2` with no `qa.1` yields `latestNum===2`, `count===1`.
- **Re-rooting** — both tools resolve only through `repoRoot(requestContext)`; no `process.cwd()` / `docs/` access.
- **Missing-dir vs missing-file asymmetry** — verification tool treats a missing dir as all-false (pre-work state); status tool throws on a missing file.

### Known Limitations

- Tools are importable-only and un-wired (no `index.ts` registration) — the skip/resume gates that consume them land in Epic 10/11. This is by design (story scope).

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing
- [x] Integration tests passing (if applicable) — N/A (pure-fs unit tests; IV1/IV2 covered by injected-reader specs)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [x] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-07
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.7.3.qa.1.status-artifact-verification-tools.md](./story.7.3.qa.1.status-artifact-verification-tools.md)
- **Gate File**: [story.7.3.gate.1.status-artifact-verification-tools.yml](./story.7.3.gate.1.status-artifact-verification-tools.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 5/5 (IV1–IV3 also verified)
- **Tests Executed**: 85 (8 new); all passing
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified at any severity. Read-only, side-effect-free tools; no new dependency; `src/mastra/index.ts` untouched (IV3). Wrappers correctly tsc-only (not a coverage gap).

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
| 2026-06-07 | 1.1     | Review passed (9.7/10) — status → Ready for Development | Review-Story |
| 2026-06-07 | 1.2     | Implemented all 6 tasks: artifacts.ts + story-status.ts cores, two createTool wrappers, two co-located node:test specs. 85/85 tests pass (8 new), tsc clean, index.ts unchanged. Status → Ready for Review | Dev Agent |
| 2026-06-07 | 1.3     | QA PASS (100/100, gate.1); DoD verified (dod.1); status → Accepted. PR #70; issue #65 closed | QA + Finalise |

## File List

**Added:**
- `src/mastra/tools/develop-story/artifacts.ts`
- `src/mastra/tools/develop-story/artifacts.spec.ts`
- `src/mastra/tools/develop-story/artifact-verification-tool.ts`
- `src/mastra/tools/develop-story/story-status.ts`
- `src/mastra/tools/develop-story/story-status.spec.ts`
- `src/mastra/tools/develop-story/story-status-tool.ts`

**Modified:** _(none — `src/mastra/index.ts` intentionally untouched, IV3)_
