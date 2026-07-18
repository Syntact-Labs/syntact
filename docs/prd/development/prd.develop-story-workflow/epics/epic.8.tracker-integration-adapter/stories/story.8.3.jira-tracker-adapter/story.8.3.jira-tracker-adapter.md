---
epic: epic.8.tracker-integration-adapter
epic_number: 8
story_number: 3
title: "Jira implementation (REST + ADF + transitions)"
status: "accepted"
priority: "Medium"
prd_source: "prd.develop-story-workflow.md (relative Story 3.3)"
story_type: "backend / provider implementation"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-08
updated: 2026-06-08
completed_date: 2026-06-08
pr_number: 83
dependencies:
  - "story.8.1.tracker-adapter-interface (TrackerAdapter interface + TrackerAdapterFactory seam + TrackerContext)"
  - "story.8.2.github-tracker-adapter (shared with-retry.ts — withRetry/nonBlocking guards; whichever provider story lands first creates it)"
  - "story.6.4.credential-resolver (tracker-token via resolveTrackerToken — consumed by 8.1's resolveTracker)"
github_issue: 78
---

# Story 8.3: Jira implementation (REST + ADF + transitions)

| Field | Value |
|-------|-------|
| GitHub Issue | [#78](https://github.com/Gamaroff/syntact/issues/78) |
| Parent Epic | [#44](https://github.com/Gamaroff/syntact/issues/44) |
| Depends on | Story 8.1 (`TrackerAdapter` interface), Story 8.2 (shared `with-retry.ts`) |

## Status

accepted

**Review**: ✅ All review recommendations from `story.8.3.review.1.jira-tracker-adapter.md` implemented 2026-06-08
**Development**: ✅ All 8 tasks implemented 2026-06-08 — `npm test` 157/157 green (16 Jira specs + extended with-retry spec), `tsc --noEmit` clean, `src/mastra/index.ts` untouched (IV5)
**QA**: ✅ Gate PASS 100/100 (`story.8.3.gate.1.jira-tracker-adapter.yml`)
**Accepted**: ✅ 2026-06-08 — DoD verified (`story.8.3.dod.1.jira-tracker-adapter.md`)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

- **QA Report**: `story.8.3.qa.1.jira-tracker-adapter.md`
- **Gate File**: `story.8.3.gate.1.jira-tracker-adapter.yml`
- **Gate Status**: ✅ PASS — **Quality Score**: 100/100

All applicable Definition of Done criteria verified:

✅ **Acceptance Criteria:** 8/8 met (+ IV1–IV5); AC7 factory is tsc-gated by design
✅ **Unit Tests:** `npm test` 157/157 (16 co-located Jira `node:test` cases + extended with-retry spec)
✅ **PR:** [#83](https://github.com/Gamaroff/syntact/pull/83) → epic branch; `tsc --noEmit` exit 0
✅ **Documentation:** Dev Agent Record + Change Log complete (project CHANGELOG N/A — additive unwired library)
✅ **Security:** No hardcoded secrets; token injected and never logged; adapter never agent-callable (ADR 0001 invariant 2)
⚠️ **Compliance:** N/A — backend library, no PII/payment/accessibility surface

**Detailed Verification Log:** See `story.8.3.dod.1.jira-tracker-adapter.md` for full evidence.

**Story marked as ACCEPTED on:** 2026-06-08

## Story

**As a** workflow author,
**I want** a Jira `TrackerAdapter` implementation with ADF rendering and ordered-candidate transitions,
**so that** runs against Jira-tracked repos transition status safely without overwriting team conventions.

## Acceptance Criteria

Transcribed from epic 8 §"Story 8.3" (the epic states one compound Given/When/Then; it is split into discrete, testable criteria here without changing meaning) [Source: docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/epic.8.tracker-integration-adapter.md#story-83].

1. **Given** a resolved Jira tracker, **when** `postPRComment` / `postIssueComment` run, **then** comment bodies are rendered as **ADF** (Atlassian Document Format) — not raw markdown — before being sent to the Jira REST API [Source: epic.8 §"Story 8.3" ("comments are rendered as ADF"); epic.8 §Existing System Context ("Jira via REST + ADF rendering")].
2. `transitionStatus` takes an **ordered candidate list** and selects the **first available** transition, matching **case-insensitively** on the transition's `to.name` first, then its own `name` — PR-open candidates `["In Review", "Code Review", "Ready for Review"]`; finalise candidates `["Done", "Closed", "Resolved"]`; signal-start `["In Progress"]` [Source: epic.8 §"Story 8.3"; .agents/skills/develop-story/references/jira-transition-protocol.md §"Algorithm" steps 1–2].
3. When **no** candidate matches an available transition, `transitionStatus` **logs and skips with no fallback** — it MUST NOT pick the first / closest / "most plausible" transition, MUST NOT infer by status-category, and the pipeline continues non-blocking (a faithful port of `jira-transition-protocol.md`, FR14) [Source: epic.8 §"Story 8.3" ("logging-and-skipping with no fallback"); .agents/skills/develop-story/references/jira-transition-protocol.md §"Hard rules — MUST NOT" + §"Algorithm" step 3].
4. **Priority is not auto-set** — `setPriority` is a deliberate **no-op** that logs at debug and performs no Jira write, because Jira priority schemes are project-specific (R3-3) [Source: epic.8 §"Story 8.3" ("priority is **not** auto-set … R3-3"); epic.8 §Risk Mitigation (R3-3)].
5. Every mutating method is **idempotent on re-entry** (ADR 0001): `postPRComment` / `postIssueComment` carry a per-purpose **marker token** and **edit-in-place** (`updateComment`) an existing marked comment rather than appending a duplicate; `transitionStatus` is a **no-op when the issue already holds a target status** (read-before-write via `getIssue`); the post-condition status verify on a consequential transition is **adapter-owned** (the caller invokes each method exactly once) [Source: adr.0001 invariant 4; .agents/skills/develop-story/references/jira-transition-protocol.md §"Algorithm" step 5].
6. Every call is wrapped in **`withRetry`** (bounded retry — NFR2) and is **non-blocking** (FR16): a forced failure **logs and returns** without throwing, so a tracker failure never halts the pipeline [Source: epic.8 §"Story 8.3" Integration Verification ("failure is non-blocking"); epic.8 §Risk Mitigation (FR16 / NFR2)].
7. The adapter is exposed to `resolveTracker()` (Story 8.1) as a **`TrackerAdapterFactory`** keyed `'jira'`, constructing its Jira REST client from the resolved tracker token + `jiraBaseUrl` in `TrackerContext`; the adapter is **never** given to an agent as agent-callable (ADR 0001 invariant 2 — tracker side-effects run only in deterministic step code) [Source: story.8.1 §API/Interface Specification (TrackerAdapterFactory seam); adr.0001 invariant 2].
8. Interface methods that are **not Jira-meaningful** are mapped or safely degraded without throwing: `closeIssue` → `transitionStatus(["Done","Closed","Resolved"])`; `moveBoard({column})` → `transitionStatus([column])` (a Jira board column **is** the issue status); `signalStart` → `transitionStatus(["In Progress"])` + optional marker comment; `openPR` → **logged no-op** returning an empty `PullRequestRef` (Jira tracks issues, it does not host git PRs — PR creation against the git host is an 8.5 wiring concern, out of 8.3 scope) [Source: story.8.1 §API/Interface Specification (full method set); epic.8 §"Story 8.3" scope (comment/transition/setPriority only); epic.8 §Epic Goal (PR open is a host operation)].

**Integration Verification:**

- **IV1:** A forced failure (inject a client whose method rejects) **logs and returns without throwing** for every adapter method (FR16 / NFR2).
- **IV2:** A fixture whose **only available transition is unrelated** (e.g. workflow exposes only `To Do` when candidates are `["In Review", …]`) leaves the issue **unchanged** — no `doTransition` call, a logged skip, no fallback (AC3 / FR14).
- **IV3:** A **re-run against an already-commented / already-transitioned fixture** edits-or-no-ops rather than duplicating (ADR 0001): the second `postIssueComment` calls `updateComment` (not a second `addComment`); a `transitionStatus` whose target status is already current performs no `doTransition`.
- **IV4:** A `postPRComment` / `postIssueComment` sends a well-formed **ADF document** (a `{ type: 'doc', version: 1, content: […] }` body), not a raw string — asserted against the fake client's recorded body (AC1).
- **IV5:** `./node_modules/.bin/tsc --noEmit` is clean; existing workflows / the `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** purely additive — the Jira provider files plus the Jira-client dependency. Nothing imports them until 8.5 wiring; `resolveTracker()` still defaults to the no-tracker / log-only adapter when the `jira` factory is not registered (Story 8.1 contract) [Source: epic.8 §"Rollback Plan"; story.8.1 AC7].

## Tasks / Subtasks

> Detailed implementation guide: [story.8.3.plan.jira-tracker-adapter.md](story.8.3.plan.jira-tracker-adapter.md)

- [x] **Task 1: Reuse and parameterize the shared `with-retry.ts` guard** (AC: 6)
  - [x] `with-retry.ts` **already exists** — Story 8.2 merged it (PR #82) at `src/mastra/tools/develop-story/tracker/with-retry.ts` with `withRetry<T>(fn, opts?)` (bounded attempts, default 2; small backoff) and `nonBlocking(fn, log, ctx, fallback)` (catch + log via injected logger + return fallback — the single "log-and-continue" seam, FR16). **Reuse it — do not fork a second copy** [Source: story.8.2 Task 1 (with-retry.ts contract); src/mastra/tools/develop-story/tracker/with-retry.ts (on disk, merged)]
  - [x] **Parameterize the provider log prefix (required).** The merged `nonBlocking` hard-codes the prefix — `` log.warn?.(`[tracker:github] ${ctx} failed …`) `` (`with-retry.ts:47`) — so reusing it unchanged would mislabel every Jira non-blocking log line as `[tracker:github]`. Change the log line to derive the tag from `ctx` (`` `[tracker:${ctx}] failed (non-blocking): …` ``) and pass **provider-qualified** ctx from each adapter (`jira:transitionStatus`, `jira:postComment`, …). **Also update the existing github-adapter call sites** to pass `github:`-qualified ctx so GitHub logs stay correct. This makes `with-retry.ts` a small, backward-compatible edit owned by 8.3 (see Rollback Plan) [Source: src/mastra/tools/develop-story/tracker/with-retry.ts:38-50 (hard-coded `[tracker:github]`); epic.8 §Risk Mitigation (FR16)]
  - [x] Keep this module **relative-import-free** (logger injected; `TrackerLogger` imported type-only from `./tracker-adapter`) so it and its co-located spec run under `node --experimental-strip-types --test` [Source: src/mastra/tools/develop-story/tracker/with-retry.ts:5-9; src/mastra/tools/develop-story/auth/git-auth.ts:4-7]
- [x] **Task 2: ADF rendering helper** (AC: 1; IV4)
  - [x] In `src/mastra/tools/develop-story/tracker/jira-adapter.ts`, implement a **pure** `toADF(text: string, marker?: string): AdfDoc` that wraps the comment text in a minimal ADF document (`{ version: 1, type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }`) and, when a `marker` is supplied, appends the marker token as a trailing paragraph so the upsert (Task 4) can find it on re-entry [Source: epic.8 §"Story 8.3" ("comments are rendered as ADF"); adr.0001 invariant 4 (marker-keyed upsert)]
  - [x] Type the ADF node shapes with local `interface`s (`AdfDoc`, `AdfNode`) per coding-standards "type external API shapes with a local interface"; keep the renderer minimal — paragraphs/text only, no full markdown→ADF parser (out of scope) [Source: docs/architecture/concepts/coding-standards.md#tools]
- [x] **Task 3: Define the injectable Jira client seam (`JiraClient`)** (AC: 1, 2, 5, 7; IV5)
  - [x] In `jira-adapter.ts`, declare a **minimal structural `JiraClient` interface** covering only the surface the adapter uses: `getIssue`, `getComments`, `addComment` (ADF body), `updateComment` (ADF body), `getTransitions`, `doTransition`. The adapter depends on this interface (injected), **not** on the concrete Jira SDK type — so the spec injects a fake and `jira-adapter.ts` imports the Jira client **only as a type** (or not at all), keeping the spec IO-free and type-strippable [Source: src/mastra/tools/develop-story/branch.ts:18-24 (injected `GitRunner` seam); src/mastra/tools/develop-story/tracker/creds.ts:4-9 (inject collaborator, don't import); story.8.2 Task 2 (GitHubClient structural seam)]
  - [x] Type the Jira REST responses 8.3 needs with local `interface`s and cast the parsed result (transitions: `{ id; name; to: { name } }[]`; issue: `{ fields: { status: { name } } }`; comments: `{ id; body }[]`) [Source: docs/architecture/concepts/coding-standards.md#tools; .agents/skills/develop-story/references/jira-transition-protocol.md §Inputs/Algorithm (transition + status shapes)]
- [x] **Task 4: Implement marker-keyed ADF comment upsert** (AC: 1, 5; IV3, IV4)
  - [x] `postIssueComment({ issueRef, marker, body })`: `getComments(issueKey(issueRef))`, find the comment whose rendered text contains the **caller-supplied** `marker` (embed and search it **verbatim** — do **not** hard-code `tracker:pr-opened`; that token in the examples is illustrative), `updateComment` it in place (re-rendered ADF) if found, else `addComment`. Never append a duplicate (ADR 0001) [Source: adr.0001 invariant 4 ("marker-keyed upsert (edit-in-place, never duplicate)"); story.8.1 §API/Interface Specification (MarkerComment)]
  - [x] **Widen `PullRequestRef` additively (Option B)** in `src/mastra/tools/develop-story/tracker/tracker-adapter.ts`: add an optional `issueRef?: string` (JSDoc: *"tracker issue key for trackers decoupled from the PR host, e.g. Jira `RB-15`; populated by the 8.5 wiring; ignored by git-host trackers that key off `number`"*). Optional ⇒ **backward-compatible** — GitHub/Bitbucket (8.2/8.4) are unaffected. This is the same additive cross-story widening pattern 8.2 used for `TrackerContext.projectBoardNumber?` [Source: src/mastra/tools/develop-story/tracker/tracker-adapter.ts:27-32 (PullRequestRef); src/mastra/tools/develop-story/tracker/tracker-adapter.ts:114-120 (8.2 additive widen precedent)]
  - [x] `postPRComment({ pr, marker, body })`: a Jira "PR comment" maps to an **issue comment** (Jira has no separate PR-comment surface). Read the issue key from **`pr.issueRef`** (explicit contract — **no** URL-parsing heuristic); when it is **absent**, **warn + no-op** (non-blocking) rather than guessing. When present, funnel into the same upsert as `postIssueComment`. **Coordination (8.5):** Jira's `openPR` returns `{ url: '' }`, so the 8.5 wiring populates `pr.issueRef` from the run's issue context before calling `postPRComment` on a Jira run; git-host trackers ignore the field [Source: src/mastra/tools/develop-story/tracker/tracker-adapter.ts:76-81 (postPRComment signature); adr.0001 invariant 4]
  - [x] Wrap each method body in the Task-1 `nonBlocking` guard with **provider-qualified ctx** (e.g. `jira:postComment`) so a rejected REST call logs-and-returns under the correct `[tracker:jira]` label (FR16) [Source: epic.8 §"Story 8.3" Integration Verification ("failure is non-blocking")]
- [x] **Task 5: Port the Jira transition protocol — ordered-candidate, no-fallback** (AC: 2, 3, 5; IV2, IV3)
  - [x] `transitionStatus({ issueRef, candidates })`: (1) `getIssue` status — if the current status already case-insensitively equals any candidate, **no-op** (read-before-write, ADR 0001); (2) `getTransitions`; (3) for each candidate **in order**, match `t.to.name.toLowerCase() === candidate.toLowerCase()` first, then `t.name.toLowerCase() === candidate.toLowerCase()`; first match wins and breaks; (4) if no match → **log the skip and return without calling `doTransition`** (no fallback); (5) on match → `doTransition({ id: matched.id })` [Source: .agents/skills/develop-story/references/jira-transition-protocol.md §"Algorithm" steps 1–4 + §"Hard rules — MUST NOT"]
  - [x] **Post-condition verify** (protocol step 5): after `doTransition`, `getIssue` and confirm `fields.status.name` equals `matched.to.name`; on mismatch log a warning and continue (non-blocking). The adapter owns this verify; callers invoke once (ADR 0001 / R3-4) [Source: .agents/skills/develop-story/references/jira-transition-protocol.md §"Algorithm" step 5; adr.0001 invariant 4]
  - [x] **MUST NOT** clauses encoded as explicit guards: never call `doTransition` with an id not produced by the exact-name match; never pick a fallback; never infer by status-category; one transition per invocation [Source: .agents/skills/develop-story/references/jira-transition-protocol.md §"Hard rules — MUST NOT"]
- [x] **Task 6: Implement the remaining interface methods (mapped / degraded)** (AC: 4, 8)
  - [x] `setPriority`: **deliberate no-op** — log at debug ("Jira priority not auto-set — project-specific scheme, R3-3") and perform no write (AC4) [Source: epic.8 §"Story 8.3" (R3-3)]
  - [x] `closeIssue` → `transitionStatus({ candidates: ['Done', 'Closed', 'Resolved'] })`; `moveBoard({ column })` → `transitionStatus({ candidates: [column] })` (Jira board column = issue status); `signalStart` → `transitionStatus({ candidates: ['In Progress'] })` + optional marker comment `tracker:work-started` (idempotent via the transition no-op + comment upsert) [Source: story.8.1 §API/Interface Specification (full method set); .agents/skills/develop-story/references/jira-transition-protocol.md §Inputs (candidate lists)]
  - [x] `openPR` → **logged no-op** returning `{ url: '' }` (Jira does not host git PRs; PR creation against the git host is an 8.5 wiring concern). Document this seam in the story for 8.5 [Source: epic.8 §Epic Goal (PR open is a host operation); epic.8 §"Story 8.3" scope]
- [x] **Task 7: Register the `jira` factory** (AC: 7)
  - [x] Export a `jiraTrackerFactory: TrackerAdapterFactory` (`(ctx: TrackerContext) => TrackerAdapter`) that constructs the real Jira REST client from `ctx.token` + `ctx.jiraBaseUrl`, adapts it to `JiraClient`, and returns `makeJiraAdapter(client, ctx)`. This thin factory is the **only** module that imports the concrete Jira-client runtime — mirroring `github-factory.ts` (8.2) and the `*-tool.ts` wrappers [Source: story.8.2 Task 6 (github-factory pattern); src/mastra/tools/develop-story/branch-tool.ts (thin wrapper); story.8.1 §API/Interface Specification (TrackerAdapterFactory)]
  - [x] Do **not** wire the factory into `resolveTracker()`'s default `factories` map or `src/mastra/index.ts` here — registration into the pipeline is Story 8.5 / global Epic 10. This story ships the factory as an importable value only (IV5: `src/mastra/index.ts` untouched) [Source: epic.8 §"Stories Breakdown" (8.5 wiring); story.8.1 §Data Models ("Wiring … is the consuming epic's job")]
- [x] **Task 8: Co-located unit tests (`node:test`) + verification** (AC: 1–8; IV1–IV5)
  - [x] `src/mastra/tools/develop-story/tracker/jira-adapter.spec.ts` driving `makeJiraAdapter` with a **fake `JiraClient`** (records calls; programmable return values) across: ADF body shape on comment (IV4); marker upsert create-then-update on re-entry (IV3); transition first-available case-insensitive match; **no-match → log-and-skip, no `doTransition`** (IV2); transition no-op when status already target (IV3); post-condition verify; `setPriority` no-op (AC4); `openPR` no-op returns `{ url: '' }`; `postPRComment` with `pr.issueRef` set → upserts on that key (ADF asserted), with `pr.issueRef` absent → warn + zero client calls (AC1/AC8); forced rejection → logs-and-returns for each method (IV1) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3-9 (inject stub pattern); story.8.2 Task 7 (fake-client assertion pattern)]
  - [x] `with-retry.ts` ships with 8.2's `with-retry.spec.ts` (already merged, on disk) — **do not** add a second copy. Since Task 1 parameterizes the log prefix, **extend the existing `with-retry.spec.ts`** to assert `nonBlocking` emits `[tracker:${ctx}]` (covering both `github:` and `jira:` ctx) [Source: story.8.2 Task 7 (with-retry.spec.ts); src/mastra/tools/develop-story/tracker/with-retry.spec.ts]
  - [x] Import units under test with the `.ts` extension (`from './jira-adapter.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3]
  - [x] Run `npm test` (all specs green incl. the new Jira suite) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change (IV5) [Source: epic.8 §"Story 8.3" Integration Verification]

## Dev Notes

### Previous Story Insights

This story **builds directly on Story 8.1** (the interface) and is a **parallel sibling of Story 8.2** (GitHub) — both depend only on 8.1 and share the `with-retry.ts` guard:

- **The interface is the contract — implement, don't redefine.** `makeJiraAdapter` returns a value satisfying `TrackerAdapter` (Story 8.1's `tracker-adapter.ts`): `readonly provider: 'jira'` plus the eight async methods. The idempotency JSDoc on each interface method **is** the spec this story's IV3 verifies [Source: story.8.1.tracker-adapter-interface.md §API/Interface Specification; adr.0001 invariant 4].
- **Plug into the `TrackerAdapterFactory` seam.** Story 8.1 left `factories?: Partial<Record<'github'|'jira'|'bitbucket', TrackerAdapterFactory>>` as the single injection point and `noTrackerAdapter` as the fallback. 8.3 provides the `'jira'` factory; it does **not** touch `resolve-tracker.ts` (the wiring that registers the factory is 8.5) [Source: story.8.1.plan.tracker-adapter-interface.md Task 2+4 (`resolveTracker` factories map); story.8.1 AC7].
- **Token + base URL are resolved upstream.** `resolveTracker()` resolves the tracker token via `resolveTrackerToken` and passes it (plus `jiraBaseUrl`) into the factory as `TrackerContext`. The factory is only reached when the token is non-null (Story 8.1 falls back to `noTrackerAdapter` on a null token), so `jiraTrackerFactory` can assume a usable token + base URL [Source: src/mastra/tools/develop-story/tracker/creds.ts:11-25; story.8.1.plan Task 2+4; src/mastra/workflows/develop-story/input-schema.ts:22 (jiraBaseUrl)].
- **`with-retry.ts` already exists (8.2 merged) — reuse and parameterize.** Story 8.2 merged `src/mastra/tools/develop-story/tracker/with-retry.ts` (`withRetry` + `nonBlocking`) in PR #82. **Reuse it — do not fork a second copy.** One required change: the merged `nonBlocking` **hard-codes** the `[tracker:github]` log prefix (`with-retry.ts:47`); it is **not** derived from `ctx` (`ctx` is the method-name context, e.g. `'postComment'`). Parameterize it — log `[tracker:${ctx}]` and pass provider-qualified ctx (`jira:…`) — and update the existing github call sites to pass `github:…` ctx so GitHub stays correctly labelled. This is a small, backward-compatible edit to the shared module, now owned by 8.3 (Rollback Plan updated) [Source: src/mastra/tools/develop-story/tracker/with-retry.ts:38-50 (on disk); story.8.2.plan §Task 1].
- **Injectable-collaborator + relative-import-free pattern (mirror it).** `creds.ts`, `auth/git-auth.ts`, and `branch.ts` all **inject** their collaborator and define error types locally, so their co-located `.spec.ts` run under Node's native type-stripping runner. Apply the same to `jira-adapter.ts` — inject `JiraClient`, do not import the Jira-client runtime in the spec'd core module [Source: src/mastra/tools/develop-story/branch.ts:5-24; src/mastra/tools/develop-story/auth/git-auth.ts:4-7].
- **Blocking vs non-blocking contrast (do not copy the throwing path).** `resolveGitAuth` **throws** on a missing git token (clone/push is blocking). The tracker side is the opposite: every Jira call is **non-blocking** (FR16) — a failure logs and returns. Route every method through the Task-1 `nonBlocking` guard; never let a Jira-client rejection escape [Source: src/mastra/tools/develop-story/auth/git-auth.ts:44-56 (throws) vs src/mastra/tools/develop-story/tracker/creds.ts:11-25 (returns null); epic.8 §Risk Mitigation (FR16)].

### Data Models / State & Inputs

This story **reads** existing state/inputs; it adds no schema fields:

- `jiraBaseUrl` (optional input — *"its presence selects Jira as the tracker"*) feeds both detection (8.1) and the Jira client base URL / `cloudId` (derived from the `JIRA_URL` hostname per the protocol) [Source: src/mastra/workflows/develop-story/input-schema.ts:22; .agents/skills/develop-story/references/jira-transition-protocol.md §Inputs ("cloudId derived from JIRA_URL hostname")].
- `issueRef` (the Story 8.1 method arg) resolves to the Jira **issue key** (e.g. `RB-15`) for the REST calls [Source: story.8.1 §API/Interface Specification (issueRef); .agents/skills/develop-story/references/jira-transition-protocol.md §Inputs (issueIdOrKey)].
- `TrackerContext` already carries `jiraBaseUrl` — this story needs **no widening**. (8.2 has since widened it additively with `projectBoardNumber?`, now present at `tracker-adapter.ts:120`; 8.3 does not use or extend it.) [Source: src/mastra/tools/develop-story/tracker/tracker-adapter.ts:108-122; story.8.1.plan Task 1].

### API / Interface Specification

**Jira REST client (injected behind a structural `JiraClient` seam):**

```ts
// Local response shapes (cast the parsed REST result — coding-standards#tools):
interface JiraTransition { id: string; name: string; to: { name: string } }
interface JiraStatus { fields: { status: { name: string } } }
interface JiraComment { id: string; body: unknown }   // body is ADF on read

export interface JiraClient {
  getIssue(key: string): Promise<JiraStatus>;
  getComments(key: string): Promise<{ comments: JiraComment[] }>;
  addComment(key: string, body: AdfDoc): Promise<{ id: string }>;
  updateComment(key: string, commentId: string, body: AdfDoc): Promise<unknown>;
  getTransitions(key: string): Promise<{ transitions: JiraTransition[] }>;
  doTransition(key: string, transition: { id: string }): Promise<unknown>;
}
```

> Keep the interface **minimal** — only the methods actually called. The concrete Jira client's real types are wider; the structural subset keeps the spec free of the Jira runtime and keeps `tsc` honest. The fake in the spec implements exactly this shape [Source: story.8.2 Task 2 (minimal structural client); src/mastra/tools/develop-story/branch.ts:18-24].

**ADF rendering (AC1 / IV4):**

```ts
interface AdfText { type: 'text'; text: string }
interface AdfParagraph { type: 'paragraph'; content: AdfText[] }
export interface AdfDoc { version: 1; type: 'doc'; content: AdfParagraph[] }

/** Minimal markdown-free renderer: one paragraph of text, plus a trailing marker paragraph
 *  (the marker token is how the upsert finds an existing comment on re-entry — ADR 0001). */
export function toADF(text: string, marker?: string): AdfDoc { /* … */ }
```

[Source: epic.8 §"Story 8.3" ("comments are rendered as ADF"); adr.0001 invariant 4 (marker-keyed upsert). ADF doc shape is the Atlassian Cloud comment-body format the Jira REST `addComment`/`updateComment` endpoints accept.]

**Transition protocol port (AC2/AC3 — verbatim from `jira-transition-protocol.md`):**

1. `getIssue` → if current `fields.status.name` already case-insensitively equals a candidate → **no-op** (read-before-write, ADR 0001).
2. `getTransitions` → capture the `transitions` array.
3. For each `candidate` in order: match `t.to.name.toLowerCase() === candidate.toLowerCase()`, else `t.name.toLowerCase() === candidate.toLowerCase()`; first match → record and **break**.
4. No match → log `⚠️ No transition matching [<candidates>] available for <key>. Available: […]. Skipping.` and **return without `doTransition`** (no fallback).
5. Match → `doTransition({ id: matched.id })`; then `getIssue` and confirm status == `matched.to.name`; on mismatch warn and continue.

**MUST NOT (hard rules ported verbatim):** never `doTransition` an id not produced by the exact-name match; never pick first/closest/"most plausible" as a fallback; never infer by status-category; one transition per invocation; absence of a match is a **non-blocking skip**, not a failure [Source: .agents/skills/develop-story/references/jira-transition-protocol.md §"Algorithm" + §"Hard rules — MUST NOT"].

**Marker-keyed comment upsert (ADR 0001 invariant 4):**

- The marker is **caller-supplied** via `MarkerComment.marker` (8.1). Embed and search it **verbatim** — do not hard-code a token. (8.1's interface example uses an HTML-comment form `<!-- tracker:pr-opened -->`; in Jira ADF there is no hidden-comment node, so whatever string the caller passes is rendered as a visible trailing paragraph and searched as-is — the renderer is form-agnostic.) For the adapter's **self-originated** `signalStart` marker (`tracker:work-started`), match the project marker convention.
- `getComments` → find the first comment whose rendered text includes the marker → `updateComment` (edit-in-place) → else `addComment`. This makes a resumed run **converge** (edit) rather than **duplicate** (append) [Source: adr.0001 invariant 4; story.8.1 §API/Interface Specification (MarkerComment)].

**Non-blocking + bounded retry (FR16 / NFR2):**

- `withRetry(fn, { attempts: 2 })` — retry transient failures up to the bound; on exhaustion the outer `nonBlocking` guard catches.
- `nonBlocking(fn, log, ctx, fallback)` — every adapter method passes through it: `try { return await fn() } catch (e) { log.warn?.(…); return fallback }`. The logger is injected (`ctx.logger`); **never log the token** [Source: story.8.2.plan §Task 1 (with-retry contract); epic.8 §Enhancement Details ("bounded `withRetry`")].
- **Provider-qualified `ctx` (required — the merged module hard-codes `[tracker:github]`).** `with-retry.ts:47` logs a literal `[tracker:github]` prefix, **not** one derived from `ctx`. Parameterize it to `[tracker:${ctx}]` and pass `ctx = 'jira:<method>'` from this adapter (and update github call sites to `'github:<method>'`). Without this, Jira logs are mislabeled [Source: src/mastra/tools/develop-story/tracker/with-retry.ts:38-50].
- **Type imports:** import `TrackerAdapter`, `TrackerProvider`, `MarkerComment`, `PullRequestRef`, and `TrackerLogger` **type-only from `./tracker-adapter`** — 8.1 is the canonical source. `with-retry.ts` imports `TrackerLogger` from there and does **not** re-export it, so `import … from './with-retry'` for the logger type would not type-check [Source: src/mastra/tools/develop-story/tracker/tracker-adapter.ts:35; src/mastra/tools/develop-story/tracker/with-retry.ts:9].

### File Locations

New files (co-located in the existing `tracker/` dir next to `creds.ts` + 8.1's `tracker-adapter.ts` / `resolve-tracker.ts`) [Source: src/mastra/tools/develop-story/tracker/ listing; docs/architecture/concepts/source-tree.md]:

| File | Purpose |
| --- | --- |
| `src/mastra/tools/develop-story/tracker/jira-adapter.ts` | `makeJiraAdapter(client, ctx)` + `JiraClient` structural seam + `toADF` + marker-upsert + transition-protocol port (core, spec'd, Jira-runtime-free) |
| `src/mastra/tools/develop-story/tracker/jira-factory.ts` | `jiraTrackerFactory: TrackerAdapterFactory` — constructs the real Jira REST client from `jiraBaseUrl` + token, adapts to `JiraClient` (the only Jira-runtime importer; not unit-tested) |
| `src/mastra/tools/develop-story/tracker/with-retry.ts` | `withRetry` + `nonBlocking` — **shared (merged by 8.2)**; 8.3 reuses + parameterizes the log prefix to `[tracker:${ctx}]` (+ extend `with-retry.spec.ts`) |
| `src/mastra/tools/develop-story/tracker/tracker-adapter.ts` | **additive widen only**: add `PullRequestRef.issueRef?: string` (Option B) for Jira `postPRComment`; backward-compatible, no other change |
| `src/mastra/tools/develop-story/tracker/jira-adapter.spec.ts` | co-located `node:test` — fake `JiraClient` |
| `package.json` / `package-lock.json` | add the Jira REST client dependency (the only edit outside `tracker/`) — see Technical Constraints for the recommended library |

Naming: lower-`kebab-case` files; exported symbols `camelCase`; types/interfaces `PascalCase` [Source: docs/architecture/concepts/coding-standards.md#naming].

### Testing

- **Framework:** Node's native `node:test` + `node:assert/strict` — **not** Jest/Vitest. Co-located `*.spec.ts`; run via `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) [Source: package.json test script; src/mastra/tools/develop-story/tracker/creds.spec.ts:1-3].
- **No external IO in this story's tests.** The adapter takes an **injected `JiraClient`**; the spec passes a hand-written fake that records calls and returns programmed fixtures (transition lists, issue status, comment lists). No network, no real Jira client, no token. `jira-adapter.ts` must therefore **not** import the Jira-client runtime — only the thin `jira-factory.ts` does (and it is not spec'd), mirroring how `branch-tool.ts` imports `./branch` but `branch.spec.ts` exercises `branch.ts` against a fake `GitRunner` [Source: src/mastra/tools/develop-story/branch.spec.ts; story.8.2 §Testing].
- **Coverage targets (one per IV / key AC):** forced-rejection → log-and-return per method (IV1); only-unrelated-transition → log-and-skip, no `doTransition` (IV2); re-entry edits-or-no-ops — comment update-not-create, transition no-op-when-already-target (IV3); ADF body shape on comment (IV4); plus AC4 `setPriority` no-op and AC8 `openPR` no-op. The GitHub/Bitbucket providers (8.2 / 8.4) and the end-to-end "credentials absent completes" (8.5) are out of scope here.

### Manual Testing Steps

This story ships **library code only** — no running-app surface, no UI, no workflow wiring (`src/mastra/index.ts` untouched, IV5). Manual verification is the build/test gate, not an app walkthrough.

**Prerequisites**:
- `npm install` (now resolving the newly-added Jira REST client dependency).

**Verification Steps**:
- **AC1–8 / IV1–IV4**: run `npm test` → the new `jira-adapter` suite passes (ADF body shape, marker upsert create-then-update, ordered-candidate transition, no-match log-and-skip, transition no-op-when-already-target, post-condition verify, `setPriority` no-op, `openPR` no-op, forced-rejection log-and-return).
- **IV5**: run `./node_modules/.bin/tsc --noEmit` → exit 0; `git status src/mastra/index.ts` → no change; `git diff --stat package.json` → shows only the Jira-client addition.

**Edge Cases / Key Risks**:
- A workflow whose **only available transition is unrelated** (e.g. `To Do` when candidates are `["In Review", …]`) must **leave the issue unchanged** — assert the fake records **zero** `doTransition` calls. This is the core regression the protocol exists to prevent (the LLM-fallback bug) — the ported code must reproduce the strict, no-fallback behaviour.
- A **resumed run** that already posted the `pr-opened` comment must `updateComment` (edit-in-place), never a second `addComment` — assert the fake records exactly one add across two calls.
- A `transitionStatus` whose target status is **already current** must perform **no** `getTransitions`/`doTransition` write (read-before-write no-op).
- `setPriority` must perform **no** Jira write at all (R3-3) — assert zero client calls.
- The token / base URL must **never** appear in any log line (inject the logger; the `nonBlocking` guard logs the error, not the credential).

### Rollback Plan

- **What to revert:** the new files under `src/mastra/tools/develop-story/tracker/` (`jira-adapter.ts`, `jira-factory.ts`, `jira-adapter.spec.ts`) and the Jira-client dependency in `package.json` / `package-lock.json`. **`with-retry.ts` and `tracker-adapter.ts` are shared (merged by 8.1/8.2) — do NOT delete them;** revert only 8.3's small additive edits to them: the `with-retry.ts` prefix parameterization (+ `with-retry.spec.ts` assertion + matching `github:`-qualified ctx at the github-adapter call sites), and the additive `PullRequestRef.issueRef?` field in `tracker-adapter.ts` (one optional field — additive, so reverting is safe and breaks nothing).
- **Revert steps:** revert the PR (delete the new Jira files; `npm install` to drop the Jira client from the lockfile; revert the `with-retry.ts` prefix edit + github call-site ctx edits). `with-retry.ts` itself is shared with the merged 8.2 — **do not** delete it. No migration, no config to undo.
- **Impact of rollback:** none on existing behaviour — nothing imports these modules yet (wiring is 8.5 / Epic 10). `resolveTracker()` keeps returning `noTrackerAdapter` when the `jira` factory is absent (Story 8.1 AC7). The `weatherAgent` composition is unaffected.
- **Rollback complexity:** Simple (revert PR). Purely additive — one new dependency, no shared state touched [Source: epic.8 §"Rollback Plan"].

### Technical Constraints

- **Jira REST client dependency (recommended: `jira.js`).** The epic mandates "Jira via REST + ADF rendering" and lists the Jira client among the **new dependencies** [Source: epic.8 §Existing System Context]. The concrete library is an implementation choice left to this story; the recommended option is **`jira.js`** (`Version3Client` — Jira Cloud REST v3, native ADF comment bodies, transitions API), added at a caret range. Because the adapter depends on the **structural `JiraClient` seam** (not the concrete client), the library is swappable and could alternatively ride `fetch` (like Bitbucket/8.4) with no dependency — but `jira.js` is preferred for ADF + transitions ergonomics. The spec'd core never imports it; only `jira-factory.ts` does [Source: epic.8 §Existing System Context ("Jira via REST + ADF rendering … new dependencies"); story.8.2 §Technical Constraints (seam keeps the runtime out of the core)].
- **TypeScript:** strict ES2022, `moduleResolution: bundler` → **no file extensions on relative imports** in source; `noEmit` (tsc is the type-check gate) [Source: tsconfig.json; docs/architecture/concepts/coding-standards.md#modules--imports].
- **ESM, named exports only**; no default exports, no CommonJS. Import the Jira client via a named import in the factory only [Source: docs/architecture/concepts/coding-standards.md#modules--imports].
- **Type-stripping discipline:** the spec'd `jira-adapter.ts` stays relative-import-free at runtime (inject the client; `import type` only for the 8.1 interface; `import { withRetry, nonBlocking } from './with-retry'` is a sibling import-free module) so `node --experimental-strip-types --test` resolves it without pulling the Jira runtime [Source: src/mastra/tools/develop-story/branch.ts:5-7; src/mastra/tools/develop-story/commit.ts:3-5 (`import type`)].
- **No hard-coded secrets / never log the token** — the token arrives via `TrackerContext.token` (injected, resolved from `resolveTrackerToken`); pass it to the Jira client constructor and never log it [Source: docs/architecture/concepts/coding-standards.md#patterns-to-avoid; src/mastra/tools/develop-story/tracker/creds.ts:13-14].
- **ADR 0001 invariant 2:** the adapter is **never** given to an agent as agent-callable; Jira side-effects run only in deterministic step code (wired in 8.5 / Epic 10) [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 2)].
- **`@mastra/core` API shape is not used here** — this story is a plain provider library (Jira REST + ADF), not a tool/step/agent. No `createTool` wrapper ships in 8.3 (the tool/step wiring is 8.5) [Source: epic.8 §"Stories Breakdown"; adr.0001 invariant 2].
- **R3-3 (priority not auto-set) is a hard requirement, not a TODO** — `setPriority` must remain a no-op even if a later story wants priority sync; changing it requires a project-scheme-aware design, out of this epic [Source: epic.8 §"Story 8.3" + §Risk Mitigation (R3-3)].

### Sequence — a Jira transition (ordered-candidate, no-fallback, verify, non-blocking)

```yaml
title: Story 8.3 — Jira transitionStatus (ordered-candidate, no-fallback, post-condition verify, non-blocking)
type: sequenceDiagram
assumptions: >
  The adapter owns the read-before-write no-op and the post-condition verify (ADR 0001 / protocol
  step 5) — the caller (Story 8.5 stage) invokes the method exactly once. Every Jira call is wrapped
  in withRetry/nonBlocking (FR16/NFR2): a rejection logs-and-returns, never throws. Candidates are an
  ordered list; the FIRST available transition wins (case-insensitive on to.name then name). When no
  candidate matches an available transition the adapter LOGS AND SKIPS — never a fallback (FR14 /
  jira-transition-protocol.md). cloudId/base URL come from the per-run jiraBaseUrl.
```

```mermaid
sequenceDiagram
    participant Stage as Pipeline stage (8.5, calls once)
    participant Ad as jiraAdapter (owns no-op + verify)
    participant REST as Jira REST (transitions + status)

    Stage->>Ad: transitionStatus({ issueRef, candidates })
    Ad->>REST: getIssue(key) → fields.status.name
    alt current status already a candidate
        Ad-->>Stage: no-op return (ADR 0001 read-before-write)
    else transition needed
        Ad->>REST: getTransitions(key)
        REST-->>Ad: transitions[] (to.name / name)
        alt a candidate matches (first in order, case-insensitive)
            Ad->>REST: doTransition({ id: matched.id })
            Ad->>REST: getIssue(key) (post-condition verify, protocol step 5)
            alt status == matched.to.name
                Ad-->>Stage: return (success)
            else mismatch
                Ad-->>Stage: return (logged warning, non-blocking)
            end
        else no candidate matches
            Ad-->>Stage: return (log "Skipping", NO doTransition — FR14, no fallback)
        end
    end
```

**Architectural assumptions:** the adapter is the **single owner** of the read-before-write no-op and the post-condition verify, so the 8.5 stage calls `transitionStatus` exactly once and relies on the adapter's idempotency for resume-safety (ADR 0001 invariant 4). The no-match branch is a **logged skip with no fallback** — the single most important behaviour ported from `jira-transition-protocol.md` (it prevents silently reverting an in-progress issue to a wrong state). Every branch terminates in a plain `return` — no path throws — so a tracker failure logs-and-continues and the pipeline proceeds (FR16 / NFR2).

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-08 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-08 | 1.1 | Review pass — applied fixes (parameterize shared with-retry prefix; postPRComment issue-key resolution + TrackerLogger import; staleness corrections); status → Ready for Development | Review-Story |
| 2026-06-08 | 1.2 | Finalised postPRComment fix via Option B — additive `PullRequestRef.issueRef?` widen (no URL-parsing heuristic); added Task-4 widen sub-task, File Locations row, spec coverage, Rollback note | Review-Story |
| 2026-06-08 | 1.3 | Implemented all 8 tasks: parameterized `with-retry.ts` prefix + qualified github call sites; `toADF`/`adfText`; `JiraClient` seam; marker-keyed ADF upsert; ordered-candidate no-fallback transition protocol port + post-condition verify; mapped/degraded methods; `jira-factory.ts` (jira.js Version3Client); co-located spec (15 cases). `npm test` 157/157, `tsc --noEmit` clean. Status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (`claude-opus-4-8[1m]`) — via `/develop-story` automated pipeline.

### Debug Log References

- `tsc --noEmit` initially failed at `github-adapter.ts:362` (openPR): the additive `PullRequestRef.issueRef?` widen (Task 3) shifted generic inference in the `nonBlocking(...)` call so `T` resolved to the `fn` return `{ url; number }` instead of `PullRequestRef`, making the `{ url: '' } as PullRequestRef` fallback non-assignable. Fixed by pinning the type argument: `nonBlocking<PullRequestRef>(...)`. No behavioural change; backward-compatible.
- Verified jira.js (v4.1.3) API surface before wiring the factory: `issues.getIssue/getTransitions/doTransition`, `issueComments.getComments/addComment/updateComment`. Note: `addComment` takes the ADF doc under the `comment` field; `updateComment` takes it under `body`. Auth config: `{ host, authentication: { oauth2: { accessToken } } }`.

### Completion Notes List

- **Task 1** — Parameterized `with-retry.ts` `nonBlocking` log prefix from the hard-coded `[tracker:github]` to `[tracker:${ctx}]`; updated all 8 GitHub adapter `nonBlocking` call sites to pass `github:`-qualified ctx; extended `with-retry.spec.ts` to assert the parameterized prefix for both `github:` and `jira:` ctx.
- **Task 2** — `toADF(text, marker?)` pure renderer (paragraph + optional trailing marker paragraph) + defensive `adfText(body)` inverse used by the marker search.
- **Task 3** — Minimal structural `JiraClient` seam + local response interfaces (`JiraTransition`/`JiraStatus`/`JiraComment`); additive `PullRequestRef.issueRef?` widen in `tracker-adapter.ts` (Option B, backward-compatible).
- **Task 4** — `makeJiraAdapter` + marker-keyed ADF comment upsert; `postIssueComment`; `postPRComment` reads `pr.issueRef` (warn + no-op when absent — no URL-parse heuristic).
- **Task 5** — Ordered-candidate, no-fallback transition protocol port (read-before-write no-op → getTransitions → first case-insensitive match on `to.name` then `name` → no-match logs-and-skips with NO fallback → post-condition verify warns-and-continues). The `for`/`break` + `if (!matched) return` is the entire guard.
- **Task 6** — `setPriority` deliberate no-op (AC4/R3-3); `closeIssue`→FINALISE, `moveBoard(column)`→single-candidate transition, `signalStart`→In Progress + work-started marker comment; `openPR` logged no-op returning `{ url: '' }`.
- **Task 7** — `jira-factory.ts`: the only jira.js-runtime importer; constructs `Version3Client` and adapts it to `JiraClient`. Not unit-tested (tsc is its gate); NOT wired into `resolveTracker()` defaults or `src/mastra/index.ts` (8.5's job).
- **Task 8** — `jira-adapter.spec.ts` (fake `JiraClient`, zero network): toADF shape, ADF body on comment (IV4), marker upsert create-then-update (IV3), ordered-candidate match (AC2), **no-match → zero doTransition / log-and-skip (IV2 — the core regression guard)**, no-op when already target (IV3), post-condition verify warn, setPriority no-op (AC4), openPR no-op (AC8), postPRComment with/without issueRef (AC1/AC8), mapped methods, unparseable-ref no-op, forced-rejection log-and-return per method (IV1).
- **Verification**: `npm test` → 157/157 pass; `./node_modules/.bin/tsc --noEmit` → exit 0; `git status src/mastra/index.ts` → unchanged (IV5); `git diff --stat package.json` → only the `jira.js` addition.

### File List

**Created:**
- `src/mastra/tools/develop-story/tracker/jira-adapter.ts` — spec'd, Jira-runtime-free core (`toADF`, `adfText`, `JiraClient` seam, `makeJiraAdapter`, transition protocol port)
- `src/mastra/tools/develop-story/tracker/jira-factory.ts` — thin `jiraTrackerFactory` (only jira.js importer; not unit-tested)
- `src/mastra/tools/develop-story/tracker/jira-adapter.spec.ts` — co-located `node:test` suite (fake `JiraClient`)

**Modified:**
- `src/mastra/tools/develop-story/tracker/with-retry.ts` — parameterized `nonBlocking` log prefix to `[tracker:${ctx}]`
- `src/mastra/tools/develop-story/tracker/with-retry.spec.ts` — added provider-qualified prefix assertion
- `src/mastra/tools/develop-story/tracker/github-adapter.ts` — qualified 8 `nonBlocking` ctx args to `github:*`; pinned `nonBlocking<PullRequestRef>` at `openPR`
- `src/mastra/tools/develop-story/tracker/tracker-adapter.ts` — additive `PullRequestRef.issueRef?` field (Option B widen)
- `package.json` / `package-lock.json` — added `jira.js` (`^4.0.6`, resolved 4.1.3)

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
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-08
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.8.3.qa.1.jira-tracker-adapter.md](./story.8.3.qa.1.jira-tracker-adapter.md)
- **Gate File**: [story.8.3.gate.1.jira-tracker-adapter.yml](./story.8.3.gate.1.jira-tracker-adapter.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 8/8 (+ IV1–IV5)
- **Tests Executed**: 157 total (16 new Jira cases + extended with-retry)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Purely additive Jira `TrackerAdapter`; `tsc --noEmit` clean; `src/mastra/index.ts` untouched (IV5). AC7 (factory) intentionally not unit-tested — `tsc` is its gate, mirroring `github-factory.ts`.

## QA Report

[story.8.3.qa.1.jira-tracker-adapter.md](./story.8.3.qa.1.jira-tracker-adapter.md)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
