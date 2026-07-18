---
epic: epic.8.tracker-integration-adapter
epic_number: 8
story_number: 2
title: "GitHub implementation (octokit REST + GraphQL Projects)"
status: "accepted"
priority: "High"
completed_date: 2026-06-08
pr_number: 82
prd_source: "prd.develop-story-workflow.md (relative Story 3.2)"
story_type: "backend / provider implementation"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-08
updated: 2026-06-08
dependencies:
  - "story.8.1.tracker-adapter-interface (TrackerAdapter interface + TrackerAdapterFactory seam + TrackerContext)"
  - "epic.6.workspace-provisioning-multi-repo-isolation (repoOwner/repoName state)"
  - "story.6.4.credential-resolver (tracker-token via resolveTrackerToken — consumed by 8.1's resolveTracker)"
github_issue: 77
---

# Story 8.2: GitHub implementation (octokit REST + GraphQL Projects)

| Field | Value |
|-------|-------|
| GitHub Issue | [#77](https://github.com/Gamaroff/syntact/issues/77) |
| Parent Epic | [#44](https://github.com/Gamaroff/syntact/issues/44) |
| Depends on | Story 8.1 (`TrackerAdapter` interface) |

## Status

accepted

**Review**: ✅ All review recommendations from `story.8.2.review.1.github-tracker-adapter.md` implemented 2026-06-08
**Development**: ✅ All 7 tasks implemented 2026-06-08 — 140/140 tests pass, `tsc --noEmit` clean, `src/mastra/index.ts` untouched (IV4)
**QA**: ✅ PASS (100/100) 2026-06-08 — `story.8.2.gate.1.github-tracker-adapter.yml`; no blocking/medium issues
**DoD**: ✅ Accepted 2026-06-08 — `story.8.2.dod.1.github-tracker-adapter.md` (AC ✅ · Security ✅ · Compliance N/A · Docs ✅)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.8.2.qa.1.github-tracker-adapter.md`
**Gate File**: `story.8.2.gate.1.github-tracker-adapter.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 6/6 met (IV1–IV4 covered; AC6 wiring & IV4 structural are by-design 8.5/build-gate boundaries)
✅ **Unit Tests:** 22 co-located node:test specs (with-retry + github-adapter, fake `GitHubClient`); 140/140 pass; `tsc --noEmit` exit 0
✅ **PR Review:** PR #82 → epic branch; commits 61d8ff2 (feat) + b5251ea (docs) + 80a9f2d (QA)
✅ **Security Review:** ✅ PASS — token injected, never logged; no hardcoded secrets; ADR 0001 invariant 2 (no agent exposure)
✅ **Compliance:** ⚠️ N/A — backend provider library (no UI / user data / payments / PHI)
✅ **Documentation:** Dev Agent Record + Change Log complete; CHANGELOG N/A (additive, not-yet-wired)

**Detailed Verification Log:** See `story.8.2.dod.1.github-tracker-adapter.md` for complete verification evidence.

**Story marked as ACCEPTED on:** 2026-06-08

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-08
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.8.2.qa.1.github-tracker-adapter.md](./story.8.2.qa.1.github-tracker-adapter.md)
- **Gate File**: [story.8.2.gate.1.github-tracker-adapter.yml](./story.8.2.gate.1.github-tracker-adapter.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (IV1–IV4 also covered; AC6 wiring & IV4 structural are by-design 8.5/build-gate boundaries)
- **Tests Executed**: 140/140 pass (22 new: with-retry + github-adapter)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Token never logged; non-blocking + bounded-retry + verify-then-retry + idempotency all verified by co-located node:test specs with an injected fake `GitHubClient`.

## Story

**As a** workflow author,
**I want** a GitHub `TrackerAdapter` implementation,
**so that** runs against GitHub repos can signal status, set priority, open PRs, comment, close issues,
and move the project board.

## Acceptance Criteria

Transcribed from epic 8 §"Story 8.2" (the epic states one compound Given/When/Then; it is split into discrete, testable criteria here without changing meaning) [Source: docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/epic.8.tracker-integration-adapter.md#story-82].

1. **Given** a resolved GitHub tracker with `repoOwner` / `repoName` from state, **when** its adapter methods run, **then** `signalStart` / `transitionStatus` / `setPriority` / `openPR` / `postPRComment` / `postIssueComment` / `closeIssue` / `moveBoard` are implemented against GitHub using `repoOwner` / `repoName` from state and the **project board number supplied via `TrackerContext.projectBoardNumber`** — resolved from the clone's `project.yml` (`github.project_board_number`) by the 8.5 wiring and passed into the context; the adapter defaults to the issue's first board (`nodes[0]`) when it is absent (8.2 stays filesystem-free). REST via `octokit.rest.*`, Projects v2 board operations via `octokit.graphql(...)` [Source: epic.8 §"Story 8.2"; src/mastra/workflows/develop-story/state.ts:6-17 (repoOwner/repoName); project.yml (project_board_number: 2); story.8.2.plan §Task 6 (8.5 owns the project.yml read)].
2. An **absent or failed board move** emits an operator-facing PR / issue **warning comment** — not a silent skip — and the target column / "Done" option is matched **case-insensitively** (R3-7) [Source: epic.8 §"Story 8.2" + §Risk Mitigation (R3-7)].
3. **Consequential transitions** (the board Status move on `transitionStatus` / `moveBoard` / `closeIssue`) are **post-condition-verified** by reading the board field back, and **retried once** before emitting a non-blocking warning (R3-4) — the **adapter owns** this verify-then-retry loop; callers invoke each method exactly once (ADR 0001) [Source: epic.8 §"Story 8.2" + §Enhancement Details (R3-4); docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision invariant 4].
4. Every mutating method is **idempotent on re-entry** (ADR 0001):
   - `postPRComment` / `postIssueComment` carry a per-purpose **HTML-comment marker** and **edit-in-place** (`updateComment`) an existing marked comment rather than appending a duplicate (`createComment` only when no marked comment exists);
   - `transitionStatus` is a **no-op when the issue already holds the target Status** (read-before-write on the board field);
   - `moveBoard` sets the board option **only when it differs** from the current value;
   - `closeIssue` is a **no-op when the issue is already closed**;
   - the operator-facing warning on an absent/failed move is itself **marker-keyed** so a resume does not stack warnings.
   [Source: epic.8 §"Story 8.2"; adr.0001 invariant 4.]
5. Every call is wrapped in **`withRetry`** (bounded retry — NFR2) and is **non-blocking** (FR16): a forced failure **logs and returns** without throwing, so a tracker failure never halts the pipeline [Source: epic.8 §"Story 8.2" + §Enhancement Details (bounded `withRetry`); §Risk Mitigation (FR16 / NFR2)].
6. The adapter is exposed to `resolveTracker()` (Story 8.1) as a **`TrackerAdapterFactory`** keyed `'github'`, constructing its GitHub client from the resolved tracker token in `TrackerContext`; the adapter is **never** given to an agent as agent-callable (ADR 0001 invariant 2 — tracker side-effects run only in deterministic step code) [Source: story.8.1 §API/Interface Specification (TrackerAdapterFactory seam); adr.0001 invariant 2].

**Integration Verification:**

- **IV1:** A forced failure (inject a client whose method rejects) **logs and returns without throwing** for every adapter method (FR16 / NFR2).
- **IV2:** A **no-board fixture** (issue not on any Projects v2 board, or the target Status option absent) **posts the marker-keyed warning comment** rather than silently skipping (R3-7).
- **IV3:** A **re-run against an already-commented / already-transitioned / already-moved / already-closed fixture** edits-or-no-ops rather than duplicating (ADR 0001): the second `postPRComment` calls `updateComment` (not a second `createComment`); the second `transitionStatus` / `moveBoard` / `closeIssue` performs no GitHub write.
- **IV4:** `./node_modules/.bin/tsc --noEmit` is clean; existing workflows / the `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** purely additive — the GitHub provider files plus the `octokit` dependency. Nothing imports them until 8.5 wiring; `resolveTracker()` still defaults to the no-tracker / log-only adapter when the `github` factory is not registered (Story 8.1 contract) [Source: epic.8 §"Rollback Plan"; story.8.1 AC7].

## Tasks / Subtasks

> Detailed implementation guide: [story.8.2.plan.github-tracker-adapter.md](story.8.2.plan.github-tracker-adapter.md)

- [x] **Task 1: Add the `octokit` dependency + a bounded-retry / non-blocking guard** (AC: 5)
  - [x] Add `octokit` (latest, caret range) to `package.json#dependencies` and `npm install` (commit the lockfile). The unified `octokit` SDK exposes **both** `octokit.rest.*` (REST) and `octokit.graphql(...)` (GraphQL Projects v2) from one `new Octokit({ auth })` client — no separate `@octokit/rest` / `@octokit/graphql` deps [Source: epic.8 §Existing System Context ("GitHub via `octokit` (REST + GraphQL Projects)"); octokit.js README — `octokit.rest.*` + `octokit.graphql()`]
  - [x] Create `src/mastra/tools/develop-story/tracker/with-retry.ts` exporting `withRetry<T>(fn, opts?)` (bounded attempts, default 2; small backoff; never throws past the final attempt — resolves to a sentinel/`undefined` and lets the caller log) and a `nonBlocking(fn, onError)` guard that catches, logs via the injected logger, and returns a fallback — the single place "log-and-continue" (FR16) lives. `withRetry` does **not** exist in the codebase today; it is introduced here for the provider stories [Source: epic.8 §Enhancement Details ("bounded `withRetry`"); grep confirms no `withRetry` symbol exists today]
  - [x] Keep this module **relative-import-free** (logger injected) so it and its co-located spec run under `node --experimental-strip-types --test` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7; src/mastra/tools/develop-story/branch.ts:5-7]
- [x] **Task 2: Define the injectable GitHub client seam (`GitHubClient`)** (AC: 1, 6; IV4)
  - [x] In `src/mastra/tools/develop-story/tracker/github-adapter.ts`, declare a **minimal structural `GitHubClient` interface** covering only the surface the adapter uses: `rest.issues.{createComment,updateComment,listComments,update,get}` (`get` is required by `closeIssue`'s read-before-write no-op — AC4; the adapter never *creates* an issue, so no `issues.create`), `rest.pulls.{create,list}`, and `graphql<T>(query, vars)`. The adapter depends on this interface (injected), **not** on the concrete `Octokit` type — so the spec injects a fake and `github-adapter.ts` imports `octokit` **only as a type** (or not at all), keeping the spec IO-free and type-strippable [Source: src/mastra/tools/develop-story/branch.ts:18-24 (injected `GitRunner` seam); src/mastra/tools/develop-story/tracker/creds.ts:4-9 (inject collaborator, don't import)]
  - [x] Type the GraphQL responses 8.2 needs with local `interface`s and cast the parsed result (per coding-standards "Type external API responses with a local `interface`") [Source: docs/architecture/concepts/coding-standards.md#tools]
- [x] **Task 3: Implement the REST methods — comments, PR, close** (AC: 1, 4, 5)
  - [x] `postPRComment` / `postIssueComment`: **marker-keyed upsert** — `listComments`, find the comment whose body contains the per-purpose `<!-- tracker:{purpose} -->` marker, `updateComment` it in place if found, else `createComment`. Never append a duplicate (ADR 0001) [Source: adr.0001 invariant 4 ("marker-keyed upsert"); story.8.1 §API/Interface Specification (MarkerComment)]
  - [x] `openPR`: list open PRs for `head`→`base`; if one exists return its ref (idempotent), else `rest.pulls.create`. Return `PullRequestRef { url, number }` [Source: story.8.1 §API/Interface Specification (PullRequestRef; "idempotent on a pre-existing open PR for the branch")]
  - [x] `closeIssue`: read issue state first; `rest.issues.update({ state: 'closed' })` **only when not already closed** (no-op on re-entry) [Source: adr.0001 invariant 4 ("no-op when already in target state")]
  - [x] Wrap every method body in the Task-1 `nonBlocking` guard so a rejected REST call logs-and-returns (FR16) [Source: epic.8 §"Story 8.2" (FR16 / NFR2)]
- [x] **Task 4: Implement the Projects v2 board operations via GraphQL** (AC: 1, 2, 3, 4)
  - [x] Resolve the board: take `projectBoardNumber` from `TrackerContext` (supplied by the 8.5 wiring; default to `nodes[0]` when absent — 8.2 does **not** read `project.yml` itself); query the issue's `projectItems` → the matching `project` → its `Status` single-select field + options **and the item's current `Status` value via `fieldValueByName(name:"Status")`** (required for the AC4 no-op and AC3 verify). Reuse the **exact GraphQL shape** in `set-github-project-priority.sh` (it does this for the `Priority` field — `moveBoard`/`transitionStatus` target the `Status` field the same way), extended with the `fieldValueByName` current-value selection [Source: .agents/skills/create-story/references/set-github-project-priority.sh (projectItems → ProjectV2SingleSelectField → updateProjectV2ItemFieldValue); story.8.2.plan §Task 4 (extend readBoard with the current value)]
  - [x] `moveBoard` / `transitionStatus`: match the target column / candidate **case-insensitively** against the field's option names ("Done" match per R3-7); set via `updateProjectV2ItemFieldValue` **only when the current option differs** (set-same-option no-op — AC4) [Source: epic.8 §"Story 8.2" (case-insensitive "Done"); adr.0001 invariant 4]
  - [x] `transitionStatus` takes the ordered `candidates` list (Story 8.1 contract) and picks the first option present on the board; **no-op when already on the target Status** (read-before-write) [Source: story.8.1 §API/Interface Specification (transitionStatus candidates); adr.0001 invariant 4]
  - [x] **Post-condition verify + retry-once** (R3-4): after a consequential set, re-query the board field; if it did not land, retry the set **once**, then re-verify; on still-failure emit the warning (Task 5). The adapter owns this loop — callers invoke once (ADR 0001) [Source: epic.8 §"Story 8.2" + §Enhancement Details (R3-4); adr.0001 invariant 4]
  - [x] **No-board / absent-option path:** when the issue is on no board, or the target option is absent, or the set/verify ultimately fails → call the Task-5 warning, do **not** throw (R3-7 — warn, never silently skip) [Source: epic.8 §"Story 8.2" (R3-7)]
- [x] **Task 5: Implement `signalStart`, `setPriority`, and the marker-keyed warning** (AC: 1, 2, 4)
  - [x] `signalStart`: signal work-started by **both** moving the board Status to the in-progress column (reusing the Task-4 board move) **and** upserting a marker-keyed start comment (`<!-- tracker:work-started -->`); idempotent (re-entry converges via the set-same-option no-op + marker upsert — no duplicate signal) [Source: story.8.1 §API/Interface Specification (signalStart "re-entry converges"); adr.0001 invariant 4; review.1 Q3 decision (board move + comment)]
  - [x] `setPriority`: mirror the `priority:*` label onto the board `Priority` single-select (the GitHub side **does** set priority — unlike Jira/R3-3, which is 8.3 scope); set-same-option no-op [Source: epic.8 §"Story 8.2" (setPriority implemented for GitHub); .agents/skills/create-story/references/set-github-project-priority.sh (Priority field mutation)]
  - [x] The **operator-facing warning** (absent/failed board move — R3-7) is a `postIssueComment` / `postPRComment` upsert keyed by a dedicated marker (`<!-- tracker:board-warning -->`) so a resume **edits** the existing warning rather than stacking a new one (AC4) [Source: epic.8 §"Story 8.2" ("the operator-facing warning … is itself marker-keyed so a resume does not stack warnings"); adr.0001 invariant 4]
- [x] **Task 6: Register the `github` factory** (AC: 6)
  - [x] Export a `githubTrackerFactory: TrackerAdapterFactory` (`(ctx: TrackerContext) => TrackerAdapter`) that constructs the real `new Octokit({ auth: ctx.token })`, adapts it to `GitHubClient`, and returns `makeGithubAdapter(client, ctx)`. This thin factory is the **only** module that imports the concrete `octokit` runtime — mirroring the `*-tool.ts` wrappers that import their sibling library but are themselves not unit-tested [Source: src/mastra/tools/develop-story/branch-tool.ts (thin wrapper importing `./branch`); story.8.1 §API/Interface Specification (TrackerAdapterFactory)]
  - [x] Do **not** wire the factory into `resolveTracker()`'s default `factories` map or `src/mastra/index.ts` here — registration into the pipeline is Story 8.5 / global Epic 10. This story ships the factory as an importable value only (IV4: `src/mastra/index.ts` untouched) [Source: epic.8 §"Stories Breakdown" (8.5 wiring); story.8.1 §Data Models ("Wiring … is the consuming epic's job")]
- [x] **Task 7: Co-located unit tests (`node:test`) + verification** (AC: 1–6; IV1–IV4)
  - [x] `src/mastra/tools/develop-story/tracker/with-retry.spec.ts`: `withRetry` retries to the bound then gives up without throwing; `nonBlocking` swallows + logs (IV1) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:1-39 (spec skeleton)]
  - [x] `src/mastra/tools/develop-story/tracker/github-adapter.spec.ts` driving `makeGithubAdapter` with a **fake `GitHubClient`** (records calls; programmable return values) across: marker upsert (create-then-update on re-entry — IV3); `openPR` idempotency on a pre-existing PR; `closeIssue` no-op when already closed (IV3); board move case-insensitive match + set-same-option no-op (IV3); post-condition verify + retry-once then warning (AC3); no-board → marker-keyed warning comment (IV2); forced rejection → logs-and-returns for each method (IV1) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3-9 (inject stub pattern); src/mastra/tools/develop-story/branch.spec.ts (fake-runner assertion pattern)]
  - [x] Import units under test with the `.ts` extension (`from './github-adapter.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3]
  - [x] Run `npm test` (all specs green incl. the new GitHub + with-retry suites) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change (IV4) [Source: epic.8 §"Story 8.2" Integration Verification]

## Dev Notes

### Previous Story Insights

This story **builds directly on Story 8.1** (the interface) and the credential seam already on disk:

- **The interface is the contract — implement, don't redefine.** `makeGithubAdapter` returns a value satisfying `TrackerAdapter` (Story 8.1's `tracker-adapter.ts`): `readonly provider: 'github'` plus the eight async methods (`signalStart`, `transitionStatus`, `setPriority`, `openPR`, `postPRComment`, `postIssueComment`, `closeIssue`, `moveBoard`). The idempotency JSDoc on each interface method **is** the spec this story's IV3 verifies [Source: story.8.1.tracker-adapter-interface.md §API/Interface Specification; adr.0001 invariant 4].
- **Plug into the `TrackerAdapterFactory` seam.** Story 8.1 left `factories?: Partial<Record<'github'|'jira'|'bitbucket', TrackerAdapterFactory>>` as the single injection point and `noTrackerAdapter` as the fallback. 8.2 provides the `'github'` factory; it does **not** touch `resolve-tracker.ts` (the wiring that registers the factory is 8.5) [Source: story.8.1.plan.tracker-adapter-interface.md Task 2+4 (`resolveTracker` factories map); story.8.1 AC7].
- **Token is already resolved upstream.** `resolveTracker()` resolves the tracker token via `resolveTrackerToken` and passes it into the factory as `TrackerContext.token` (`string | null`, never thrown). The factory is only reached when the token is non-null (Story 8.1 falls back to `noTrackerAdapter` on a null token), so `githubTrackerFactory` can assume a usable token [Source: src/mastra/tools/develop-story/tracker/creds.ts:11-25; story.8.1.plan Task 2+4].
- **Injectable-collaborator + relative-import-free pattern (mirror it).** `creds.ts`, `auth/git-auth.ts`, and `branch.ts` all **inject** their collaborator (`resolveSecret` / `GitRunner`) and define error types locally, so their co-located `.spec.ts` run under Node's native type-stripping runner. Apply the same to `github-adapter.ts` — inject `GitHubClient`, do not import `octokit` runtime in the spec'd core module [Source: src/mastra/tools/develop-story/branch.ts:5-24; src/mastra/tools/develop-story/auth/git-auth.ts:4-7].
- **Blocking vs non-blocking contrast (do not copy the throwing path).** `resolveGitAuth` **throws** on a missing git token (clone/push is blocking). The tracker side is the opposite: every GitHub call is **non-blocking** (FR16) — a failure logs and returns. Route every method through the Task-1 `nonBlocking` guard; never let an octokit rejection escape [Source: src/mastra/tools/develop-story/auth/git-auth.ts:44-56 (throws) vs src/mastra/tools/develop-story/tracker/creds.ts:11-25 (returns null); epic.8 §Risk Mitigation (FR16)].

### Data Models / State & Inputs

This story **reads** existing state; it adds no schema fields:

- `repoOwner` / `repoName` are parsed onto state by Epic 6 provisioning; the GitHub adapter reads them (REST path/owner, GraphQL `repository(owner, name)`) from `TrackerContext` [Source: src/mastra/workflows/develop-story/state.ts:6-17 (repoOwner, repoName); epic.8 §"Story 8.2" ("using repoOwner / repoName from state")].
- The **project board number** is **not** in state — it is read from the cloned repo's `project.yml` (`github.project_board_number`), exactly as the existing GitHub sync skills do [Source: epic.8 §"Story 8.2" ("board number from the clone's project.yml"); project.yml (project_board_number: 2)].
- `TrackerContext` (introduced minimal in 8.1: `{ token; repoOwner?; repoName?; jiraBaseUrl?; logger? }`) is **widened additively** by this story only if needed (e.g. a `projectBoardNumber?` field, or the adapter reads `project.yml` itself). Keep widening additive — never break 8.1's shape [Source: story.8.1.plan Task 1 ("8.2–8.4 widen it additively if needed")].

### API / Interface Specification

**Unified `octokit` client (one constructor, both transports):**

```ts
import { Octokit } from 'octokit';                 // runtime import — ONLY in github-factory
const octokit = new Octokit({ auth: ctx.token });  // ctx.token is non-null here (8.1 guards null)
// REST:
await octokit.rest.issues.createComment({ owner, repo, issue_number, body });
await octokit.rest.issues.updateComment({ owner, repo, comment_id, body });
await octokit.rest.issues.listComments({ owner, repo, issue_number });
await octokit.rest.issues.update({ owner, repo, issue_number, state: 'closed' });
await octokit.rest.pulls.create({ owner, repo, head, base, title, body });
await octokit.rest.pulls.list({ owner, repo, head, base, state: 'open' });
// GraphQL (Projects v2):
const data = await octokit.graphql<ProjectItemsQuery>(query, { owner, repo, issueNumber });
```

[Source: octokit.js README — `new Octokit({ auth })`, `octokit.rest.*`, `octokit.graphql<T>(query, vars)`.]

**Projects v2 board move (GraphQL shape — port from `set-github-project-priority.sh`):**

1. Query `repository(owner,name).issue(number).projectItems(first:10).nodes { id, fieldValueByName(name:"Status"){ ... on ProjectV2ItemFieldSingleSelectValue { name optionId } }, project { id, number, title, fields(first:50){ nodes{ ... on ProjectV2SingleSelectField { id name options{ id name } } } } } }`. **The `fieldValueByName(name:"Status")` selection is required** — it yields the item's **current** option name, without which AC4's set-same-option no-op and AC3's post-condition verify cannot be evaluated. (For `setPriority`, run the same projection against `name:"Priority"`.)
2. Find the project matching `projectBoardNumber` (else `nodes[0]`); find its `Status` single-select field; match the target column **case-insensitively** against `options[].name`; read the current option from the `fieldValueByName` result.
3. Mutate `updateProjectV2ItemFieldValue(input:{ projectId, itemId, fieldId, value:{ singleSelectOptionId } })` — **only when the current option differs** (read-before-write no-op).
4. **Verify (AC3):** re-run the step-1 projection and compare `fieldValueByName.name` (case-insensitively) to the target; on mismatch, retry the mutation once, re-verify, then warn.

[Source: .agents/skills/create-story/references/set-github-project-priority.sh (lines: `projectItems` query → `ProjectV2SingleSelectField` → `updateProjectV2ItemFieldValue` mutation). The helper does this for `Priority`; `moveBoard`/`transitionStatus` use the **same shape** on the `Status` field, and `setPriority` reuses it on the `Priority` field.]

**Marker-keyed comment upsert (ADR 0001 invariant 4):**

- Each purpose has a stable HTML-comment marker, e.g. `<!-- tracker:pr-opened -->`, `<!-- tracker:work-started -->`, `<!-- tracker:board-warning -->`.
- `listComments` → find the first comment whose `body` includes the marker → `updateComment` it (edit-in-place) → else `createComment`. This makes a resumed run **converge** (edit) rather than **duplicate** (append) [Source: adr.0001 invariant 4 ("marker-keyed upsert (edit-in-place, never duplicate)")].

**Non-blocking + bounded retry (FR16 / NFR2):**

- `withRetry(fn, { attempts: 2 })` — retry transient failures up to the bound; on exhaustion do **not** throw.
- `nonBlocking(fn, onError)` — the outer guard every adapter method passes through: `try { return await fn() } catch (e) { onError(e); return fallback }`. The logger is injected (`ctx.logger`); **never log the token**. `withRetry` and the poller-style verify are **not** in the codebase today — they are introduced here [Source: epic.8 §Enhancement Details ("bounded `withRetry`"); grep confirms no `withRetry` / poller symbol exists].

### File Locations

New files (co-located in the existing `tracker/` dir next to `creds.ts` + 8.1's `tracker-adapter.ts` / `resolve-tracker.ts`) [Source: src/mastra/tools/develop-story/tracker/ listing; docs/architecture/concepts/source-tree.md]:

| File | Purpose |
| --- | --- |
| `src/mastra/tools/develop-story/tracker/github-adapter.ts` | `makeGithubAdapter(client, ctx)` + `GitHubClient` structural seam + marker-upsert + board-move + verify-retry (core, spec'd, octokit-runtime-free) |
| `src/mastra/tools/develop-story/tracker/github-factory.ts` | `githubTrackerFactory: TrackerAdapterFactory` — constructs real `new Octokit(...)`, adapts to `GitHubClient` (the only octokit-runtime importer; not unit-tested) |
| `src/mastra/tools/develop-story/tracker/with-retry.ts` | `withRetry` + `nonBlocking` bounded-retry / log-and-continue guards (NFR2 / FR16) |
| `src/mastra/tools/develop-story/tracker/github-adapter.spec.ts` | co-located `node:test` — fake `GitHubClient` |
| `src/mastra/tools/develop-story/tracker/with-retry.spec.ts` | co-located `node:test` |
| `package.json` / `package-lock.json` | add `octokit` dependency (the only edit outside `tracker/`) |

Naming: lower-`kebab-case` files; exported symbols `camelCase`; types/interfaces `PascalCase` [Source: docs/architecture/concepts/coding-standards.md#naming].

### Testing

- **Framework:** Node's native `node:test` + `node:assert/strict` — **not** Jest/Vitest. Co-located `*.spec.ts`; run via `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) [Source: package.json test script; src/mastra/tools/develop-story/tracker/creds.spec.ts:1-3].
- **No external IO in this story's tests.** The adapter takes an **injected `GitHubClient`**; the spec passes a hand-written fake that records calls and returns programmed fixtures (REST comment lists, GraphQL board nodes). No network, no real `octokit`, no GitHub token. `github-adapter.ts` must therefore **not** import the `octokit` runtime — only the thin `github-factory.ts` does (and it is not spec'd), mirroring how `branch-tool.ts` imports `./branch` but `branch.spec.ts` exercises `branch.ts` against a fake `GitRunner` [Source: src/mastra/tools/develop-story/branch.spec.ts; src/mastra/tools/develop-story/tracker/creds.spec.ts:3-9].
- **Coverage targets (one per IV):** forced-rejection → log-and-return per method (IV1); no-board → marker-keyed warning comment (IV2); re-entry edits-or-no-ops — comment update-not-create, transition/move/close no-op (IV3); plus AC3 verify-then-retry-once and AC4 set-same-option no-op. The Jira/Bitbucket providers (8.3 / 8.4) and the end-to-end "credentials absent completes" (8.5) are out of scope here.

