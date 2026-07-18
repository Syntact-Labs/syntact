---
epic: epic.6.workspace-provisioning-multi-repo-isolation
epic_number: 6
story_number: 1
title: "Run-Input Contract + repo-URL parsing"
status: "accepted"
completed_date: 2026-06-06
pr_number: 51
priority: "High"
estimated_effort_hours: 4
created: 2026-06-06
updated: 2026-06-06
prd_source: "prd.develop-story-workflow.md (relative Story 0.1)"
story_type: "backend / framework substrate"
risk_level: "low"
dependencies: []
github_issue: 50
---

# Story 6.1: Run-Input Contract + repo-URL parsing

> **GitHub Issue:** [#50](https://github.com/Gamaroff/syntact/issues/50) · **Parent epic:** [#42](https://github.com/Gamaroff/syntact/issues/42)

## Status

Accepted ✅

**Review**: ✅ Critical/Important recommendations implemented 2026-06-06 — see `story.6.1.review.1.run-input-contract-repo-url-parsing.md`

## Story

**As a** framework operator,
**I want** to start a run by naming a target repo + story + credentials reference,
**so that** one Mastra service can drive any conforming GitHub/Bitbucket repo.

## Acceptance Criteria

1. **Run-Input Contract `inputSchema`.** A reusable, exported zod `inputSchema` carries the Run-Input
   Contract fields: required `repoUrl`, `storyRef`, `credentialsRef`; optional `baseBranch` (default
   `develop`), `jiraBaseUrl`, `trackerOverride` (`enum('github','jira','bitbucket')`), `approvalGates`
   (`enum('review-clarifications','qa-clarifications','pre-finalise','on-halt')[]`, default `[]`), and
   an optional `repoHost` override for enterprise/self-hosted hosts. Every field carries a
   `.describe(...)` for Studio-form / LLM legibility.
   [Source: prd.develop-story-workflow.md#run-input-contract]

2. **Deterministic repo-URL parser.** A pure, deterministic `parseRepoUrl(repoUrl, opts?)` function
   derives `repoHost` (`'github' | 'bitbucket'`), `repoOwner`, and `repoName` from `repoUrl`. It
   handles HTTPS (`https://host/owner/name(.git)`) and SSH (`git@host:owner/name(.git)`) forms for
   `github.com`, `bitbucket.org`, and an enterprise/self-hosted host (host-type inferred from the
   hostname, or taken from an explicit `repoHost` override when the hostname is ambiguous).
   [Source: prd.develop-story-workflow.md#FR0]

3. **Parsed fields written to state.** A deterministic parse step maps the parser output onto the
   workflow `stateSchema` repo fields — `repoUrl`, `repoHost`, `repoOwner`, `repoName`, `baseBranch`
   (defaulting to `develop`) — so downstream stages read them from state, not from `process.cwd()` or
   a re-parse. [Source: prd.develop-story-workflow.md#state-model]

4. **Invalid `repoUrl` HALTs cleanly.** A malformed / unparseable `repoUrl` (no host, no
   `owner/name` path, or an unknown host with no `repoHost` override) raises a typed `RepoUrlParseError`
   with a clear, secret-free message; the parse step translates it into a clean halt signal via a
   discriminated `outputSchema`:
   - **Success path:** `{ ok: true, repo: RepoInfo }` (the parsed fields)
   - **Error path:** `{ ok: false, blockingIssues: string[] }` (the structured blocking outcome)

   The step catches `RepoUrlParseError` and returns the error variant rather than rethrowing into an
   unhandled crash — **before any clone, branch, or tracker side-effect**. The final `bail()`/HALT
   wiring that consumes the blocking outcome composes with the Workflow Foundation epic (global Epic 12).
   [Source: prd.develop-story-workflow.md#FR0]

**Integration Verification:**

- **IV1:** `github.com`, `bitbucket.org`, and an enterprise-host fixture each parse to the documented
  `repoHost` / `repoOwner` / `repoName` fields.
- **IV2:** Existing workflows/registrations are unaffected — `src/mastra/index.ts` is **not** modified
  in this story; the `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor`
  composition loads and runs unchanged.
- **IV3:** `npx tsc --noEmit` is clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.6.1.plan.run-input-contract-repo-url-parsing.md](story.6.1.plan.run-input-contract-repo-url-parsing.md)

- [x] **Task 1: Scaffold the `develop-story` workflow module directory** (AC: 1, 2, 3)
  - [x] Create `src/mastra/workflows/develop-story/` (the `workflows/` root is a planned convention
        placeholder per source-tree.md — this is the first workflow module on disk)
        [Source: architecture/concepts/source-tree.md#top-level-layout]
  - [x] Do **not** touch `src/mastra/index.ts` — no workflow registration in this story (scope:
        modules only; assembly + registration is deferred to the Workflow Foundation epic)
        [Source: prd.develop-story-workflow.md#code-organization-and-standards]

- [x] **Task 2: Define the Run-Input Contract `inputSchema`** (AC: 1)
  - [x] Create `src/mastra/workflows/develop-story/input-schema.ts` exporting a named const
        `developStoryInputSchema` (zod) with every contract field, defaults, and `.describe(...)`
        [Source: prd.develop-story-workflow.md#run-input-contract]
  - [x] Mark `repoUrl` / `storyRef` / `credentialsRef` required; `baseBranch` `.default('develop')`;
        `jiraBaseUrl` / `trackerOverride` / `repoHost` optional; `approvalGates` `.default([])`
  - [x] Export an inferred TS type `DevelopStoryInput = z.infer<typeof developStoryInputSchema>`

- [x] **Task 3: Define the `stateSchema` repo fields** (AC: 3)
  - [x] Create `src/mastra/workflows/develop-story/state.ts` exporting `developStoryStateSchema` (zod)
        carrying — for this story — the repo fields `repoUrl`, `repoHost`, `repoOwner`, `repoName`,
        `baseBranch` (the full lock-file-port state model is built incrementally per epic guidance;
        only the fields 6.1 writes are introduced here)
        [Source: prd.develop-story-workflow.md#state-model]
  - [x] Add a header comment noting the schema is intentionally partial and extended by later stories

- [x] **Task 4: Implement the deterministic repo-URL parser** (AC: 2, 4)
  - [x] Create `src/mastra/workflows/develop-story/repo-url.ts` with a pure `parseRepoUrl()` (no IO,
        no `process.cwd()`), a `RepoInfo` type, and a `RepoUrlParseError extends Error`
        [Source: architecture/concepts/coding-standards.md#patterns-to-avoid]
  - [x] Support HTTPS + SSH (`git@host:owner/name.git`) forms; strip a trailing `.git`; reject empty
        owner/name
  - [x] Host-type resolution: `github.com → 'github'`, `bitbucket.org → 'bitbucket'`; else infer from
        a hostname substring (`github` / `bitbucket`); else use the explicit `repoHost` override; else
        `throw new RepoUrlParseError(...)` [Source: prd.develop-story-workflow.md#run-input-contract]
  - [x] `throw new RepoUrlParseError(...)` with a clear message on any unparseable input (AC4)

- [x] **Task 5: Implement the deterministic parse step** (AC: 3, 4)
  - [x] Create `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts` via `createStep({ id,
        description, inputSchema, outputSchema, execute })` [Source: architecture/concepts/coding-standards.md#workflows]
  - [x] Validate `inputData` presence at the top of `execute`
  - [x] Define a Zod `discriminatedUnion('ok', [...])` as the step's `outputSchema` with two members:
        `{ ok: z.literal(true), repo: repoInfoSchema }` (success) and
        `{ ok: z.literal(false), blockingIssues: z.array(z.string()) }` (AC4 blocking halt)
  - [x] On success: call `parseRepoUrl`, write `repoUrl/repoHost/repoOwner/repoName/baseBranch` to
        state via `setState`, and return `{ ok: true, repo: parsedRepoInfo }` (output)
  - [x] On `RepoUrlParseError`: catch and return `{ ok: false, blockingIssues: [error.message] }` —
        do not rethrow into an unhandled crash (AC4). The final `bail()`/HALT wiring that consumes
        this blocking outcome composes with the Workflow Foundation epic.
  - [x] The step takes no implicit `process.cwd()` and binds nothing to the host filesystem (no clone here)

- [x] **Task 6: Author parser fixtures with the Node built-in test runner + wire `npm test`** (AC: 2, 4; IV1, IV3)
  - [x] Create co-located `src/mastra/workflows/develop-story/repo-url.spec.ts` using `node:test`
        (`import { test } from 'node:test'`, `import assert from 'node:assert/strict'`)
  - [x] Fixtures: `https://github.com/org/name.git` → `{github, org, name}`;
        `https://bitbucket.org/workspace/repo.git` → `{bitbucket, workspace, repo}`;
        an enterprise host (e.g. `https://github.enterprise.acme.com/acme/widgets.git`) →
        `{github, acme, widgets}`; an SSH form; and an invalid URL → `assert.throws(RepoUrlParseError)`
  - [x] Wire `package.json` `"test": "node --experimental-strip-types --test \"src/**/*.spec.ts\""`
        (replacing the stub); spec files import the source with an explicit `.ts` extension — a
        run-by-node exception to the extensionless-import standard, scoped to spec files only
        [Source: architecture/concepts/tech-stack.md#tooling-ops]
  - [x] Confirm `npm test` passes and `npx tsc --noEmit` is clean (IV3)

## Dev Notes

### Scope decision (read first)

This story delivers **importable modules only** — it does **not** assemble or register a workflow.
The Run-Input Contract `inputSchema`, the repo fields of the `stateSchema`, the pure `parseRepoUrl`
parser, and a deterministic parse step are produced as standalone modules. The full
`createWorkflow(...).then(...).commit()` assembly and the additive registration in
`src/mastra/index.ts` belong to the **Workflow Foundation** epic (global Epic 12) and to Story 6.2
(Phase -1 provisioning), which extends the parse step with clone/sandbox logic. This keeps 6.1 aligned
with the epic guidance that "the `Workspace`, sandbox, and credential resolver are introduced only in
the story that first needs them" and satisfies IV2 ("existing registrations unaffected").
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#stories-breakdown]
[Source: prd.develop-story-workflow.md#code-organization-and-standards]

### Data Models

The Run-Input Contract (`inputSchema`) fields — verbatim from the PRD contract table:

| Field | Type | Required | Default | Purpose |
| --- | --- | --- | --- | --- |
| `repoUrl` | `string` (url) | yes | — | Canonical clone URL; source of truth for host/owner/name. |
| `storyRef` | `string` | yes | — | Story reference, interpreted **relative to the per-run clone**. |
| `credentialsRef` | `string` | yes | — | Opaque secret **reference** (never the secret itself). |
| `baseBranch` | `string` | no | `develop` | Integration branch epic branches are cut from (CR5). |
| `jiraBaseUrl` | `string` (url) | no | — | Per-run Jira base URL; its presence selects Jira as tracker. |
| `trackerOverride` | `enum('github','jira','bitbucket')` | no | — | Explicit tracker; otherwise auto-detected (FR15). |
| `repoHost` | `enum('github','bitbucket')` | no | derived | Override for enterprise/self-hosted hosts. |
| `approvalGates` | `enum('review-clarifications','qa-clarifications','pre-finalise','on-halt')[]` | no | `[]` | Opt-in supervised-execution gates (FR24); empty ⇒ fully autonomous. |

[Source: prd.develop-story-workflow.md#run-input-contract]

The `stateSchema` repo fields written by this story (a partial port of the `develop-pipeline.lock`
state model — only the fields 6.1 owns):

| State field | Type | Source |
| --- | --- | --- |
| `repoUrl` | `string` (url) | echoed from input |
| `repoHost` | `enum('github','bitbucket')` | parsed (replaces `gh repo view`) |
| `repoOwner` / `repoName` | `string` | parsed |
| `baseBranch` | `string` (default `develop`) | echoed from input |

[Source: prd.develop-story-workflow.md#state-model]

### API Specifications

No external API is called in this story. The parser is pure and deterministic — it performs **string
parsing only**, no network. `octokit` / `jira.js` / Bitbucket REST (the PRD's "new deps") are NOT
introduced here; they arrive with the tracker adapter and auth resolver in later stories (6.4 / global
Epic 8). [Source: prd.develop-story-workflow.md#technology-stack-and-integration-context]

### Component Specifications

No UI. This is a headless backend/framework module. Mastra Studio renders the `inputSchema` as a form
once the workflow is assembled (later epic) — out of scope here.

### File Locations

New files (all additive; nothing existing is modified except `package.json`'s `test` script):

```
src/mastra/workflows/develop-story/
├── input-schema.ts        # developStoryInputSchema (zod) + DevelopStoryInput type
├── state.ts               # developStoryStateSchema (zod) — repo fields (partial, extended later)
├── repo-url.ts            # parseRepoUrl(), RepoInfo, RepoUrlParseError (pure, no IO)
├── repo-url.spec.ts       # node:test fixtures (github / bitbucket / enterprise / ssh / invalid)
└── steps/
    └── parse-repo-url-step.ts   # createStep — runs parser, setState, clean-halt on invalid
```

- The `workflows/` directory is a **planned convention placeholder** in source-tree.md — this story
  creates it on disk for the first time. [Source: architecture/concepts/source-tree.md#where-things-go]
- Naming: lower-`kebab-case` files, named exports, `camelCase` symbols, `kebab-case` `id` strings.
  [Source: architecture/concepts/coding-standards.md#naming]
- The PRD's `## Code Organization` block names `workflows/develop-story/{develop-story-workflow.ts,
  state.ts,steps/*.ts}`; this story creates `state.ts` + `steps/` and adds `input-schema.ts` +
  `repo-url.ts` (the parser's home; `develop-story-workflow.ts` and `workspace/develop-story/provision.ts`
  arrive in later stories). [Source: prd.develop-story-workflow.md#code-organization-and-standards]

### Testing

- **Framework:** Node's **built-in test runner** (`node:test` + `node:assert/strict`). No new
  dependency — Node `>=22.13` (per `package.json#engines`) ships the runner and type-stripping
  (`--experimental-strip-types`). [Source: architecture/concepts/tech-stack.md#runtime]
- **Location:** co-located `*.spec.ts` next to the source (`repo-url.spec.ts` beside `repo-url.ts`).
- **Runner wiring:** `package.json` `"test": "node --experimental-strip-types --test \"src/**/*.spec.ts\""`
  (replaces the `echo "Error: no test specified" && exit 1` stub).
  [Source: architecture/concepts/tech-stack.md#tooling-ops]
- **Extensionless-import caveat:** the project standard is **no file extensions** on relative imports
  (`moduleResolution: bundler`). Node's native type-stripping requires explicit `.ts` extensions on
  relative specifiers in files it executes directly. **Resolution:** the spec file imports the source
  with an explicit `.ts` extension (`import { parseRepoUrl } from './repo-url.ts'`) — a documented,
  **spec-file-only** exception. Production modules (the parser, schemas, step) keep extensionless
  imports and remain `tsc`-clean under bundler resolution.
  [Source: architecture/concepts/coding-standards.md#modules-imports]
- **No `testing-strategy.md` exists** in `docs/architecture/` — there is no project-level coverage
  threshold to meet. The PRD scopes coverage thresholds as *target-repo policy, not framework
  constants*. For this story, verification = the parser fixtures pass + `tsc --noEmit` clean.
  [Source: prd.develop-story-workflow.md#FR6 (coverage thresholds scoped as target-repo policy)]

### Manual Testing Steps

**Prerequisites**:
- Repo cloned; `npm install` done; Node `>=22.13` active.
- No app server needed — this is a headless module verified via the test runner and the type-checker.

**Navigation Path**:
1. Terminal at repo root → run the type-check and the test suite (there is no UI/Studio surface for
   this story; the workflow is not yet assembled or registered).

**Verification Steps**:
- **AC1**: Open `src/mastra/workflows/develop-story/input-schema.ts` → confirm `developStoryInputSchema`
  declares all contract fields with the documented requireds/defaults and `.describe(...)` on each.
- **AC2 / IV1**: `npm test` → the `repo-url.spec.ts` fixtures for `github.com`, `bitbucket.org`, and the
  enterprise host each assert the expected `{repoHost, repoOwner, repoName}` and pass.
- **AC3**: In `parse-repo-url-step.ts`, confirm the `execute` writes `repoUrl/repoHost/repoOwner/
  repoName/baseBranch` to state via `setState` on the success path.
- **AC4**: The invalid-URL fixture asserts a `RepoUrlParseError` is thrown; confirm the step's catch
  returns a `{ ok: false, blockingIssues }` outcome (inspect via a quick `node --experimental-strip-types`
  REPL/script invoking the step's `execute` with a bad `repoUrl`) rather than crashing.
- **IV2**: `git status` shows `src/mastra/index.ts` unchanged; `npm run dev` still boots the existing
  composition (optional spot-check).
- **IV3**: `npx tsc --noEmit` → exits 0 with no errors.

**Edge Cases / Key Risks**:
- SSH URL form `git@github.com:org/name.git` parses identically to its HTTPS twin.
- Trailing `.git` is stripped; a URL **without** `.git` still parses.
- Enterprise host with an ambiguous name (no `github`/`bitbucket` substring) and **no** `repoHost`
  override → must throw `RepoUrlParseError` (do not silently guess a host).
- A `repoUrl` with a deep path (e.g. Bitbucket Server `/scm/PROJ/repo.git`) is a known non-MVP shape —
  document the limitation rather than mis-parsing it.

### Rollback Plan

- **What to revert**: The five new files under `src/mastra/workflows/develop-story/` and the one-line
  `package.json` `test`-script change.
- **Revert steps**: `git revert` the story PR (or delete the new files and restore the `test` stub).
- **Impact of rollback**: None on existing functionality — the modules are not imported by
  `src/mastra/index.ts` or any running workflow yet; removing them changes no runtime behaviour.
- **Rollback complexity**: **Simple** (revert PR). No database migration, no schema change, no data
  mutation. [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#risk-mitigation]

### Technical Constraints

- **Runtime / module system**: native ESM (`package.json#type: module`); `import`/`export` only, no
  CommonJS. [Source: architecture/concepts/tech-stack.md#runtime]
- **TypeScript**: `^6.0.3`, `strict: true`, `target`/`module` ES2022, `moduleResolution: bundler`,
  `noEmit: true` (the Mastra bundler emits; `tsc` is type-check only).
  [Source: architecture/concepts/tech-stack.md#languages]
- **Schemas**: `zod ^4.4.3` for every step/contract schema; `.describe(...)` on Studio-/LLM-visible
  fields. [Source: architecture/concepts/coding-standards.md#schemas-zod]
- **Imports**: framework pieces from their subpath — `createStep` from `@mastra/core/workflows`.
  [Source: architecture/concepts/coding-standards.md#modules-imports]
- **Security / secrets**: `credentialsRef` is an **opaque reference**, never a secret; the parser and
  schemas must never log or echo a resolved secret (there are none in this story, but the contract
  field names a reference by design — NFR8). No hard-coded secrets.
  [Source: prd.develop-story-workflow.md#run-input-contract]
- **Error handling**: throw `Error` (here, the `RepoUrlParseError` subclass) with a clear, secret-free
  message on unrecoverable conditions; keep the message free of the raw `credentialsRef`.
  [Source: architecture/concepts/coding-standards.md#tools]
- **API grounding**: verify `createStep` / `setState` shapes against the installed `@mastra/core`
  (`1.38.0`) and the `mastra` skill docs — do not rely on memory of the API shape.
  [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation]

### Git History Insights

- Recent commits are **all documentation/PRD** work (`docs(prd): … Epics 6–13`); the last code change
  was `4c74b02 feat(task.1): wire answer-relevancy prebuilt eval scorer onto the weather agent`. There
  is **no prior workflow or step code** to extend — this story breaks ground on
  `src/mastra/workflows/`. [Source: `git log --oneline -15`]
- The established code exemplars to mirror are `src/mastra/agents/weather-agent.ts`,
  `src/mastra/tools/weather-tool.ts`, and `src/mastra/scorers/*.ts`: named-const exports, thin
  `execute`, IO/helpers factored below the export, `zod` schemas with `.describe(...)`.
  [Source: architecture/concepts/coding-standards.md#tools]
- The composition root pattern (`src/mastra/index.ts`) is **additive-only** — this story deliberately
  does not touch it (scope decision above), consistent with the convention that registrations are
  never mutated. [Source: architecture/concepts/source-tree.md#registration]

### Flow

```yaml
---
title: Story 6.1 — Run-Input parse + clean-halt decision
type: Decision flow (flowchart)
assumptions: >
  The parse step runs deterministically (no agent, no IO). On a parseable repoUrl it
  writes repo fields to state and proceeds; on an unparseable one it returns a clean
  blocking outcome before any clone/branch/tracker side-effect. The terminal bail()/HALT
  wiring is supplied by the Workflow Foundation epic that assembles the workflow.
---
```

```mermaid
flowchart TD
    A["run input (inputSchema)"] --> B["parse-repo-url-step.execute"]
    B --> C["parseRepoUrl(repoUrl, { repoHost? })"]
    C --> D{"parseable?"}
    D -->|"github.com / bitbucket.org<br/>/ enterprise host"| E["setState: repoUrl, repoHost,<br/>repoOwner, repoName, baseBranch"]
    E --> F["return RepoInfo → proceed (6.2 clone)"]
    D -->|"no host / no owner-name<br/>/ unknown host, no override"| G["throw RepoUrlParseError"]
    G --> H["catch → return { ok:false, blockingIssues }"]
    H --> I["clean HALT — no clone / branch / tracker side-effect"]
```

**Architectural assumptions:** the parse step is the deterministic Phase -1 seam that Story 6.2 extends
with clone + sandbox binding; the clean-halt path returns a structured blocking outcome that the
assembled workflow (Workflow Foundation epic) converts into a `bail()`/HALT. No host-filesystem or
network side-effect occurs in this story.

## Definition of Done — PASSED ✅

**Accepted**: 2026-06-06
**DoD Summary**: [story.6.1.dod.1.run-input-contract-repo-url-parsing.md](./story.6.1.dod.1.run-input-contract-repo-url-parsing.md)
**PR**: [#51](https://github.com/Gamaroff/syntact/pull/51)

| Check | Status |
|---|---|
| All ACs met (4/4) | ✅ PASS |
| Tests pass (9/9) | ✅ PASS |
| `tsc --noEmit` clean | ✅ PASS |
| QA Gate | ⚠️ CONCERNS → Fixed by qa-fix |
| Security review | ✅ PASS |
| Compliance review | ✅ NOT_APPLICABLE |
| Docs review | ✅ PASS |

---

## Change Log

| Date | Version | Description | Author |
| --- | --- | --- | --- |
| 2026-06-06 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-06 | 1.1 | Review passed — outputSchema success discriminant tightened; status promoted to Ready for Development | Review-Story |
| 2026-06-06 | 1.2 | Implementation complete — all 6 tasks done; 9/9 tests pass; tsc clean; status → Ready for Review | Dev Agent |
| 2026-06-06 | 1.3 | QA fix: align outputSchema success variant to `{ ok: true, repo: RepoInfo }` (nested) per AC4 and Review #1; tsc + 9/9 tests still clean | Dev Agent (qa-fix) |
| 2026-06-06 | 1.4 | Finalise: DoD verification passed (AC: PASS, Security: PASS, Compliance: N/A, Docs: PASS); status → accepted | Finalise Agent |

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

None — implementation proceeded cleanly with no debug sessions required.

### Completion Notes List

- `allowImportingTsExtensions: true` added to `tsconfig.json` to allow the `.ts` extension in spec file imports (required by Node native test runner; safe with `noEmit: true` already set).
- `execute` context uses `state` (not `getState()`) and `await setState(...)` per actual `@mastra/core@1.38.0` API — plan snippet corrected during implementation.
- Host inference order: exact match → substring → explicit override → throw. Enterprise hosts with `github`/`bitbucket` in the hostname resolve automatically; truly ambiguous hosts require `repoHost` override.
- 9/9 test fixtures pass; `npx tsc --noEmit` exits 0; `src/mastra/index.ts` unchanged.
- **QA fix (v1.3)**: `outputSchema` success variant aligned to `{ ok: true, repo: RepoInfo }` (nested `repo` property) per AC4 specification confirmed by Review #1. Previously the step returned and typed the fields flat (`{ ok: true, repoHost, repoOwner, repoName }`). `parseRepoUrlOutputSchema` success member and step `execute` return updated; `parse-repo-url-step.ts` only. Step-level test not added to spec (Node runner cannot resolve the step's extensionless bundler imports); type contract enforced by `tsc --noEmit`.

### File List

**Created:**
- `src/mastra/workflows/develop-story/input-schema.ts`
- `src/mastra/workflows/develop-story/state.ts`
- `src/mastra/workflows/develop-story/repo-url.ts`
- `src/mastra/workflows/develop-story/repo-url.spec.ts`
- `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts`

**Modified:**
- `package.json` — `"test"` script replaced stub with `node --experimental-strip-types --test "src/**/*.spec.ts"`
- `tsconfig.json` — added `"allowImportingTsExtensions": true`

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

**QA Status**: ⚠️ CONCERNS
**QA Engineer**: QA Agent (claude-sonnet-4-6)
**Testing Date**: 2026-06-06
**Quality Score**: 90/100
**Gate Decision**: CONCERNS

### QA Report

- **Full Report**: [story.6.1.qa.1.run-input-contract-repo-url-parsing.md](./story.6.1.qa.1.run-input-contract-repo-url-parsing.md)
- **Gate File**: [story.6.1.gate.1.run-input-contract-repo-url-parsing.yml](./story.6.1.gate.1.run-input-contract-repo-url-parsing.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/4 fully covered; 1 partial (AC4 output shape)
- **Tests Executed**: 9/9 pass (Node native test runner)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: CONCERNS

### Key Findings

**MEDIUM** — `outputSchema` success variant is flat (`{ ok: true, repoHost, repoOwner, repoName }`)
instead of `{ ok: true, repo: RepoInfo }` as specified in AC4 and confirmed by Review #1.
Fix in `steps/parse-repo-url-step.ts`: change return to `{ ok: true as const, repo: info }` and
update `parseRepoUrlOutputSchema` success member. Estimated ~30 min. No other issues found.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
