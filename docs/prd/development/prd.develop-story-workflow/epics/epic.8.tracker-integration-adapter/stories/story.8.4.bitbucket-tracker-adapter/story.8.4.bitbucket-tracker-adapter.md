---
epic: epic.8.tracker-integration-adapter
epic_number: 8
story_number: 4
title: "Bitbucket implementation (REST v2 PRs)"
status: "accepted"
priority: "Low"
prd_source: "prd.develop-story-workflow.md (relative Story 3.4)"
story_type: "backend / provider implementation"
risk_level: "low"
estimated_effort_hours: 4
created: 2026-06-08
updated: 2026-06-08
completed_date: 2026-06-08
pr_number: 84
dependencies:
  - "story.8.1.tracker-adapter-interface (TrackerAdapter interface + TrackerAdapterFactory seam + TrackerContext)"
  - "story.8.2.github-tracker-adapter (shared with-retry.ts — withRetry/nonBlocking guards; whichever provider story lands first creates it)"
  - "epic.6.workspace-provisioning-multi-repo-isolation (repoOwner/repoName state — workspace/repo_slug)"
  - "story.6.4.credential-resolver (tracker-token via resolveTrackerToken — consumed by 8.1's resolveTracker)"
github_issue: 79
---

# Story 8.4: Bitbucket implementation (REST v2 PRs)

