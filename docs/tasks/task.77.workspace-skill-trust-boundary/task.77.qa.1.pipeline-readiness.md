# QA Report: Task 77 — Trust boundary for target-repo workspace skills

**Task**: [Link to task document](./task.77.workspace-skill-trust-boundary.md)
**Gate File**: [task.77.gate.1.pipeline-readiness.yml](./task.77.gate.1.pipeline-readiness.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, Step 5)
**Review Date**: 2026-07-06
**Gate Status**: PASS

---

## Executive Summary

Task 77 implements a fail-closed trust boundary (Control C) plus per-run boundary-token delimiting and a scoped-authority firewall (Control B) that gate attacker-authorable target-repo skills out of the six privileged pipeline agents. The implementation is correct, fail-closed, and comprehensively tested; an adversarial diff code review found **zero correctness bugs**. Phase 4 (A′ lockfile) is intentionally deferred with the seam left in place.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED (staging + production)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] In-scope implementation phases (1–3) completed; Phase 4 deferred by design
- [x] Tests passing
- [x] Breaking change documented with migration
- [x] Code on feature branch with open PR (#351)

### Review Methodology
Adaptive strategy override: **lite mode — direct tools only** (single Step 3b code-review Explore subagent, per the lite-mode contract).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Trust input plumbing | PASS | Verified | `skillTrust` on 3 input schemas (default `untrusted`) → state → requestContext; `resolveRunSkills` gate |
| Phase 2: Firewall (delimiting + authority-scoping) | PASS | Verified | `wrapUntrustedSkillBody` boundary tokens on `get`/`readFile`; firewall fragment (all 6 agents inherit) |
| Phase 3: Scenario defaults | PASS | Verified | dogfood `trusted`; `--trust-repo` seam; every other entry point fail-closed |
| Phase 4: Skill lockfile (A′) | DEFERRED | N/A | Intentional per ratified "ship C+B first"; seam via `AdaptWorkspaceSkillsOptions.lock` |

**Overall Phase Completion**: 3/3 in-scope phases passed.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Untrusted run cannot list/get repo skills | hard boundary | harness IV9 asserts baseline-only | PASS |
| Trusted run retains discovery | no regression | IV1–IV3/IV7–IV8/IV10 | PASS |
| Firewall wording on all 6 agents | 6/6 | all append the edited fragment | PASS |
| Default trust tier `untrusted` everywhere | fail-closed | zod default + `?? 'untrusted'` seeds; input-schema specs | PASS |
| No added latency | boolean gate | `=== 'trusted'` + optional wrap, no IO | PASS |
| Lint + typecheck; no `any` | clean | typecheck ✓, biome ✓ | PASS |
| Byte-equivalence instruction locks | green | `instruction-templates.spec.ts` 15/15 | PASS |
| Dogfood marked trusted; documented | yes | `run-e2e-live.ts` + plan/Files Summary | PASS |

---

## Breaking Changes Validation

### Breaking Change: `resolveRunSkills` no longer returns the `repo` provider by default
- Documented: Yes (§5) · Migration Path: Yes (dogfood/self-owned scenarios marked `trusted` in the same change) · Consumer Code Updated: Yes (`run-e2e-live.ts`) · Fail-closed: a missed flag degrades to safe.

**Overall Breaking Changes Assessment**: PASS — the one deliberate breaking change is the point of the task, migrated in-change.

---

## NFR Assessment

- **Security — PASS**: Fail-closed gate verified (strict `=== 'trusted'`; sole `repo` provider constructor; `state?.skillTrust ?? 'untrusted'`). Per-run unforgeable nonce; untrusted run cannot reach repo skills (IV9). Scope: closes one input channel — runtime isolation is sibling #350 (task is necessary-but-not-sufficient, documented).
- **Performance — PASS**: boolean gate + optional string wrap; untrusted runs load fewer skills.
- **Reliability — PASS**: fail-closed; optional/CR2-safe state field; single-function rollback.
- **Maintainability — PASS**: pure strip-safe helpers, extensible adapter seam, appended (non-locked) fragment.

---

## Code Review (Step 3b — adversarial diff review)

**Correctness bugs (0):** None. The reviewer independently verified: strict fail-closed decision (no coercion); `resolveRunSkills` is the only `repo` provider constructor (no bypass); per-run nonce cannot be forged; threading typechecks and is fail-closed; `readFile` null-checks before wrapping (no wrapped null / double-wrap); baseline stays un-nonced; and the tests are meaningful (IV9 fails if gate opens, IV10 if it closes/drops delimiting, IV1–IV8 if wrapping leaks without a nonce).

**Cleanups (2, advisory — not blocking):**
- `input-schema.ts ×3` — identical `skillTrust` zod block duplicated across the three schemas. Mirrors the existing `codeReviewBlocking` convention, so leaving it is consistent; optionally extract a shared `skillTrustField` fragment.
- `skill-tools.ts:69` — `skillNonce` read unconditionally though only used on the trusted branch. Cosmetic; optionally move inside the trusted branch.

Neither is a correctness bug; both are consistent with existing conventions. Recorded as `future` in the gate; no qa-fix cycle warranted.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck                                  # clean
npm test                                           # 1476/1476 (develop run) + 33 targeted (QA)
npm run harness                                    # 60/60 (skill-tools IV1–IV10)
node --test src/mastra/pipeline/agents/instruction-templates.spec.ts   # 15/15 byte-lock
npx biome lint <changed core files>               # clean
```

### Coverage
Security-critical logic (`isRepoSkillTrusted`, `wrapUntrustedSkillBody`) unit-covered in `skill-tools.spec.ts`; the wired `resolveRunSkills` boundary covered by harness IV9/IV10; the fail-closed input default by both `input-schema.spec.ts`.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: Correct, fail-closed, comprehensively tested security control; 0 code-review bugs; all NFRs PASS.
**Quality Score**: 100/100
**Deployment Recommendation**: APPROVED

**Next Steps**: Proceed to `/finalise` (DoD verification + accept). Follow-ups: Phase 4 A′ lockfile, and the sibling runtime-isolation task #350.
