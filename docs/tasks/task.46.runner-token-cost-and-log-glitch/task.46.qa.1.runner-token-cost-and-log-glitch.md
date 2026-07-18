# QA Report: Task 46 - Runner token cost + Stage-8 epic-less id display

**Task**: [Link to task document](./task.46.runner-token-cost-and-log-glitch.md)
**Gate File**: [task.46.gate.1.runner-token-cost-and-log-glitch.yml](./task.46.gate.1.runner-token-cost-and-log-glitch.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-27
**Gate Status**: PASS

---

## Executive Summary

Both phases — per-run token accounting (Phase 1) and the epic-less Stage-8 id display (Phase 2) — are implemented cleanly and fully verified at the unit/static level (full suite 1163/1163, `tsc --noEmit` clean, Biome clean on changed files, adversarial diff review found no bugs). Story output is byte-identical; the task case now renders `task.{id}`. The single open item is SC4 (a live/harness end-to-end run), which the task's own testing strategy defers to manual.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] Implementation phases 1 & 2 completed (Phase 3 = verification)
- [x] Tests passing
- [x] Breaking changes documented (none — additive)
- [x] Code on feature branch with open PR (#268)

### Testing Approach
- [x] Automated Testing (unit)
- [x] Static analysis (typecheck, lint)
- [x] Code Review (Step 3b adversarial diff review)
- [ ] Performance Testing (N/A — O(1) counter)
- [x] Regression Testing (full suite, story-path byte-identity asserted)

### Review Methodology
Direct tools + one read-only Explore code-review subagent (Step 3b). Standard mode (task is multi-module: `scripts/` + `src/mastra/pipeline/{agents,tools,steps,loops,state}`), Low–Medium risk, observability-only — direct tools give sufficient coverage; the diff review adds the adversarial bug/cleanup lens.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Token accounting | PASS | Verified | `usage-accounting.ts` counter on shared `requestContext`; captured at `generateStructured` (12 sites) + 2 direct `.generate()` calls; surfaced via `state.tokenUsage` → runner. 12 unit tests. |
| Phase 2: Epic-less id display | PASS | Verified | `resolveWorkItemDisplay()` reuses `resolveWorkItemKind`; commit-step log + message-prompt use it. 4 unit tests; story output byte-identical. |
| Phase 3: Verify | PARTIAL | Unit-verified | SC1–SC3 verified by unit tests + static checks; SC4 (live/harness run) deferred to manual per §8. |

**Overall Phase Completion**: 2/2 implementation phases passed (Phase 3 is verification; partial — see SC4).

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 — runner prints per-run token total | Present | `formatRunTokenUsage(state.tokenUsage)` at `scripts/pipeline.ts` final summary | PASS |
| SC2 — task run renders `task.{id}` (no `?.`, not "story") in log **and** commit-message prompt | `task.{id}` | `logId='task.1'`, `messageRef='task.1'` (unit-asserted) | PASS |
| SC3 — story run unchanged (`{epicId}.{id}`, still "story") | unchanged | `logId='10.1'`, `messageRef='story 10.1'` — byte-identical (unit-asserted) | PASS |
| SC4 — verified on a live/harness run for both kinds | Yes | Deferred to manual (model env required) | DEFERRED |

---

## Breaking Changes Validation

None. Additive logging + a display-string fix. The shared commit-step edit also runs in the story pipeline; the epic-less branch is a no-op when `epicId` is set (story output unchanged — asserted). **Assessment: PASS (N/A).**

---

## Issues Found

No HIGH/MEDIUM/LOW issues. Adversarial diff code review (Step 3b) returned an empty findings list.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0

---

## NFR Assessment

### Performance — PASS
Token accounting is an O(1) counter update per agent call on `requestContext`; negligible vs the model calls.

### Reliability — PASS
Null-safe (`recordAgentResultUsage` no-ops on nullish store; `num()` coerces non-finite/negative → 0). No control-flow change to `generateStructured` retries/errors. A provider that omits usage degrades to a visible "partial usage" note — never a silent undercount or a thrown error.

### Security — PASS
No secrets, no auth/credential surface touched. The counter holds only integer token counts.

### Maintainability — PASS
Two pure, strip-types-safe modules with co-located specs; Phase 2 reuses the tested `pr-title.ts` helper (one source of truth); clear seam comments. The documented `.ts`-extension import on `require-agent-object` follows the strip-types test-runner constraint.

---

## Code Review

Step 3b adversarial diff review (read-only Explore subagent over the full branch diff vs `develop`): **no correctness bugs, no cleanups.** Specifically confirmed: usage recorded exactly once per `generate()` call (retries counted; recovered-from-text path does not double-count); `resolveWorkItemDisplay` branch logic correct; story `messageRef` byte-identical; `requestContext` threading does not alter retry/error control flow; all 12+2 call sites covered.

---

## Regression Testing

Full suite **1163/1163** across 78 suites (the pre-existing pipeline unit tests exercise the touched steps/loops). Story-path byte-identity for the commit-step display is asserted by `pr-title.spec.ts`. No regressions.

---

## Test Artifacts

### Test Commands Executed
```bash
tsc --noEmit                                              # exit 0
biome lint src/mastra/pipeline scripts/pipeline.ts        # 0 errors (warnings pre-existing)
node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"   # 1163/1163
```

### Coverage
New unit coverage: `usage-accounting.spec.ts` (12 tests), `pr-title.spec.ts` (+4 `resolveWorkItemDisplay` cases). The agent-call wiring is harness/manual per the task testing strategy.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Run a live/harness develop-task **and** develop-story pipeline to confirm SC4 (non-empty token total; `task.{id}` vs `{epicId}.{id}`).
2. If the "partial usage" note appears unexpectedly on a live run, re-check whether the provider returns `usage` lazily on the awaited result.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All implemented success criteria (SC1–SC3) verified; zero defects; NFRs all PASS. SC4 is a deferred-by-design manual/harness verification, recorded as a future action — not a blocking concern (forcing a fix cycle here would churn with no code change).
**Quality Score**: 90/100

**Deployment Recommendation**: APPROVED
**Conditions**: None.

---

**Next Steps**: Proceed to `/finalise`. Schedule the live/harness SC4 verification as a follow-up.
