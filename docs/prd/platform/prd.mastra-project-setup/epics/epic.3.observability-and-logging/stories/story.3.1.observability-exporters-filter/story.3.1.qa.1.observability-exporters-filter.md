# QA Report: Story 3.1 — Observability exporters + SensitiveDataFilter

**Epic**: Epic 3 — Observability and Logging
**Story**: 3.1 — Observability exporters + SensitiveDataFilter
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-02
**Status**: CONCERNS
**Quality Score**: 90/100
**PR**: [#18](https://github.com/Gamaroff/syntact/pull/18)

---

## Executive Summary

Story 3.1 implements the observability wiring for the Mastra instance: `@mastra/observability@1.14.0` installed, `Observability` registered additively on the `Mastra` constructor with `MastraStorageExporter` (always-on) and `MastraPlatformExporter` (token-gated), and `.env.example` updated with the optional `MASTRA_PLATFORM_ACCESS_TOKEN` entry. A `tsconfig.json` fix (`"types":["node"]`) was required and applied.

All statically verifiable acceptance criteria (AC1, AC4) pass. AC2 (trace emission), AC3 (SensitiveDataFilter effectiveness), and IV1 (regression) require manual Studio verification — this is expected given the project has no automated test runner. Gate is **CONCERNS** pending that manual confirmation.

---

## Review Methodology

**Adaptive strategy**: Direct tools (small story — 2 non-doc source files changed: `src/mastra/index.ts` + `tsconfig.json`; `package.json`/`.env.example` are config; no test runner configured). Parallel agents not warranted.

---

## Testing Scope

### Prerequisites Verified

- [x] Code implemented and committed on `feature/story.3.1.observability-exporters-filter`
- [x] PR #18 open against `feature/epic.3.observability-and-logging`
- [x] `npx tsc --noEmit` → exit 0 (NFR1 gate)
- [x] `@mastra/observability@^1.14.0` recorded in `package.json`
- [x] No automated test runner — manual verification is the documented approach (story §Testing)

### Testing Approach

- [x] Static code review (src/mastra/index.ts, .env.example, tsconfig.json, package.json)
- [x] TypeScript type-check (`npx tsc --noEmit`)
- [x] Installed API verification (node_modules/@mastra/observability/dist/*.d.ts)
- [ ] Manual Studio load + weatherAgent invocation (requires GOOGLE_API_KEY)
- [ ] Trace/span inspection for AC2 and AC3

---

## Test Results Summary

### Acceptance Criteria Status

| AC  | Description | Status | Notes |
|-----|-------------|--------|-------|
| AC1 | `@mastra/observability` installed; `Observability` with `MastraStorageExporter` + gated `MastraPlatformExporter` + `SensitiveDataFilter` registered | ✅ PASS | All verified statically |
| AC2 | Invoking weatherAgent emits step/agent traces in Studio/exporter | ⚠️ PENDING | Manual Studio verification required |
| AC3 | No secret in any span (SensitiveDataFilter verified) | ⚠️ PENDING | Manual span inspection required |
| AC4 | `MASTRA_PLATFORM_ACCESS_TOKEN` documented as optional/commented in `.env.example` | ✅ PASS | Verified — correct format and comment |
| IV1 | weatherAgent and stores keep working unchanged | ⚠️ PENDING | Manual Studio boot + agent invocation required |

### Detailed AC1 Verification

1. **Package installed**: `"@mastra/observability": "^1.14.0"` in `package.json` ✅
2. **Import style**: `import { Observability, MastraStorageExporter, MastraPlatformExporter } from '@mastra/observability'` — package-root, extension-less, named (consistent with existing codebase) ✅
3. **Additive registration**: `observability:` key added after `storage:` in existing `new Mastra({...})` call; `agents` and `storage` blocks byte-for-byte unchanged (CR2) ✅
4. **Config shape**: `new Observability({ configs: { default: { serviceName: 'syntact', exporters: [...] } } })` — matches `ObservabilityRegistryConfig` / `ObservabilityInstanceConfig` (verified against installed .d.ts) ✅
5. **MastraStorageExporter**: always-on, no-arg constructor, writes to the instance's configured storage (routes to DuckDB `observability` domain via Epic 2 composite store) ✅
6. **MastraPlatformExporter**: conditionally included via `...(process.env.MASTRA_PLATFORM_ACCESS_TOKEN ? [new MastraPlatformExporter()] : [])` — absent token → exporter not constructed → no error ✅
7. **SensitiveDataFilter**: auto-applied by `Observability` (verified: `ObservabilityRegistryConfig.sensitiveDataFilter` defaults to `true`; filter appended to every instance's `spanOutputProcessors` and runs last) ✅

### Detailed AC4 Verification

`.env.example` entry:
```
# Mastra platform observability (optional).
# When set, enables the MastraPlatformExporter to ship traces to Mastra Cloud.
# Leave unset for local-only observability — the runtime degrades gracefully without it.
# MASTRA_PLATFORM_ACCESS_TOKEN=your-mastra-platform-access-token-here
```
- Line is commented (optional) ✅
- Explains purpose and graceful degradation ✅
- No real token value committed ✅
- `.env` unchanged (gitignored) ✅

### tsconfig.json Fix Verification

Added `"types": ["node"]` to `compilerOptions`. This is correct and necessary:
- `@types/node@^25.9.1` was already a devDependency
- `moduleResolution: "bundler"` requires explicit `types` for Node.js globals
- `process.env` is used in `src/mastra/index.ts` (and potentially elsewhere in the Mastra runtime)
- This is a project-level omission fix, not a story-specific workaround ✅

---

## Issues Found

### MEDIUM Severity Issues (1)

#### Issue 1: AC2/AC3/IV1 require manual Studio verification — not yet confirmed

**Severity**: MEDIUM
**Category**: Test Coverage / Acceptance Criteria Completeness
**Observation**: Task 5 manual verification subtasks in the story are marked `[ ]` (unchecked): Studio load, weatherAgent invocation, trace emission confirmation (AC2), span inspection for redaction (AC3), and regression check (IV1).

**Context**: This is the expected state for this project — no automated test runner is configured and `npm test` is a stub. The story explicitly specifies these as manual verification steps. However, they have not yet been confirmed.

**Impact**: AC2 (trace emission), AC3 (SensitiveDataFilter effectiveness), and IV1 (regression) are unconfirmed. The implementation is correct per code review, but runtime behavior is unverified.

**Required Actions Before Acceptance**:
1. Run `npm run dev` → confirm Mastra Studio loads at `http://localhost:4111` with observability attached and `weatherAgent` present (IV1).
2. Invoke `weatherAgent` with a prompt (requires `GOOGLE_API_KEY` in `.env`) and confirm span/trace tree appears in Studio's Observability view (AC2).
3. Inspect span `input`/`output`/`attributes`/`metadata` — confirm API key and other secrets appear as `[REDACTED]`, not in plaintext (AC3).
4. Confirm boot succeeds with `MASTRA_PLATFORM_ACCESS_TOKEN` unset (AC4 graceful degradation).

**Retest**: Check Task 5 manual subtasks against the story's Manual Testing Steps section.

**Gate impact**: CONCERNS (implementation verified statically; runtime confirmation pending)

### LOW Severity Issues (1)

#### Issue 2: @mastra/observability version drift from tech-stack.md

**Severity**: LOW
**Category**: Documentation / Version Reconciliation
**Observation**: `tech-stack.md` lists `@mastra/observability ^1.13.0`; installed version is `1.14.0`. Minor bump within the semver range.

**Impact**: No functional impact. This is a known, documented deferral — the story's Dev Agent Record notes it for Epic 5 FR16 reconciliation.

**Action**: None required now. Epic 5 will reconcile.

---

## NFR Compliance Assessment

### Security ✅ PASS

- No hardcoded secrets or tokens committed
- `MASTRA_PLATFORM_ACCESS_TOKEN` is optional and commented in `.env.example`
- `SensitiveDataFilter` auto-applied by `Observability` (field list includes: `password`, `token`, `secret`, `key`, `apikey`, `auth`, `authorization`, `bearer`, `bearertoken`, `jwt`, `credential`, `clientsecret`, `privatekey`, `refresh`, `ssn`)
- `process.env.MASTRA_PLATFORM_ACCESS_TOKEN` gating prevents exporter construction without token
- No SQL injection risk; no XSS risk (no HTTP endpoints)

### Performance ✅ PASS

- `Observability` registration is synchronous and cheap (no I/O at startup)
- `MastraStorageExporter` uses batched async writes — no blocking in hot path
- `MastraPlatformExporter` is conditionally absent in local dev — no network overhead
- No per-request overhead beyond existing Mastra tracing infrastructure

### Reliability ✅ PASS

- Platform exporter absent-token path: conditional spread prevents construction → no startup error
- `MastraStorageExporter` writes to the already-validated Epic 2 DuckDB store
- `Observability` auto-applies `SensitiveDataFilter` last in `spanOutputProcessors` chain — survives upstream processor mutations
- Rollback plan documented (additive change — revert to Epic 2 baseline is trivial)

### Maintainability ⚠️ CONCERNS

- No automated tests (expected and documented — `npm test` is a stub, no test runner configured)
- Manual verification is the project's documented quality gate at this stage
- Code is clean: no `any` types, no `@ts-ignore`, no magic numbers, consistent import style
- `tsconfig.json` `"types": ["node"]` fix improves type correctness for future code
- The observability wiring is fully contained in `src/mastra/index.ts` — single source of truth

---

## Requirements Traceability

No caller-supplied traceability matrix. Internal mapping:

| AC | Verified By | Coverage |
|----|-------------|----------|
| AC1 | Static code review + tsc --noEmit + installed .d.ts inspection | Full (static) |
| AC2 | Manual Studio verification (pending) | None (automated) |
| AC3 | Manual span inspection (pending) | None (automated) |
| AC4 | Static .env.example inspection | Full |
| IV1 | Manual Studio boot (pending); agents/storage code unchanged (static) | Partial |

**Traceability note**: AC2, AC3, and IV1 are runtime-only verifiable. The code path is correct and the `SensitiveDataFilter` default is confirmed via the installed package's type definitions, but end-to-end confirmation requires a running Mastra instance.

---

## Code Quality Assessment

### src/mastra/index.ts

- Import added in the correct position (after framework imports, before local imports) ✅
- Three named imports from package root — no subpath import anti-pattern ✅
- `observability:` key placed after `storage:` block — consistent with comment "Later epics extend this constructor argument additively" ✅
- Conditional exporter spread `...(process.env.X ? [new Y()] : [])` is idiomatic and documented pattern ✅
- Comment explains the Epic 3 relationship, DuckDB routing, and SensitiveDataFilter default clearly ✅
- `agents` and `storage` entries: no mutation, no change ✅
- `SensitiveDataFilter` not manually instantiated — correct (auto-applied by default) ✅

### .env.example

- Four-line block: correct format (comment lines then commented variable) ✅
- Comment explains purpose and graceful degradation ✅
- `# MASTRA_PLATFORM_ACCESS_TOKEN=your-mastra-platform-access-token-here` format matches existing entries ✅

### tsconfig.json

- `"types": ["node"]` added correctly inside `compilerOptions` ✅
- No other compiler options modified ✅

### package.json / package-lock.json

- `"@mastra/observability": "^1.14.0"` in `dependencies` (not devDependencies — correct, it's a runtime dep) ✅

---

## Recommendations

### Required Before Acceptance

1. Complete manual Studio verification (Task 5 remaining subtasks):
   - `npm run dev` → Studio load + weatherAgent visible
   - Invoke weatherAgent → traces visible in Observability view
   - Inspect spans → secrets show as `[REDACTED]`
   - Boot without `MASTRA_PLATFORM_ACCESS_TOKEN` → no error

### Not Blocking

2. Epic 5: reconcile `tech-stack.md` `^1.13.0` → `^1.14.0` (FR16)
3. Future: consider whether to add `GOOGLE_API_KEY` note to the manual testing steps (it's in the story already — informational only)

---

## Test Artifacts

### Files Reviewed

- `src/mastra/index.ts`
- `.env.example`
- `tsconfig.json`
- `package.json`
- `node_modules/@mastra/observability/dist/index.d.ts`
- `node_modules/@mastra/observability/dist/default.d.ts`
- `node_modules/@mastra/observability/dist/exporters/mastra-storage.d.ts`
- `node_modules/@mastra/observability/dist/exporters/mastra-platform.d.ts`
- `node_modules/@mastra/observability/dist/config.d.ts`

### Checks Executed

```bash
npx tsc --noEmit          # → exit 0 (0 errors)
git diff --name-only ...  # → 5 source files changed
grep "@mastra/observability" package.json  # → "^1.14.0"
```

---

## Final Assessment

### Gate Status: CONCERNS

**Rationale**: AC1 and AC4 are fully verified statically. AC2, AC3, and IV1 require manual Studio verification that has not yet been confirmed. The implementation is correct; this is an expected QA step for a project without an automated test runner. No blocking code defects found.

### Deployment Recommendation: APPROVED WITH CONDITIONS

**Conditions**: Complete manual Studio verification (Task 5 remaining subtasks) and confirm traces emit and SensitiveDataFilter redacts secrets before marking the story `accepted`.

### Next Steps

1. Developer or QA: Run `npm run dev`, invoke `weatherAgent`, inspect traces in Studio
2. Confirm AC2 (trace emission), AC3 (no secrets in spans), IV1 (agent + stores regression-free)
3. Re-run `/finalise` once manual verification is confirmed — story can be accepted

---

**QA Report**: `story.3.1.qa.1.observability-exporters-filter.md` (co-located)
**Gate File**: `story.3.1.gate.1.observability-exporters-filter.yml` (co-located)
