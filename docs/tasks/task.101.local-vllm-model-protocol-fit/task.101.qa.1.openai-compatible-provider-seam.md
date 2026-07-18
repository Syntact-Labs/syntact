# QA Report: Task 101 — Self-hosted / OpenAI-compatible model-provider fit

**Task**: [task.101.local-vllm-model-protocol-fit.md](./task.101.local-vllm-model-protocol-fit.md)
**Gate File**: [task.101.gate.1.openai-compatible-provider-seam.yml](./task.101.gate.1.openai-compatible-provider-seam.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, autonomous)
**Review Date**: 2026-07-13
**Gate Status**: PASS

---

## Executive Summary

Task.101 adds a portable, env-driven OpenAI-compatible model-provider seam (Phases 1/2/4 — the autonomously-finalisable scope). The implementation is a faithful clone of the proven `viaOpenRouter`/`viaDeepSeek` mappers, correctly keyless-safe, wired into both resolvers, and fully unit-tested with a provider-neutrality byte-identical assertion. The full repo suite is green (1754/1754), connectivity is live-proven against an OpenRouter stand-in, and an adversarial diff code review found **zero correctness bugs**. Phase 3 (live capability dogfood run) is a documented PENDING follow-up gated on a deployer-supplied endpoint — out of scope for this PR by design.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] In-scope implementation phases (1, 2, 4) completed; Phase 3 PENDING by design
- [x] Tests passing
- [x] Breaking changes documented (none — additive/opt-in)
- [x] Code on feature branch with open PR (#421)

### Review Methodology
Direct tools + one Step 3b diff code-review Explore subagent (`code_review_blocking=true`). Standard mode; the change is additive, low-risk (no auth/payments/crypto), and heavily unit-tested, so direct tools give sufficient coverage. Traceability matrix pre-built (8 SCs mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Connect & enumerate | PASS | Verified | Lister + smoke scripts; live-proven against OpenRouter stand-in (345 models; round-trip `pong`); contract doc drafted |
| Phase 2: `viaOpenAiCompatible` seam & tier mapping | PASS | Verified | Prefix + keyless-default mapper in both resolvers; `models:show` readout + banner; arch-doc enumerations; `.env.example`; 11 unit tests |
| Phase 3: Capability validation | PENDING (by design) | N/A | Gated on deployer endpoint (D1/D2); smoke + procedure ship now, live run deferred |
| Phase 4: Provider-neutrality regression + adapter | PASS | Verified | Byte-identical provider-neutrality assertion; full suite green; adapter question answered (no adapter needed) |

**Overall Phase Completion**: 3/3 in-scope phases passed (Phase 3 deferred by design).

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 seam resolves keyless-default; models:show confirms | met | met | PASS |
| SC2 provider-prefix enumerations extended | met | met | PASS |
| SC3 unit-tested + provider-neutrality preserved; suite green | met | met (57/57 model-config; 1754/1754 full) | PASS |
| SC4 contract doc documents env surface/enumeration/procedure | met | met | PASS |
| SC5 lister enumerates GET /v1/models + smoke round-trip succeeds | met | met (OpenRouter stand-in) | PASS |
| SC6–SC8 capability validation | PENDING | deferred (Phase 3) | N/A by design |

---

## Breaking Changes Validation

**None.** The seam is additive and opt-in (inert unless `OPENAI_COMPATIBLE_BASE_URL` + a `MODEL_TIER_*=openai-compatible/<id>` are set). Committed DeepSeek/Google defaults unchanged. Rollback is instant (unset env). Assessment: PASS.

---

## NFR Assessment

- **Security — PASS**: No secrets committed; `apiKey` masked in `models:show`; bearer header sent only when a key is present; keyless-safe module load.
- **Performance — PASS**: Pure mappers; no-op on non-owned prefixes; provider-neutrality byte-identical assertion confirms zero overhead for existing tiers.
- **Reliability — PASS**: Committed fallbacks retained (availability invariant); base-URL-required fail-fast; keyless load never throws; rollback instant.
- **Maintainability — PASS**: Faithful clone of proven mappers; co-located tests; docs kept as single source of truth.

---

## Code Review (Step 3b)

Adversarial diff review (read-only Explore subagent), `code_review_blocking=true`. Runtime behaviour of the empty-key path verified against `@ai-sdk/openai-compatible` (`createOpenAICompatible` omits the Authorization header when `apiKey` is falsy).

**Correctness bugs (0):** none identified. Verified: keyless-safe module load (opt-in only), passthrough of all non-owned prefixes + object configs, both resolvers wired, mapper ordering safe (disjoint prefixes), no key leak in the banner/masking.

**Cleanups (3, all low-confidence):**
- `scripts/list-openai-compatible.ts` / `smoke-openai-compatible.ts` — trailing-slash in `OPENAI_COMPATIBLE_BASE_URL` could yield `//models`. → **APPLIED** (commit 231f2a3): strip trailing slash, mirroring Mastra's `withoutTrailingSlash`; re-verified live with a trailing-slash base URL.
- Duplicate base+header boilerplate across the two scripts → advisory `future` (deliberate no-import constraint).
- `?? ''` redundancy in the mapper → no change needed (readability parity with sibling mappers).

No finding was promoted to a gate `top_issues` entry (zero high-confidence bugs).

---

## Test Artifacts

### Test Commands Executed
```bash
npm test                                                   # full suite: 1754/1754 pass, 0 fail
node --experimental-strip-types --test src/mastra/agents/model-config.spec.ts   # 57/57 pass
npm run typecheck                                          # PASS
biome lint <changed files>                                 # clean
npm run models:show (MODEL_TIER_CODE=openai-compatible/…)  # [via OpenAI-compatible] + masked key + banner
npm run models:list-openai-compatible                      # 345 models (OpenRouter stand-in, bearer)
npm run models:smoke-openai-compatible -- deepseek/deepseek-chat  # ✅ Round-trip OK — "pong"
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All in-scope success criteria met and verified; zero correctness bugs; full suite green; connectivity live-proven; the one applicable code-review cleanup was applied. Phase 3 is a documented, intentional PENDING follow-up — not a gate concern.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**Next Steps**: Proceed to `/finalise`. Phase 3 (live capability run) is tracked as a PENDING follow-up in the task doc, gated on a deployer-supplied endpoint.
