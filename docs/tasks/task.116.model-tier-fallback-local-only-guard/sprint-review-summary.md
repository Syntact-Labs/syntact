# Sprint Review Summary - Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard

**Story/Task ID:** task.116
**Epic:** N/A (standalone infrastructure task)
**Completed Date:** 2026-07-15
**Completed By:** Claude (develop-task pipeline)
**Pull Request:** [#445](https://github.com/Gamaroff/syntact/pull/445)

---

## Summary

Closes the gap where a deployer pointing every model tier at a self-hosted `openai-compatible/*`
endpoint still silently fell back to Google's Gemini API on retry-exhaustion — adding a per-tier
fallback override (`MODEL_TIER_*_FALLBACK`) and a `MODEL_LOCAL_ONLY` boot-time guard that hard-fails
if any tier or the scorer would ever resolve to a non-local model, enabling a genuinely air-gapped
deployment.

---

## What Was Delivered

### Success Criteria Met

- [x] `MODEL_TIER_{CODE,REVIEW,ANALYSIS}_FALLBACK` overrides only the tier's fallback model id,
      leaving the primary untouched
- [x] `MODEL_LOCAL_ONLY=1` throws a clear, actionable error naming the offending tier/scorer and
      model id whenever any resolved entry is not locally-routable
- [x] `MODEL_LOCAL_ONLY=1` passes cleanly when every tier's primary and fallback, and the scorer,
      are fully local
- [x] Unset/non-`'1'` `MODEL_LOCAL_ONLY` produces byte-identical resolution to pre-task behavior
- [x] `npm run models:show` and `npm run models:smoke-local-only` both surface the guard's state
      without a source read

### Key Features Implemented

- **Per-tier fallback override**: `MODEL_TIER_*_FALLBACK` env seam, symmetric with the existing
  primary override, threaded through both `resolveTierModel` and the `modelTierIds()` attribution
  helper so run-report attribution never drifts from what actually resolved.
- **`MODEL_LOCAL_ONLY` boot-time guard**: classifies every resolved chain entry as locally-routable
  (`openai-compatible/*` always; `deepseek/*` only with `DEEPSEEK_BASE_URL` set) or not, and throws
  a fail-fast error — turning "no cloud providers" from a config-discipline hope into an enforced
  invariant.
- **`scripts/smoke-local-only.ts`**: a deployment-gate script reporting per-tier + scorer compliance
  without crashing the whole process — suitable for a CI/CD image-build step.

---

## Technical Details

### Files Modified/Created

- `src/mastra/agents/model-config.ts` - fallback override seam + `MODEL_LOCAL_ONLY` guard
- `src/mastra/agents/model-config.spec.ts` - 14 new tests
- `scripts/smoke-local-only.ts` (new) - deployment-gate compliance script
- `scripts/show-models.ts` - `MODEL_LOCAL_ONLY` status banner
- `docs/deployment/model-provider-contract.md` - env-surface table rows + §10 air-gapped walkthrough
- `.env.example` - annotated entries for both new vars
- `CHANGELOG.md` - `[Unreleased]` entry
- `package.json` - `models:smoke-local-only` npm script

### Architecture/Design Decisions

The guard classifier operates on **raw pre-gateway model id strings**, matching the existing
`rawTierIdChain`/`canonicalModelId` pattern in the file, so it can never observe a resolved config
object (secret-safe by construction). During QA, a real bug (CR-1) surfaced: `model-config.ts`'s
eager module-level exports evaluate at import time against ambient `process.env`, so the smoke
script's own `process.env.MODEL_LOCAL_ONLY = '1'` assignment — if placed after a **static** import —
could never influence that import's own evaluation. Fixed with a **dynamic** `await import(...)`
executed after explicitly clearing the env var, making the script robust to invocation order rather
than dependent on documented step ordering alone.

### Dependencies

- **New Dependencies Added:** None
- **Breaking Changes:** None — both seams are additive and opt-in; unset ⇒ byte-identical to
  pre-task behavior (regression-tested).

---

## Testing & Quality Assurance

### Test Coverage

- **Unit Tests:** 14 new tests in `src/mastra/agents/model-config.spec.ts` (71/71 total in that
  file; 1815/1815 across the full repo suite)
- **Integration Tests:** Live-verified `models:show` / `models:smoke-local-only` against a
  fully-local synthetic config, a partial config, and the repo's real (openrouter-routed) `.env`
- **Test Coverage:** Every new branch in the guard + fallback-override logic has a direct assertion

### Code Review

- **Reviewers:** QA Engineer (automated diff code review, `code_review_blocking=true`)
- **Approval Status:** ✅ Gate PASS (cycle 2, after fixing CR-1)
- **Review Comments Addressed:** 1/1 (CR-1 fixed, independently re-verified with zero new findings)

---

## Security & Compliance

### Security Review

✅ **Security Review Completed**

- [x] No secrets in version control (only pre-existing test fixtures)
- [x] No security TODOs/FIXMEs introduced
- [x] Existing apiKey-masking in `show-models.ts` remains intact
- [x] No new dependencies added

### Compliance Review

✅ **Not Applicable** — pure internal model-resolution config change; no data collection, user
accounts, PII, payment/billing, UI, or healthcare surface touched, so GDPR/CCPA, PCI-DSS, WCAG, and
HIPAA do not apply.

---

## Documentation

### Updated Documentation

- [x] Deploy-contract doc updated (`docs/deployment/model-provider-contract.md` §10)
- [x] `.env.example` updated with annotated new-var entries
- [x] `CHANGELOG.md` `[Unreleased]` entry
- [x] Inline module JSDoc updated to describe the new seams

### Documentation Links

- [`docs/deployment/model-provider-contract.md`](../../deployment/model-provider-contract.md) — §10
  "Fully local / air-gapped deployment"

---

## Demo Notes

### How to Verify

1. `export OPENAI_COMPATIBLE_BASE_URL=http://<endpoint>/v1`, set `MODEL_TIER_*` /
   `MODEL_TIER_*_FALLBACK` to `openai-compatible/<model-id>` for all three tiers.
2. Run `npm run models:smoke-local-only` — should print all `✅` before enabling the flag for real.
3. `export MODEL_LOCAL_ONLY=1`, run `npm run models:show` — confirms the deployment is fully local
   (or crashes with a clear error naming exactly which entry still needs a local override).

---

## Impact & Value

### User Impact

Unblocks a fully local, zero-cloud-provider Kubernetes deployment (e.g. self-hosted vLLM on
Hetzner) — the originating motivation for this task.

### Technical Impact

Closes a real config gap with zero risk to existing deployments (fully opt-in, regression-tested).
Adds a deployment-pipeline-runnable compliance gate (`smoke-local-only.ts`) for CI/CD.

---

## Known Limitations & Future Work

### Current Limitations

None outstanding — CR-1 (the one issue found during QA) was fixed and verified in this PR.

### Suggested Follow-Up Stories

- `scripts/smoke-local-only.ts` could be extended to also smoke-test a live round-trip per tier
  (mirroring `smoke-openai-compatible.ts`'s live check), out of scope for this task's structural
  pass/fail report.

---

## Metrics

- **Lines of Code Changed:** +580 / -78 (across 2 commits: initial implementation + qa-fix)
- **Test Coverage Delta:** +14 tests (model-config.spec.ts: 57 → 71)

---

**Status:** ✅ **ACCEPTED**

_This task has been verified against the Definition of Done and is ready for Sprint Review
presentation._
