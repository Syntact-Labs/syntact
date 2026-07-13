---
epic: epic.6.workspace-provisioning-multi-repo-isolation
epic_number: 6
story_number: 4
title: "GitAuth + credentials resolver"
status: "accepted"
priority: "High"
estimated_effort_hours: 8
created: 2026-06-06
updated: 2026-06-06
completed_date: 2026-06-06
pr_number: 59
prd_source: "prd.develop-story-workflow.md (relative Story 0.4)"
story_type: "backend / framework substrate"
risk_level: "medium"
dependencies: ["story.6.2.phase-minus-1-provisioning"]
github_issue: 54
---

# Story 6.4: GitAuth + credentials resolver

> **GitHub Issue:** [#54](https://github.com/Gamaroff/syntact/issues/54) · **Parent epic:** [#42](https://github.com/Gamaroff/syntact/issues/42) · **Builds on:** Story 6.2 (Phase -1 provisioning — credentialed clone consumes `GitAuth`) · **Siblings:** Story 6.3 (sandbox), Story 8.1 (`resolveTracker()` adapter consumes this story's token resolver)

## Status

Accepted

**Review**: ✅ Critical/Important recommendations from `story.6.4.review.1.gitauth-credentials-resolver.md` implemented 2026-06-06 — stale 6.2/6.3 status corrected; Task 6 rewired to active `cloneRepo` credential consumption.

**Implementation**: ✅ All 7 tasks implemented 2026-06-06 (develop-story pipeline run 1). `npm test` 44/44 pass; `npx tsc --noEmit` clean (IV5); `src/mastra/index.ts` unchanged (IV4); IV1 (spy-runner authenticated clone), IV2 (redaction), IV3 (blocking git / non-blocking tracker) all covered. See Dev Agent Record below.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: PASS (100/100) — `story.6.4.gate.1.gitauth-credentials-resolver.yml`

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 4/4 met (+ IV1–IV5 all covered)
✅ **Tests:** `npm test` 44/44 pass; co-located node:test specs for all helpers
✅ **Type-check:** `npx tsc --noEmit` clean (IV5)
✅ **PR:** #59 → epic branch (3 commits; implementation report excluded)
✅ **Security (NFR8):** redaction tested (IV2); secrets routed to requestContext; token-scrubbed clone errors; no hardcoded secrets
✅ **Reliability (FR16):** blocking git path vs non-blocking tracker path distinct and tested
✅ **Composition root untouched:** `src/mastra/index.ts` unchanged (IV4)
⚠️ **Compliance:** N/A — headless framework module, no regulated data

**Story marked as ACCEPTED on:** 2026-06-06

**Detailed Verification Log:** See [story.6.4.dod.1.gitauth-credentials-resolver.md](./story.6.4.dod.1.gitauth-credentials-resolver.md).

## Story

**As a** framework operator,
**I want** git and tracker credentials resolved per-run from an opaque reference,
**so that** one service can span many repos and orgs without global tokens or leaked secrets.

## Acceptance Criteria

1. **`credentialsRef` resolves per-run to a scoped git credential used by clone + push.** A `GitAuth`
   resolver exchanges the opaque `credentialsRef` (against a configured secret backend) for a scoped git
   credential — a GitHub App **installation token** is the preferred production shape (scoped, short-lived,
   auto-rotating), with Bitbucket app-password / Jira API-token equivalents. The resolved credential is
   shaped for git so that `cloneRepo` (Story 6.2) and the future push tool (Story 7.2) authenticate over
   HTTPS (e.g. `https://<username>:<token>@host/owner/repo.git`). The MVP backend is a `credentialsRef` →
   named-env map; the production backend (GitHub App JWT exchange / external secret manager) is a deferred
   seam.
   [Source: prd.develop-story-workflow.md#NFR8]
   [Source: prd.develop-story-workflow.md#integration-approach (Credentials (per-run, provider-agnostic))]

2. **`credentialsRef` resolves to the tracker API token via `resolveTracker()`.** The same `credentialsRef`
   resolves — through the same secret backend — to the tracker API token (instead of reading a global env
   var). This story delivers the **token-resolution seam** (`resolveTrackerToken(...)`) that the Epic 8
   `resolveTracker()` adapter factory will consume; the full `TrackerAdapter` interface and provider
   implementations are **Epic 8 scope** and are not built here.
   [Source: prd.develop-story-workflow.md#integration-approach (Tracker integration — resolveTracker())]
   [Source: prd.develop-story-workflow.md#story-8.1 (resolves the provider token from credentialsRef (Story 6.4))]

3. **Only the reference is persisted; resolved secrets are redacted from traces/snapshots (NFR8).** Only the
   opaque `credentialsRef` MAY be written to workflow `state` (and therefore to the LibSQL snapshot). The
   **resolved** git credential and tracker token MUST NOT appear in `state`, snapshots, traces, or logs —
   they are written to `requestContext` (ephemeral, not snapshotted), the resolver never logs the secret,
   and redaction relies on the existing `SensitiveDataFilter` (auto-applied by `Observability`,
   `sensitiveDataFilter` defaults `true`). No hard-coded secrets.
   [Source: prd.develop-story-workflow.md#NFR8]
   [Source: architecture/concepts/coding-standards.md#patterns-to-avoid]

4. **An env-namespace map is the MVP backend, and a missing ref degrades to "log and continue" for
   non-blocking tracker calls (FR16).** The MVP secret backend is a deterministic `credentialsRef` →
   named-env map (no network, no external secret manager). A **missing or unresolvable** git credential is
   **blocking** (clone/push cannot proceed) and returns a clean blocking outcome; a **missing tracker
   token** is **non-blocking** — it degrades to "log and continue" so non-blocking tracker calls never abort
   a stage (FR16). The state schema gains the `credentialsRef` field additively.
   [Source: prd.develop-story-workflow.md#NFR8]
   [Source: prd.develop-story-workflow.md#FR16]
   [Source: prd.develop-story-workflow.md#state-model]

**Integration Verification:**

- **IV1:** A fixture `credentialsRef` (e.g. `acme-bot`) resolves through the env-namespace map to a scoped
  git credential, and a **mocked** `cloneRepo` + push (a spy git runner — no network, no real remote)
  receives the authenticated URL / credential built from that token.
- **IV2:** The resolved token **never appears** in `state`, in a serialized snapshot of `state`, or in a
  redacted trace surface — only `credentialsRef` is present; the resolver emits no log line containing the
  token.
- **IV3:** A **missing** git credential returns a clean blocking outcome (`{ ok: false, blockingIssues }`)
  with no crash; a **missing tracker token** returns `null` and the caller logs-and-continues (FR16) — the
  same factory call site, no thrown error.
- **IV4:** Existing workflows/registrations are unaffected — `src/mastra/index.ts` is **not** modified in
  this story; the `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor`
  composition loads and runs unchanged.
- **IV5:** `npx tsc --noEmit` is clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.6.4.plan.gitauth-credentials-resolver.md](story.6.4.plan.gitauth-credentials-resolver.md)

- [x] **Task 1: Implement the secret-backend resolver (env-namespace map MVP)** (AC: 1, 2, 4)
  - [x] Create `src/mastra/tools/develop-story/auth/secret-backend.ts` exporting
        `resolveSecret(credentialsRef, key)` → secret material | `undefined`, a `SecretResolutionError`
        subclass, and a `SecretKey` union (`'git-token' | 'git-username' | 'tracker-token'`)
        [Source: prd.develop-story-workflow.md#code-organization-and-standards]
  - [x] The MVP backend maps a `credentialsRef` (namespace) + `key` to an env var, e.g.
        `CRED_<UPPER_SNAKE(namespace)>_GIT_TOKEN` / `_GIT_USERNAME` / `_TRACKER_TOKEN`; document the naming
        contract in a header comment [Source: prd.develop-story-workflow.md#deployment-and-operations]
  - [x] Keep the module **self-contained** — only `node:*` builtins, no relative imports — so it stays
        node:test-runnable (the 6.1/6.2 relative-import caveat) [Source: architecture/concepts/coding-standards.md#modules-imports]
  - [x] Note the production-backend seam (GitHub App JWT → installation-token exchange / external secret
        manager) as a deferred swap behind the same `resolveSecret` signature — do **not** build it here
        [Source: prd.develop-story-workflow.md#NFR8]

- [x] **Task 2: Implement the `GitAuth` resolver** (AC: 1, 3)
  - [x] Create `src/mastra/tools/develop-story/auth/git-auth.ts` exporting
        `resolveGitAuth({ credentialsRef, repoHost, resolveSecret })` → `GitCredential`
        (`{ scheme: 'https', username, token }`) and `toAuthenticatedUrl(repoUrl, credential)` /
        `toCredentialEnv(credential)` shaping helpers for clone + push
        [Source: prd.develop-story-workflow.md#integration-approach (Credentials)]
  - [x] **Inject** `resolveSecret` as a parameter (dependency injection) so `git-auth.ts` has **no relative
        import** and remains node:test-covered; the thin step (Task 4) wires the real `secret-backend`
        resolver in [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (Node test-runner relative-import caveat)]
  - [x] `username` defaults per host (`x-access-token` for GitHub App tokens; the configured user for
        Bitbucket app-passwords); a missing git token throws `SecretResolutionError` (caught by the step →
        blocking outcome, AC4) [Source: prd.develop-story-workflow.md#NFR8]
  - [x] `toAuthenticatedUrl` MUST NOT be logged and MUST carry a clear "secret-bearing — transient use only"
        doc warning; never persist its output [Source: prd.develop-story-workflow.md#NFR8]

- [x] **Task 3: Implement the tracker token resolver (`resolveTracker()` credential seam)** (AC: 2, 4)
  - [x] Create `src/mastra/tools/develop-story/tracker/creds.ts` exporting
        `resolveTrackerToken({ credentialsRef, resolveSecret })` → `string | null` (the Epic 8
        `resolveTracker()` adapter consumes this; the adapter itself is **out of scope**)
        [Source: prd.develop-story-workflow.md#story-8.1]
  - [x] A **missing** tracker token returns `null` (FR16 degrade — non-blocking), never throws; document the
        contract so Epic 8 callers log-and-continue [Source: prd.develop-story-workflow.md#FR16]
  - [x] Inject `resolveSecret` (same DI pattern as Task 2) so `creds.ts` stays node:test-covered (no relative
        import) [Source: architecture/concepts/coding-standards.md#modules-imports]

- [x] **Task 4: Implement the deterministic resolve-credentials step** (AC: 1, 2, 3, 4)
  - [x] Create `src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts` via `createStep({ id,
        description, inputSchema, outputSchema, stateSchema, execute })` [Source: architecture/concepts/coding-standards.md#workflows]
  - [x] `inputSchema` reads `credentialsRef` (from run input / state) + `repoHost`; `outputSchema` =
        `discriminatedUnion('ok', [{ ok: true }, { ok: false, blockingIssues }])` mirroring 6.1/6.2/6.3
        [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md]
  - [x] `execute`: call `resolveGitAuth({ ..., resolveSecret })`; on success `await setState({ ...state,
        credentialsRef })` (**reference only**) and `requestContext.set('gitCredential', credential)`
        (resolved secret → ephemeral context, **never state**); call `resolveTrackerToken(...)` and, when
        non-null, `requestContext.set('trackerToken', token)`; return `{ ok: true }`
        [Source: prd.develop-story-workflow.md#NFR8] [Source: prd.develop-story-workflow.md#FR21]
  - [x] On **any thrown error** from `resolveGitAuth` (the git credential is blocking): catch and return
        `{ ok: false, blockingIssues: [message] }` — clone/push cannot proceed. Catch broadly (not
        cross-module `instanceof`) because `git-auth.ts` is kept relative-import-free for node:test, so its
        error class is not shared with the step; the message is secret-free by contract. A **missing tracker
        token** returns `null` and does NOT block (FR16) [Source: prd.develop-story-workflow.md#FR16]
  - [x] Validate `inputData`/state presence at the top of `execute`; the step is thin — relative imports make
        it `tsc --noEmit`-covered only (per the caveat) [Source: architecture/concepts/coding-standards.md#tools]

- [x] **Task 5: Extend the state schema additively** (AC: 4)
  - [x] In `src/mastra/workflows/develop-story/state.ts` add
        `credentialsRef: z.string().describe('Opaque secret reference (NFR8) — never the resolved secret.')`
        [Source: prd.develop-story-workflow.md#state-model]
  - [x] Keep the "intentionally partial — extended by later stories" header comment accurate; reinforce in the
        `.describe(...)` that only the reference is persisted

- [x] **Task 6: Wire credentialed clone consumption into the landed `cloneRepo` (mocked)** (AC: 1; IV1)
  - [x] **6.2 has landed (accepted, PR #57)** — `src/mastra/workspace/develop-story/provision.ts` exists with
        `cloneRepo({ repoUrl, baseBranch, workingDir })` (its docstring already reserves *"Story 6.4 adds
        credentialsRef-resolved auth"*). Extend its `CloneArgs` with an **optional** `credential?: GitCredential`
        and, when present, clone from `toAuthenticatedUrl(repoUrl, credential)` instead of the bare `repoUrl`
        [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (Scope decision — Credentials/auth → Story 6.4)]
  - [x] The `credential` param MUST **default to `undefined`** so 6.2's existing unauthenticated `file://`
        fixture spec keeps passing unchanged (backward-compatible additive change) — only an explicit credential
        switches the clone to the authenticated URL [Source: prd.develop-story-workflow.md#integration-approach]
  - [x] Prove via a **spy git runner** (no network, no real remote) that the authenticated clone receives the
        URL `toAuthenticatedUrl(repoUrl, credential)` produces; never log or persist that URL
        [Source: prd.develop-story-workflow.md#NFR8]

- [x] **Task 7: Author fixtures + tests with the Node built-in test runner** (AC: 1–4; IV1–IV3, IV5)
  - [x] Create co-located `secret-backend.spec.ts`: a known `credentialsRef` + seeded env var resolves;
        an unknown ref / missing key returns `undefined`; assert the env-var naming contract
        [Source: architecture/concepts/tech-stack.md#tooling-ops]
  - [x] Create co-located `git-auth.spec.ts`: with a stub `resolveSecret`, `resolveGitAuth` returns a
        `GitCredential`; `toAuthenticatedUrl` embeds the token for the host; a missing git token throws
        `SecretResolutionError` (IV1, IV3-blocking)
  - [x] Create co-located `creds.spec.ts`: `resolveTrackerToken` returns the token when present and `null`
        when absent (FR16 degrade — no throw) (IV3-nonblocking)
  - [x] **Redaction test (IV2):** build a `state`-shaped object + a resolved credential; assert
        `JSON.stringify(state)` contains `credentialsRef` but **not** the token value; assert the resolvers
        emit no log line carrying the token (spy the logger / capture stdout)
  - [x] Seed/cleanup env vars per test (`process.env[...] = …` in `beforeEach`, delete in `after`) so tests
        are hermetic; spec files import sources with explicit `.ts` extension (the documented spec-only
        exception; `allowImportingTsExtensions: true` already set by 6.1)
        [Source: architecture/concepts/coding-standards.md#modules-imports]
  - [x] Confirm `npm test` passes and `npx tsc --noEmit` is clean (IV5); confirm `src/mastra/index.ts`
        unchanged (IV4)

## Dev Notes

### Scope decision (read first)

Like 6.1, 6.2, and 6.3, this story delivers **importable modules + tests only** — it does **not** assemble or
register a `createWorkflow(...).commit()` pipeline, and does **not** modify `src/mastra/index.ts` (IV4). The
secret backend (`secret-backend.ts`), the `GitAuth` resolver (`git-auth.ts`), the tracker token resolver
(`tracker/creds.ts`), the thin `resolve-credentials-step.ts`, and the additive `credentialsRef` state field
are produced as standalone modules. Full workflow assembly and the additive registration belong to the
**Workflow Foundation** epic (global Epic 12). This honours the epic guidance that "the `Workspace`, sandbox,
and credential resolver are introduced only in the story that first needs them."
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#stories-breakdown]

**Deliberate scope boundaries (each owned by a sibling / later epic):**

- **Full `TrackerAdapter` + `resolveTracker()` factory → Epic 8.** This story builds only the
  **credential-resolution seam** (`resolveTrackerToken`) that Epic 8's `resolveTracker()` consumes. The
  adapter interface (`postComment`/`transitionStatus`/`openPR`/…), provider implementations (GitHub
  `octokit`, Jira, Bitbucket), and host/`jiraBaseUrl`-based provider selection are **Epic 8**, not here. No
  `octokit`/`jira.js` dependency is added in this story.
  [Source: prd.develop-story-workflow.md#story-8.1]
- **Production secret backend → deferred.** The MVP is a `credentialsRef` → named-env map. The locked
  production design (GitHub App JWT → installation-token exchange, or an external secret manager) is a
  **deferred swap** behind the same `resolveSecret` signature — built when a deployment needs it, not in this
  MVP story. [Source: prd.develop-story-workflow.md#NFR8]
- **Clone wiring → done here; push wiring → Story 7.2.** Because 6.2 has landed (PR #57), this story **does**
  extend 6.2's `cloneRepo` to accept the resolved credential (Task 6) — proven via a spy git runner, not a real
  network clone. The **push** tool (Story 7.2) consumes the same `GitAuth` credential and is **out of scope**
  here. This story shapes and consumes the credential for clone; it does not perform a real network clone/push.
  [Source: prd.develop-story-workflow.md#story-7.2]

### Dependency note (read second)

This story is the **GitAuth half of FR0's Phase -1** and pairs with **Story 6.2** (which clones an
*unauthenticated* `file://` fixture and explicitly deferred credentials to 6.4). **6.2 and 6.3 have both
landed — `accepted` and merged (6.2 = PR #57, 6.3 = PR #58).** On disk:
`src/mastra/workspace/develop-story/provision.ts` exists with `cloneRepo({ repoUrl, baseBranch, workingDir })`
(its docstring already reserves *"Story 6.4 adds credentialsRef-resolved auth"*), alongside `sandbox.ts` and the
`steps/{provision,bind-sandbox}-step.ts` steps. The credential modules here are still **independently buildable
and testable** (they don't import 6.2). Because `provision.ts` is now real, **Task 6 actively wires** the
credentialed clone: it extends `cloneRepo` with an **optional** `credential` (defaulting to `undefined` so 6.2's
unauthenticated fixture spec is unaffected) and clones from `toAuthenticatedUrl(repoUrl, credential)` when one is
present — proven via a spy git runner (no network). The `state.ts` `credentialsRef` field is additive and
independent of 6.2/6.3's fields.
[Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (Two deliberate scope splits — Credentials / auth → Story 6.4)]
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-flow]

### Previous Story Insights

From Story 6.1 (accepted, PR #51) and Stories 6.2 (accepted, PR #57) / 6.3 (accepted, PR #58) — carry these forward:
- **Discriminated-`outputSchema` halt pattern.** Steps return `z.discriminatedUnion('ok', [{ ok: true, … },
  { ok: false, blockingIssues }])` and **catch** their typed error rather than rethrowing. Reuse for the
  **git** credential failure (blocking). Keep the success variant explicit — the 6.1 QA cycle turned on the
  success-variant shape. Here the success variant is the minimal `{ ok: true }` (the resolved secret is NOT
  returned in the output — it goes to `requestContext`, never to a snapshotted surface).
  [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.qa.1.run-input-contract-repo-url-parsing.md]
- **`execute` context shape (verified against `@mastra/core@1.38.0`).** Use `state` + `await setState(...)`
  (not `getState()`); `runId`, `requestContext`, `logger`, `mastra` are all on the step execute context. The
  resolved-secret-on-`requestContext` pattern mirrors 6.3's `requestContext.set('sandbox', sandbox)` — a live
  handle that is **not** snapshotted. [Source: ../story.6.3.pluggable-per-run-sandbox/story.6.3.pluggable-per-run-sandbox.md (Task 3)]
- **Node test-runner relative-import caveat.** Node's native type-stripping needs explicit `.ts` extensions on
  **relative** specifiers in files it executes directly; package imports (`@mastra/core/*`) and **type-only**
  imports need none. **Mitigation here:** keep `secret-backend.ts`, `git-auth.ts`, and `creds.ts` free of
  relative imports — `secret-backend.ts` is self-contained (`node:*` only); `git-auth.ts` / `creds.ts` take
  `resolveSecret` as an **injected parameter** rather than importing it — so all three ARE node:test-covered.
  The thin `resolve-credentials-step.ts` (relative imports to `state.ts` / `auth/*` / `tracker/*`) is
  `tsc --noEmit`-covered only. [Source: ../story.6.2.phase-minus-1-provisioning/story.6.2.phase-minus-1-provisioning.md (Previous Story Insights)]
- `allowImportingTsExtensions: true` is already in `tsconfig.json` (added by 6.1) — no tsconfig change needed.
  [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.implementation.1.run-input-contract-repo-url-parsing-initial-run.md]

### Data Models

The state field **added** by this story (additive to the 6.1/6.2/6.3 partial schema):

| State field | Type | Source |
| --- | --- | --- |
| `credentialsRef` | `string` (opaque reference — **never the secret**) | resolved per-run to git + tracker tokens (NFR8); only the reference is persisted |

[Source: prd.develop-story-workflow.md#state-model (new — auth)]

**NOT added to state (by design — NFR8):** the resolved `GitCredential` and tracker token. These live on
`requestContext` for the duration of the run (ephemeral, not snapshotted) and are redacted from traces by
`SensitiveDataFilter`. Existing repo fields read by this story: `repoUrl` / `repoHost` (the git credential is
host-shaped and the authenticated URL is built from `repoUrl`).

### API Specifications

No external HTTP API is called in this MVP story. The credential resolution is a deterministic env-var lookup;
the git credential is consumed by `git` over HTTPS (a **mocked / spy** runner in tests — no network, no real
remote). The Epic 8 tracker SDKs (`octokit` / `jira.js`) are **not** imported here.

**MVP env-namespace backend contract (this story defines it):**

- `credentialsRef = "acme-bot"` ⇒ env vars `CRED_ACME_BOT_GIT_TOKEN`, `CRED_ACME_BOT_GIT_USERNAME`
  (optional; defaults per host), `CRED_ACME_BOT_TRACKER_TOKEN`.
- Namespacing: `UPPER_SNAKE(credentialsRef)` with non-alphanumerics → `_`. Document the exact transform in a
  header comment so operators can wire `.env` deterministically.
- [Source: prd.develop-story-workflow.md#deployment-and-operations (Configuration through existing `.env` for … the secret-backend wiring)]

**Resolved credential shapes (this story defines them):**

- `GitCredential = { scheme: 'https'; username: string; token: string }`.
- `toAuthenticatedUrl(repoUrl, cred)` → `https://<username>:<token>@<host>/<owner>/<repo>.git` — **secret-
  bearing, transient use only; never log or persist**.
- Tracker token: a bare `string | null` (the Epic 8 adapter wraps it).

> **API grounding rule:** verify any `@mastra/core` shape (`RequestContext.set/get`, step execute context)
> against the installed `1.38.0` and the `mastra` skill docs before coding — do not rely on memory.
> [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation]

### Component Specifications

No UI. Headless backend/framework modules. Mastra Studio renders the assembled workflow's form in a later
epic — out of scope here.

### File Locations

New files (all additive; nothing existing is modified except the additive `state.ts` field):

```
src/mastra/
├── workflows/develop-story/
│   ├── state.ts                                # MODIFIED — add credentialsRef field
│   └── steps/
│       └── resolve-credentials-step.ts         # NEW — resolve git+tracker creds (thin; tsc-checked)
└── tools/develop-story/                        # created by 6.2; this story adds auth/ + tracker/
    ├── auth/
    │   ├── secret-backend.ts                   # NEW — credentialsRef → env-namespace secret (self-contained)
    │   ├── secret-backend.spec.ts              # NEW — node:test (env-map resolve / miss / naming)
    │   ├── git-auth.ts                          # NEW — resolveGitAuth + toAuthenticatedUrl (injected resolveSecret)
    │   └── git-auth.spec.ts                     # NEW — node:test (credential shape / url / missing → throw)
    └── tracker/
        ├── creds.ts                             # NEW — resolveTrackerToken (token-only; adapter is Epic 8)
        └── creds.spec.ts                        # NEW — node:test (present → token / absent → null, no throw)
```

- `auth/git-auth.ts` and `tracker/creds.ts` are the PRD code-org's planned
  `tools/develop-story/auth/git-auth.ts` ("credentialsRef → scoped git credential (GitHub App token, etc.)")
  and `tools/develop-story/tracker/{…,creds.ts}` — this story creates them. The full `tracker/{adapter,
  github,jira,bitbucket,resolve}.ts` set is **Epic 8**. [Source: prd.develop-story-workflow.md#code-organization-and-standards]
- `secret-backend.ts` is the shared resolver both `git-auth.ts` and `creds.ts` consume (via injection) — it
  is not separately named in the PRD code-org block but is the natural MVP factoring of "a `credentialsRef` →
  named-env map" backing both seams. [Source: prd.develop-story-workflow.md#integration-approach (The MVP backend is a `credentialsRef` → named-env map)]
- Naming: lower-`kebab-case` files, named exports, `camelCase` symbols, `kebab-case` `id` strings,
  `PascalCase` types (`GitCredential`, `SecretResolutionError`).
  [Source: architecture/concepts/coding-standards.md#naming]

### Testing

- **Framework:** Node's built-in test runner (`node:test` + `node:assert/strict`) — no new dependency (Node
  `>=22.13`). Reuse the `npm test` script wired by 6.1
  (`node --experimental-strip-types --test "src/**/*.spec.ts"`).
  [Source: architecture/concepts/tech-stack.md#tooling-ops]
- **Location:** co-located `*.spec.ts` (`secret-backend.spec.ts`, `git-auth.spec.ts`, `creds.spec.ts`).
- **Fixture strategy (offline, deterministic, hermetic):** seed env vars in `beforeEach`
  (`process.env.CRED_ACME_BOT_GIT_TOKEN = 'tkn-fixture'`), delete them in `after`/`afterEach`; stub
  `resolveSecret` directly for `git-auth`/`creds` specs (no env coupling); use a **spy git runner** (a
  `{ run: (args) => … }` stub) to prove the authenticated URL is what clone/push would receive — no network,
  no real remote, no committed secrets.
- **Redaction test (IV2):** serialize a `state`-shaped object and assert the token is absent while
  `credentialsRef` is present; capture the logger/stdout during resolution and assert no token substring is
  emitted. This is the security-critical test — make it explicit and unmissable.
- **Spec-only `.ts`-extension exception:** spec files import sources with explicit `.ts`
  (`import { resolveGitAuth } from './git-auth.ts'`); production modules keep extensionless imports.
  `secret-backend.ts` / `git-auth.ts` / `creds.ts` must avoid **relative** imports (self-contained or injected
  resolver) so Node can run the specs. [Source: architecture/concepts/coding-standards.md#modules-imports]
- **Coverage:** no `testing-strategy.md` exists; the PRD scopes coverage thresholds as *target-repo policy,
  not framework constants* — verification = the fixtures pass + `tsc --noEmit` clean.
  [Source: prd.develop-story-workflow.md#FR6]
- **Resolve-step note:** `resolve-credentials-step.ts` imports `@mastra/core/workflows` + relative modules, so
  (per the 6.1/6.2/6.3 caveat) it is **not** unit-run by node:test; its type contract is enforced by
  `tsc --noEmit`. The behaviour it wraps (secret backend + git-auth + tracker creds) is fully covered by the
  three helper specs.

### Manual Testing Steps

**Prerequisites**:
- Repo cloned; `npm install` done; Node `>=22.13` active.
- No app server needed — headless modules verified via the test runner + type-checker. No real tokens
  required — tests seed fixture env vars.

**Navigation Path**:
1. Terminal at repo root → run the type-check and the test suite (no UI/Studio surface; the workflow is not
   yet assembled or registered).

**Verification Steps**:
- **AC1 / IV1**: `npm test` → `git-auth.spec.ts` asserts a fixture `credentialsRef` resolves to a
  `GitCredential` and `toAuthenticatedUrl` embeds the token for the host; a spy git runner receives that URL.
- **AC2 / IV3 (non-blocking)**: `creds.spec.ts` asserts `resolveTrackerToken` returns the token when the env
  var is set and `null` (no throw) when absent.
- **AC3 / IV2**: the redaction test asserts a serialized `state` contains `credentialsRef` but not the token,
  and that resolution emits no token-bearing log line.
- **AC4 / IV3 (blocking)**: `git-auth.spec.ts` asserts a missing git token throws `SecretResolutionError`
  (→ step returns `{ ok: false, blockingIssues }`); `secret-backend.spec.ts` asserts the env-namespace map
  resolves a known ref and returns `undefined` for an unknown one.
- **AC4 (state)**: open `state.ts` → confirm `credentialsRef` field present with `.describe(...)` noting
  "reference only — never the secret".
- **IV4**: `git status` shows `src/mastra/index.ts` unchanged; `npm run dev` still boots the existing
  composition (optional spot-check).
- **IV5**: `npx tsc --noEmit` → exits 0.

**Edge Cases / Key Risks**:
- A `credentialsRef` whose env vars are partially set (token present, username absent) → `git-auth` must
  default the username per host (`x-access-token` for GitHub), not produce a malformed URL.
- `toAuthenticatedUrl` must URL-encode a token containing reserved characters (`/`, `@`, `:`) so the
  authenticated URL stays valid — and must still never be logged.
- The redaction guarantee hinges on **two** disciplines: (a) resolved secrets go to `requestContext`, never
  `setState`; (b) no `console.log`/`logger.info(token)`. The IV2 test must fail loudly if either regresses.
- A missing **git** credential blocks (clone can't proceed); a missing **tracker** token does NOT block
  (FR16). Do not conflate the two error paths.

### Rollback Plan

- **What to revert**: the new files under `src/mastra/tools/develop-story/auth/` and
  `src/mastra/tools/develop-story/tracker/`, `src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts`,
  and the additive `credentialsRef` field in `state.ts`.
- **Revert steps**: `git revert` the story PR (or delete the new files and remove the one state field).
- **Impact of rollback**: none on existing functionality — the modules are not imported by
  `src/mastra/index.ts` or any running workflow yet; removing them changes no runtime behaviour. No secrets
  are stored anywhere, so there is nothing to rotate on rollback.
- **Rollback complexity**: **Simple** (revert PR). No database migration, no schema migration, no data
  mutation. [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#risk-mitigation]

### Technical Constraints

- **Runtime / modules**: native ESM (`type: module`); `import`/`export` only; relative imports extensionless
  in production modules (`moduleResolution: bundler`). [Source: architecture/concepts/tech-stack.md#runtime]
- **TypeScript**: `^6.0.3`, `strict: true`, ES2022, `noEmit: true` (tsc is type-check only).
  [Source: architecture/concepts/tech-stack.md#languages]
- **Schemas**: `zod ^4.4.3`; `.describe(...)` on Studio-/LLM-visible fields; every step declares
  `inputSchema` + `outputSchema`. [Source: architecture/concepts/coding-standards.md#schemas-zod]
- **Imports**: `createStep` from `@mastra/core/workflows`; no new runtime dependency (env-map MVP uses only
  `node:*`). [Source: architecture/concepts/coding-standards.md#modules-imports]
- **No `process.cwd()`**: n/a here (no path reads); host-shaping uses `repoHost`/`repoUrl` from state.
  [Source: prd.develop-story-workflow.md#FR21]
- **Security / secrets (the core of this story)**: per-run resolution from `credentialsRef`; **only the
  reference persisted**; resolved git/tracker tokens MUST NOT appear in state, snapshots, traces, or logs —
  redaction via the existing `SensitiveDataFilter` (auto-applied by `Observability`, defaults `true`); no
  hard-coded secrets. [Source: prd.develop-story-workflow.md#NFR8]
  [Source: architecture/concepts/coding-standards.md#patterns-to-avoid]
- **Error handling**: throw `SecretResolutionError` (an `Error` subclass) with a clear, **secret-free**
  message for a missing **git** credential; the step catches it and returns the blocking variant. A missing
  **tracker** token returns `null` and is non-blocking (FR16).
  [Source: architecture/concepts/coding-standards.md#tools] [Source: prd.develop-story-workflow.md#FR16]

### Git History Insights

- Story 6.1 (commits `cdb5ebe`…`7a38756`, PR #51) broke ground on `src/mastra/workflows/develop-story/` with
  `input-schema.ts` (which already carries `credentialsRef` as an **input** field), `state.ts`, `repo-url.ts`,
  and `steps/parse-repo-url-step.ts`. This story adds the matching **state** field and the resolver that
  consumes the input. Mirror 6.1's exemplars exactly (named-const exports, thin `execute`, discriminated halt
  union, `node:test` fixtures). [Source: `git log --oneline -15`]
- `input-schema.ts` already defines `credentialsRef` with the "Never the secret itself" description — keep the
  `state.ts` description consistent and reinforce the persist-reference-only rule.
  [Source: src/mastra/workflows/develop-story/input-schema.ts]
- The 6.1 QA cycle (gate CONCERNS → qa-fix) turned on the `outputSchema` success-variant **shape**. Keep this
  story's success variant minimal and explicit (`{ ok: true }`) — and crucially **never** return the resolved
  secret in the output. [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.qa.1.run-input-contract-repo-url-parsing.md]
- The composition root `src/mastra/index.ts` is additive-only and was untouched by 6.1/6.2/6.3 — this story
  keeps that discipline (scope decision above). `index.ts` already documents that `Observability`
  auto-applies `SensitiveDataFilter` (line ~45), the redaction backstop AC3 relies on.
  [Source: src/mastra/index.ts]

### Flow

```yaml
---
title: Story 6.4 — resolve per-run git + tracker credentials (reference-in, secrets-to-requestContext)
type: Sequence (sequenceDiagram)
assumptions: >
  The resolve-credentials step runs in Phase -1 (pairing with 6.2's provision step). It resolves
  credentialsRef through the env-namespace secret backend into a scoped git credential and a tracker
  token. Only the reference is written to state; the resolved secrets go to requestContext (ephemeral,
  not snapshotted) and are redacted from traces by SensitiveDataFilter. A missing git credential is a
  blocking halt; a missing tracker token degrades to log-and-continue (FR16). The full TrackerAdapter
  (Epic 8) and the production secret-manager backend are out of scope.
---
```

```mermaid
sequenceDiagram
    participant WF as Workflow (Phase -1)
    participant Step as resolve-credentials-step.execute
    participant SB as secret-backend (env map)
    participant GA as git-auth (resolveGitAuth)
    participant TC as tracker/creds (resolveTrackerToken)
    participant State as state + requestContext

    WF->>Step: execute({ credentialsRef, repoHost, requestContext })
    Step->>GA: resolveGitAuth({ credentialsRef, repoHost, resolveSecret })
    GA->>SB: resolveSecret(credentialsRef, 'git-token')
    alt git token missing/unresolvable (blocking)
        SB-->>GA: undefined
        GA-->>Step: throw SecretResolutionError
        Step-->>WF: { ok: false, blockingIssues } (clean HALT — clone can't proceed)
    else git credential resolved
        SB-->>GA: token
        GA-->>Step: GitCredential { scheme, username, token }
        Step->>TC: resolveTrackerToken({ credentialsRef, resolveSecret })
        TC->>SB: resolveSecret(credentialsRef, 'tracker-token')
        SB-->>TC: token | undefined
        TC-->>Step: token | null  (null ⇒ FR16 log-and-continue, non-blocking)
        Step->>State: setState({ credentialsRef })  %% reference only
        Step->>State: requestContext.set('gitCredential', cred); set('trackerToken', token?)  %% secrets — never state
        Step-->>WF: { ok: true } → clone (6.2) / push (7.2) use toAuthenticatedUrl(repoUrl, cred)
    end
    Note over State: SensitiveDataFilter redacts resolved tokens from traces/snapshots (NFR8)
```

**Architectural assumptions:** the resolve-credentials step is a Phase -1 seam alongside 6.2's provision step;
the resolved git credential is the secret clone/push consume via `toAuthenticatedUrl`, held on
`requestContext` for the run and never snapshotted. Only `credentialsRef` reaches `state`. The git path is
blocking (clone needs it); the tracker path is non-blocking (FR16). The clean-halt path returns a structured
blocking outcome the assembled workflow (Workflow Foundation epic) converts into a `bail()`/HALT.

## QA Handoff

**Completed**: 2026-06-06
**Developer**: develop-story pipeline (run 1)
**Branch**: feature/story.6.4.gitauth-credentials-resolver
**PR**: [added at Step 4]

### Summary of Changes

Per-run git + tracker credential substrate, all standalone/importable modules (no `index.ts`
change, no workflow assembly — Workflow Foundation epic owns that):

- **`src/mastra/tools/develop-story/auth/secret-backend.ts`** (NEW) — MVP env-namespace backend.
  `resolveSecret(credentialsRef, key)` maps `CRED_<UPPER_SNAKE(ref)>_<KEY>`; exports `envVarFor`,
  `SecretKey`, and `SecretResolutionError`. Self-contained (`node:*`/`process.env` only) → node:test-covered.
- **`src/mastra/tools/develop-story/auth/git-auth.ts`** (NEW) — `resolveGitAuth({credentialsRef,
  repoHost, resolveSecret})` → `GitCredential {scheme,username,token}`; `toAuthenticatedUrl()` shaper.
  `resolveSecret` is **injected** and `SecretResolutionError` is **local** → relative-import-free,
  node:test-covered. Username defaults per host (`x-access-token` GitHub, `x-token-auth` Bitbucket).
- **`src/mastra/tools/develop-story/tracker/creds.ts`** (NEW) — `resolveTrackerToken(...)` →
  `string | null`; never throws (FR16 degrade). The Epic 8 `resolveTracker()` adapter is out of scope.
- **`src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts`** (NEW) — thin
  `createStep` wiring the three helpers; discriminated `outputSchema`; writes **only** `credentialsRef`
  via `setState`, resolved secrets via `requestContext.set('gitCredential'|'trackerToken', …)`. Git
  failure → `{ ok:false, blockingIssues }` (broad catch — git-auth's error class isn't shared);
  missing tracker token is non-blocking. Relative imports → `tsc --noEmit`-covered only (by design).
- **`src/mastra/workflows/develop-story/state.ts`** (MODIFIED) — additive `credentialsRef` field
  (`.describe(...)` reinforces reference-only persistence).
- **`src/mastra/workspace/develop-story/provision.ts`** (MODIFIED) — `cloneRepo` gains optional
  `credential?: GitCredential` (type-only import → still relative-import-free) and an injectable
  `runGit` runner. When a credential is supplied it clones from the authenticated URL; default
  `undefined` preserves 6.2's unauthenticated `file://` path. Errors scrub the token and only name
  the bare `repoUrl` (NFR8 defence-in-depth).

**Key implementation decisions:** (1) injected `resolveSecret` + local error class keep the helper
modules node:test-runnable; (2) provision's inline authenticated-URL builder is asserted equal to
`git-auth.toAuthenticatedUrl` by the spec, so it cannot drift; (3) the failed-clone error path
redacts the token in case the real `git` echoes the remote URL.

### Testing Instructions for QA

1. `npm test` → expect 44/44 passing. Relevant specs: `auth/secret-backend.spec.ts`,
   `auth/git-auth.spec.ts` (incl. IV2 redaction), `tracker/creds.spec.ts`,
   `workspace/develop-story/provision.spec.ts` (IV1 credentialed-clone + token-redaction cases).
2. `npx tsc --noEmit` → expect exit 0 (IV5).
3. `git status src/mastra/index.ts` → expect no change (IV4).
4. Inspect `state.ts` → `credentialsRef` present with reference-only `.describe(...)` (AC4).

### Areas Requiring Special Attention

- **Redaction (IV2/NFR8)** is the security spine — verify the token never lands in serialized state
  or any log line, and that `provision.ts`'s failed-clone error scrubs the token.
- **Two error paths must stay distinct** — missing **git** token throws → blocking `{ ok:false }`;
  missing **tracker** token returns `null` → non-blocking (FR16). Do not conflate.
- **node:test relative-import caveat** — `secret-backend.ts`/`git-auth.ts`/`creds.ts` must remain
  relative-import-free (the step is the only relatively-importing module, tsc-only).

### Known Limitations

- MVP secret backend is the env-namespace map only; the GitHub-App-JWT / external-secret-manager
  backend is a deferred swap behind the same `resolveSecret` signature (NFR8).
- The full `TrackerAdapter` + `resolveTracker()` factory is **Epic 8**; this story ships only the
  `resolveTrackerToken` seam. The **push** tool consuming `GitAuth` is **Story 7.2**.
- The thin `resolve-credentials-step.ts` is `tsc --noEmit`-covered only (relative imports); its
  wrapped behaviour is fully exercised by the three helper specs.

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
**Testing Date**: 2026-06-06
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.6.4.qa.1.gitauth-credentials-resolver.md](./story.6.4.qa.1.gitauth-credentials-resolver.md)
- **Gate File**: [story.6.4.gate.1.gitauth-credentials-resolver.yml](./story.6.4.gate.1.gitauth-credentials-resolver.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 4/4 (+ IV1–IV5 all covered)
- **Tests Executed**: 44 (44 pass, 0 fail)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified. NFR8 secret redaction (the story's security spine) is explicitly tested (IV2);
two error paths (blocking git / non-blocking tracker, FR16) are distinct and tested; `tsc --noEmit`
clean (IV5); `src/mastra/index.ts` untouched (IV4).

## QA Report

[Full report: story.6.4.qa.1.gitauth-credentials-resolver.md](./story.6.4.qa.1.gitauth-credentials-resolver.md)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date | Version | Description | Author |
| --- | --- | --- | --- |
| 2026-06-06 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-06 | 1.1 | Review pass: corrected stale 6.2/6.3 status (both accepted/merged), rewired Task 6 to active credentialed `cloneRepo` consumption; status promoted Draft → Ready for Development | Review-Story |
| 2026-06-06 | 1.2 | Implemented all 7 tasks (secret-backend, git-auth, tracker creds, resolve-credentials step, additive state field, credentialed cloneRepo). 44/44 tests pass; tsc clean; index.ts untouched. Status → Ready for Review | develop-story (run 1) |
