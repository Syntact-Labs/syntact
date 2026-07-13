# QA Report: Task 91 - Stop dropping tracked source modifications outside `lastFilesModified`

**Task**: [task.91.commit-staging-tracked-mods-completeness.md](./task.91.commit-staging-tracked-mods-completeness.md)
**Gate File**: [task.91.gate.1.commit-staging-tracked-mods-completeness.yml](./task.91.gate.1.commit-staging-tracked-mods-completeness.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Review Date**: 2026-07-09
**Gate Status**: PASS (deployment CONDITIONAL for production)

---

## Executive Summary

The scoped-staging path of `stageChanges` now stages all tracked modifications repo-wide (minus vendored trees + the in-progress report) with a widened `guardScope`, closing the silent-drop of tracked source files absent from `lastFilesModified`. The change is correct and thoroughly tested (commit.spec 56/56; full suite 1572/1572; typecheck + lint clean). An adversarial diff review found **no high-confidence bugs** — four advisory findings (two medium, two low), all intentional-per-spec, deferrable edge cases, or cosmetic.

**Overall Assessment**: PASS
**Deployment Recommendation**: staging APPROVED / production CONDITIONAL

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] Implementation phases completed (Phase 1, 2; Phase 3 unit complete, live deferred)
- [x] Tests passing
- [x] Breaking changes documented (none to public API)
- [x] Code on feature branch with open PR (#378)

### Review Methodology
Direct tools (small task — single module `commit.ts` + spec, 3 phases, medium risk) + a read-only adversarial diff code review (Step 3b, one Explore subagent) with `code_review_blocking=true`. Standard mode; traceability matrix pre-built by the pipeline mapper.

---

## Implementation Verification

| Phase | Status | Result | Notes |
|-------|--------|--------|-------|
| Phase 1 — repo-wide tracked-mod staging | PASS | Verified | Enumerate-then-add (deviation from plan's `git add -u` — fatal-safe, task.84); `inScopeTrackedMods` removed; `trackedModList` kept for lockfileCompanions |
| Phase 2 — guardScope alignment | PASS | Verified | `guardScope = effectiveScope + non-vendored tracked mods`; over-scope leak still throws on untracked/vendored |
| Phase 3 — tests + live | CONCERNS (unit PASS) | Partial | Unit + full suite green; live dogfood (SC3) deferred to post-merge |

**Overall Phase Completion**: 2/2 code phases PASS; Phase 3 unit-complete, live-deferred.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 — tracked mod outside `lastFilesModified` staged + committed | Yes | real-git spec commits it + asserts `git show HEAD` | PASS |
| SC2 — untracked allowlist-constrained; vendored backstop throws | Yes | untracked-vendored-not-staged + throws specs | PASS |
| SC3 — `staging drop` warning gone in dogfood run | Yes | mechanically proven at unit level (drop set empties); **live run deferred** | DEFERRED |
| SC4 — test/typecheck/lint green, both directions | Yes | 1572/1572, tc 0, lint 0 | PASS |
| SC5 — no dogfood hand-edits; syntact-only | Yes | only commit.ts + commit.spec.ts | PASS |

---

## Breaking Changes Validation

**None to public API.** Behavioural change: the pipeline commit now includes tracked modifications it previously dropped (intended correction). An explicitly-scoped **vendored tracked** mod is now excluded (intentional per task §Scope/§10). Documented in task §5 + Dev Agent Record. Assessment: **PASS**.

---

## NFR Assessment

- **Security — PASS**: no auth/crypto/secret surface; guardScope preserves the task.39 leak backstop (untracked/vendored out-of-scope still throws). Net traceability improvement.
- **Performance — PASS**: negligible; one O(n) filter + one `git add` over the tracked-mod list.
- **Reliability — PASS**: enumerate-then-add is fatal-safe (avoids the empty-clone `git add -u` fatal); single-commit rollback.
- **Maintainability — PASS**: reuses existing helpers; both-direction specs; deviation documented.

---

## Code Review (Step 3b — advisory, `code_review_blocking=true`)

**Correctness bugs (0 high-confidence):**
- [bug/medium] `commit.ts:~306` (CR-1) — explicitly-scoped **tracked** vendored mod excluded while untracked-in-scope is staged (asymmetry vs task.42 §4). → **INTENTIONAL** per task §Scope/§10; symmetric alternative noted as future refinement.
- [bug/medium] `commit.ts:~306` (CR-2) — out-of-scope **rename** can half-apply (old-side deletion staged, new untracked side scope-bounded). → **Deferred** to a follow-up task (low probability; analogous to task.84/85 scoped-out edges).
- [bug/low] `commit.ts:~302` (CR-3) — `isReportPath` basename regex narrower than the git glob. → Non-issue for realistic report names; intentional.

**Cleanups (1):**
- [reuse/low] `commit.ts:~362` (CR-4) — `guardScope` recomputes the non-vendored filter. → Cosmetic future cleanup.

No finding is `category: bug` + `confidence: high`, so none is promoted to the gate `top_issues` — the gate is unaffected (as `code_review_blocking` intends).

---

## Regression Testing

Full suite **1572/1572** pass — no regressions in `stageChanges` consumers (`create-pr-step`, `commit-step`, `qa-loop-body-step`) or elsewhere. The 3 rewritten pre-fix specs now assert the completeness semantics; 2 new real-git cases lock the leak backstop.

---

## Test Artifacts

### Commands Executed
```bash
node --experimental-strip-types --test src/mastra/pipeline/tools/commit.spec.ts   # 56/56
npm test        # 1572/1572
npm run typecheck   # 0 errors
npx biome lint src/mastra/pipeline/tools/commit.ts src/mastra/pipeline/tools/commit.spec.ts   # 0
```

### Files Reviewed
- `src/mastra/pipeline/tools/commit.ts` (stageChanges scoped path + assertStagedWithinScope)
- `src/mastra/pipeline/tools/commit.spec.ts` (regression cases)

---

## Recommendations

### Immediate (Blocking)
None.

### Future (Non-Blocking)
1. **Follow-up task** — harden the scoped-staging path against an out-of-scope RENAME half-applying (CR-2).
2. **Live verification (SC3)** — run `npm run dogfood:cycle:story` + a task-pipeline live check post-merge.
3. Cosmetic (CR-4): derive `guardScope` from the staged tracked-mod set.
4. Optional (CR-1): symmetric targeted-vendored handling if a pipeline task ever edits tracked vendored source.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: Core fix correct and thoroughly tested; no high-confidence bugs; advisory findings are intentional-per-spec, deferrable, or cosmetic; SC3 mechanically proven at unit level with live confirmation deferred by design.
**Quality Score**: 90/100
**Deployment**: staging APPROVED / production CONDITIONAL (run SC3 live verification; track CR-2 follow-up).

---

**Next Steps**: Proceed to `/finalise`. Create a follow-up task for CR-2 and schedule the SC3 live dogfood verification post-merge.
