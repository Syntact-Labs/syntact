# QA Report: Task 104 — Storage/state backend contract + selection seam & MCP surface audit

**Task**: [task.104.runtime-dependency-contract-state-mcp.md](./task.104.runtime-dependency-contract-state-mcp.md)
**Gate File**: [task.104.gate.1.state-storage-mcp.yml](./task.104.gate.1.state-storage-mcp.yml)
**QA Engineer**: QA Engineer (qa-task via develop-task pipeline, autonomous /develop-next)
**Review Date**: 2026-07-13 (cycle 1) → re-reviewed 2026-07-13 (cycle 2)
**Gate Status**: PASS (was CONCERNS in cycle 1)

---

## Executive Summary

The implementation is correct and complete: an adversarial diff review confirmed the `local` branch of `createCompositeStorage()` builds the composite store **byte-for-byte identically** to the prior inline construction, imports are clean, and the type is sound. All gates are green (typecheck, lint, full suite 1759/1759 incl. 5 new tests). One MEDIUM test-coverage concern: the local-branch unit test asserts only `instanceof` and does not pin the load-bearing fields that this task's central invariant depends on.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (strengthen the local-branch test)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 3 implementation phases completed
- [x] Tests passing
- [x] Breaking changes documented (None — additive)
- [x] Code on feature branch with open PR (#423)

### Review Methodology
Adaptive strategy: small 3-phase infra task, Low/Medium risk → **direct tools** + one read-only Explore code-review subagent (Step 3b). `code_review_blocking=true` (pipeline override).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
| ----- | ------ | ----------- | ----- |
| Phase 1: storage-backend selection seam | PASS | Verified | `storage-backend.ts` + spec (5/5); `index.ts` routed through `createCompositeStorage()`; 3 store imports dropped. |
| Phase 2: MCP surface audit | PASS | Verified | 0 src matches, no `@mastra/mcp` dep, 11 tool-bearing agents inspected (filesystem/local tools), direct-SDK tracker clients. |
| Phase 3: portable backend contract | PASS | Verified | `docs/deployment/storage-state-contract.md` — two-domain requirements traced to `index.ts`, seam + local default, retention requirement, MCP audit. |

**Overall Phase Completion**: 3/3.

---

## Success Criteria Verification

All 8 success criteria (Functional ×3, Performance ×1, Code Quality ×2, Migration/Docs ×2) verified met — traced via `.summaries/qa-traceability-matrix.md` (8 SCs mapped). The `local`-default construction, the exhaustive MCP audit, the retention requirement, and the deployer-decision framing are all present and code-traceable.

---

## Breaking Changes Validation

**None** — additive, `local`-defaulting seam. An unconfigured runtime is byte-for-byte unchanged (confirmed by diff review). Rollback = config unset. N/A for migration.

---

## Code Review (Step 3b)

Adversarial diff review of the change set (`code_review_blocking=true`).

**Correctness bugs (1):**
- [low/high] `src/mastra/storage-backend.ts` (`resolveStorageBackend`) — empty-string `SYNTACT_STORAGE_BACKEND=""` resolves via `?? 'local'` to `""` → `createCompositeStorage` hits `default:` → throws at composition-root construction. Behavioral change vs the old inline store (which never read the env). **Mitigant**: faithfully mirrors the pre-existing `sandbox.ts` `resolveProvider` pattern (throws identically) — a repo-wide pre-existing idiom, not a new defect class → **advisory only, not promoted to gate**. Fixing only here would diverge from the mirrored precedent (see gate `recommendations.future`).

**Cleanups (2):**
- `src/mastra/storage-backend.spec.ts` — local-branch test asserts only `instanceof MastraCompositeStore`; does not pin the id/url/path invariant. **→ promoted to gate as TASK-104-QA-1 (MEDIUM)** since it undermines the task's central "unchanged construction" claim.
- `src/mastra/storage-backend.spec.ts` — no test exercises `createCompositeStorage()` reading a non-local value *from the env* (only the explicit `{ backend }` throw path). Optional hardening — advisory.

No high-confidence correctness bug of medium+ severity; the local construction is verified identical.

---

## NFR Assessment

- **Security — PASS**: No secrets in source; connection-detail injection pushed to the deployer via the existing `CRED_*` surface; MCP surface audited = none.
- **Performance — PASS**: Construction-time seam only, no hot-path change; observability retention named as a generic requirement.
- **Reliability — PASS**: Additive/local-defaulting; config-unset rollback; non-local fails fast with an actionable error (no silent wrong-store fallback).
- **Maintainability — CONCERNS**: Mirrors the sandbox precedent and is well-documented, but the local-branch test doesn't pin the invariant it protects (TASK-104-QA-1).

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck   # exit 0
npm run lint        # exit 0 (0 errors; pre-existing warnings only)
npm test            # 1759/1759 pass (incl. 5 storage-backend tests)
```

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Implementation correct and gates green; one MEDIUM test-coverage gap (TASK-104-QA-1) to strengthen before accept.
**Quality Score**: 90/100
**Deployment Recommendation**: CONDITIONAL — strengthen the local-branch construction test.

**Next Steps**: qa-fix strengthens the local-branch assertions → re-review → expected PASS.

---

## Bug Resolution Summary (cycle 2 re-review)

**TASK-104-QA-1 (MEDIUM) — CLOSED.** qa-fix strengthened the local-branch test (`storage-backend.spec.ts`) to assert the composite-store id (`composite-storage`), the LibSQL-backed `default` domain, and the DuckDB-backed `observability` domain — the load-bearing "unchanged construction" invariant is now regression-protected (the url/path are not publicly readable, so the composite id + per-domain backend engine are the assertable pinning). Verified: `storage-backend.spec.ts` 5/5, typecheck exit 0, lint exit 0, full suite green.

The advisory empty-string-env item (gate `recommendations.future`) is intentionally left as-is for parity with the `sandbox.ts` `resolveProvider` precedent — out of scope for task.104.

**Final gate: PASS (100/100). Maintainability: PASS. Deployment: APPROVED.**