### Manual Testing Steps

This story ships **library code only** — no running-app surface, no UI, no workflow wiring (`src/mastra/index.ts` untouched, IV4). Manual verification is the build/test gate, not an app walkthrough.

**Prerequisites**:
- `npm install` (now resolving the newly-added `octokit`).

**Verification Steps**:
- **AC1–6 / IV1–IV3**: run `npm test` → the new `github-adapter` + `with-retry` suites pass (marker upsert create-then-update, openPR idempotency, closeIssue no-op, board case-insensitive + set-same-option no-op, verify-then-retry, no-board warning, forced-rejection log-and-return).
- **IV4**: run `./node_modules/.bin/tsc --noEmit` → exit 0; `git status src/mastra/index.ts` → no change; `git diff --stat package.json` → shows only the `octokit` addition.

**Edge Cases / Key Risks**:
- A **resumed run** that already posted the `pr-opened` comment must `updateComment` (edit-in-place), never a second `createComment` — assert the fake records exactly one create across two calls.
- An issue **on no Projects v2 board** must post the `board-warning` marker comment (once, even across re-entry) and **not throw** — never a silent skip (R3-7).
- A board move whose first set **doesn't land** must retry exactly once, re-verify, then warn — and must **not** retry a transition that already holds the target Status (read-before-write no-op).
- The token must **never** appear in any log line (inject the logger; the `nonBlocking` guard logs the error, not the credential).

