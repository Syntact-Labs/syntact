# QA Report: Task 119 - Server API authentication seam for the Mastra trigger surface

**Task**: [Link to task document](./task.119.server-api-authentication-seam.md)
**Gate File**: [task.119.gate.1.server-api-authentication-seam.yml](./task.119.gate.1.server-api-authentication-seam.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, Step 5)
**Review Date**: 2026-07-17
**Gate Status**: PASS

---

## Executive Summary

Task 119 delivers a config-driven, fail-closed authentication seam for the Mastra `/api/*` trigger surface, keeping `/metrics` open by design. Implementation matches the spec, follows the established resolve-seam precedent, and was verified end-to-end with a live `mastra dev` boot-and-curl matrix. A blocking diff code review surfaced no correctness bugs; three low-confidence hardening findings were applied in-cycle (null-prototype tokens map, explicit+documented credential headers, expanded test coverage).

**Overall Assessment**: PASS
**Deployment Recommendation**: Staging APPROVED; Production CONDITIONAL (must set the token before exposing `:4111`).

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 4 implementation phases completed
- [x] Tests passing
- [x] Breaking changes documented (behavioural default; migration = set env)
- [x] Code on feature branch `feature/task.119.server-api-authentication-seam` with open PR #465

### Testing Approach
- [x] Automated Testing (unit — `node:test`)
- [x] Integration/HTTP Testing (live `mastra dev` boot-and-curl)
- [x] Regression Testing (full `npm test`)
- [x] Security Review (auth-path scrutiny + prototype-key probe)
- [x] Code Review (Step 3b — blocking)

### Review Methodology
Direct tools + one blocking diff code-review Explore subagent (Step 3b). Standard mode; auth/security task so the review focused on bypass/precedence/edge-case risk. `code_review_blocking=true` (pipeline override).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Auth resolve seam | PASS | Verified | `auth-backend.ts` pure discriminated-union `resolveApiAuth()`; `auth-backend.spec.ts` 12 tests |
| Phase 2: Register on server | PASS | Verified | `index.ts` conditional `server.auth` via `SimpleAuth`; boot WARNING when `none`; `/metrics` `requiresAuth:false` untouched |
| Phase 3: Surface docs + contract | PASS | Verified | `.env.example`, `deployment-contract.md` §3a + healthcheck note, `SECURITY.md` |
| Phase 4: Verification | PASS | Verified | typecheck + lint + live HTTP matrix + full suite |

**Overall Phase Completion**: 4/4 passed

---

## Success Criteria Verification

**Functional** (all live-verified via `mastra dev`):

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `/api/agents` no-bearer (static-token mode) | 401 | 401 | PASS |
| `/api/agents` wrong token | 401 | 401 | PASS |
| `/api/agents` correct token | 200 | 200 | PASS |
| `/metrics` no credential | 200 (open) | 200 | PASS |
| Keyless local boot + WARNING | boots + warns | boots + WARN logged | PASS |

**Code quality:**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| typecheck + lint | green | exit 0 / 0 issues | PASS |
| new spec | passes | 12/12 | PASS |
| No `any` on auth path | none | typed union + `SimpleAuth<{id:string}>` | PASS |

**Migration/Docs:** `.env.example` + deployment contract §3a + SECURITY.md — PASS.

---

## Breaking Changes Validation

### Breaking Change: `/api/*` requires a credential once configured
Documented: Yes · Migration Path Provided: Yes (set `SYNTACT_API_AUTH_TOKEN`; callers add the bearer/X-Playground-Access header) · Migration Tested: Yes (live) · Consumer Code Updated: N/A (framework seam; healthcheck interaction documented in contract §3) 

**Overall Breaking Changes Assessment:** PASS — inert-by-default preserves current behaviour; enforcement only when configured.

---

## Issues Found

HIGH: 0, MEDIUM: 0, LOW: 0 (bug files). No blocking issues.

---

## NFR Assessment

- **Security — PASS**: fail-closed when configured; inert-default + loud WARNING; token from env, no leak; null-prototype tokens map (prototype-key probe rejected live); exact-match bearer; blank-token rejected at resolve time.
- **Performance — PASS**: per-request header check; unconfigured runtime byte-identical.
- **Reliability — PASS**: env-only rollback; actionable throws on misconfig.
- **Maintainability — PASS**: mirrors storage/sandbox seam; strip-safe seam; 12 tests; documented surface.

---

## Code Review

From Step 3b (blocking; `code_review_blocking=true`). **0 high/medium correctness bugs.** Three low-confidence findings — all **applied in-cycle**:

**Correctness/hardening (2, applied):**
- [bug/low] `src/mastra/index.ts` — `SimpleAuth` inherited the framework default header pair (`Authorization`, `X-Playground-Access`) implicitly; docs only mentioned `Authorization`. → Made headers **explicit** and documented `X-Playground-Access` (Studio path) in deployment-contract §3a.
- [bug/low] `src/mastra/index.ts` — plain-object `tokens` map let prototype keys (`__proto__`, `toString`) resolve truthy in `authenticateToken` (contained by `authorizeUser`, but fragile). → Switched to **`Object.create(null)`**; verified live that `__proto__`/`toString` tokens now return 401.

**Cleanup (1, applied):**
- `src/mastra/server/auth-backend.spec.ts` — missing downshift-precedence + explicit-token trim/blank tests. → Added 3 tests (12 total).

No finding was promoted to a gate `top_issues` entry (none were high-confidence bugs); all addressed regardless.

---

## Regression Testing

Full `npm test` — **1838/1838 pass, 0 fail** (includes the 12 auth-backend tests). No adjacent breakage; `/metrics` route unchanged and still open.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck                       # exit 0
biome lint <changed files>              # 0 issues
node --experimental-strip-types --test src/mastra/server/auth-backend.spec.ts   # 12/12
npm test                                # 1838/1838
mastra dev + curl matrix (none & static-token modes, incl. prototype-key probe)
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: Spec fully met and live-verified; no correctness bugs; security-relevant hardening applied in-cycle; no regression.
**Quality Score**: 100/100

**Deployment Recommendation**: Staging APPROVED; Production CONDITIONAL — set `SYNTACT_API_AUTH_MODE=static-token` + `SYNTACT_API_AUTH_TOKEN` before exposing `:4111`.

---

**Next Steps**: Proceed to finalise. Formalise the HTTP contract test in task.125.
