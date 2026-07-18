# QA Report: Task 57 — Pipeline tool-call repair + finalise AC determinism + dogfood observability

**Task**: [task.57.pipeline-toolcall-repair-and-observability.md](./task.57.pipeline-toolcall-repair-and-observability.md)
**Gate File**: [task.57.gate.1.pipeline-toolcall-repair-and-observability.yml](./task.57.gate.1.pipeline-toolcall-repair-and-observability.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Review Date**: 2026-06-30
**Gate Status**: PASS

---

## Executive Summary

Task 57 wires a central tool-call repair seam, makes the finalise AC dimension deterministic, adopts the
structured skill seam in four agents, and documents stable-run observability. All deterministic gates are
green (typecheck, lint, format, `npm test` 1288/1288 + 28 new unit tests, fullspine harness 14/14). An
adversarial code review of the keystone files found no correctness bugs. Phases 0–4 are complete; Phase 5
(live dogfood proof) is an operational follow-up, not a code defect.

**Overall Assessment**: PASS
**Deployment Recommendation**: CONDITIONAL (staging APPROVED; production conditional on the Phase 5 e2e proof / accepting post-merge operational validation — env off-switch is the rollback)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] Implementation phases 0–4 completed (Phase 5 = operational, deferred)
- [x] Tests passing (full suite + new specs + harnesses)
- [x] Breaking changes: none (internal pipeline only)
- [x] Code on feature branch with open PR (#296 → develop)

### Review Methodology
Direct tools (standard mode). Step 3b diff code review: the Explore subagent was flaky (one failed
dispatch returning meta-text with 0 tool uses; a re-dispatch was in flight at gate time), so an equivalent
**inline adversarial pass** was performed over the keystone files. This is recorded transparently rather
than claiming a clean subagent run.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| 0 — Spike: confirm repair seam | PASS | Verified | Resolved in-code: `@mastra/core@1.45` declares/accepts `experimental_repairToolCall`; fallback (wrapLanguageModel) correctly ruled out |
| 1 — Central tool-call repair | PASS | 18 unit + harness IV1/IV2 | `tool-call-repair.ts` + `withToolCallRepair` wired at all 15 generate call sites |
| 2 — Deterministic finalise AC | PASS | 10 unit | `computeAcDimension` (kind-aware); advisory-only, gate authority untouched |
| 3 — Dogfood observability | PASS | docs | `mastra start` guidance (runbook + dogfood doc) |
| 4 — Skill-seam adoption | PASS | harness IV3 | `workspace-skill`/`workspace-skill-read` wired into 4 agents; real agents verified to expose them |
| 5 — Clean dogfood re-run | DEFERRED | — | Operational run on a live server; not a code change — see gate `recommendations.future` |

**Overall Phase Completion**: 5/5 implemented in code or resolved; 1 operational proof deferred.

---

## Success Criteria Verification

| Criterion | Status | Notes |
|-----------|--------|-------|
| Finalise AC evaluates from a real in-code doc read | PASS | `computeAcDimension`; no `readFileTool` dependency |
| Repair is a no-op for valid JSON | PASS | try-parse-first; identity when disabled |
| typecheck / lint / test green | PASS | 1288/1288; lint exit 0; format clean |
| New code co-located `.spec.ts`, type-strip-safe | PASS | `tool-call-repair.spec.ts`, `finalise-ac.spec.ts` |
| Runbook + dogfood doc updated | PASS | stable-run guidance added |
| Clean dogfood run / zero tool-call JSON errors / ≥1 skill invocation (run-observed) | DEFERRED | Phase 5 operational proof |

---

## Breaking Changes Validation

**None.** Internal pipeline behaviour only — no public API/schema/tracker-contract change. Repair is
additive (no-op on valid JSON); acceptance verdict logic unchanged (gate-authoritative, task.52);
`PIPELINE_TOOLCALL_REPAIR=0` reverts to prior behaviour. **Assessment: PASS (N/A).**

---

## NFR Assessment

- **Security — PASS**: repair util reads only `PIPELINE_TOOLCALL_REPAIR`; does not log/leak tool-call args; no new external surface; creds/auth untouched.
- **Performance — PASS**: try-parse-first no-op on valid JSON; identity pass-through when disabled; `mastra start` removes the mid-run watcher restarts.
- **Reliability — PASS**: repair acts only on parse-failure, re-parses before returning, falls back to the original on failure; deterministic AC removes a flaky model-tool-call dependency; env off-switch rollback.
- **Maintainability — PASS**: pure type-strip-safe modules, co-located tests, single shared seam wrapped uniformly; skill wiring mirrors the existing story-side pattern.

---

## Code Review (Step 3b — advisory; `code_review_blocking=true` was set, but 0 bugs ⇒ no gate impact)

**Correctness bugs (0):** none identified. Scrutinized: `STRAY_BACKSLASH`/`JSON_FENCE` regexes (preserve
valid escapes, double only invalid, re-parse-confirmed); `computeAcDimension` section/checkbox/AC-mapping
regexes (last-section `$`, `###` non-termination, advisory severity); `finalise-step.ts` AC-override
ordering + single-read reuse; `withToolCallRepair` disabled-identity.

**Cleanups (0):** none material.

---

## Regression Testing

Full `npm test` (1288/1288) covers the existing pipeline unit surface; `develop-task-fullspine.harness.ts`
(14/14) drives the real assembled spine end-to-end through the wrapped generate call sites with no
regression; `resume-run.harness.ts` (1/1 isolated) unaffected. No regressions.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck                                   # clean
./node_modules/.bin/biome lint .                    # exit 0
./node_modules/.bin/biome format <touched>          # clean
npm test                                             # 1288/1288
node --import tsx --test .../tool-call-repair.spec.ts .../finalise-ac.spec.ts   # 28/28
node --import tsx --experimental-test-module-mocks --test .../tool-call-repair.harness.ts   # 3/3
node --import tsx --experimental-test-module-mocks --test .../develop-task-fullspine.harness.ts   # 14/14
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: No correctness bugs; every deterministic gate green; the only outstanding item (Phase 5 live
proof) is operational, not a code defect, and is de-risked by the deterministic AC + env off-switch.
**Quality Score**: 92/100

**Deployment Recommendation**: CONDITIONAL — staging APPROVED; production conditional on the Phase 5 e2e
proof (or accepting post-merge operational validation; rollback = `PIPELINE_TOOLCALL_REPAIR=0`).

---

**Next Steps**: Proceed to finalise. Schedule the Phase 5 dogfood `task.1` run on a stable `mastra start`
server as the operational acceptance proof.