### Rollback Plan

- **What to revert:** the new files under `src/mastra/tools/develop-story/tracker/` (`github-adapter.ts`, `github-factory.ts`, `with-retry.ts`, and the two `.spec.ts`) and the `octokit` dependency in `package.json` / `package-lock.json`.
- **Revert steps:** revert the PR (delete the new files; `npm install` to drop `octokit` from the lockfile). No migration, no config, no constructor edit to undo.
- **Impact of rollback:** none on existing behaviour — nothing imports these modules yet (wiring is 8.5 / Epic 10). `resolveTracker()` keeps returning `noTrackerAdapter` when the `github` factory is absent (Story 8.1 AC7). The `weatherAgent` composition is unaffected.
- **Rollback complexity:** Simple (revert PR). Purely additive — one new dependency, no shared state touched [Source: epic.8 §"Rollback Plan"].

### Technical Constraints

- **TypeScript:** strict ES2022, `moduleResolution: bundler` → **no file extensions on relative imports** in source; `noEmit` (tsc is the type-check gate) [Source: tsconfig.json; docs/architecture/concepts/coding-standards.md#modules--imports].
- **ESM, named exports only**; no default exports, no CommonJS. Import `octokit` via `import { Octokit } from 'octokit'` (named) in the factory only [Source: docs/architecture/concepts/coding-standards.md#modules--imports; octokit.js README].
- **Type-stripping discipline:** the spec'd `github-adapter.ts` / `with-retry.ts` stay relative-import-free at runtime (inject collaborators; `import type` only for the 8.1 interface) so `node --experimental-strip-types --test` resolves them without pulling the `octokit` runtime [Source: src/mastra/tools/develop-story/branch.ts:5-7; src/mastra/tools/develop-story/commit.ts:3-5 (`import type`)].
- **No hard-coded secrets / never log the token** — the token arrives via `TrackerContext.token` (injected, resolved from `resolveTrackerToken`); pass it to `new Octokit({ auth })` and never log it [Source: docs/architecture/concepts/coding-standards.md#patterns-to-avoid; src/mastra/tools/develop-story/tracker/creds.ts:13-14].
- **ADR 0001 invariant 2:** the adapter is **never** given to an agent as agent-callable; GitHub side-effects run only in deterministic step code (wired in 8.5 / Epic 10) [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 2)].
- **`@mastra/core` API shape is not used here** — this story is a plain provider library (octokit + GraphQL), not a tool/step/agent. No `createTool` wrapper ships in 8.2 (the tool/step wiring is 8.5) [Source: epic.8 §"Stories Breakdown"; adr.0001 invariant 2].

### Sequence — a consequential transition (verify-then-retry, R3-4 / ADR 0001)

```yaml
title: Story 8.2 — GitHub transitionStatus / moveBoard (idempotent, verify-then-retry, non-blocking)
type: sequenceDiagram
assumptions: >
  The adapter owns the verify-then-retry loop (ADR 0001 invariant 4) — the caller (Story 8.5
  stage) invokes the method exactly once. Every GitHub call is wrapped in withRetry/nonBlocking
  (FR16/NFR2): a rejection logs-and-returns, never throws. The board Status single-select is read
  before write so an already-on-target state is a no-op. An absent board / option, or a set that
  never lands after one retry, posts a marker-keyed warning comment rather than silently skipping
  (R3-7). project_board_number comes from the clone's project.yml.
```

```mermaid
sequenceDiagram
    participant Stage as Pipeline stage (8.5, calls once)
    participant Ad as githubAdapter (owns verify+retry)
    participant GQL as octokit.graphql (Projects v2)
    participant REST as octokit.rest.issues (warning comment)

    Stage->>Ad: transitionStatus({ issueRef, candidates })
    Ad->>GQL: query projectItems → Status field + options
    GQL-->>Ad: current option + option ids (or: not on board)
    alt issue not on board OR no matching option
        Ad->>REST: upsert <!-- tracker:board-warning --> comment (R3-7)
        Ad-->>Stage: return (non-blocking, no throw)
    else already on target Status
        Ad-->>Stage: no-op return (ADR 0001 read-before-write)
    else set required
        Ad->>GQL: updateProjectV2ItemFieldValue(target option)
        Ad->>GQL: re-query Status (post-condition verify, R3-4)
        alt landed
            Ad-->>Stage: return (success)
        else not landed → retry once
            Ad->>GQL: updateProjectV2ItemFieldValue(target option) [retry]
            Ad->>GQL: re-query Status
            alt landed
                Ad-->>Stage: return (success)
            else still not landed
                Ad->>REST: upsert <!-- tracker:board-warning --> comment
                Ad-->>Stage: return (non-blocking warning)
            end
        end
    end
```

**Architectural assumptions:** the adapter is the **single owner** of verify-then-retry, so the 8.5 stage calls `transitionStatus`/`moveBoard` exactly once and relies on the adapter's idempotency for resume-safety (ADR 0001 invariant 4). Every branch terminates in a plain `return` — no path throws — so a tracker failure (auth, rate-limit, missing board, ambiguous transition) logs-and-continues and the pipeline proceeds (FR16 / NFR2).

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-08 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-08 | 1.1 | Review 1 fixes: AC1 board-number source reworded (supplied via TrackerContext); Task 2 GitHubClient surface corrected (+issues.get, −issues.create); current-Status GraphQL read (fieldValueByName) pinned for AC3/AC4; signalStart made definite (board move + comment); helper-script paths normalized to .agents/ | Review-Story |
| 2026-06-08 | 1.2 | Review 1 passed (8.6/10, no criticals) — status promoted Draft → Ready for Development | Review-Story |
| 2026-06-08 | 1.3 | Synced to GitHub #77: issue body refreshed (AC1 board-number source, AC3 read-back projection); review summary posted; doc link pinned to develop | Review-Story |
| 2026-06-08 | 1.4 | Implementation complete — all 7 tasks; octokit dep added; `with-retry.ts` + `github-adapter.ts` + `github-factory.ts` + 2 specs; `TrackerContext.projectBoardNumber?` widened additively; 140/140 tests pass, tsc clean, index.ts untouched; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8[1m] (develop-story pipeline, Step 3 /develop)

### Debug Log References

- `npm test` → 140 tests pass, 0 fail (includes new `with-retry` + `github-adapter` suites).
- `./node_modules/.bin/tsc --noEmit` → exit 0.
- IV4: `git status src/mastra/index.ts` → no change; `git diff --stat package.json` → single insertion (`octokit`).

### Completion Notes List

- **Task 1 (with-retry):** `withRetry<T>` (bounded, default 2 attempts, linear backoff, rejects after the bound) + `nonBlocking<T>` (catches, logs `warn` once via injected logger, returns fallback) — the single FR16/NFR2 seam. Imports the 8.1 `TrackerLogger` type (which exposes only `debug?`/`warn?`) rather than re-declaring it; uses `warn` (no `error` method exists on the 8.1 logger).
- **Task 2 (GitHubClient seam):** minimal structural interface (`rest.issues.{listComments,createComment,updateComment,update,get}`, `rest.pulls.{create,list}`, `graphql<T>`); local GraphQL response interfaces; `github-adapter.ts` imports `octokit` neither as value nor type (depends only on the seam) so it type-strips under node:test.
- **Task 3 (REST):** marker-keyed `upsertComment` (list→find marker→update-or-create); idempotent `openPR` (returns pre-existing open PR); `closeIssue` read-before-write no-op when already closed. Each method wrapped `nonBlocking(withRetry(...))`.
- **Task 4 (Projects v2 board):** `readBoard(issueNumber, fieldName)` ports the `set-github-project-priority.sh` shape extended with `fieldValueByName(name:$field)` for the current value; generic `applyField` with case-insensitive option match, set-same-option no-op (AC4), adapter-owned verify-then-retry-once (AC3/R3-4), and no-board/absent-option warning (R3-7). `transitionStatus` picks the first present candidate; `moveBoard` is single-column.
- **Task 5 (signalStart/setPriority/warning):** `signalStart` moves Status→in-progress **and** upserts a `<!-- tracker:work-started -->` comment; `setPriority` mirrors the priority word onto the board `Priority` single-select (critical→P0…low→P3, exact or `Pn` prefix match); operator warning is a `<!-- tracker:board-warning -->` upsert so resumes edit, never stack.
- **Task 6 (factory):** `githubTrackerFactory` is the only `octokit`-runtime importer; constructs `new Octokit({ auth })`, casts to `GitHubClient`, returns `makeGithubAdapter`. NOT wired into `resolveTracker()` defaults or `src/mastra/index.ts` (8.5 scope).
- **Task 7 (specs):** `with-retry.spec.ts` (6 tests) + `github-adapter.spec.ts` (fake `GitHubClient`, 16 tests) cover IV1 (forced-rejection log-and-return per method), IV2 (no-board marker warning), IV3 (comment create-then-update, openPR idempotency, closeIssue no-op, board set-same-option no-op), AC3 (verify-then-retry-once), AC4 (set-same / warning-upsert no-op), plus signalStart and unparseable-ref no-op.
- **Additive widen:** `TrackerContext` gained an optional `projectBoardNumber?: number` (AC1) — 8.5 supplies it from `project.yml`; absent → first board (`nodes[0]`). No 8.1 shape broken.

### File List

**Added:**
- `src/mastra/tools/develop-story/tracker/with-retry.ts`
- `src/mastra/tools/develop-story/tracker/with-retry.spec.ts`
- `src/mastra/tools/develop-story/tracker/github-adapter.ts`
- `src/mastra/tools/develop-story/tracker/github-adapter.spec.ts`
- `src/mastra/tools/develop-story/tracker/github-factory.ts`

**Modified:**
- `src/mastra/tools/develop-story/tracker/tracker-adapter.ts` (additive: `TrackerContext.projectBoardNumber?`)
- `package.json` / `package-lock.json` (add `octokit` dependency)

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

## QA Report

[Link to QA report will be added here when QA testing is complete]

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
