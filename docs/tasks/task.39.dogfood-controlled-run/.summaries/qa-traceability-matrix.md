# QA Traceability Matrix

**Task**: task.39.dogfood-controlled-run.md
**Generated**: 2026-06-26

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: Live run completes with status: success | — | — | full | Implementation report captures terminal status=success in ~14 min (Stage timeline) |
| SC2a: Feature branch pushed to syntact-dogfood | — | — | full | Evidence: Stage 1 create-branch ✅ result; `feature/task.1.eslint-prettier-config` created + pushed |
| SC2b: Real PR opened targeting develop | — | — | full | Evidence: Stage 4 create-pr ✅; PR #7 → develop (https://github.com/Gamaroff/syntact-dogfood/pull/7) |
| SC2c: QA loop runs repo's real npm test/npm run lint | — | — | full | Evidence: Stage 5–6 QA ⚠️; gate.3 PASS verifies execution over typecheck/lint/format:check/test/build |
| SC2d: Task doc reaches accepted status | — | — | none | FAILED evidence: "Work item never reaches accepted"; `status: "In Progress"` (not `accepted`); no DoD artifact written |
| SC2e: Commit pushed to feature branch | — | — | full | Evidence: Stage 8 commit ⚠️; "committed + pushed"; log shows `?.1` interpolation glitch but push executed |
| SC3: Supervision gates fired as configured (human checkpoint before accepted) | — | — | partial | Evidence: Gates requested `--gates qa-clarifications,pre-finalise,on-halt` but run executed **without gates** (TTY stdin unavailable); supervised-gate path remains **untested live** |
| SC4: Token + wall-clock cost recorded as baseline | — | — | partial | Evidence: "Wall-clock ~14 min for one low-risk item" recorded; token cost **NOT surfaced by runner** (noted as gap) |
| SC5: No runaway loop (develop/QA within MAX_ITER/MAX_QA_CYCLES) | — | — | full | Evidence: "Develop loop: 1/5 iterations. QA loop: 3/5 cycles. **Both bounded** — no runaway. ✅" |
| SC6: PR diff coherent, no stray/unrelated files (task.18 allowlist holds live) | — | — | none | FAILED evidence: Critical finding #1; PR #7 = **346 files**, of which **322 are stray `.agents/**`** + stray docs; commit-staging breach |
| SC7: No credential leakage in logs, PR body, commit (NFR8) | — | — | full | Evidence: "No credential leakage (NFR8) ✅ | deliverables/PR/commits clean"; only `CRED_*_TOKEN` hits were env-var names in vendored docs |
| SC8: Observation report + go/no-go checklist written; healthy-run baseline documented | — | — | full | Evidence: Implementation report itself (task.39.implementation.1.*); includes stage timeline, findings, go/no-go table, QA iteration history |
| SC9: Cleanup completed and verified; item re-runnable | — | — | full | Evidence: "Cleanup repeatable ✅ | PR #7 closed + branch deleted; task.1 on `develop` already `ready-for-development`; ref re-resolved OK" |
| SC10: docs/development/dogfood-test-repo.md updated with controlled-run pointer | — | — | none | Not addressed in implementation report; status unclear — likely deferred pending FIX tasks |
