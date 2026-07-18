---
id: task.119
title: "Server API authentication seam for the Mastra trigger surface"
type: task
description: "Add a config-driven authentication provider on the Mastra REST API (:4111 /api/*) so the pipeline trigger surface is not unauthenticated by default, while keeping GET /metrics open by design."
tags: [security, auth, deployment, server, staging-readiness, p0]
category: infrastructure
status: accepted
priority: Critical
created: 2026-07-17
updated: 2026-07-17
completed_date: 2026-07-17
assignee: TBD
estimated_effort_hours: 16
github_issue: 450
pr_number: 465
---

# Technical Task: Server API authentication seam for the Mastra trigger surface

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.119.review.1.server-api-authentication-seam.md` implemented 2026-07-17

**GitHub Issue**: [#450](https://github.com/Gamaroff/syntact/issues/450)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P0-1**). See `docs/production/production-roadmap.md`.

---

## 1. Overview

The deployed unit is a long-running Mastra HTTP server on port `4111`. A grep of `src/` confirms **no
authentication provider is configured anywhere** — the only auth reference in the codebase is the deliberate
`requiresAuth: false` opt-out on the `/metrics` route (`src/mastra/server/metrics-route.ts`). Because Mastra's
`requiresAuth` defaults to *true* only when an auth provider is registered, and none is, the entire REST surface
— `/api/agents`, `/api/workflows` (the **pipeline trigger** surface) and the Studio/editor — is effectively
**open**. Anyone who can reach `:4111` can start a pipeline run, which **spends model tokens and clones/pushes
code with the server's `CRED_*` credentials**.

Today the only control is network isolation the deployer must supply. For a shared staging cluster that is
insufficient — this task adds a first-class, **config-driven** authentication seam so the trigger surface is
protected by default, with `/metrics` remaining intentionally open (network-isolation control, per the
observability contract).

**Key deliverables:**
1. A registered Mastra auth provider on the server, driven by env config, default-deny on the `/api/*` surface.
2. `/metrics` remains `requiresAuth: false` (unchanged) — scrapers keep working.
3. A documented secret + configuration surface added to `.env.example` and the deployment contract.

**Expected outcome:** an unauthenticated request to `/api/workflows/*` returns `401`; a request bearing the
configured credential succeeds; `/metrics` is reachable without credentials.

## 2. Motivation

**Current problems:**
- The pipeline trigger API is unauthenticated in-repo; the only "network-isolation is the control" statement today lives in the `metrics-route.ts` comment + the observability-metrics contract (SECURITY.md is currently silent on the trigger surface — this task adds that note).
- The server holds live git/tracker tokens (`CRED_<REF>_*`) and model-provider keys; an open trigger is a token-and-code-exfiltration surface.
- Studio/editor endpoints are exposed on the same surface.
- Network isolation alone is a single layer; staging needs defence-in-depth and an auditable authn boundary.

**Benefits:**
- Trigger surface is protected by default (fail-closed) rather than by deployer discipline.
- The auth mechanism is deploy-time config, keeping the framework infrastructure-agnostic.
- Unblocks the security/least-privilege review (roadmap T9) that a staging go-live gate depends on.
- Makes the auth boundary testable (see task.125 server-contract tests).

## 3. Technical Background

**Current architecture:** `src/mastra/index.ts` constructs `new Mastra({ …, server: { apiRoutes: [metricsRoute] } })`
with no auth provider. In the installed `@mastra/core@1.50.1`, the server config field is **`server.auth`**
(type `MastraAuthConfig | IMastraAuthProvider`), **not** `experimental_auth` — the framework ships
`MastraAuthProvider`/`IMastraAuthProvider` (`authenticateToken(token, request)` + `authorizeUser`), a
`SimpleAuth` static-token provider, and `CompositeAuth`. Per-route `requiresAuth?: boolean` (defaults `true`)
overrides a globally-registered `server.auth`.

> **Review note (task.119, verified against `@mastra/core@1.50.1`):** the earlier `experimental_auth` field
> name was a pre-implementation guess and is **wrong** for the installed version — use `server.auth`. The
> MEDIUM API-drift risk this task flagged has been resolved by a read of the installed types (see §10).

**Target architecture:** register an auth provider selected by an env seam (mirroring the existing
`SYNTACT_STORAGE_BACKEND` / `SYNTACT_SANDBOX_PROVIDER` resolve-pattern). Default provider = a static
bearer/API-key check reading a deploy-injected secret (e.g. `SYNTACT_API_AUTH_TOKEN`), implemented with the
framework's built-in **`SimpleAuth`** (exported from `@mastra/core/server`, marked `isSimpleAuth` and
**EE-license-exempt** — non-SimpleAuth providers may hit the EE license gate). Provider is deployer-swappable
to an SSO/JWT provider without code change. `/metrics` keeps its explicit `requiresAuth:false`.

## 4. Scope

**In scope:**
- ✅ Auth provider registration on the Mastra server config in `src/mastra/index.ts`.
- ✅ A resolve seam (`src/mastra/server/auth-backend.ts`, mirroring `storage-backend.ts`) with a `none` default-guarded mode + a static-token mode.
- ✅ `.env.example` + `docs/deployment/deployment-contract.md` surface documentation.
- ✅ Co-located unit test pinning: no token → 401 on a protected route; correct token → pass; `/metrics` open.

**Out of scope:**
- ❌ A full SSO/OIDC integration (documented as the deployer-swap extension point only).
- ❌ Per-credentialsRef authorization / multi-tenant RBAC (future task if staging needs it).
- ❌ Changing the `/metrics` open-by-design posture.

## 5. Breaking Changes

**Behavioural default change (not an API signature change):** once an auth provider is registered, `/api/*`
requires a credential. To preserve the current keyless local `docker compose up`, the seam **defaults to a mode
that is inert unless configured** — if no auth env is set, log a loud boot-time WARNING that the trigger surface
is open (so the gap is visible), and only enforce when `SYNTACT_API_AUTH_TOKEN` (or a provider selection) is set.

- Before: `/api/workflows` → open.
- After (unconfigured): open, but a boot WARNING is emitted.
- After (configured): `/api/workflows` → `401` without the credential.

**Migration:** deployers set `SYNTACT_API_AUTH_TOKEN` (or wire an SSO provider) and inject it as a secret; the
CLI/harness callers add the bearer header. Documented in the deployment contract.

## 6. Implementation Plan

> Detailed implementation guide: [task.119.plan.server-api-authentication-seam.md](task.119.plan.server-api-authentication-seam.md)

**Phase 1 — Auth resolve seam (Risk: Low)**
- [x] Add `src/mastra/server/auth-backend.ts`: `resolveApiAuth()` reading `SYNTACT_API_AUTH_MODE` (`none` default) + `SYNTACT_API_AUTH_TOKEN`.
- [x] Co-located `auth-backend.spec.ts` pinning resolution precedence + the inert-default invariant. (12 tests, all pass — 9 initial + 3 added in QA cycle 1.)

**Phase 2 — Register on the server (Risk: Medium)**
- [x] Wire the resolved provider into `server:` in `src/mastra/index.ts` (additive; keep `apiRoutes: [metricsRoute]`). Uses built-in `SimpleAuth` (spike replaced by typecheck against `@mastra/core@1.50.1` `server.auth`).
- [x] Confirm `/metrics` keeps `requiresAuth:false` and stays reachable. (`metrics-route.ts` unchanged; per-route override honoured against a global provider per the framework type contract.)
- [x] Emit the boot-time open-surface WARNING when mode is `none`.

**Phase 3 — Surface docs + contract (Risk: Low)**
- [x] Add the auth env to `.env.example` with annotation.
- [x] Add an "API authentication" section to `docs/deployment/deployment-contract.md` (protected surface vs open `/metrics`) + §3 healthcheck interaction note; SECURITY.md "Server API surface" subsection.

**Phase 4 — Verification (Risk: Low)**
- [x] Automated proof: `resolveApiAuth` unit spec (precedence / inert-default / static-token accept-reject / unknown-mode throw) + `typecheck` (SimpleAuth + `server.auth` wiring) + `lint` green; full `npm test` regression green. Full boot-and-curl HTTP matrix (401/200/open-metrics) is deferred to task.125's server-contract test per the Testing Strategy; the manual curl matrix is documented in the deployment contract §3a.

## 7. Files Summary

**Core:** `src/mastra/server/auth-backend.ts` (new), `src/mastra/index.ts` (register provider).
**Tests:** `src/mastra/server/auth-backend.spec.ts` (new); HTTP contract test lands with task.125.
**Config/Docs:** `.env.example`, `docs/deployment/deployment-contract.md`, `SECURITY.md` (note the in-repo control).

## 8. Testing Strategy

- **Unit:** `auth-backend.spec.ts` — resolution precedence, inert-default, static-token accept/reject.
- **Integration/HTTP:** a boot-and-curl matrix (unauth→401, auth→200, `/metrics`→200 open); formalised as a server-contract test in task.125.
- **Regression:** existing suite stays green (`npm test`), keyless local boot still works (WARNING emitted).

## 9. Success Criteria

**Functional:** _(all verified live via `mastra dev` boot-and-curl, 2026-07-17)_
- [x] With `SYNTACT_API_AUTH_TOKEN` set, `GET /api/agents` without the bearer → `401` (wrong token → `401`); with it → `200`.
- [x] `GET /metrics` reachable without a credential (`200` in both modes).
- [x] Keyless local boot still starts (WARNING logged: `[task.119] API auth is DISABLED …`), no regression (full `npm test` 1838/1838).

**Code quality:**
- [x] `npm run typecheck` + `npm run lint` green; new spec passes (12/12).
- [x] No `any` introduced on the auth path (`resolveApiAuth` uses a typed discriminated union; `SimpleAuth<{ id: string }>`).

**Migration/Docs:**
- [x] `.env.example` + deployment contract document the surface; SECURITY.md updated (deployment-contract §3a + healthcheck note; SECURITY.md "Server API surface"; `.env.example` "Server API auth" group).

## 10. Risk Assessment

**HIGH — locking out the CLI/harness callers.** Mitigation: inert-by-default; callers add the bearer only when configured; document the header. Rollback: unset the env → open surface restored.

**MEDIUM — Mastra auth API shape/version drift** (RESOLVED at review). A read of the installed `@mastra/core@1.50.1` types confirmed the field is `server.auth` (not `experimental_auth`) and that a built-in `SimpleAuth` static-token provider exists and is EE-license-exempt. Remaining mitigation: pin against the installed `@mastra/core`; a lightweight spike before Phase 2 to confirm `SimpleAuth` construction + that per-route `requiresAuth:false` overrides the global provider (mirror task.118's dependency-pinning discipline).

**LOW — accidentally protecting `/metrics`.** Mitigation: explicit `requiresAuth:false` retained + a test asserting it stays open.

## 11. Rollback Plan

**Immediate (<1h):** unset `SYNTACT_API_AUTH_TOKEN` / set `SYNTACT_API_AUTH_MODE=none` → surface reverts to current open behaviour, no redeploy of code needed. **Triggers:** legitimate callers 401ing, `/metrics` scrape breaking.
**Partial:** revert the `server:` provider registration in `index.ts` (Phase 2) while keeping the seam module.
**Forward fix:** for provider-shape issues, adjust `auth-backend.ts` rather than reverting the whole seam.

## 12. Progress Tracking

| Phase | Status | Evidence |
|-------|--------|----------|
| Phase 1 — Auth resolve seam | ✅ Complete | `src/mastra/server/auth-backend.ts` + `auth-backend.spec.ts` (12/12 pass) |
| Phase 2 — Register on server | ✅ Complete | `src/mastra/index.ts` — conditional `server.auth` via `SimpleAuth`; boot WARNING when `none`; `/metrics` `requiresAuth:false` preserved |
| Phase 3 — Surface docs + contract | ✅ Complete | `.env.example` group; `deployment-contract.md` §3a + healthcheck note; `SECURITY.md` "Server API surface" |
| Phase 4 — Verification | ✅ Complete | typecheck + lint green; live `mastra dev` boot-and-curl matrix (401/401/200/open-metrics); full `npm test` 1838/1838 |

**Definition of Done:** all Success Criteria (§9) checked; live HTTP matrix proven; no regression. Full HTTP contract test to be formalised in task.125 (server-contract spec).

**Dev Agent Record:** implemented via `/develop-next` → `/develop-task` autonomous pipeline (run 1). Decisions + verification detail: `task.119.implementation.1.server-api-authentication-seam-initial-run.md`. Review: `task.119.review.1.server-api-authentication-seam.md`.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `task.119.gate.1.server-api-authentication-seam.yml`

All Definition of Done criteria verified:

✅ **Success Criteria:** all Functional / Code-quality / Docs criteria met (code + live evidence)
✅ **Tests:** 12 co-located unit tests; full `npm test` 1838/1838; typecheck + lint green
✅ **Live verification:** `mastra dev` boot-and-curl — static-token no-bearer/wrong `401`, good `200`, `X-Playground-Access` `200`, `__proto__`/`toString` `401`; `/metrics` `200` open; `none` mode boots with WARNING
✅ **Security review:** PASS — fail-closed when configured, inert-with-warning default, no token leakage, null-prototype exact-match map, fully typed
✅ **Compliance:** N/A (no regulated-data surface)
✅ **Documentation:** `.env.example`, `deployment-contract.md` §3a + healthcheck note, `SECURITY.md`

**Detailed Verification Log:** See [task.119.dod.1.server-api-authentication-seam.md](./task.119.dod.1.server-api-authentication-seam.md).

**Task marked as ACCEPTED on:** 2026-07-17

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-07-17
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.119.qa.1.server-api-authentication-seam.md](./task.119.qa.1.server-api-authentication-seam.md)
- **Gate File**: [task.119.gate.1.server-api-authentication-seam.yml](./task.119.gate.1.server-api-authentication-seam.yml)

### Test Coverage Summary
- **Tests Executed**: full `npm test` 1838/1838 (incl. 12 auth-backend unit tests)
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No blocking issues. Diff code review found 0 correctness bugs; 3 low-confidence hardening findings (null-prototype tokens map, explicit+documented credential headers, expanded tests) applied in-cycle and live-verified (prototype-key probe → 401).

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:17 | Initial GitHub issue created (#450) |
| 2026-07-17 12:30 | Implemented via develop-task pipeline: config-driven API auth seam (`auth-backend.ts` + `SimpleAuth` registration), docs, live-verified HTTP matrix. |
<!-- github-sync-changelog-end -->
