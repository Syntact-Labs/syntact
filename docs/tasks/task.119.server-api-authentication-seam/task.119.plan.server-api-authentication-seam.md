---
id: task.119.plan
title: "Implementation Plan: Server API authentication seam"
type: plan
task-ref: task.119.server-api-authentication-seam.md
---

# Implementation Plan: Server API authentication seam

> Requirements and success criteria: [task.119.server-api-authentication-seam.md](task.119.server-api-authentication-seam.md)

## Overview

Add a config-driven auth provider to the Mastra server so `/api/*` is fail-closed when configured, keeping
`/metrics` open. Follow the established resolve-seam pattern (`storage-backend.ts` / `pipeline/workspace/sandbox.ts`) so the
mechanism is deploy-time config, not code.

## Phase-by-Phase Implementation Guide

### Phase 1: Auth resolve seam

**Files:** `src/mastra/server/auth-backend.ts` (new), `src/mastra/server/auth-backend.spec.ts` (new).

**Pattern to reuse:** copy the shape of `src/mastra/storage-backend.ts` `resolveStorageBackend()` —
explicit-arg → env → default precedence, a clear throw for an unknown mode, a spec pinning the default.
(The sandbox precedent is `src/mastra/pipeline/workspace/sandbox.ts` `resolveProvider()`, not a top-level
`sandbox.ts`.)

**Shape:**
```ts
// resolveApiAuth(): { mode: 'none' } | { mode: 'static-token'; token: string }
// SYNTACT_API_AUTH_MODE: 'none' (default) | 'static-token'
// SYNTACT_API_AUTH_TOKEN: required when mode === 'static-token'
```
When mode is `static-token` but no token is set → throw a clear, actionable error (mirror storage-backend's
"named backend + point here" message).

### Phase 2: Register on the server

**File:** `src/mastra/index.ts` — the `server:` block (currently `server: { apiRoutes: [metricsRoute] }`).

- The installed `@mastra/core@1.50.1` server field is **`server.auth`** (NOT `experimental_auth`). A brief
  spike (as task.118 did for the gateway type identity) should confirm `SimpleAuth` construction from
  `@mastra/core/server` and that per-route `requiresAuth:false` still overrides a globally-registered
  `server.auth`. Provider interface: `authenticateToken(token, request)` + `authorizeUser` on
  `MastraAuthProvider`/`IMastraAuthProvider`.
- For `mode === 'static-token'`, prefer the built-in **`SimpleAuth`** (EE-license-exempt via `isSimpleAuth`)
  over hand-rolling a `MastraAuthProvider` subclass — non-SimpleAuth providers may trip the EE license gate.
- Register `server.auth` only when `resolveApiAuth().mode !== 'none'`; keep `apiRoutes: [metricsRoute]`.
- When mode is `none`, `mastra.getLogger().warn(...)` at boot: trigger surface is unauthenticated.

### Phase 3: Surface docs + contract

- `.env.example` — add `SYNTACT_API_AUTH_MODE` / `SYNTACT_API_AUTH_TOKEN` under a new "Server API auth" group.
- `docs/deployment/deployment-contract.md` — new §: protected `/api/*` vs open `/metrics`; note the SSO-swap extension point.
- `SECURITY.md` — replace "network isolation is the control" with "config-driven auth + network isolation".

### Phase 4: Verification

- Boot the built server with and without the token; curl `/api/agents` + `/metrics`; assert 401 / 200 / open.
- Hand the HTTP assertions to task.125 to formalise as a server-contract spec.

## Key Patterns and References

- `src/mastra/storage-backend.ts` — the resolve-seam precedent (default-guarded, throws on unknown).
- `src/mastra/server/metrics-route.ts` — the `requiresAuth:false` per-route override to preserve.
- `src/mastra/index.ts` — composition root; registration must stay additive.
- task.118 dependency-pinning discipline — spike the `@mastra/core` auth contract before wiring.

## Testing Approach

- `auth-backend.spec.ts`: precedence, inert default, unknown-mode throw, static-token accept/reject.
- HTTP matrix (task.125): unauth `/api/*`→401, auth→200, `/metrics`→open.
- Regression: `npm test` green; keyless local boot still works.
