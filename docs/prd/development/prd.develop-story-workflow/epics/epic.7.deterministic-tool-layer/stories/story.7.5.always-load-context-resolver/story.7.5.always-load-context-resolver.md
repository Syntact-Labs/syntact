---
epic: epic.7.deterministic-tool-layer
epic_number: 7
story_number: 5
title: "Always-load context resolver (FR20)"
status: "accepted"
priority: "Medium"
prd_source: "prd.develop-story-workflow.md (relative Story 2.5)"
story_type: "backend / deterministic tool"
risk_level: "low"
estimated_effort_hours: 4
created: 2026-06-07
updated: 2026-06-08
completed_date: 2026-06-08
pr_number: 74
dependencies:
  - "story.6.2.phase-minus-1-provisioning"
github_issue: 67
---

# Story 7.5: Always-load context resolver (FR20)

| Field | Value |
|-------|-------|
| GitHub Issue | [#67](https://github.com/Gamaroff/syntact/issues/67) |
| Parent Epic | [#43](https://github.com/Gamaroff/syntact/issues/43) |

## Status

accepted

**Review**: ✅ Critical/Important recommendations from `story.7.5.review.1.always-load-context-resolver.md` implemented 2026-06-08
**QA**: ✅ PASS (100/100) — see `story.7.5.gate.1.always-load-context-resolver.yml` (2026-06-08)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.7.5.qa.1.always-load-context-resolver.md`
**Gate File**: `story.7.5.gate.1.always-load-context-resolver.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

- ✅ **Acceptance Criteria:** 6/6 met (IV1–IV3 satisfied)
- ✅ **Unit Tests:** 6 co-located `node:test` cases pass; `tsc --noEmit` exit 0
- ✅ **PR Review:** PR #74 → epic branch (3 commits: feat + docs review + QA artifacts)
- ✅ **Documentation:** story doc + JSDoc complete; CHANGELOG.md N/A (internal additive tool)
- ✅ **Security Review:** PASS — read-only, no secrets/network/git/mutation; rooted at `repoRoot` (FR21)
- ⚠️ **Compliance Review:** N/A — backend deterministic tool, no UI/PII/payments
- ✅ **IV3:** `src/mastra/index.ts` unchanged; no new dependency

**Story marked as ACCEPTED on:** 2026-06-08

**Detailed Verification Log:** See `story.7.5.dod.1.always-load-context-resolver.md` for full evidence.

## Story

**As a** workflow author,
**I want** a deterministic tool that resolves the always-load context files from the target repo,
**so that** the develop agent is primed with the repo's standing conventions on its first iteration.

## Acceptance Criteria

1. **Given** the per-run clone (`state.workingDir`) containing a `skills-config.yaml` with a
   `devLoadAlwaysFiles:` block sequence, **when** the context resolver runs, **then** it reads that
   list from the **clone's** `skills-config.yaml`, resolves each listed path relative to the clone
   root, returns `{ source: 'config', configFile, files: [{ path, contents }], skipped }` for the
   files that exist, and exposes the full contents for prepending to the develop agent (FR20).
2. **Given** a clone where `skills-config.yaml` is **absent**, or is present but has **no
   `devLoadAlwaysFiles` key** (or an empty list), **when** the resolver runs, **then** it falls back
   to the three defaults resolved **inside the clone** — `docs/architecture/concepts/coding-standards.md`,
   `docs/architecture/concepts/tech-stack.md`, `docs/architecture/concepts/source-tree.md` — and returns
   `source: 'defaults'` with the existing defaults' contents (FR20).
3. **Given** a resolved list (from config or defaults) where one or more listed files **do not exist**
   in the clone, **when** the resolver runs, **then** each missing file is added to the returned
   `skipped` array and **logged as a warning**, and the stage is **not** aborted — a missing always-load
   file is non-blocking (FR20). Only files that exist contribute to `files`.
4. **Given** a `skills-config.yaml` whose `devLoadAlwaysFiles:` is a **block sequence** (`key:` on its
   own line followed by `  - <path>` items), **when** the list is parsed, **then** parsing is done by a
   small line-based extractor (no YAML dependency — same constraint as Stories 7.3/7.4, precedent the
   7.3 line-based frontmatter parse): it locates the `devLoadAlwaysFiles:` key, collects the indented
   `- <item>` lines beneath it (trimming surrounding quotes and trailing `# comments`), and stops at
   the next non-indented or non-list line; an inline flow sequence (`devLoadAlwaysFiles: [a, b]`) is
   **out of scope** and treated as "no usable list" → defaults (AC2), with the limitation documented.
5. **Given** the resolver returns its result, **when** consumed by the develop stage, **then** the tool
   performs the resolution **deterministically with no agent involvement** (FR20: "the resolution
   itself MUST be a deterministic tool, not agent-mediated") and is **read-only** — pure filesystem
   reads, no git, no network, no mutation, **no new dependency**.
6. **Given** any path resolution, **when** a file or the config is read, **then** every read is rooted
   at the per-run clone via `repoRoot(requestContext)` (FR21) — anchored at the clone, **never** the
   framework `process.cwd()` / `docs/`; the core logic is relative-import-free with an **injectable**
   `FileReader` so the co-located spec runs under `--experimental-strip-types`.

**Integration Verification:**

- **IV1 (configured-list fixture):** A clone fixture whose `skills-config.yaml` lists
  `devLoadAlwaysFiles` with two existing files and one missing file resolves
  `source === 'config'`, `files` containing the two present files' contents (in list order), and
  `skipped` containing the one missing path — **without throwing**.
- **IV2 (missing-file / no-config fixture):** A clone fixture with **no** `skills-config.yaml`
  resolves `source === 'defaults'`, returns the contents of whichever of the three
  `docs/architecture/concepts/*` defaults exist, and lists any absent default in `skipped` — again
  **without throwing**. A defaults run where **all three** are missing returns `files: []`,
  `skipped` length 3, and still does not throw.
- **IV3:** `tsc --noEmit` is clean; existing workflows / `weatherAgent` composition are unaffected
  (additive — no edit to `src/mastra/index.ts`; wiring deferred to global Epic 10).

**Rollback:** the tool is importable-only, read-only, and side-effect-free; undo is deleting its
files. No state, migration, or `index.ts` change to reverse (see Rollback Plan).

## Tasks / Subtasks

> Detailed implementation guide: [story.7.5.plan.always-load-context-resolver.md](story.7.5.plan.always-load-context-resolver.md)

- [x] **Task 1: Core resolver module — relative-import-free, injectable FileReader** (AC: 1, 2, 3, 5, 6)
  - [x] Create `src/mastra/tools/develop-story/always-load-context.ts` exporting an injectable
    `FileReader = (file: string) => string` type defaulting to a `node:fs` `readFileSync('utf8')`
    reader, plus a local `DEFAULT_ALWAYS_LOAD` constant holding the three
    `docs/architecture/concepts/{coding-standards,tech-stack,source-tree}.md` clone-relative defaults
    [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7 (local-symbol, relative-import-free convention); story.7.3.status-artifact-verification-tools.md#testing-requirements (injectable FileReader)]
  - [x] Implement `resolveAlwaysLoad({ cloneRoot, configFile, readFile })` → try to read
    `<cloneRoot>/<configFile>` (default `skills-config.yaml`); on any read throw (absent/unreadable),
    take the defaults path; otherwise parse the `devLoadAlwaysFiles` list [Source: docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR20]
  - [x] Implement `parseDevLoadAlwaysFiles(yamlText)` — a small line-based extractor (NO YAML
    dependency): find the line whose trimmed form starts `devLoadAlwaysFiles:`, then collect
    subsequent lines that (after indentation) begin with `- `, strip the `- ` marker, strip surrounding
    `'`/`"` quotes and any trailing ` #...` comment, and stop at the first line that is non-indented or
    not a `- ` item; return the collected paths (empty array when the key is absent or the list is
    empty) [Source: story.7.3.status-artifact-verification-tools.md (line-based YAML frontmatter parse precedent); skills-config.yaml:15-16 (block-sequence shape)]
  - [x] Choose the list: if the parsed list is non-empty use it (`source: 'config'`); otherwise (no
    config, no key, or empty list) use `DEFAULT_ALWAYS_LOAD` (`source: 'defaults'`) [Source: docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR20 ("when present, otherwise defaulting to …")]
  - [x] For each chosen path: `path.join(cloneRoot, p)`, try `readFile`; on success push
    `{ path: p, contents }` to `files`; on any throw push `p` to `skipped` (never throw) and let the
    caller log it; return `{ source, configFile, files, skipped }` [Source: docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR20 (missing files logged + skipped, non-blocking)]
  - [x] Keep `always-load-context.ts` relative-import-free (`node:fs` / `node:path` only; no
    cross-module relative import) so `--experimental-strip-types` holds [Source: story.7.4.qa-cycle-plan-freshness-tools.md#testing-requirements (type-stripping constraint)]
- [x] **Task 2: createTool wrapper (tsc-only, wire the real seam + logging)** (AC: 1, 2, 3, 5, 6)
  - [x] Create `src/mastra/tools/develop-story/always-load-context-tool.ts` exporting
    `alwaysLoadContextTool = createTool({ id: 'resolve-always-load-context', ... })` with a zod
    `inputSchema` (optional `configFile` defaulting to `'skills-config.yaml'`) and `outputSchema`
    (`source` enum `['config','defaults']`, `configFile`, `files` array of `{ path, contents }`,
    `skipped` string array) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]
  - [x] In `execute`, resolve the clone via `repoRoot(requestContext)`, delegate to
    `resolveAlwaysLoad` with the default reader, then emit a `logger.warn` per `skipped` entry (FR20
    "logged and skipped") — obtain the logger best-effort from the run context / `mastra.getLogger()`,
    guarding for its absence; the core stays pure (returns `skipped`), the wrapper does the logging
    [Source: src/mastra/tools/develop-story/repo-root.ts:18-28; docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR20]
  - [x] Wrapper uses **extension-less** relative imports (`./always-load-context`, `./repo-root`) per
    the `moduleResolution: bundler` rule; only spec files use `.ts` extensions [Source: docs/architecture/concepts/coding-standards.md#modules--imports]
- [x] **Task 3: Co-located unit tests (`node:test`)** (AC: 1-4; IV1, IV2)
  - [x] Create `src/mastra/tools/develop-story/always-load-context.spec.ts` — drive `resolveAlwaysLoad`
    with an injected `readFile` that returns a fixture `skills-config.yaml` text for the config path,
    file contents for two listed files, and **throws** (ENOENT) for a third listed file and for the
    config path in the no-config case [Source: src/mastra/tools/develop-story/repo-root.spec.ts:1-3,15-23 (node:test + `.ts` import + throws assertion)]
  - [x] **AC1/IV1:** config text lists three files (two readable, one throwing) → `source==='config'`,
    `files` length 2 (in list order), `skipped` `['<missing>']`, no throw
  - [x] **AC2/IV2:** `readFile` throws on the config path → `source==='defaults'`, the chosen paths are
    the three `docs/architecture/concepts/*` defaults; with all three throwing → `files: []`,
    `skipped` length 3, no throw
  - [x] **AC4:** unit-test `parseDevLoadAlwaysFiles` directly: a block sequence with quotes + a trailing
    comment → trimmed paths; a text with no `devLoadAlwaysFiles:` key → `[]`; an inline flow sequence
    (`devLoadAlwaysFiles: [a, b]`) → `[]` (documented out-of-scope) so the caller falls back to defaults
  - [x] Import the SUT with the `.ts` extension (`from './always-load-context.ts'`) per the
    type-stripping spec convention [Source: src/mastra/tools/develop-story/repo-root.spec.ts:3]
- [x] **Task 4: Verification** (AC: 1-6; IV3)
  - [x] Run `npm test` (all specs green, including the new suite) and `./node_modules/.bin/tsc --noEmit`
    (exit 0); confirm `git status src/mastra/index.ts` shows no change

## Dev Notes

### Previous Story Insights

This is the **fifth (final) story of Epic 7**; Stories 7.1 (branch), 7.2 (commit & push), 7.3 (status &
artifact-verification), and 7.4 (QA-cycle counter + plan-freshness) establish the module/wrapper split
this story repeats exactly. Carry these decisions forward:

- **Module split (mirror 7.1–7.4):** logic lives in a bare-named, relative-import-free module
  (`always-load-context.ts`) with a co-located `node:test` spec; a thin `createTool` wrapper
  (`always-load-context-tool.ts`, tsc-only) wires `repoRoot` + the default reader. The wrapper is
  **not** unit-tested under `node:test` (it imports `@mastra/core` + relative `repo-root`); it is
  covered by `tsc --noEmit` only [Source: story.7.4.qa-cycle-plan-freshness-tools.md#previous-story-insights].
- **Re-rooting seam (reuse, do not re-implement):** `repoRoot(requestContext)` is the single FR21 seam.
  Resolve `cloneRoot` through it; never read `requestContext.get('workingDir')` independently or touch
  `process.cwd()` [Source: src/mastra/tools/develop-story/repo-root.ts:18-28].
- **Injectable reader for testability:** 7.1/7.2 inject the git runner; 7.3 injects a filesystem
  `DirReader`/`FileReader`; 7.4 injects `DirReader` + `StatReader`; this story injects a single
  `FileReader` (for `readFileSync`) — the same pattern (default impl over `node:` builtins, overridable
  in the spec) keeps the core pure and the spec hermetic (no temp dirs) [Source: story.7.3.status-artifact-verification-tools.md#previous-story-insights; src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18].
- **Line-based YAML parsing precedent (no YAML dep):** 7.3's `story-status.ts` already parses the
  story's YAML frontmatter line-by-line (find `status:`, strip quotes) rather than adding a YAML
  library. This story applies the same technique to the `devLoadAlwaysFiles:` **block sequence** —
  there is **no YAML parser** in the dependency set and Epic 7 mandates "no new dependency"
  [Source: story.7.3.status-artifact-verification-tools.md:65-67 (frontmatter line-parse); package.json#dependencies; epic.7.deterministic-tool-layer.md#enhancement-details].
- **`@mastra/core@1.38.0` signature:** `execute` receives validated input as the first arg; the request
  context is on the second arg. Coding-standards already pins this version (`1.38.0`) — **verify the API
  shape against the lockfile, not memory** [Source: src/mastra/tools/weather-tool.ts:15-18; docs/architecture/concepts/coding-standards.md#patterns-to-avoid (line 86: "verify against the pinned `1.38.0`")].

### Data Models / State

- This story ships an **importable read-only tool only** and does **not** edit `state.ts`. The
  develop-story `state.ts` is a documented **partial port** ("Later stories extend this schema
  additively"); it carries `workingDir` (the re-rooting anchor) but no always-load-context result
  field yet. The consuming control-flow epic (global **Epic 10**) prepends this tool's `files`
  contents to the develop agent on the **first** develop iteration (FR6) [Source: src/mastra/workflows/develop-story/state.ts:3-5,18; docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR6].
- **`devLoadAlwaysFiles` shape** — a YAML block sequence under the top-level key, paths relative to the
  repo root [Source: skills-config.yaml:15-16; docs/architecture/concepts/coding-standards.md (config schema)]:

  ```yaml
  devLoadAlwaysFiles:
    - docs/architecture/concepts/coding-standards.md
    - docs/architecture/concepts/tech-stack.md
    - docs/architecture/concepts/source-tree.md
  ```

  > **Note on this repo's own config:** `syntact`'s `skills-config.yaml` currently lists **only**
  > `coding-standards.md` under `devLoadAlwaysFiles`. The tool returns whatever the clone's list
  > contains — it does **not** "top up" a present-but-short list to the three defaults. Defaults apply
  > **only** when no usable list is found (config absent, key absent, or empty list). This matches FR20:
  > "from the cloned target repo's `skills-config.yaml` **when present**, **otherwise** defaulting to …"
  > [Source: skills-config.yaml:15-16; docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR20].

- **Defaults** — resolved **inside the clone**, not the framework tree [Source: docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR20; docs/architecture/concepts/ (all three present in this repo)]:

  ```
  docs/architecture/concepts/coding-standards.md
  docs/architecture/concepts/tech-stack.md
  docs/architecture/concepts/source-tree.md
  ```

### API / Tool Specification

`createTool` shape (canonical minimal form is `weather-tool.ts`) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]:

```ts
export const alwaysLoadContextTool = createTool({
  id: 'resolve-always-load-context',
  description:
    "Resolve the develop agent's always-load context (FR20): read devLoadAlwaysFiles from the per-run clone's skills-config.yaml (or the three docs/architecture/concepts defaults), return the existing files' contents for prepending, and skip+log any missing file. Deterministic, read-only.",
  inputSchema: z.object({
    configFile: z
      .string()
      .default('skills-config.yaml')
      .describe('Config filename RELATIVE to the clone root that carries devLoadAlwaysFiles'),
  }),
  outputSchema: z.object({
    source: z.enum(['config', 'defaults']).describe('Where the file list came from'),
    configFile: z.string().describe('The config path consulted (clone-relative)'),
    files: z
      .array(z.object({ path: z.string(), contents: z.string() }))
      .describe('Existing always-load files, in list order, for prepending to the develop agent'),
    skipped: z.array(z.string()).describe('Listed paths that did not exist in the clone (logged, non-blocking)'),
  }),
  execute: async ({ configFile }, { requestContext }) => { /* repoRoot, resolveAlwaysLoad, logger.warn per skipped */ },
});
```

- **No throw on a missing always-load file or a missing config** — a missing config drives the
  defaults path; a missing listed file is added to `skipped` and logged. The tool never aborts the
  stage (FR20 non-blocking) [Source: docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md#FR20; docs/architecture/concepts/coding-standards.md#tools].

### Flow

```yaml
title: Story 7.5 — Always-load context resolver (FR20)
type: flowchart
assumptions: >
  workingDir is a present clone (Epic 6 Phase -1 ran). The tool is a pure read-only
  filesystem operation — no git, no network, no credential, no mutation, no new
  dependency. devLoadAlwaysFiles is parsed by a small line-based extractor (block
  sequence only; inline flow sequence is out of scope → defaults). A missing config
  yields the three concepts defaults; a missing listed file is skipped + logged, never
  thrown. The develop agent never participates — resolution is fully deterministic (FR20).
```

```mermaid
flowchart TD
    A["tool.execute({ configFile })"] --> B["repoRoot(requestContext) → cloneRoot"]
    B --> C["try readFile(join(cloneRoot, configFile))"]
    C -- "throws (absent/unreadable)" --> D["list = DEFAULT_ALWAYS_LOAD<br/>source = 'defaults'"]
    C -- "ok" --> E["parseDevLoadAlwaysFiles(text)"]
    E --> F{"parsed list non-empty?"}
    F -- no --> D
    F -- yes --> G["list = parsed<br/>source = 'config'"]
    D --> H["for each path in list"]
    G --> H
    H --> I["try readFile(join(cloneRoot, path))"]
    I -- ok --> J["files.push({ path, contents })"]
    I -- throws --> K["skipped.push(path)"]
    J --> L["return { source, configFile, files, skipped }"]
    K --> L
    L --> M["wrapper: logger.warn per skipped (FR20)"]
```

**Architectural assumptions:** The tool is read-only and side-effect-free, so it is safe to call once
before the first develop iteration and idempotent on re-run. It deliberately treats a missing config
and a missing listed file as **non-errors** — defaults cover the former and a logged skip covers the
latter (FR20 non-blocking) — and performs **zero agent reasoning**: the FR20 contract requires the
resolution itself to be a deterministic tool, so all branching here is mechanical.

### File Locations

[Source: docs/architecture/concepts/source-tree.md#where-things-go (line 46: "A tool → `src/mastra/tools/<name>-tool.ts`"); existing `src/mastra/tools/develop-story/` layout; story.7.4.qa-cycle-plan-freshness-tools.md#file-locations]

- `src/mastra/tools/develop-story/always-load-context.ts` — core resolver logic (relative-import-free,
  injectable `FileReader`, `DEFAULT_ALWAYS_LOAD`, `parseDevLoadAlwaysFiles`, `resolveAlwaysLoad`)
- `src/mastra/tools/develop-story/always-load-context.spec.ts` — co-located `node:test` suite
- `src/mastra/tools/develop-story/always-load-context-tool.ts` — thin `createTool` wrapper (tsc-only;
  wires `repoRoot` + default reader; logs `skipped`)
- **No change** to `src/mastra/index.ts` (wiring deferred to global Epic 10)

> **Naming note:** The PRD's source-tree sketch (line 576) groups this with plan-freshness/surface-map
> under a shared `context-tools.ts`. This story instead follows the **per-tool** convention used
> throughout Epic 7 (7.1–7.4) and the source-tree rule "a tool → `src/mastra/tools/<name>-tool.ts`":
> bare-named core module `always-load-context.ts` + `createTool` export in `always-load-context-tool.ts`.
> One tool, one file — consistent with the four sibling stories already drafted [Source: docs/architecture/concepts/source-tree.md:46; epic.7 sibling stories 7.1–7.4].

### Testing Requirements

[Source: package.json#scripts.test; src/mastra/tools/develop-story/repo-root.spec.ts; story.7.4.qa-cycle-plan-freshness-tools.md#testing-requirements]

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. No Jest/Vitest
  — Node's native test runner only.
- **Co-location:** `always-load-context.spec.ts` beside `always-load-context.ts`; import the SUT with
  the `.ts` extension (`from './always-load-context.ts'`).
- **Type-stripping constraint:** because the spec runs under `--experimental-strip-types`,
  `always-load-context.ts` must stay relative-import-free (inject the `FileReader`, `node:` builtins
  only). Do **not** unit-test the `*-tool.ts` wrapper under `node:test` (it imports `@mastra/core` +
  relative `repo-root`); it is covered by `tsc --noEmit` only.
- **Fixtures — prefer an injected reader (no real disk needed):** drive `resolveAlwaysLoad` with an
  injected `readFile` that returns a fixture config string + file contents and **throws** (ENOENT) for
  the missing-file and no-config cases — fully hermetic, no temp dirs. Assert: configured list with one
  missing file (IV1); defaults path when config throws, incl. all-three-missing (IV2); and
  `parseDevLoadAlwaysFiles` directly for block-sequence/quotes/comment, no-key, and inline-flow
  out-of-scope cases (AC4).

### Manual Testing Steps

This is a headless deterministic tool (no UI). "Manual" verification is a scratch-fixture run of the
core.

**Prerequisites:** Node ≥22.13, repo deps installed (`npm ci`).

**Verification Steps (scratch fixture):**
1. Create a temp clone dir with a config + two of three files:
   `d=$(mktemp -d); mkdir -p "$d/docs/architecture/concepts"; printf 'devLoadAlwaysFiles:\n  - docs/architecture/concepts/coding-standards.md\n  - docs/architecture/concepts/tech-stack.md\n' > "$d/skills-config.yaml"; echo CS > "$d/docs/architecture/concepts/coding-standards.md"  # tech-stack.md intentionally absent`
2. **AC1/AC3/IV1:** call `resolveAlwaysLoad({ cloneRoot: d })` → expect `source==='config'`,
   `files` length 1 (`coding-standards.md` with `CS`), `skipped` `['docs/architecture/concepts/tech-stack.md']`; no throw.
3. **AC2/IV2 (no config):** `rm "$d/skills-config.yaml"`, add all three concept files, call again →
   `source==='defaults'`, `files` length 3, `skipped` empty.
4. **AC2/IV2 (all defaults missing):** empty `mktemp -d` with no config and no concept files →
   `source==='defaults'`, `files: []`, `skipped` length 3; no throw.
5. **AC4 (parse):** `parseDevLoadAlwaysFiles("devLoadAlwaysFiles:\n  - \"a.md\" # x\n  - b.md\nother: 1\n")`
   → `['a.md', 'b.md']`; a text without the key → `[]`; `parseDevLoadAlwaysFiles("devLoadAlwaysFiles: [a, b]\n")` → `[]` (out-of-scope flow form).

**Edge Cases / Key Risks:**
- Running against the framework cwd / `docs/` instead of the clone (guard: only `repoRoot(requestContext)`
  + `path.join` supply the absolute base; no `process.cwd()`; `configFile` and list entries are
  clone-relative).
- A **present-but-short** `devLoadAlwaysFiles` (this repo lists only `coding-standards.md`) must be
  returned verbatim — the tool does **not** top it up to the three defaults; defaults apply only when
  the list is unusable (absent config / no key / empty).
- A missing **config** ⇒ defaults (not an error); a missing **listed file** ⇒ `skipped` + warn (not an
  error). Neither aborts the stage (FR20 non-blocking).
- Inline flow sequence (`devLoadAlwaysFiles: [a, b]`) is **not** parsed — it falls through to defaults.
  Document this so a target repo author knows to use block style.
- The tool must perform **no agent reasoning** — FR20 requires the resolver itself to be deterministic.

### Rollback Plan

- **What to revert:** the three new files (`always-load-context.ts`, `always-load-context.spec.ts`,
  `always-load-context-tool.ts`). No shared state, no migration, no `index.ts` change.
- **Revert steps:** `git revert` / delete the PR; remove the three files.
- **Impact of rollback:** the develop-story spine loses its deterministic always-load context
  resolution until re-added; the develop stage (Epic 10) cannot prepend the repo's standing conventions
  to the develop agent's first iteration. No existing feature regresses (the tool is un-wired and
  read-only).
- **Rollback complexity:** Simple — the tool is additive, read-only, and side-effect-free; there is
  nothing mutated to undo.

### Technical Constraints

[Source: docs/architecture/concepts/tech-stack.md; coding-standards.md]

- **Runtime/Lang:** Node ≥22.13, native ESM, TypeScript `strict`, ES2022, `moduleResolution: bundler` —
  relative imports **without** extensions in app code (`always-load-context-tool.ts` imports
  `./always-load-context`, `./repo-root`); spec files use the `.ts` extension.
- **Schemas:** `zod ^4` `inputSchema` + `outputSchema` on the tool, every field `.describe(...)`d.
- **Exports:** named exports only; no default exports; no CommonJS.
- **Read-only / no secrets:** this tool performs pure filesystem reads — no git, no network, no
  credential, no mutation; nothing to scrub or log.
- **No new dependency:** read the config + files with `node:fs` `readFileSync`; parse the list with a
  local line-based extractor (no YAML library) [Source: package.json#dependencies; epic.7 §Technology stack].
- **Verify API shape against the lockfile** (`@mastra/core` → `1.38.0`), not memory [Source: docs/architecture/concepts/coding-standards.md#patterns-to-avoid].

## Testing

- Co-located `always-load-context.spec.ts` using `node:test` + `node:assert/strict`, run via `npm test`.
- Injected-reader fixtures (no network, no real disk); assert configured-list resolution with a missing
  file (IV1); defaults path on missing config incl. all-three-missing (IV2); and
  `parseDevLoadAlwaysFiles` block-sequence / no-key / inline-flow behaviour (AC4).
- `./node_modules/.bin/tsc --noEmit` must exit 0 (covers the `createTool` wrapper).
- `git status src/mastra/index.ts` must show no change (IV3).

## QA Handoff

**Completed**: 2026-06-08
**Developer**: Dev Agent (develop-story pipeline, Opus 4.8)
**Branch**: feature/story.7.5.always-load-context-resolver
**PR**: [to be added at Step 4]

### Summary of Changes

Implemented the FR20 always-load context resolver as three new files under
`src/mastra/tools/develop-story/`, following the Epic 7 module/wrapper/spec split established by
stories 7.1–7.4:

- **`always-load-context.ts`** (core, relative-import-free) — exports `FileReader` (injectable,
  defaulting to `node:fs` `readFileSync('utf8')`), `DEFAULT_ALWAYS_LOAD` (the three
  `docs/architecture/concepts/*` defaults), `parseDevLoadAlwaysFiles(yamlText)` (line-based block-sequence
  extractor, **no YAML dependency**), and `resolveAlwaysLoad({ cloneRoot, configFile, readFile })`. The
  resolver tries the clone's `skills-config.yaml`; a non-empty parsed list → `source: 'config'`, otherwise
  `DEFAULT_ALWAYS_LOAD` → `source: 'defaults'`. Each listed path is read relative to `cloneRoot`; existing
  files go into `files` (in list order), missing files go into `skipped`. **Never throws** — both a missing
  config and a missing listed file are non-errors (FR20 non-blocking).
- **`always-load-context-tool.ts`** (thin `createTool` wrapper, tsc-only) — `id:
  'resolve-always-load-context'`, zod input (`configFile` default `'skills-config.yaml'`) + output
  (`source`/`configFile`/`files`/`skipped`). `execute` resolves the clone via `repoRoot(requestContext)`
  (the single FR21 seam) and emits a best-effort `logger.warn` per skipped entry via
  `mastra?.getLogger?.()`.
- **`always-load-context.spec.ts`** (co-located `node:test`) — 6 hermetic tests with an injected
  `readFile` (no real disk): IV1 (config list, one missing file skipped), IV2 (no config → defaults; all
  three defaults missing → `files: []`, `skipped.length === 3`), and three `parseDevLoadAlwaysFiles` AC4
  cases (quotes + trailing comment + dedent stop; no key → `[]`; inline-flow form → `[]`).

**Implementation decision (deviation from plan):** The plan's wrapper omitted a `requestContext` null-check;
`tsc --strict` flagged `requestContext` as `RequestContext | undefined` at the `repoRoot()` call. Added the
same explicit guard the sibling `story-status-tool.ts:22-25` uses (throws "requestContext missing … (FR21)").
No other deviations — the API shape (`{ requestContext, mastra }` second arg, `mastra?.getLogger?.()`) was
verified against `@mastra/core@1.38.0` in the lockfile (`ToolExecutionContext.mastra?: MastraUnion`;
`Mastra.getLogger()` present).

### Testing Instructions for QA

1. `npm test` — all specs pass, including the 6-test `always-load-context.spec.ts` suite (IV1, IV2, AC4).
2. `./node_modules/.bin/tsc --noEmit` — exits 0 (covers the wrapper, which is not a `node:test` target).
3. `git status src/mastra/index.ts` — shows **no change** (IV3: wiring deferred to global Epic 10).
4. Optional scratch-fixture run per the story's Manual Testing Steps (mktemp clone with a partial
   `devLoadAlwaysFiles` list) to confirm `source`/`files`/`skipped` behaviour end-to-end.

### Areas Requiring Special Attention

- **Re-rooting (AC6/FR21):** every read is rooted at `repoRoot(requestContext)` + `path.join` — no
  `process.cwd()`, no independent `requestContext.get('workingDir')`.
- **Present-but-short list (this repo's real config):** `skills-config.yaml` lists only
  `coding-standards.md`; the tool returns that single entry verbatim with `source: 'config'` and does
  **not** top up to the three defaults. Defaults apply only when no usable list exists.
- **Inline-flow out-of-scope:** `devLoadAlwaysFiles: [a, b]` parses to `[]` → defaults (documented).

### Known Limitations

- Inline flow-sequence YAML (`devLoadAlwaysFiles: [a, b]`) is intentionally not parsed (block style only).
- The tool is importable-only and un-wired; the FR6 prepend-to-develop-agent consumption and any
  `index.ts` wiring belong to global Epic 10. No `state.ts` change in this story.

### File List

**Created:**
- `src/mastra/tools/develop-story/always-load-context.ts` — core resolver (FileReader, DEFAULT_ALWAYS_LOAD, parseDevLoadAlwaysFiles, resolveAlwaysLoad)
- `src/mastra/tools/develop-story/always-load-context-tool.ts` — `createTool` wrapper (repoRoot seam + skip logging)
- `src/mastra/tools/develop-story/always-load-context.spec.ts` — co-located `node:test` suite (6 tests)

**Modified:** none (no `src/mastra/index.ts` change — IV3 holds)

**Deleted:** none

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
**QA Engineer**: QA Engineer (develop-story pipeline, lite mode)
**Testing Date**: 2026-06-08
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.7.5.qa.1.always-load-context-resolver.md](./story.7.5.qa.1.always-load-context-resolver.md)
- **Gate File**: [story.7.5.gate.1.always-load-context-resolver.yml](./story.7.5.gate.1.always-load-context-resolver.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (IV1–IV3 all satisfied)
- **Tests Executed**: 6 (all pass)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified. 6 co-located `node:test` cases pass, `tsc --noEmit` clean, `src/mastra/index.ts`
unchanged (IV3), no new dependency. Read-only, deterministic tool fully aligned with FR20.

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

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-07 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-07 | 1.1     | Synced to GitHub #67 (sub-issue of epic #43); board P2 + 4h estimate | SM Agent |
| 2026-06-08 | 1.2     | Review passed (9/10); fixed stale `@mastra/core` version meta-claim; status → Ready for Development | Review-Story |
| 2026-06-08 | 1.3     | Re-validated (review.2, GO 9/10); status → In Progress | Develop-Story |
| 2026-06-08 | 1.4     | Implemented FR20 resolver (3 new files); all Tasks 1–4 complete; npm test green, tsc --noEmit 0, index.ts unchanged; added requestContext guard per story-status-tool precedent; status → Ready for Review | Dev Agent |
