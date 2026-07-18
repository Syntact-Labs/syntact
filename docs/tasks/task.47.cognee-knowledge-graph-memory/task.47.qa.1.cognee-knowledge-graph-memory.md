# QA Report: Task 47 — Cognee Knowledge-Graph Memory for the Pipeline

**Task**: [task.47.cognee-knowledge-graph-memory.md](./task.47.cognee-knowledge-graph-memory.md)
**Gate File**: [task.47.gate.1.cognee-knowledge-graph-memory.yml](./task.47.gate.1.cognee-knowledge-graph-memory.yml)
**QA Engineer**: QA Engineer (develop-task pipeline Step 5)
**Review Date**: 2026-06-27
**Gate Status**: PASS

---

## Executive Summary

Task 47 adds an OFF-by-default, config-gated Cognee knowledge-graph memory capability for the autonomous pipeline (Phases 1–4; Phase 5 dogfood enablement is a separate `syntact-dogfood` repo PR). The implementation mirrors three proven seams (tracker adapter/factory, always-load config parser, provision `GitRunner`), keeps all unit-tested logic in strip-types-safe pure modules, and is non-blocking end-to-end. All in-scope success criteria are met and verified by 35 targeted unit specs, the byte-equivalence spec, the offline ingest harness (IV1–IV6), and the full 1185-test suite.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases (1–4) completed; checkboxes ticked
- [x] Tests passing
- [x] Breaking changes documented (none — additive, OFF by default)
- [x] Code on feature branch with open PR (#271)

### Review Methodology
Direct tools (standard mode). The reviewer has full implementation knowledge; the deterministic gates (typecheck/lint/test/harness) provide objective evidence. Step 3b diff code-review run as one read-only Explore subagent.

---

## Implementation Verification

| Phase | Status | Evidence | Notes |
|-------|--------|----------|-------|
| 1 — Config + parser | PASS | `cognee-config.spec.ts` (10) | line-based, OFF default, never throws |
| 2 — Adapter + factory + tool + core | PASS | `cognee-adapter.spec.ts` (3), `cognee-ingest-core.spec.ts` (9) | type-only adapter; tier→Cognee env incl. OpenModel capture |
| 3 — Ingest step + wiring + harness | PASS | `cognee-ingest.harness.ts` IV1–IV6 | gated, cached, locked, timeboxed, non-blocking |
| 4 — Agent enablement + baselines | PASS | `instruction-templates.spec.ts` (13) | 6 agents wired; byte-equivalence holds |

**Overall Phase Completion**: 4/4 verified.

---

## Success Criteria Verification

All in-scope criteria PASS (see [traceability matrix](./.summaries/qa-traceability-matrix.md)). Functional (4/4), Performance (3/3), Code Quality (3/3), Migration (2/2 in-scope) — each backed by a spec or harness invariant. The remaining Migration item (syntact-dogfood enablement) is explicitly out of scope for this framework PR (Phase 5).

---

## Breaking Changes Validation

**None.** The capability is additive and OFF by default — a repo with no `cognee:` block runs byte-equivalently (harness IV3). The one reviewed change is the agent instruction templates + their byte-equivalence baselines, updated in the same change (spec 13/13).

---

## Issues Found

**HIGH: 0 · MEDIUM: 0 · LOW: 0** (no bug reports required).

---

## NFR Assessment

- **Security — PASS**: no secrets in logs (adapter via `nonBlocking`/scrub seam); per-run `execFile` subprocess + per-run env map is the HIGH-risk isolation mitigation; reads doc text only (NFR9), no host code execution.
- **Performance — PASS**: content-hash cross-run cache (cognify once per docs-state); cache hit = copy path (IV5); timeboxed with remaining-budget coordination; disabled path returns before any work (IV3).
- **Reliability — PASS**: non-blocking throughout — any failure/timeout → `enabled:false`, never throws (IV4); cross-run lock with stale-recovery; `.git/info/exclude` keeps git clean (IV2).
- **Maintainability — PASS**: mirrors proven seams; pure logic unit-tested; `@mastra/core`-coupled modules tsc/harness-gated; no YAML dep; no new architectural patterns.

---

## Code Review (Step 3b — advisory; doc did not opt into `code_review_blocking`)

A read-only adversarial pass over the 2076-line branch diff returned 5 findings, **none blocking**:

**Bugs (advisory):**
- [medium/high] `cognee-ingest-step.ts` — `buildIndex` received the full timeout rather than the remaining step budget; lock contention/recovery could let a build run past the overall timebox. **Applied**: now passes `max(1, deadline - now())`.
- [low/med] `cognee-ingest-step.ts` — empty `docPaths` silently disabled cognee (e.g. a `doc/**` typo). **Applied**: added a `console.warn` before degrading.
- [low/med] `cognee-ingest-step.ts` — lock owner-marker write swallowed errors silently. **Applied**: now warns; note the lock dir mtime (set at `mkdir`) already drives stale-recovery at the full timeout, so the prior risk was bounded.

**Cleanups (advisory, not changed):**
- `cognee-ingest-core.ts` — triple-chaining `viaOpenRouter(viaDeepSeek(viaOpenModel(...)))` for the override. **Kept** — intentional parity with `resolveTierModel`/`structuredOutputModel`; each mapper is a no-op on non-owned prefixes.
- `cognee-ingest-step.ts` — broadened the stale-lock `catch` comment for clarity. **Applied** (comment only).

Re-validation after the applied changes: typecheck PASS, harness IV1–IV6 PASS, lint PASS.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck                      # PASS
npm run lint                           # PASS
npm run test                           # 1185/1185 (full suite)
node --experimental-strip-types --test src/mastra/**/cognee-*.spec.ts \
  src/mastra/pipeline/agents/instruction-templates.spec.ts   # 35/35
node --import tsx --test src/mastra/pipeline/workspace/cognee-ingest.harness.ts  # IV1–IV6
```

---

## Final Assessment

**Gate Status**: PASS
**Quality Score**: 95/100
**Deployment Recommendation**: APPROVED

**Next Steps**: Proceed to `/finalise` (pipeline Step 7). Phase 5 (dogfood enablement) ships separately in the `syntact-dogfood` repo.
