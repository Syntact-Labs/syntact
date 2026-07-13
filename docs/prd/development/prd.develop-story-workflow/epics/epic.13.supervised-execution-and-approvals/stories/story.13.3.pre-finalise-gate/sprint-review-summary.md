# Sprint Review Summary — Story 13.3: pre-finalise gate (FR25)

**Epic:** 13 — Supervised Execution and Approvals
**Story:** 13.3 — pre-finalise gate (suspend before accept / DoD-comment / tracker-close)
**Status:** ✅ ACCEPTED
**Accepted:** 2026-06-11
**PR:** [#144](https://github.com/Gamaroff/syntact/pull/144)
**Issue:** [#138](https://github.com/Gamaroff/syntact/issues/138)

---

## Summary

Delivered the first concrete supervised-execution approval gate, `pre-finalise` (FR25), wired into the real finalise stage (`finaliseStep`, Stage 7). When opted into via `state.approvalGates`, a supervised run now suspends for an approve/deny decision **before** the irreversible, outward-facing finalise side-effects (accept the story, comment the DoD on the PR, close the tracker issue). It is a thin application of the Story-13.1 registry (`gatesForStage`) and the Story-13.2 primitive (`suspendForApproval`) — no new suspend/resume machinery, no registration, no spine reshape. With the gate unset (the default), `finaliseStep` is byte-behaviour-identical to HEAD, preserving the autonomous baseline (FR19).

## Acceptance Criteria Met

- **AC1** — Suspends before accept/DoD-comment/tracker-close, with the DoD summary + PR URL in the suspend payload (gate context only, NFR8). ✅
- **AC2** — Approve resume proceeds with the full FR10 path (accept-write + downstream commit/tracker-close). ✅
- **AC3** — Deny halts with the story un-accepted and no tracker side-effect (via `bail()`). ✅
- **IV1–IV4** — Approve/deny/gate-unset round-trips + `tsc --noEmit` clean. ✅

## Key Features Implemented

- Pure, strip-types-safe `buildPreFinalisePayload(state)` payload builder.
- `pre-finalise` gate branch at the top of `finaliseStep.execute`, with `suspendSchema`/`resumeSchema` on the step config; deny exits via `bail()` to short-circuit the unconditional Stage-8 tracker-close.
- A `tsx` round-trip harness exercising approve / deny / gate-unset against a real `Mastra` + `LibSQLStore`.

## Files Modified

- **Added:** `src/mastra/workflows/develop-story/pre-finalise-payload.ts`
- **Added:** `src/mastra/workflows/develop-story/pre-finalise-payload.spec.ts`
- **Added:** `src/mastra/workflows/develop-story/pre-finalise-gate.harness.ts`
- **Modified:** `src/mastra/workflows/develop-story/steps/finalise-step.ts`

## Testing & QA

- `npm test` — **595/595 pass** (new `pre-finalise-payload.spec.ts` 3/3; no regressions).
- `pre-finalise-gate.harness.ts` — **PASS** (approve / deny / gate-unset).
- `npx tsc --noEmit` — exit 0.
- QA Gate: **PASS (100/100)** — 0 issues, NFR all PASS, traceability 0 gaps.

## Security & Compliance

- **NFR8:** suspend payload carries gate context only (no secrets); structural no-secret guard test.
- **Compliance:** SOC2 controls (authorization, audit log, integrity, availability) PASS; GDPR/PCI/WCAG/HIPAA N/A (headless gate).

## Impact

Operators can now require a human sign-off before the one irreversible finalise step. The change is opt-in and inert by default — zero impact on the autonomous baseline. Downstream gate stories (13.4/13.7/13.8) do not depend on this story.

## Known Limitations / Future Work

- The DoD-PR-comment hook is currently deterministic and not yet spine-wired; when wired it should land downstream of this gate so the suspend still precedes it.
