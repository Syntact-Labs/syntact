---
epic: epic.8.tracker-integration-adapter
epic_number: 8
story_number: 1
title: "TrackerAdapter interface + resolveTracker() auto-detection"
status: "accepted"
priority: "High"
prd_source: "prd.develop-story-workflow.md (relative Story 3.1)"
story_type: "backend / interface contract"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-08
updated: 2026-06-08
completed_date: 2026-06-08
pr_number: 81
dependencies:
  - "story.6.4.credential-resolver (tracker-token seam)"
  - "epic.6.workspace-provisioning-multi-repo-isolation (repoOwner/repoName state, input schema)"
github_issue: 76
---

# Story 8.1: TrackerAdapter interface + resolveTracker() auto-detection

| Field | Value |
|-------|-------|
| GitHub Issue | [#76](https://github.com/Gamaroff/syntact/issues/76) |
| Parent Epic | [#44](https://github.com/Gamaroff/syntact/issues/44) |

## Status

Accepted

**Review**: ✅ Critical/Important recommendations from `story.8.1.review.1.tracker-adapter-interface.md` implemented 2026-06-08 — see review report for details.
**QA**: ✅ PASS (100/100) — `story.8.1.gate.1.tracker-adapter-interface.yml`. All 7 ACs + IV1–IV3 covered by 19 tests; no issues.
**DoD**: ✅ Accepted 2026-06-08 — see `story.8.1.dod.1.tracker-adapter-interface.md`.

## Story

**As a** workflow author,
**I want** a provider-agnostic `TrackerAdapter` interface and a `resolveTracker()` that picks the right provider per run,
**so that** the pipeline talks to one tracker seam regardless of which host the target repo lives on.

## Acceptance Criteria

Transcribed from epic 8 §"Story 8.1" (the epic states one compound Given/When/Then; it is split into discrete, testable criteria here without changing meaning) [Source: docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/epic.8.tracker-integration-adapter.md#story-81].

1. **Given** an input `repoUrl`, an optional per-run `jiraBaseUrl`, and an optional `trackerOverride`, **when** `resolveTracker()` runs, **then** the `TrackerAdapter` interface is defined (a single provider-agnostic contract that every provider implementation in 8.2–8.4 satisfies).
2. The provider is chosen from the **input `repoUrl` host + per-run `jiraBaseUrl`** (FR15 / CR4) — **never** the local `git remote`. Detection is IO-free: it reads only the passed input fields.
3. `trackerOverride` takes precedence over auto-detection when supplied (CR4).
4. The provider token is resolved from `credentialsRef` via the Story 6.4 credential-resolution seam — specifically the **tracker-token** resolver `resolveTrackerToken` (the non-blocking sibling of `resolveGitAuth`), narrowed to the `'tracker-token'` key. A missing token resolves to `null` and degrades to "no tracker / log only" (FR16) — it never throws.
5. The interface contract requires every mutating method to be **idempotent on re-entry** and **single-owned** (ADR 0001): comments are marker-keyed upserts (edit-in-place, never duplicate), status transitions no-op when the issue is already in the target state, and board moves are set-same-option no-ops.
6. The **adapter** (never the caller) owns any verify-then-retry loop — callers invoke each method exactly once. The contract is documented on the interface so a resumed/retried run converges rather than posting duplicate comments or re-firing transitions.
7. `resolveTracker()` returns a usable `TrackerAdapter` in every case: the detected provider's adapter when a factory for it is wired (8.2–8.4), otherwise the **no-tracker / log-only** adapter (the default when no provider is detected, no factory is registered yet, or the token is absent).

**Integration Verification:**

- **IV1:** Detection is unit-tested for each provider / host fixture — `github.com` → github, `bitbucket.org` → bitbucket, `jiraBaseUrl` present → jira, `trackerOverride` precedence, and the unmapped / unparseable case → none.
- **IV2:** Re-invoking any mutating method on the resolved adapter against an already-applied state is asserted to be a no-op (no duplicate comment, no redundant transition) — satisfied here by the no-tracker default adapter; the substantive per-provider idempotency assertions land in Story 8.2's IV against the real GitHub adapter.
- **IV3:** `tsc --noEmit` is clean; existing workflows / the `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** detection defaults to "no tracker / log only," so the adapter is safe to leave wired with no provider configured [Source: epic.8 §"Story 8.1" Rollback].

## Tasks / Subtasks

> Detailed implementation guide: [story.8.1.plan.tracker-adapter-interface.md](story.8.1.plan.tracker-adapter-interface.md)

- [x] **Task 1: Define the `TrackerAdapter` interface + shared types** (AC: 1, 5, 6)
  - [x] Create `src/mastra/tools/develop-story/tracker/tracker-adapter.ts` exporting the `TrackerAdapter` interface, the `TrackerProvider` union (`'github' | 'jira' | 'bitbucket' | 'none'`), and the supporting arg/result types (`MarkerComment`, `PullRequestRef`, `TransitionRequest`, etc.) [Source: epic.8 §Epic Goal + §"Story 8.2"/"8.5" method list; docs/architecture/concepts/coding-standards.md#schemas-zod]
  - [x] Declare the method set the stages call: `signalStart`, `transitionStatus`, `setPriority`, `openPR`, `postPRComment`, `postIssueComment`, `closeIssue`, `moveBoard` — every method returns `Promise<…>` and a readonly `provider` discriminant [Source: epic.8 §"Story 8.2" (post / transition / setPriority / openPR / postPRComment / closeIssue + board move); §"Story 8.5" (start signal, status transition, PR open, PR comment, issue close)]
  - [x] Encode the ADR 0001 idempotency contract in per-method JSDoc: comments = marker-keyed upsert, `transitionStatus` = no-op when already in target state, `moveBoard` = set-same-option no-op, and the adapter owns verify-then-retry (caller invokes once) [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 4)]
  - [x] Keep this a **type-only module** (no runtime relative imports) so it stays cheap to import and its co-located spec runs under `node --experimental-strip-types --test` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7]
- [x] **Task 2: Implement `detectProvider()` — the IO-free detection core** (AC: 2, 3)
  - [x] In `src/mastra/tools/develop-story/resolve-tracker.ts` (under `tracker/`), implement `detectProvider({ repoUrl, repoHost?, jiraBaseUrl?, trackerOverride? }): TrackerProvider` with precedence: (1) `trackerOverride` wins → return it; (2) `jiraBaseUrl` present → `'jira'`; (3) host from `repoUrl` via the **inline** host check below (`repoHost` override applied first, for self-hosted hosts the URL string can't disambiguate) → `'github' | 'bitbucket'`; (4) unparseable / unmapped → `'none'` [Source: epic.8 §"Story 8.1" AC]
  - [x] Source the host **only** from the passed `repoUrl` / `repoHost` — never the local `git remote` (FR15 / CR4). Do **not** cross-import `parseRepoUrl` from `workflows/develop-story/` (that would couple `tracker/` to `workflows/` for no benefit — detection needs only the host, not owner/name). Instead **inline a minimal host check** inside `detectProvider`: `new URL(repoUrl).host` + `includes('github')` / `includes('bitbucket')`, with the `repoHost` override taking precedence. Keep a `// keep host rules in sync with workflows/develop-story/repo-url.ts:60-69` comment so the duplication is intentional and traceable [Source: epic.8 §Compatibility Requirements "Auto-detection respects the input contract"; story.8.1.plan §"Decision — host detection"]
  - [x] Wrap the inline `new URL(...)` parse in try/catch and fold any failure (unparseable / self-hosted with no `repoHost`) to an `undefined` host → `'none'` (detection must never throw)
- [x] **Task 3: Implement the no-tracker default adapter** (AC: 5, 6, 7)
  - [x] In the same `tracker/` module, implement `noTrackerAdapter` (`provider: 'none'`): every method logs at debug and resolves — a trivially-idempotent no-op that satisfies the full `TrackerAdapter` interface [Source: epic.8 §"Story 8.1" Rollback "no tracker / log only"; ADR 0001 invariant 4]
  - [x] Accept an injected logger (default to a no-op logger) so the spec can assert log-only behaviour without coupling to `PinoLogger` [Source: src/mastra/tools/develop-story/tracker/creds.ts:5-9 (injection pattern)]
- [x] **Task 4: Implement `resolveTracker()` — the factory entry point** (AC: 1, 4, 7)
  - [x] Implement `resolveTracker(args: { repoUrl; repoHost?; jiraBaseUrl?; trackerOverride?; credentialsRef; resolveSecret; factories?; logger? }): TrackerAdapter` that calls `detectProvider`, resolves the tracker token via `resolveTrackerToken({ credentialsRef, resolveSecret })`, looks up the factory for the detected provider in `factories`, and returns that adapter — falling back to `noTrackerAdapter` when the provider is `'none'`, no factory is registered (8.2–8.4 not yet wired), or the token is `null` [Source: src/mastra/tools/develop-story/tracker/creds.ts:17-25; epic.8 §"Story 8.1" AC]
  - [x] Define `TrackerAdapterFactory` as the seam 8.2–8.4 plug into (`(ctx: TrackerContext) => TrackerAdapter`) plus the minimal `TrackerContext` it receives (`{ token: string | null; repoOwner?; repoName?; jiraBaseUrl?; logger? }`) — kept deliberately small so 8.2–8.4 widen it additively. This keeps the story implementation-free while leaving a single injection point for the real providers [Source: epic.8 §"Stories Breakdown" (8.2–8.4 each depend only on the 8.1 interface); story.8.1.plan §"TrackerContext"]
  - [x] Reuse the token seam DRY rather than re-declaring it: `import { resolveTrackerToken } from './creds'` (value) and `import type { TrackerAdapter, TrackerProvider, TrackerAdapterFactory } from './tracker-adapter'` (type-only). Both siblings are import-free / type-only, so the graph still type-strips under `node --experimental-strip-types` — `creds.spec.ts` already imports `./creds.ts`, and the `-tool.ts` wrappers already import sibling library modules. Keep `resolveSecret` **injected** into `resolveTracker` (passed straight through to `resolveTrackerToken`); never import `secret-backend` here [Source: src/mastra/tools/develop-story/tracker/creds.ts:1-3 (header: the seam resolveTracker() consumes); src/mastra/tools/develop-story/tracker/creds.spec.ts:3; src/mastra/tools/develop-story/branch-tool.ts:3-4]
- [x] **Task 5: Co-located unit tests (`node:test`)** (AC: 1–7; IV1, IV2)
  - [x] Create `src/mastra/tools/develop-story/tracker/resolve-tracker.spec.ts` driving `detectProvider` across the full fixture matrix (github / bitbucket / jira / override-precedence / unparseable → none) (IV1), and `resolveTracker` returning `noTrackerAdapter` when token is absent, when provider is none, and when no factory is registered; assert it returns an adapter that satisfies the interface in every branch (AC7) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:1-39]
  - [x] Assert the no-op-on-re-entry contract against `noTrackerAdapter`: calling `postPRComment` / `transitionStatus` / `moveBoard` twice produces no duplicate side-effect and never throws (IV2) [Source: epic.8 §"Story 8.1" Integration Verification]
  - [x] Import modules under test with the `.ts` extension (`from './resolve-tracker.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3]
- [x] **Task 6: Verification** (AC: 1–7; IV3)
  - [x] Run `npm test` (all specs green, including the new tracker suite) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change (IV3) [Source: epic.8 §"Story 8.1" Integration Verification; docs/architecture/concepts/source-tree.md#registration]

## Dev Notes

### Previous Story Insights

This is the **first story of Epic 8**; there is no prior Epic 8 story. The directly-reusable scaffolds come from **Epic 6 (Workspace Provisioning)** and the credential seam already on disk:

- **Tracker-token resolver (reuse, do not re-implement):** `resolveTrackerToken` in `src/mastra/tools/develop-story/tracker/creds.ts` already exists and its header comment names this story as its consumer: *"the credential-resolution seam the Epic 8 `resolveTracker()` adapter factory consumes."* It returns `string | null` (non-blocking, never throws, never logs the token), narrowed to the `'tracker-token'` key. `resolveTracker()` calls it — it does **not** build its own token path [Source: src/mastra/tools/develop-story/tracker/creds.ts:1-25].
- **Injectable-collaborator + relative-import-free pattern (mirror it):** `creds.ts` and `auth/git-auth.ts` both inject `resolveSecret` rather than importing it and define their error types locally, so the co-located `.spec.ts` runs under Node's native type-stripping test runner. Apply the same to `resolve-tracker.ts` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7; src/mastra/tools/develop-story/tracker/creds.ts:4-9].
- **Blocking vs non-blocking contrast:** `resolveGitAuth` **throws** `SecretResolutionError` on a missing git token (clone/push cannot proceed). The tracker side is the opposite — a missing tracker token degrades to log-only (FR16). Do not copy the throwing behaviour into the tracker path [Source: src/mastra/tools/develop-story/auth/git-auth.ts:44-56 vs src/mastra/tools/develop-story/tracker/creds.ts:11-25].

### Data Models / State & Inputs

The detection inputs already exist on the develop-story input + state schemas — this story **reads** them, adds no new fields:

- `repoUrl` (input + state), `repoHost` (`'github' | 'bitbucket'` override for self-hosted), `jiraBaseUrl` (optional — *"its presence selects Jira as the tracker"*), `trackerOverride` (`'github' | 'jira' | 'bitbucket'` — *"Explicit tracker; otherwise auto-detected"*), `credentialsRef` (opaque secret ref) [Source: src/mastra/workflows/develop-story/input-schema.ts:4-37].
- `repoOwner` / `repoName` are parsed onto state by Epic 6 provisioning; the **provider implementations** (8.2–8.4) read them, but `resolveTracker()` itself only needs `repoUrl` + `jiraBaseUrl` + `trackerOverride` + `credentialsRef` to select and construct the adapter [Source: src/mastra/workflows/develop-story/state.ts:6-17].
- This story ships **importable library functions + a type module only**. Wiring `resolveTracker()` into a workflow / the composition root is the consuming epic's job (the stage wiring is global **Epic 10 / Story 8.5**), exactly as the Epic 6/7 modules sit on disk un-wired. Therefore `src/mastra/index.ts` is **not** edited here (IV3) [Source: epic.8 §Enhancement Details "purely additive to src/mastra/index.ts"; docs/architecture/concepts/coding-standards.md#registration].

### Detection logic (FR15 / CR4)

`detectProvider` derives the host from an **inline** minimal host check (not a cross-import of `parseRepoUrl`) — which is what satisfies CR4 ("never the local `git remote`"): it reads only the passed `repoUrl` string + `repoHost` field, with no `process.cwd()` and no network. The host-mapping rules (`github.com`/`bitbucket.org` + `includes` fallbacks + `repoHost` override) must be **kept in sync** with `parseRepoUrl`'s rules via a code comment; the duplication is deliberate, to avoid coupling `tracker/` to `workflows/develop-story/` [Source: story.8.1.plan §"Decision — host detection"; src/mastra/workflows/develop-story/repo-url.ts:60-69 (rules to mirror)].

Precedence (first match wins):

| # | Condition | Result | Source |
| --- | --- | --- | --- |
| 1 | `trackerOverride` supplied | that value (`github`/`jira`/`bitbucket`) | epic.8 §8.1 AC ("takes precedence") / CR4 |
| 2 | `jiraBaseUrl` supplied | `'jira'` | input-schema.ts:23-28 ("presence selects Jira") / FR15 |
| 3 | `repoHost` override supplied | `'github'` or `'bitbucket'` (self-hosted disambiguation) | input-schema.ts:4-37 ("override for self-hosted") |
| 4 | host parsed inline from `repoUrl` | `'github'` or `'bitbucket'` | repo-url.ts:60-69 (rules to mirror, not import) |
| 5 | inline parse fails / host unmapped | `'none'` (log-only) | try/catch → fold to none |

> Why Jira sits *above* host-detection but *below* override: a Jira-tracked repo is still **hosted** on github/bitbucket, so the git host cannot disambiguate it — only the per-run `jiraBaseUrl` can. `trackerOverride` still wins over both (operator's explicit choice).

### API / Interface Specification

The `TrackerAdapter` is a plain TS `interface` (not a `createTool` — it is consumed by deterministic step code, never exposed as an agent-callable tool; ADR 0001 invariant 2 forbids giving tracker tools to agents) [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 2); docs/architecture/concepts/coding-standards.md#tools]. Indicative shape (final field/arg names are an implementation detail of this story; see the plan file):

```ts
export type TrackerProvider = 'github' | 'jira' | 'bitbucket' | 'none';

/** A per-purpose HTML-comment marker keying an upsert (edit-in-place, never duplicate). */
export interface MarkerComment {
  marker: string;        // e.g. '<!-- tracker:pr-opened -->'
  body: string;
}

export interface PullRequestRef {
  url: string;
  number?: number;       // GitHub/Bitbucket numeric id where applicable
}

export interface TrackerAdapter {
  readonly provider: TrackerProvider;
  /** Signal work-started. Idempotent: re-entry converges (no duplicate signal). */
  signalStart(input: { issueRef: string }): Promise<void>;
  /** Move status to the first available of an ordered candidate list. No-op when already there. */
  transitionStatus(input: { issueRef: string; candidates: readonly string[] }): Promise<void>;
  /** Set priority. No-op when already at target (Jira impl deliberately skips — R3-3). */
  setPriority(input: { issueRef: string; priority: string }): Promise<void>;
  /** Open a PR. Returns a ref. Idempotent on a pre-existing open PR for the branch. */
  openPR(input: { head: string; base: string; title: string; body: string }): Promise<PullRequestRef>;
  /** Marker-keyed upsert on the PR. */
  postPRComment(input: { pr: PullRequestRef } & MarkerComment): Promise<void>;
  /** Marker-keyed upsert on the issue. */
  postIssueComment(input: { issueRef: string } & MarkerComment): Promise<void>;
  /** Close the issue. No-op when already closed. */
  closeIssue(input: { issueRef: string }): Promise<void>;
  /** Move the board card. Set-same-option is a no-op; absent/failed board emits a marker-keyed warning. */
  moveBoard(input: { issueRef: string; column: string }): Promise<void>;
}

/** What a provider factory needs to build its adapter. Keep deliberately small; 8.2–8.4 widen additively. */
export interface TrackerContext {
  token: string | null;
  repoOwner?: string;
  repoName?: string;
  jiraBaseUrl?: string;
  logger?: TrackerLogger;
}

/** The seam 8.2–8.4 plug their real providers into. */
export type TrackerAdapterFactory = (ctx: TrackerContext) => TrackerAdapter;
```

- Every method returns `Promise<…>`; non-blocking enforcement (`withRetry` + catch-and-log) is each **provider implementation's** job (8.2–8.4 / NFR2). `withRetry` does **not** exist in the codebase yet — it is referenced by the epic for the provider stories and is out of scope for 8.1 (the interface only requires the methods be async; it does not ship a retry utility) [Source: epic.8 §Enhancement Details "bounded `withRetry`"; grep confirms no `withRetry` symbol exists today].
- The idempotency wording in each JSDoc is the **contract** that IV2 and the per-provider IVs in 8.2/8.5 verify [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 4)].

### File Locations

New files (mirror the existing `tracker/` co-location next to `creds.ts`) [Source: src/mastra/tools/develop-story/tracker/ listing; docs/architecture/concepts/source-tree.md]:

| File | Purpose |
| --- | --- |
| `src/mastra/tools/develop-story/tracker/tracker-adapter.ts` | `TrackerAdapter` interface + `TrackerProvider` + supporting types (type-only module) |
| `src/mastra/tools/develop-story/tracker/resolve-tracker.ts` | `detectProvider()`, `resolveTracker()`, `noTrackerAdapter`, `TrackerAdapterFactory` |
| `src/mastra/tools/develop-story/tracker/resolve-tracker.spec.ts` | co-located `node:test` unit tests |

Naming: lower-`kebab-case`; exported symbols `camelCase`; types/interfaces `PascalCase` [Source: docs/architecture/concepts/coding-standards.md#naming].

### Testing

- **Framework:** Node's native `node:test` + `node:assert/strict` — **not** Jest/Vitest. Co-located `*.spec.ts` next to source; run via `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) [Source: package.json test script; src/mastra/tools/develop-story/tracker/creds.spec.ts:1-3].
- **Pattern to copy:** `creds.spec.ts` — `import { test } from 'node:test'`, `import assert from 'node:assert/strict'`, import the unit under test with the explicit `.ts` extension, inject a `stubResolver` for `resolveSecret`. Do the same for `resolveTracker` (inject a stub `resolveSecret` and a stub `factories` map) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3-9].
- **No external IO in this story's tests** — `detectProvider` and `resolveTracker` are pure (the token resolver and factories are injected); no network, no real provider SDK. Full provider behaviour (octokit/Jira/Bitbucket) is tested in 8.2–8.4.
- **Coverage targets:** the IV1 detection matrix (5 fixtures), the IV2 no-op-on-re-entry assertion against `noTrackerAdapter`, and the AC7 "always returns an adapter" branches (none / no-factory / null-token).

### Manual Testing Steps

This story ships **library/type code only** — there is no running-app surface, no UI, and no workflow wiring (the constructor is untouched, IV3). Manual verification is therefore the build/test gate, not an app walkthrough:

**Prerequisites**:
- Dependencies installed (`npm install`).

**Verification Steps**:
- **AC1–7 / IV1, IV2**: run `npm test` → the new `resolve-tracker` suite passes (detection matrix + adapter-always-returned + no-op-on-re-entry).
- **IV3**: run `./node_modules/.bin/tsc --noEmit` → exit 0, and `git status src/mastra/index.ts` → no change.

**Edge Cases / Key Risks**:
- An unparseable / self-hosted `repoUrl` with no `repoHost` and no `trackerOverride` must resolve to `none` (log-only), not throw.
- `trackerOverride: 'jira'` on a `github.com` repo with no `jiraBaseUrl` must still resolve to `jira` (override beats host).

### Rollback Plan

- **What to revert:** the three new files under `src/mastra/tools/develop-story/tracker/` (`tracker-adapter.ts`, `resolve-tracker.ts`, `resolve-tracker.spec.ts`).
- **Revert steps:** revert the PR (delete the new files). No migration, no config, no constructor edit to undo.
- **Impact of rollback:** none on existing behaviour — nothing imports these modules yet (wiring is 8.5 / Epic 10). The `weatherAgent` composition is unaffected.
- **Rollback complexity:** Simple (revert PR). Purely additive, no shared state touched [Source: epic.8 §"Rollback Plan"].

### Technical Constraints

- **TypeScript:** strict ES2022, `moduleResolution: bundler` → **no file extensions on relative imports** in source; `noEmit` (tsc is the type-check gate) [Source: tsconfig.json; docs/architecture/concepts/coding-standards.md#modules--imports].
- **ESM, named exports only**; no default exports, no CommonJS [Source: docs/architecture/concepts/coding-standards.md#modules--imports].
- **No hard-coded secrets** — the token flows only through the injected `resolveTrackerToken`; never log it [Source: docs/architecture/concepts/coding-standards.md#patterns-to-avoid; src/mastra/tools/develop-story/tracker/creds.ts:13-14].
- **Zod `^4.4.3`, Node `>=22.13.0`** — though this story is mostly TS interfaces; no zod schema is strictly required for `resolveTracker` (it is a library fn, not a tool/step boundary), but any exported runtime contract object should stay type-safe [Source: package.json].
- **ADR 0001 invariant 2:** the adapter and any future tracker tool are **never** given to an agent as agent-callable; tracker side-effects run only in deterministic step code [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision].

### Flow

```yaml
title: Story 8.1 — resolveTracker() detection + adapter selection
type: flowchart
assumptions: >
  repoUrl / jiraBaseUrl / trackerOverride / credentialsRef arrive from the input + state
  schemas (Epic 6). The concrete provider factories (8.2–8.4) are NOT yet wired, so the
  factory lookup misses and resolveTracker falls back to noTrackerAdapter for every
  detected provider in this story. Token resolution is the non-blocking creds.ts seam.
```

```mermaid
flowchart TD
    A["resolveTracker(args)"] --> B["detectProvider(repoUrl, repoHost?, jiraBaseUrl?, trackerOverride?)"]
    B --> C{"trackerOverride supplied?"}
    C -- yes --> P["provider = trackerOverride"]
    C -- no --> D{"jiraBaseUrl supplied?"}
    D -- yes --> J["provider = 'jira'"]
    D -- no --> E["inline host check (repoUrl + repoHost; IO-free, never git remote)"]
    E -- ok --> H["provider = host (github | bitbucket)"]
    E -- parse fails / unmapped --> N["provider = 'none'"]
    P --> T["resolveTrackerToken(credentialsRef, resolveSecret)"]
    J --> T
    H --> T
    N --> T
    T --> K{"provider == 'none'<br/>OR token == null<br/>OR no factory for provider?"}
    K -- yes --> Z1["return noTrackerAdapter (log-only no-op)"]
    K -- no --> Z2["return factories[provider](ctx)  (8.2–8.4 impl)"]
```

**Architectural assumptions:** `resolveTracker` is a pure selector + factory dispatcher with no IO of its own — host detection is an inline, never-throwing string check (rules mirrored from `parseRepoUrl`, not imported) and token resolution is delegated to the injected `resolveTrackerToken` seam. Because 8.2–8.4 are not yet built, the factory branch (`Z2`) is dormant in this story and every path lands on `noTrackerAdapter`, which is what makes 8.1 shippable and safe to wire ahead of the providers.

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-08 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-08 | 1.1 | Review passed (9/10, READY). Host detection aligned to inline approach (matches plan); added `repoHost` precedence row + `TrackerContext` shape. Status → Ready for Development. | Review-Story |
| 2026-06-08 | 1.2 | Implemented all 6 tasks: `tracker-adapter.ts` (interface + types, type-only), `resolve-tracker.ts` (`detectProvider`/`resolveTracker`/`noTrackerAdapter`), `resolve-tracker.spec.ts` (18 tests). Gate green: 119/119 tests, `tsc --noEmit` exit 0, `index.ts` untouched (IV3). Status → Ready for Review. | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (develop-story pipeline, Step 3 / `/develop`).

### Debug Log References

- **One test-run failure → fixed.** Initial `npm test` failed at `resolve-tracker.spec.ts:1:1` with `ERR_MODULE_NOT_FOUND` for `./creds` — the `node --experimental-strip-types` runtime loader requires the explicit `.ts` extension on **value** relative imports. The plan's "no `.ts` extension in source" guidance is a tsc-only rule (`moduleResolution: bundler`) and is correct for the bundler-loaded `-tool.ts` wrappers, but those are never loaded by `node:test`; the spec-loaded library modules in this dir use only type-only relative imports (erased at runtime) or are import-free. Fix: `import { resolveTrackerToken } from './creds.ts'` (extension added; tsc accepts it via `allowImportingTsExtensions: true`). The type-only `./tracker-adapter` import is erased at runtime so it stays extension-less, matching `commit.ts`. Re-run: 119/119 green.

### Completion Notes List

- Shipped 3 new files under `src/mastra/tools/develop-story/tracker/` — interface/type module + selector/factory + co-located spec. **No edit to `src/mastra/index.ts`** (IV3 satisfied — additive library/type code only; workflow wiring is Epic 10 / Story 8.5).
- `tracker-adapter.ts` is type-only with per-method JSDoc encoding the ADR 0001 invariant-4 idempotency contract (marker-keyed upsert comments, no-op-when-already-target transitions, set-same-option board moves, adapter owns verify-then-retry). That JSDoc is the contract IV2 here and the per-provider IVs in 8.2/8.5 verify.
- `detectProvider()` is IO-free with precedence trackerOverride → jiraBaseUrl → inline host check (`new URL` host + `includes` fallbacks + `repoHost` override, wrapped in try/catch, never throws) → `'none'`. Host rules are **inlined** (not cross-imported from `workflows/develop-story/repo-url.ts`) with a keep-in-sync comment — avoids coupling `tracker/` to `workflows/`. CR4 satisfied: host is read only from the passed input, never the local git remote.
- `resolveTracker()` reuses the `resolveTrackerToken` creds seam DRY (AC4) with `resolveSecret` injected; returns `makeNoTrackerAdapter(logger)` when provider is `'none'`, token is `null` (FR16 degrade — never throws), or no factory is registered. Always returns an adapter (AC7). The `factories` branch is dormant in this story (8.2–8.4 not wired) — every path currently lands on `noTrackerAdapter`.
- Tests: detection matrix incl. enterprise-host substring + self-hosted-without-override → none (IV1), always-returns-adapter across all fallback branches incl. factory-wired + token-passthrough (AC7), and no-op-on-re-entry against every mutating method (IV2).
- **Verification gate (Task 6 / IV3):** `npm test` → 119/119 passing (18 new tracker tests); `./node_modules/.bin/tsc --noEmit` → exit 0; `git status src/mastra/index.ts` → no change.

### File List

- **Added:** `src/mastra/tools/develop-story/tracker/tracker-adapter.ts`
- **Added:** `src/mastra/tools/develop-story/tracker/resolve-tracker.ts`
- **Added:** `src/mastra/tools/develop-story/tracker/resolve-tracker.spec.ts`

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

- **Full Report**: [story.8.1.qa.1.tracker-adapter-interface.md](./story.8.1.qa.1.tracker-adapter-interface.md)
- **Gate File**: [story.8.1.gate.1.tracker-adapter-interface.yml](./story.8.1.gate.1.tracker-adapter-interface.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 7/7 (+ IV1–IV3)
- **Tests Executed**: 19 (new tracker suite; 119/119 full suite)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Detection is IO-free and never throws; the no-tracker default makes every path safe; `index.ts` untouched (IV3). The provider-factory branch is dormant by design until Stories 8.2–8.4 register factories.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.8.1.qa.1.tracker-adapter-interface.md`
**Gate File**: `story.8.1.gate.1.tracker-adapter-interface.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 7/7 met + IV1–IV3 (mapped to 19 co-located tests)
✅ **Unit Tests:** `npm test` → 119/119 passing (19 new tracker tests); `resolve-tracker.spec.ts`
✅ **PR Review:** PR #81 → `feature/epic.8.tracker-integration-adapter`; `tsc --noEmit` exit 0; `index.ts` untouched (IV3)
✅ **Documentation:** Dev Agent Record + Change Log complete; `CHANGELOG.md` N/A (additive internal library)
✅ **Security Review:** ✅ PASS — injected-token seam, no secret logging, ADR 0001 invariant 2 respected
✅ **Compliance Review:** ⚠️ N/A — backend interface/library, no GDPR/PCI/WCAG surface
✅ **Maintainability:** ✅ PASS — type-stripping conventions, idempotency JSDoc contract for 8.2–8.5

**Story marked as ACCEPTED on:** 2026-06-08

**Detailed Verification Log:** See [story.8.1.dod.1.tracker-adapter-interface.md](./story.8.1.dod.1.tracker-adapter-interface.md) for complete verification evidence.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