| Field | Value |
|-------|-------|
| GitHub Issue | [#79](https://github.com/Gamaroff/syntact/issues/79) |
| Parent Epic | [#44](https://github.com/Gamaroff/syntact/issues/44) |
| Depends on | Story 8.1 (`TrackerAdapter` interface), Story 8.2/8.3 (shared `with-retry.ts`) |

## Status

accepted

**Review**: ✅ All review recommendations from `story.8.4.review.1.bitbucket-tracker-adapter.md` implemented 2026-06-08
**Development**: ✅ Implemented 2026-06-08 — all 7 tasks complete; 8 new unit tests + full suite (165) green; `tsc --noEmit` clean; IV4 verified (no change to `index.ts` / `package.json`)
**QA**: ✅ Gate PASS (100/100) — `story.8.4.gate.1.bitbucket-tracker-adapter.yml`
**Accepted**: ✅ 2026-06-08 — DoD verified (`story.8.4.dod.1.bitbucket-tracker-adapter.md`); PR #84

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 7/7 met (+ 4/4 IVs) — 100% traceability coverage
✅ **Unit Tests:** 8 new co-located `node:test` cases; full suite 165/165 green; `tsc --noEmit` clean
✅ **PR Review:** PR #84 → epic branch; QA gate PASS is the pipeline review signal
✅ **Documentation:** Dev Agent Record + Change Log updated
✅ **Security Review:** PASS — token sent only as a `Bearer` header, never logged (asserted in-test); no hardcoded secrets
✅ **Compliance Review:** N/A — internal provider library (no PII/GDPR/PCI/WCAG surface)
✅ **NFRs:** Security / Performance / Reliability / Maintainability all PASS

**Detailed Verification Log:** See [story.8.4.dod.1.bitbucket-tracker-adapter.md](./story.8.4.dod.1.bitbucket-tracker-adapter.md).

**Story marked as ACCEPTED on:** 2026-06-08

## Story

**As a** workflow author,
**I want** a Bitbucket `TrackerAdapter` implementation,
**so that** runs against Bitbucket repos can open PRs and post PR comments.

## Acceptance Criteria

Transcribed from epic 8 §"Story 8.4" (the epic states one compound Given/When/Then; it is split into discrete, testable criteria here without changing meaning) [Source: docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/epic.8.tracker-integration-adapter.md#story-84].

1. **Given** a resolved Bitbucket tracker with `repoOwner` (Bitbucket **workspace**) / `repoName` (**repo_slug**) from state, **when** `openPR` runs, **then** it creates a pull request via **`fetch`** against the **Bitbucket REST v2** endpoint (`POST /2.0/repositories/{workspace}/{repo_slug}/pullrequests`) — **no new dependency** (Bitbucket rides the global `fetch`, unlike GitHub/octokit and Jira) — and returns a `PullRequestRef { url, number }` [Source: epic.8 §"Story 8.4" ("openPR … via `fetch` against Bitbucket REST v2"); epic.8 §Existing System Context ("Bitbucket via REST v2 over `fetch`… no new dependency"); story.8.1 §API/Interface Specification (PullRequestRef)].
2. `openPR` is **idempotent on a pre-existing open PR for the branch** (ADR 0001): before creating, it lists open PRs for the `head`→`base` pair (`GET …/pullrequests?state=OPEN`) and, if one exists, **returns its ref without creating a duplicate** [Source: story.8.1 §API/Interface Specification ("Idempotent on a pre-existing open PR for the branch"); adr.0001 invariant 4].
3. `postPRComment` is a **marker-keyed upsert** on the PR (ADR 0001): it lists the PR's comments (`GET …/pullrequests/{id}/comments`), finds the comment whose `content.raw` contains the per-purpose marker token, **edits it in place** (`PUT …/comments/{comment_id}`) if found, else **creates** it (`POST …/comments`) — never appending a duplicate. Comment bodies are sent as **markdown** via `content.raw` (Bitbucket renders markdown natively — **no ADF**, contrast Jira/8.3) [Source: adr.0001 invariant 4 ("marker-keyed upsert (edit-in-place, never duplicate)"); story.8.1 §API/Interface Specification (MarkerComment); Bitbucket Cloud REST v2 — comment `content.raw` is markdown].
4. Interface methods that are **not in Bitbucket/8.4 scope** are **safely degraded without throwing** — each logs at debug and resolves, satisfying the full `TrackerAdapter` interface: `transitionStatus`, `moveBoard`, `closeIssue`, `setPriority`, `signalStart`, and `postIssueComment` are **logged no-ops**. The epic scopes 8.4 to **`openPR` + `postPRComment` only**; Bitbucket-Cloud issue-tracker / board transitions are out of this epic's scope [Source: epic.8 §"Story 8.4" scope ("openPR and postPRComment are implemented"); epic.8 §"Stories Breakdown" ("8.4 Bitbucket implementation (REST v2 PRs)"); story.8.1 §API/Interface Specification (full method set must be satisfied)].
5. Every call is wrapped in **`withRetry`** (bounded retry — NFR2) and is **non-blocking** (FR16): a forced failure **logs and returns** without throwing — `openPR` returns a fallback `{ url: '' }`, `postPRComment` returns `void` — so a tracker failure never halts the pipeline [Source: epic.8 §"Story 8.4" Integration Verification ("a forced failure is non-blocking (logs and returns without throwing)"); epic.8 §Risk Mitigation (FR16 / NFR2)].
6. The Bitbucket token from `TrackerContext.token` is sent as an **`Authorization: Bearer <token>` header**; the token is **never logged** (the `nonBlocking` guard logs the error, not the credential) [Source: docs/architecture/concepts/coding-standards.md#patterns-to-avoid; src/mastra/tools/develop-story/tracker/creds.ts:13-14; Bitbucket Cloud REST — Bearer access-token auth].
7. The adapter is exposed to `resolveTracker()` (Story 8.1) as a **`TrackerAdapterFactory`** keyed `'bitbucket'`, constructing its `fetch`-based client from `ctx.token` + `repoOwner` / `repoName`; the adapter is **never** given to an agent as agent-callable (ADR 0001 invariant 2 — tracker side-effects run only in deterministic step code) [Source: story.8.1 §API/Interface Specification (TrackerAdapterFactory seam); adr.0001 invariant 2].

**Integration Verification:**

- **IV1:** A forced failure (inject a client whose method rejects) **logs and returns without throwing** for `openPR` and `postPRComment` — and for every degraded no-op method (FR16 / NFR2).
- **IV2:** `openPR` against a **pre-existing-open-PR fixture** returns the existing ref and records **zero** create (`POST pullrequests`) calls (AC2 idempotency).
- **IV3:** A **re-run of `postPRComment` against an already-commented fixture** calls `PUT …/comments/{id}` (update-in-place), **not** a second `POST …/comments` — exactly one create across two calls (ADR 0001 marker upsert).
- **IV4:** `./node_modules/.bin/tsc --noEmit` is clean; existing workflows / the `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** purely additive — the Bitbucket provider files only; **no new dependency** (rides `fetch`). Nothing imports them until 8.5 wiring; `resolveTracker()` still defaults to the no-tracker / log-only adapter when the `bitbucket` factory is not registered (Story 8.1 contract) [Source: epic.8 §"Rollback Plan"; story.8.1 AC7].

## Tasks / Subtasks

> Detailed implementation guide: [story.8.4.plan.bitbucket-tracker-adapter.md](story.8.4.plan.bitbucket-tracker-adapter.md)

- [x] **Task 1: Reuse the shared `with-retry.ts` guard (already exists)** (AC: 5)
  - [x] `withRetry<T>(fn, opts?)` (bounded attempts, default 2; small backoff) and `nonBlocking(fn, log, ctx, fallback)` (catch + log via injected logger + return fallback — the single "log-and-continue" seam, FR16) **already live** in `src/mastra/tools/develop-story/tracker/with-retry.ts`, created by **Story 8.2 (merged PR #82)** and reused by 8.3. This module is **shared with Stories 8.2 / 8.3** — 8.4 **reuses** it as-is; do **not** fork a second copy or re-create it [Source: src/mastra/tools/develop-story/tracker/with-retry.ts (created by story 8.2); story.8.2 Task 1 + story.8.3 Task 1 (with-retry.ts contract)]
  - [x] Keep this module **relative-import-free** (logger injected) so it and its co-located spec run under `node --experimental-strip-types --test` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7; src/mastra/tools/develop-story/tracker/creds.ts:4-9]
- [x] **Task 2: Define the injectable Bitbucket client seam (`BitbucketClient`)** (AC: 1, 3, 6, 7; IV4)
  - [x] In `src/mastra/tools/develop-story/tracker/bitbucket-adapter.ts`, declare a **minimal structural `BitbucketClient` interface** covering only the surface the adapter uses: `listOpenPullRequests`, `createPullRequest`, `listPRComments`, `createPRComment`, `updatePRComment`. The adapter depends on this interface (injected), **not** on a concrete HTTP client — so the spec injects a fake and `bitbucket-adapter.ts` performs **no real `fetch`**, keeping the spec IO-free and type-strippable [Source: src/mastra/tools/develop-story/branch.ts:18-24 (injected `GitRunner` seam); src/mastra/tools/develop-story/tracker/creds.ts:4-9 (inject collaborator, don't import); story.8.2 Task 2 / story.8.3 Task 3 (structural client seam)]
  - [x] Type the Bitbucket REST v2 responses 8.4 needs with local `interface`s and cast the parsed result (PR: `{ id: number; links: { html: { href: string } } }`; PR list: `{ values: BitbucketPr[] }`; comment: `{ id: number; content: { raw: string } }`; comment list: `{ values: BitbucketComment[] }`) [Source: docs/architecture/concepts/coding-standards.md#tools; Bitbucket Cloud REST v2 pullrequests + comments response shapes]
- [x] **Task 3: Implement `openPR` — create-or-return (idempotent)** (AC: 1, 2, 5; IV2)
  - [x] `listOpenPullRequests({ head, base })` first; the seam returns **only** PRs matching the `head`→`base` pair (the `head`→`base` filtering happens inside the seam/factory via `source.branch.name` / `destination.branch.name` — `BitbucketPr` carries no branch fields, so the adapter does **not** filter). If the result is non-empty, return `values[0]`'s `PullRequestRef { url: pr.links.html.href, number: pr.id }` **without** creating (idempotent — ADR 0001) [Source: story.8.1 §API/Interface Specification ("idempotent on a pre-existing open PR"); adr.0001 invariant 4]
  - [x] Else call the seam method `createPullRequest({ title, body, head, base })` and return the new ref. The `BitbucketClient` seam stays **flat/provider-agnostic** (`head`/`base`, `body`) — symmetric with the 8.2/8.3 seams; the **factory** (Task 6) is the only module that translates to Bitbucket's wire shape (`head`→`source.branch.name`, `base`→`destination.branch.name`, `body`→`description`) when it performs the real `fetch` [Source: Bitbucket Cloud REST v2 `POST …/pullrequests` body shape; story.8.1 §API/Interface Specification (openPR args); story.8.2 Task 2 / story.8.3 Task 3 (provider-agnostic seam, factory translates)]
  - [x] Wrap the method body in the Task-1 `nonBlocking` guard with fallback `{ url: '' }` so a rejected REST call logs-and-returns (FR16) [Source: epic.8 §"Story 8.4" Integration Verification ("a forced failure is non-blocking")]
- [x] **Task 4: Implement `postPRComment` — marker-keyed markdown upsert** (AC: 3, 5; IV3)
  - [x] `listPRComments(prId)`, find the comment whose `content.raw` contains the per-purpose marker token (e.g. `tracker:pr-opened`); `updatePRComment(prId, commentId, body)` it in place (re-rendered markdown + marker) if found, else `createPRComment(prId, body)`. Never append a duplicate (ADR 0001) [Source: adr.0001 invariant 4 ("marker-keyed upsert"); story.8.1 §API/Interface Specification (MarkerComment)]
  - [x] Send the body as **markdown** via `{ content: { raw } }` — Bitbucket renders markdown natively, so **no ADF** is needed (the marker token is appended to `content.raw` so the upsert finds it on re-entry; the match is on `content.raw`, which preserves the token regardless of render) [Source: Bitbucket Cloud REST v2 comment `content.raw` (markdown); epic.8 §Existing System Context ("Bitbucket via REST v2 over `fetch`")]
  - [x] Wrap the method body in the Task-1 `nonBlocking` guard (fallback `undefined`/void) so a rejected REST call logs-and-returns (FR16) [Source: epic.8 §"Story 8.4" Integration Verification]
- [x] **Task 5: Implement the degraded no-op methods** (AC: 4; IV1)
  - [x] `transitionStatus`, `moveBoard`, `closeIssue`, `setPriority`, `signalStart`, `postIssueComment`: each is a **logged no-op** — log at debug ("Bitbucket adapter: <method> not in 8.4 scope — no-op") and resolve, satisfying the `TrackerAdapter` interface without throwing. The epic scopes 8.4 to `openPR` + `postPRComment` only [Source: epic.8 §"Story 8.4" scope; story.8.1 §API/Interface Specification (full method set must be satisfied); adr.0001 invariant 4 (a trivially-idempotent no-op converges on re-entry)]
  - [x] Document each degraded method in the story/plan as an explicit 8.5-wiring seam so a later story knows Bitbucket signals progress via PR comments only, not board/transition moves [Source: epic.8 §"Stories Breakdown" (8.5 wiring); story.8.3 Task 6 (mapped/degraded precedent)]
- [x] **Task 6: Register the `bitbucket` factory** (AC: 6, 7)
  - [x] Export a `bitbucketTrackerFactory: TrackerAdapterFactory` (`(ctx: TrackerContext) => TrackerAdapter`) that constructs the real `fetch`-based Bitbucket client from `ctx.token` (Bearer header) + `ctx.repoOwner` (workspace) / `ctx.repoName` (repo_slug), adapts it to `BitbucketClient`, and returns `makeBitbucketAdapter(client, ctx)`. This thin factory is the **only** module that performs real `fetch` — mirroring `github-factory.ts` (8.2) / `jira-factory.ts` (8.3) [Source: story.8.2 Task 6 / story.8.3 Task 7 (factory pattern); src/mastra/tools/develop-story/branch-tool.ts (thin wrapper); story.8.1 §API/Interface Specification (TrackerAdapterFactory)]
  - [x] Do **not** wire the factory into `resolveTracker()`'s default `factories` map or `src/mastra/index.ts` here — registration into the pipeline is Story 8.5 / global Epic 10. This story ships the factory as an importable value only (IV4: `src/mastra/index.ts` untouched) [Source: epic.8 §"Stories Breakdown" (8.5 wiring); story.8.1 §Data Models ("Wiring … is the consuming epic's job")]
- [x] **Task 7: Co-located unit tests (`node:test`) + verification** (AC: 1–7; IV1–IV4)
  - [x] `src/mastra/tools/develop-story/tracker/bitbucket-adapter.spec.ts` driving `makeBitbucketAdapter` with a **fake `BitbucketClient`** (records calls; programmable return values) across: `openPR` create on a no-PR fixture; `openPR` returns existing ref + zero create on a pre-existing-open-PR fixture (IV2); `postPRComment` marker upsert create-then-update on re-entry (IV3); markdown `content.raw` body shape; degraded no-ops perform zero client calls (AC4); forced rejection → logs-and-returns for `openPR` (fallback `{ url: '' }`) and `postPRComment` (IV1) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3-9 (inject stub pattern); story.8.2 Task 7 / story.8.3 Task 8 (fake-client assertion pattern)]
  - [x] `with-retry.spec.ts` **already ships with Story 8.2** (PR #82) — rely on the existing suite; do **not** add a second copy (N/A: 8.4 does not create `with-retry.ts`) [Source: story.8.2 Task 7 (with-retry.spec.ts); src/mastra/tools/develop-story/tracker/with-retry.ts]
  - [x] Import units under test with the `.ts` extension (`from './bitbucket-adapter.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3]
  - [x] Run `npm test` (all specs green incl. the new Bitbucket suite) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change (IV4) [Source: epic.8 §"Story 8.4" Integration Verification]

## Dev Notes

### Previous Story Insights

This story **builds directly on Story 8.1** (the interface) and is a **parallel sibling of Stories 8.2 (GitHub) / 8.3 (Jira)** — all three depend only on 8.1 and share the `with-retry.ts` guard. Bitbucket is the **simplest** of the three providers (only two meaningful methods; no GraphQL board, no ADF, no transition protocol):

- **The interface is the contract — implement, don't redefine.** `makeBitbucketAdapter` returns a value satisfying `TrackerAdapter` (Story 8.1's `tracker-adapter.ts`): `readonly provider: 'bitbucket'` plus the eight async methods. Only `openPR` / `postPRComment` carry real behaviour; the other six are degraded no-ops (AC4). The idempotency JSDoc on each interface method **is** the spec this story's IV2/IV3 verify [Source: story.8.1.tracker-adapter-interface.md §API/Interface Specification; adr.0001 invariant 4].
- **Plug into the `TrackerAdapterFactory` seam.** Story 8.1 left `factories?: Partial<Record<'github'|'jira'|'bitbucket', TrackerAdapterFactory>>` as the single injection point and `noTrackerAdapter` as the fallback. 8.4 provides the `'bitbucket'` factory; it does **not** touch `resolve-tracker.ts` (the wiring that registers the factory is 8.5) [Source: story.8.1.plan.tracker-adapter-interface.md Task 2+4 (`resolveTracker` factories map); story.8.1 AC7].
- **Token + workspace/slug are resolved upstream.** `resolveTracker()` resolves the tracker token via `resolveTrackerToken` and passes it (plus `repoOwner` / `repoName`) into the factory as `TrackerContext`. The factory is only reached when the token is non-null (Story 8.1 falls back to `noTrackerAdapter` on a null token), so `bitbucketTrackerFactory` can assume a usable token + workspace/slug [Source: src/mastra/tools/develop-story/tracker/creds.ts:11-25; story.8.1.plan Task 2+4; src/mastra/workflows/develop-story/state.ts:6-17 (repoOwner/repoName)].
- **`with-retry.ts` is shared — coordinate, do not double-create.** 8.2 Task 1 introduces `src/mastra/tools/develop-story/tracker/with-retry.ts` (`withRetry` + `nonBlocking`); 8.3 reuses it. 8.4 needs the same module. **Whichever provider story merges first creates it; the others reuse it.** If 8.4 is developed before 8.2/8.3 merge, create `with-retry.ts` with the exact contract in 8.2's plan (so the later merge is a no-op / trivial conflict). The only provider-specific touch is the log-prefix, passed via the `ctx` arg — the shared module needs no per-provider edit [Source: story.8.2.plan §Task 1; story.8.3.plan §Task 1; grep confirms no `withRetry` symbol exists today].
- **Injectable-collaborator + relative-import-free pattern (mirror it).** `creds.ts`, `auth/git-auth.ts`, and `branch.ts` all **inject** their collaborator and define error types locally, so their co-located `.spec.ts` run under Node's native type-stripping runner. Apply the same to `bitbucket-adapter.ts` — inject `BitbucketClient`, perform no real `fetch` in the spec'd core module [Source: src/mastra/tools/develop-story/branch.ts:5-24; src/mastra/tools/develop-story/auth/git-auth.ts:4-7].
- **Blocking vs non-blocking contrast (do not copy the throwing path).** `resolveGitAuth` **throws** on a missing git token (clone/push is blocking). The tracker side is the opposite: every Bitbucket call is **non-blocking** (FR16) — a failure logs and returns. Route every method through the Task-1 `nonBlocking` guard; never let a `fetch` rejection escape [Source: src/mastra/tools/develop-story/auth/git-auth.ts:44-56 (throws) vs src/mastra/tools/develop-story/tracker/creds.ts:11-25 (returns null); epic.8 §Risk Mitigation (FR16)].

### Data Models / State & Inputs

This story **reads** existing state/inputs; it adds no schema fields:

- `repoOwner` / `repoName` are parsed onto state by Epic 6 provisioning. For Bitbucket they map to the **workspace** and **repo_slug** URL segments (`/2.0/repositories/{workspace}/{repo_slug}/…`); the adapter reads them from `TrackerContext` [Source: src/mastra/workflows/develop-story/state.ts:6-17 (repoOwner, repoName); src/mastra/workflows/develop-story/repo-url.ts:29-42 (owner/name parsed from the URL path — for `bitbucket.org` these are workspace/slug)].
- `repoUrl` host `bitbucket.org` is what `detectProvider()` (8.1) keys off to select `'bitbucket'` (there is no `bitbucketBaseUrl` input — contrast Jira's `jiraBaseUrl`) [Source: src/mastra/workflows/develop-story/repo-url.ts:60-69 (`bitbucket.org` → bitbucket); story.8.1 §Detection logic].
- `TrackerContext` (introduced minimal in 8.1: `{ token; repoOwner?; repoName?; jiraBaseUrl?; logger? }`) already carries `token` + `repoOwner` + `repoName` — this story needs **no widening** (contrast 8.2, which may add `projectBoardNumber`) [Source: story.8.1.plan Task 1; story.8.2 §Data Models].

### API / Interface Specification

**Bitbucket REST v2 client (injected behind a structural `BitbucketClient` seam):**

```ts
// Local response shapes (cast the parsed REST result — coding-standards#tools):
interface BitbucketPr { id: number; links: { html: { href: string } } }
interface BitbucketComment { id: number; content: { raw: string } }

export interface BitbucketClient {
  listOpenPullRequests(input: { head: string; base: string }): Promise<{ values: BitbucketPr[] }>;
  createPullRequest(input: {
    title: string; body: string; head: string; base: string;
  }): Promise<BitbucketPr>;
  listPRComments(prId: number): Promise<{ values: BitbucketComment[] }>;
  createPRComment(prId: number, raw: string): Promise<{ id: number }>;
  updatePRComment(prId: number, commentId: number, raw: string): Promise<unknown>;
}
```

> Keep the interface **minimal** — only the methods actually called. The concrete REST responses are wider; the structural subset keeps the spec free of any HTTP runtime and keeps `tsc` honest. The fake in the spec implements exactly this shape [Source: story.8.2 Task 2 / story.8.3 Task 3 (minimal structural client); src/mastra/tools/develop-story/branch.ts:18-24].

**Bitbucket REST v2 endpoints (the factory's `fetch` wiring — AC1/AC3/AC6):**

| Operation | Method + path | Notes |
| --- | --- | --- |
| List open PRs | `GET /2.0/repositories/{workspace}/{repo_slug}/pullrequests?state=OPEN` | filter to `head`→`base` by `source.branch.name` / `destination.branch.name` |
| Create PR | `POST /2.0/repositories/{workspace}/{repo_slug}/pullrequests` | body `{ title, description, source:{branch:{name:head}}, destination:{branch:{name:base}} }` |
| List PR comments | `GET /2.0/repositories/{workspace}/{repo_slug}/pullrequests/{id}/comments` | each `values[].content.raw` is markdown |
| Create PR comment | `POST …/pullrequests/{id}/comments` | body `{ content: { raw } }` |
| Update PR comment | `PUT …/pullrequests/{id}/comments/{comment_id}` | body `{ content: { raw } }` |

All requests carry `Authorization: Bearer <ctx.token>` and `Content-Type: application/json`; the base URL is `https://api.bitbucket.org` (Bitbucket Cloud) [Source: Bitbucket Cloud REST v2 — `pullrequests` + `comments`; epic.8 §Existing System Context ("Bitbucket via REST v2 over `fetch`")].

**Marker-keyed comment upsert (ADR 0001 invariant 4):**

- Each purpose has a stable marker, **supplied by the caller** (the 8.5 wiring) via `MarkerComment.marker` — e.g. the 8.1 interface example `<!-- tracker:pr-opened -->`. The adapter does not choose the marker's form; it appends `marker` to `content.raw`, then `listPRComments` → finds the first comment whose `content.raw` **includes** that marker as a substring → `updatePRComment` (edit-in-place) → else `createPRComment`. Because the match is a substring of the stored `content.raw`, the marker's render form (HTML-comment vs plain token) is irrelevant. This makes a resumed run **converge** (edit) rather than **duplicate** (append) [Source: adr.0001 invariant 4; src/mastra/tools/develop-story/tracker/tracker-adapter.ts (MarkerComment — caller-supplied marker)].

**Non-blocking + bounded retry (FR16 / NFR2):**

- `withRetry(fn, { attempts: 2 })` — retry transient failures up to the bound; on exhaustion the outer `nonBlocking` guard catches.
- `nonBlocking(fn, log, ctx, fallback)` — every adapter method passes through it: `try { return await fn() } catch (e) { log.warn?.(…); return fallback }`. The logger is injected (`ctx.logger`); **never log the token**. `openPR` fallback is `{ url: '' }`; `postPRComment` / the degraded no-ops resolve to `void` [Source: story.8.2.plan §Task 1 (with-retry contract); epic.8 §Enhancement Details ("bounded `withRetry`")].

### File Locations

New files (co-located in the existing `tracker/` dir next to `creds.ts` + 8.1's `tracker-adapter.ts` / `resolve-tracker.ts`) [Source: src/mastra/tools/develop-story/tracker/ listing; docs/architecture/concepts/source-tree.md]:

| File | Purpose |
| --- | --- |
| `src/mastra/tools/develop-story/tracker/bitbucket-adapter.ts` | `makeBitbucketAdapter(client, ctx)` + `BitbucketClient` structural seam + `openPR` create-or-return + marker-keyed comment upsert + degraded no-ops (core, spec'd, HTTP-runtime-free) |
| `src/mastra/tools/develop-story/tracker/bitbucket-factory.ts` | `bitbucketTrackerFactory: TrackerAdapterFactory` — constructs the real `fetch`-based client from workspace/slug + Bearer token, adapts to `BitbucketClient` (the only module performing real `fetch`; not unit-tested) |
| `src/mastra/tools/develop-story/tracker/with-retry.ts` | `withRetry` + `nonBlocking` — **shared with 8.2 / 8.3**; created by whichever provider story lands first, reused by the others |
| `src/mastra/tools/develop-story/tracker/bitbucket-adapter.spec.ts` | co-located `node:test` — fake `BitbucketClient` |

**No `package.json` edit** — Bitbucket rides the global `fetch`, so this story adds **no new dependency** (the single cleanest provider story) [Source: epic.8 §Existing System Context ("Bitbucket rides `fetch` with no new dependency")].

Naming: lower-`kebab-case` files; exported symbols `camelCase`; types/interfaces `PascalCase` [Source: docs/architecture/concepts/coding-standards.md#naming].

### Testing

- **Framework:** Node's native `node:test` + `node:assert/strict` — **not** Jest/Vitest. Co-located `*.spec.ts`; run via `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) [Source: package.json test script; src/mastra/tools/develop-story/tracker/creds.spec.ts:1-3].
- **No external IO in this story's tests.** The adapter takes an **injected `BitbucketClient`**; the spec passes a hand-written fake that records calls and returns programmed fixtures (PR lists, comment lists). No network, no real `fetch`, no token. `bitbucket-adapter.ts` must therefore perform **no real `fetch`** — only the thin `bitbucket-factory.ts` does (and it is not spec'd), mirroring how `branch-tool.ts` imports `./branch` but `branch.spec.ts` exercises `branch.ts` against a fake `GitRunner` [Source: src/mastra/tools/develop-story/branch.spec.ts; story.8.2 §Testing].
- **Coverage targets (one per IV / key AC):** `openPR` create on no-PR fixture (AC1); `openPR` returns existing ref + zero create on pre-existing-PR fixture (IV2); `postPRComment` marker upsert — create-then-update on re-entry, exactly one create (IV3); markdown `content.raw` body shape (AC3); degraded no-ops record zero client calls (AC4); forced-rejection → log-and-return for `openPR` (fallback `{ url: '' }`) and `postPRComment` (IV1). The GitHub/Jira providers (8.2 / 8.3) and the end-to-end "credentials absent completes" (8.5) are out of scope here.

### Manual Testing Steps

This story ships **library code only** — no running-app surface, no UI, no workflow wiring (`src/mastra/index.ts` untouched, IV4). Manual verification is the build/test gate, not an app walkthrough.

**Prerequisites**:
- `npm install` (no new dependency is added by this story — Bitbucket rides `fetch`).

**Verification Steps**:
- **AC1–7 / IV1–IV3**: run `npm test` → the new `bitbucket-adapter` suite passes (`openPR` create, `openPR` idempotent-return, marker upsert create-then-update, markdown body shape, degraded no-ops, forced-rejection log-and-return).
- **IV4**: run `./node_modules/.bin/tsc --noEmit` → exit 0; `git status src/mastra/index.ts` → no change; `git diff --stat package.json` → **no change** (no dependency added).

**Edge Cases / Key Risks**:
- A **resumed run** that already posted the `pr-opened` comment must `updatePRComment` (edit-in-place), never a second `createPRComment` — assert the fake records exactly one create across two calls.
- An `openPR` where an **open PR already exists** for the branch pair must return the existing ref and record **zero** `createPullRequest` calls (idempotency — the key regression to guard).
- The degraded no-op methods (`transitionStatus`, `moveBoard`, `closeIssue`, `setPriority`, `signalStart`, `postIssueComment`) must perform **no** client call and **never throw** — assert zero recorded calls.
- The token must **never** appear in any log line (inject the logger; the `nonBlocking` guard logs the error, not the credential).

### Rollback Plan

- **What to revert:** the new files under `src/mastra/tools/develop-story/tracker/` (`bitbucket-adapter.ts`, `bitbucket-factory.ts`, the `bitbucket-adapter.spec.ts`, and — **only if 8.4 created it** — `with-retry.ts` + `with-retry.spec.ts`).
- **Revert steps:** revert the PR (delete the new files). **No dependency to drop** (Bitbucket rides `fetch`). If `with-retry.ts` is shared with an already-merged 8.2/8.3, **do not** delete it. No migration, no config, no constructor edit to undo.
- **Impact of rollback:** none on existing behaviour — nothing imports these modules yet (wiring is 8.5 / Epic 10). `resolveTracker()` keeps returning `noTrackerAdapter` when the `bitbucket` factory is absent (Story 8.1 AC7). The `weatherAgent` composition is unaffected.
- **Rollback complexity:** Simple (revert PR). Purely additive — **no new dependency**, no shared state touched [Source: epic.8 §"Rollback Plan"].

### Technical Constraints

- **No new dependency — use the global `fetch`.** The epic mandates "Bitbucket via REST v2 over `fetch`" and explicitly states it "rides `fetch` with no new dependency" (contrast GitHub/octokit and Jira/jira.js). Node ≥22.13 ships a global `fetch`; do **not** add an HTTP client [Source: epic.8 §Existing System Context; package.json engines (`node >=22.13.0`)].
- **TypeScript:** strict ES2022, `moduleResolution: bundler` → **no file extensions on relative imports** in source; `noEmit` (tsc is the type-check gate) [Source: tsconfig.json; docs/architecture/concepts/coding-standards.md#modules--imports].
- **ESM, named exports only**; no default exports, no CommonJS [Source: docs/architecture/concepts/coding-standards.md#modules--imports].
- **Type-stripping discipline:** the spec'd `bitbucket-adapter.ts` stays relative-import-free at runtime (inject the client; `import type` only for the 8.1 interface; `import { withRetry, nonBlocking } from './with-retry'` is a sibling import-free module) so `node --experimental-strip-types --test` resolves it without any HTTP runtime [Source: src/mastra/tools/develop-story/branch.ts:5-7; src/mastra/tools/develop-story/commit.ts:3-5 (`import type`)].
- **No hard-coded secrets / never log the token** — the token arrives via `TrackerContext.token` (injected, resolved from `resolveTrackerToken`); send it as a Bearer header from the factory and never log it [Source: docs/architecture/concepts/coding-standards.md#patterns-to-avoid; src/mastra/tools/develop-story/tracker/creds.ts:13-14].
- **ADR 0001 invariant 2:** the adapter is **never** given to an agent as agent-callable; Bitbucket side-effects run only in deterministic step code (wired in 8.5 / Epic 10) [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 2)].
- **`@mastra/core` API shape is not used here** — this story is a plain provider library (Bitbucket REST over `fetch`), not a tool/step/agent. No `createTool` wrapper ships in 8.4 (the tool/step wiring is 8.5) [Source: epic.8 §"Stories Breakdown"; adr.0001 invariant 2].
- **8.4 scope is `openPR` + `postPRComment` only** — Bitbucket-Cloud issue-tracker / board transitions are not in this epic. The other six interface methods are deliberate degraded no-ops, not TODOs to fill in this story [Source: epic.8 §"Story 8.4" scope].

### Sequence — openPR (idempotent create-or-return, non-blocking) + postPRComment (marker upsert)

```yaml
title: Story 8.4 — Bitbucket openPR (create-or-return) + postPRComment (marker upsert), non-blocking
type: sequenceDiagram
assumptions: >
  The adapter owns idempotency (ADR 0001 invariant 4) — the caller (Story 8.5 stage) invokes each
  method exactly once. Every Bitbucket call is wrapped in withRetry/nonBlocking (FR16/NFR2): a
  rejection logs-and-returns, never throws (openPR fallback { url: '' }, postPRComment void). openPR
  lists open PRs first and returns the existing ref if one matches head→base (no duplicate create).
  postPRComment lists comments and edits-in-place the marker-keyed comment if present, else creates.
  workspace/repo_slug come from repoOwner/repoName state; the token is a Bearer header (never logged).
```

```mermaid
sequenceDiagram
    participant Stage as Pipeline stage (8.5, calls once)
    participant Ad as bitbucketAdapter (owns idempotency)
    participant REST as Bitbucket REST v2 (fetch)

    Stage->>Ad: openPR({ head, base, title, body })
    Ad->>REST: GET pullrequests?state=OPEN
    alt an open PR for head→base exists
        Ad-->>Stage: return existing ref (no create — ADR 0001)
    else none
        Ad->>REST: POST pullrequests
        Ad-->>Stage: return new ref
    end

    Stage->>Ad: postPRComment({ pr, marker, body })
    Ad->>REST: GET pullrequests/{id}/comments
    alt comment with marker exists
        Ad->>REST: PUT comments/{commentId} (edit-in-place)
    else none
        Ad->>REST: POST comments (create)
    end
    Ad-->>Stage: return (non-blocking; any REST rejection logs-and-returns)
```

**Architectural assumptions:** the adapter is the **single owner** of idempotency — the 8.5 stage calls `openPR` / `postPRComment` exactly once and relies on the list-before-write checks for resume-safety (ADR 0001 invariant 4). Every branch terminates in a plain `return` — no path throws — so a tracker failure logs-and-continues and the pipeline proceeds (FR16 / NFR2). Bitbucket is comment-and-PR only: status/board signalling that GitHub/Jira do via transitions is a degraded no-op here.

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-08 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-08 | 1.1 | Review passed (9/10) — applied 4 fixes (createPullRequest seam, stale with-retry claim, marker-form wording, idempotency-match location); status → Ready for Development | Review-Story |
| 2026-06-08 | 1.2 | Implemented all 7 tasks — `bitbucket-adapter.ts` (openPR create-or-return, postPRComment marker upsert, 6 degraded no-ops) + `bitbucket-factory.ts` (only fetch module; owns head→base filter) + `bitbucket-adapter.spec.ts` (8 tests). Full suite 165 green; `tsc --noEmit` clean; IV4 verified. Status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (`claude-opus-4-8`) — via `/develop-story` automated pipeline (Step 3).

### Debug Log References

- `npm test` (full suite): **165 passed / 0 failed** — includes the new 8-test `bitbucket-adapter` suite.
- `./node_modules/.bin/tsc --noEmit`: **exit 0** (one type error caught + fixed mid-run — the `nonBlocking` fallback `{ url: '' }` required pinning the generic to `nonBlocking<PullRequestRef>` since `PullRequestRef.number` is optional).
- IV4: `git status src/mastra/index.ts` → no change; `git diff --stat package.json` → no change (no new dependency — Bitbucket rides global `fetch`).

### Completion Notes List

- **Implemented all 7 tasks.** `with-retry.ts` was reused as-is (already merged by Story 8.2, PR #82) — not re-created; no `with-retry.spec.ts` added.
- **`bitbucket-adapter.ts`** (spec'd, HTTP-runtime-free core): structural `BitbucketClient` seam + local `BitbucketPr` / `BitbucketComment` shapes; `openPR` create-or-return idempotency (AC1/AC2/IV2); `postPRComment` marker-keyed markdown `content.raw` upsert (AC3/IV3); six degraded no-ops (AC4/IV1). Every in-scope method routes through `nonBlocking(withRetry(...), log, 'bitbucket:<method>', fallback)` (FR16/NFR2).
- **`bitbucket-factory.ts`** (the only real-`fetch` module, not unit-tested): Bearer auth, `https://api.bitbucket.org/2.0` base, translates the flat seam to Bitbucket's wire shape (`head`→`source.branch.name`, `base`→`destination.branch.name`, `body`→`description`). **Owns the head→base filter**: `listOpenPullRequests` fetches `?state=OPEN` and filters by `source`/`destination` branch names before returning the seam shape — this is the faithful reading of story Task 3 ("the seam returns only PRs matching the pair; `BitbucketPr` carries no branch fields, so the adapter does not filter"). The plan's factory snippet omitted this filter; correcting it keeps the adapter's `values[0]` selection correct in production, not just under the test fake.
- **Plan-drift corrections applied** (verified against merged 8.2/8.3 source): `TrackerLogger` imports from `./tracker-adapter` (not `./with-retry`); value import uses the `.ts` extension; `nonBlocking` ctx string is provider-qualified (`'bitbucket:openPR'`); logger resolved as `ctx.logger ?? {}`; narrowed `BitbucketAdapterCtx { logger? }` ctx interface mirroring `JiraAdapterCtx` / `GithubAdapterCtx`.
- **Not wired** into `resolveTracker()` defaults or `src/mastra/index.ts` (that is Story 8.5 / Epic 10) — IV4 holds.

### File List

**Added:**
- `src/mastra/tools/develop-story/tracker/bitbucket-adapter.ts`
- `src/mastra/tools/develop-story/tracker/bitbucket-factory.ts`
- `src/mastra/tools/develop-story/tracker/bitbucket-adapter.spec.ts`

**Reused (unchanged):** `src/mastra/tools/develop-story/tracker/with-retry.ts` (created by Story 8.2).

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

- **Full Report**: [story.8.4.qa.1.bitbucket-tracker-adapter.md](./story.8.4.qa.1.bitbucket-tracker-adapter.md)
- **Gate File**: [story.8.4.gate.1.bitbucket-tracker-adapter.yml](./story.8.4.gate.1.bitbucket-tracker-adapter.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 7/7 (+ 4/4 IVs)
- **Tests Executed**: 165 total (8 new bitbucket-adapter cases)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Clean PASS — all ACs/IVs implemented and test-covered; `tsc` clean; additive (IV4) with no new dependency; token never logged.

## QA Completion Summary

**Final QA Status**: ✅ Passed
**QA Engineer**: QA Engineer
**Final Testing Date**: 2026-06-08

### Test Results Summary

- **All Acceptance Criteria Met**: Yes
- **Bug Reports Created**: 0
- **Bug Reports Closed**: 0
- **Regression Tests**: Passed (full suite 165/165)
- **Performance**: Acceptable
- **Ready for Deployment**: Yes (merge to epic branch; wiring deferred to 8.5)

### Final Notes

Faithful mirror of merged 8.2/8.3 sibling adapters. The head→base PR filter correctly lives in the factory (story Task 3), strengthening IV2 beyond the unit fixture.

## QA Report

- [story.8.4.qa.1.bitbucket-tracker-adapter.md](./story.8.4.qa.1.bitbucket-tracker-adapter.md) — Gate: PASS (100/100)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
