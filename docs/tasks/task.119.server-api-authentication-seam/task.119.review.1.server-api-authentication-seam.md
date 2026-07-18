# Task Review Report: Task 119 — Server API authentication seam for the Mastra trigger surface

**Reviewed:** 2026-07-17
**Review Depth:** Standard (pipeline / develop-task Step 2)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 4 review recommendations implemented — 2026-07-17

---

## Executive Summary

Task 119 is a well-structured, correctly-scoped staging-readiness hardening task that adds a config-driven, fail-closed auth seam to the Mastra `/api/*` trigger surface while keeping `/metrics` open by design. Two parallel pre-pass agents (architecture alignment + codebase scan) confirmed the task is **not-started** (clean slate — none of the proposed artifacts exist) and that the resolve-seam precedent it copies (`storage-backend.ts`) is real and accurately described. The one material issue was a **technical inaccuracy in the named framework API**: the task/plan referenced `server.experimental_auth`, but the installed `@mastra/core@1.50.1` exposes the field as `server.auth` and ships a ready-made EE-license-exempt `SimpleAuth` static-token provider — this was corrected in-place so `/develop` targets the real API.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both fixed)
**Optional Improvements:** 2 💡 (1 fixed, 1 noted)

**User Clarifications:** 0 (autonomous develop-task pipeline run)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Pre-pass Summaries

**Agent B — architecture alignment:** `drift` (one high-severity field-name drift; all other claims confirmed).
**Agent C — codebase scan:** `not-started` — `src/mastra/server/` contains only `metrics-route.ts`; zero hits for `SYNTACT_API_AUTH` / `experimental_auth` / `resolveApiAuth` / `MastraAuth` (except the explanatory comment in `metrics-route.ts`).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Change Log).
- OKF frontmatter conformant: `type: task` ✅, `description` ✅, `tags` is a YAML list ✅.
- Filename follows `task.{id}.{name}.md` convention ✅.
- No unfilled placeholders / TBD markers.
- Tracker linkage: `github_issue: 450` present, verified OPEN, body cross-reference `[#450]` present ✅.
- `estimated_effort_hours: 16` present — no rubric divergence flag.

---

## 2. Technical Accuracy (Anti-Hallucination)

**Status:** ISSUES FOUND → FIXED
**Hallucinations Detected:** 1 (framework field name)

#### Important (fixed)
- **Wrong Mastra server-config field name.** Task §3 + §6 Phase 2 and plan Phase 2 named `server.experimental_auth`. The installed `@mastra/core@1.50.1` uses **`server.auth`** (`MastraAuthConfig | IMastraAuthProvider`); `experimental_auth` has **zero** hits in the installed dist. Left uncorrected, `/develop` would spike against a non-existent field.
  - **Fix applied:** rewrote §3 to describe `server.auth`, the `MastraAuthProvider`/`IMastraAuthProvider` interface (`authenticateToken` + `authorizeUser`), and per-route `requiresAuth` override; added a dated review note; updated §10 MEDIUM risk to "RESOLVED at review"; corrected plan Phase 2.

#### Important (fixed)
- **Provider strategy under-specified + EE-license trap.** The task said "static bearer/API-key check" without naming a provider; hand-rolling a `MastraAuthProvider` subclass risks the framework's EE license gate.
  - **Fix applied:** §3 Target architecture + plan Phase 2 now prefer the built-in **`SimpleAuth`** (exported from `@mastra/core/server`, marked `isSimpleAuth`, EE-license-exempt) for the default `static-token` mode.

**Confirmed accurate (no change needed):**
- `src/mastra/index.ts:115` server block is `{ apiRoutes: [metricsRoute] }` with no auth ✅.
- `src/mastra/server/metrics-route.ts:22` sets `requiresAuth: false` ✅ (and per-route override is honoured against a global `server.auth`).
- `src/mastra/storage-backend.ts` `resolveStorageBackend()` precedence + throw pattern is exactly as described ✅.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Four phases (seam → register → docs → verify), each with explicit files, concrete shape, and risk level.
- Co-located plan file gives a copy-the-shape reference to `storage-backend.ts` and a typed `resolveApiAuth()` signature.

#### Optional (fixed)
- **Sandbox precedent path drift.** Plan/task referenced a top-level `sandbox.ts`; the actual precedent is `src/mastra/pipeline/workspace/sandbox.ts` (`resolveProvider()`).
  - **Fix applied:** corrected the path in both the task (§3) and the plan (Overview + Phase 1).

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary matches the phase-level file lists.
- Testing Strategy maps to Success Criteria (unit precedence/inert-default/accept-reject; HTTP 401/200/open matrix, formalised in task.125).
- Breaking-change analysis is honest: inert-by-default with a loud boot WARNING preserves keyless local `docker compose up`; enforcement only when configured.
- Rollback plan is realistic (env unset → open surface restored, no code redeploy).

#### Optional (noted — minor accuracy)
- **SECURITY.md attribution.** §2 originally implied SECURITY.md already carries the "network isolation is the control" posture; the pre-pass found that statement lives in the `metrics-route.ts` comment + observability contract, and SECURITY.md is currently silent on the trigger surface.
  - **Fix applied:** softened §2 to state SECURITY.md is currently silent and this task adds the note.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- HIGH (lock out CLI/harness callers) — mitigated by inert-by-default + documented bearer header; rollback = unset env.
- MEDIUM (Mastra auth API drift) — **resolved at review** by reading the installed types; residual = a lightweight `SimpleAuth`-construction spike before Phase 2.
- LOW (accidentally protecting `/metrics`) — mitigated by retained explicit `requiresAuth:false` + an asserting test.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2 (both applied)
1. ✅ Correct `experimental_auth` → `server.auth` across task §3/§6 + plan Phase 2; document the real provider interface.
2. ✅ Name `SimpleAuth` as the concrete EE-license-exempt provider for `static-token` mode.

### Consider (Optional) — 2 (1 applied, 1 applied)
1. ✅ Fix the `sandbox.ts` → `pipeline/workspace/sandbox.ts` path drift.
2. ✅ Correct the SECURITY.md attribution in §2.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 8/10 (one framework field name was wrong; now corrected)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the single material inaccuracy (framework API field name) is fixed in-place and the concrete provider (`SimpleAuth`) is now identified, de-risking Phase 2.

**Justification:** The seam design mirrors a proven in-repo precedent, the scope is tight, and the pre-pass resolved the task's own flagged MEDIUM risk. Developer should still run the brief `SimpleAuth` construction spike in Phase 2 before wiring.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline, Step 2)
- **Review Date:** 2026-07-17
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.119.server-api-authentication-seam/task.119.server-api-authentication-seam.md
- **Architecture Docs Consulted:** installed `@mastra/core@1.50.1` types, `src/mastra/index.ts`, `src/mastra/server/metrics-route.ts`, `src/mastra/storage-backend.ts`, `src/mastra/pipeline/workspace/sandbox.ts`, `.env.example`, `docs/deployment/deployment-contract.md`, `SECURITY.md`
