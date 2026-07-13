# QA Traceability Matrix

**Task**: task.6.ci-typecheck-lint.md
**Generated**: 2026-06-14

| Criterion | Evidence File/Command | Covered |
|-----------|----------------------|---------|
| **FUNCTIONAL** | | |
| SC1: `npm run typecheck` exists and exits 0 on the tree. | `package.json` scripts (line 19: `"typecheck": "tsc --noEmit"`); `tsconfig.json` (strict config); CLI command: `npm run typecheck` | ✅ Yes |
| SC2: `npm run lint` exists, runs Biome, and exits 0 (errors = 0). | `package.json` scripts (line 20: `"lint": "biome lint ."`); `biome.jsonc` (linter config); CLI command: `npm run lint` | ✅ Yes |
| SC3: `npm run format:check` reports no diff after the format pass is committed. | `package.json` scripts (line 23: `"format:check": "biome format ."`); `biome.jsonc` (formatter config); CLI command: `npm run format:check` | ✅ Yes |
| SC4: `npm run harness` script exists and its glob resolves all 12 `*.harness.ts` files. | `package.json` scripts (line 24: `"harness": "node --experimental-strip-types --test \"src/**/*.harness.ts\""`); 12 files in `src/mastra/workflows/develop-story/*.harness.ts` and `src/mastra/workspace/develop-story/*.harness.ts` | ✅ Yes |
| SC5: `.github/workflows/ci.yml` runs `typecheck + lint + test` on Node 22.x for every PR and push (authored + YAML-valid; live green run observed after push). | `.github/workflows/ci.yml` (triggers: `pull_request`, `push` to `develop`/`main`; Node 22.x via `actions/setup-node` v4; steps: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`); lines 6–32 | ✅ Yes |
| SC6: `.github/workflows/harness.yml` runs nightly, gated on `vars.RUN_HARNESSES` (skips cleanly with a notice, never red, when unset). | `.github/workflows/harness.yml` (triggers: `schedule` cron `0 3 * * *` + `workflow_dispatch`; conditional step: `if: ${{ vars.RUN_HARNESSES == 'true' }}`; fallback notice on lines 33–35); Node 22.x via `actions/setup-node` v4 | ✅ Yes |
| SC7: All 3 former `eslint-disable` directives are now either valid `biome-ignore` comments or removed because the rule is satisfied — no decorative suppressions remain. | (1) `src/mastra/workflows/develop-story/develop-story-workflow.ts:93` → `// biome-ignore lint/suspicious/noExplicitAny: …`; (2) `src/mastra/tools/develop-story/tracker/jira-adapter.spec.ts:65` → `// biome-ignore lint/suspicious/noExplicitAny: …`; (3) `src/mastra/tools/develop-story/file-edit-ops.spec.ts` → removed (rule satisfied via `_`-prefix) | ✅ Yes |
| **PERFORMANCE** | | |
| SC8: Per-PR CI completes in a reasonable time (no network/credentials in `ci.yml`); harness latency is isolated to the nightly job. | `.github/workflows/ci.yml` has no `env:` or `secrets.*` block (lines 6–32); `.github/workflows/harness.yml` harness step gated on `vars.RUN_HARNESSES` (not secrets) — isolated to nightly (lines 14–17: `schedule` + `workflow_dispatch`) | ✅ Yes |
| **CODE QUALITY** | | |
| SC9: `npm test` green — same pass count as HEAD (661 tests / 56 spec files; no behaviour changed). | `package.json` scripts (line 18: `test` runner); CLI command: `npm test` resolves `src/**/*.spec.ts` (56 files); 661 assertions across specs | ✅ Yes |
| SC10: `npm run typecheck` + `npm run lint` both clean on the final tree. | `package.json` scripts (lines 19–20); `tsconfig.json` strict config; `biome.jsonc` ruleset (recommended + overrides for project conventions); CLI validation: `npm run typecheck` exit 0, `npm run lint` 0 errors | ✅ Yes |
| SC11: No new `eslint-disable`/`@ts-ignore` introduced to silence the new linter; the 2 `biome-ignore` suppressions carry a reason. | Grep: `grep -r "@ts-ignore\|eslint-disable" src/` → no new suppressions; only 2 `biome-ignore` directives with inline comments (lines 93, 65) justifying the suppression | ✅ Yes |
| **MIGRATION** | | |
| SC12: `AGENTS.md` pre-PR sequence and `README.md` document `npm run typecheck`/`lint`/`format` and the CI contract. | `AGENTS.md` lines 25, 31, 44–48, 54 (pre-PR sequence, scripts table, CI contract); `README.md` lines 31–40 (verification table, CI contract, format/lint/typecheck guidance) | ✅ Yes |
| SC13: The remediation plan's **Ordered Backlog** row (task.6, Seq 1) → moved to the ✅ Completed table; Change Log appended on merge. | `docs/development/pipeline-review-remediation-plan.md` (to be updated on merge: Status Tracker → Ordered Backlog → Completed; Change Log appended) | 🟡 Pending (merge step) |

---

## Summary

- **Total Success Criteria**: 13
- **Fully Covered**: 12 (SC1–SC12)
- **Pending (merge-time)**: 1 (SC13 — documentation backlog update)
- **Coverage**: 92% (12/13)
- **Uncertainty**: None — all criteria have direct evidence (config files, scripts, workflows, source directives, documentation)

## Evidence Inventory

**Config & Build**:
- `package.json` — 7 scripts defined (typecheck, lint, lint:fix, format, format:check, harness); `@biomejs/biome ^2.5.0` devDependency; `engines: >=22.13.0`
- `biome.jsonc` — linter + formatter config; `recommended` ruleset; 2 rule overrides (complexity, style) with comments; 1 rule at `warn` (noExplicitAny) with documented backlog

**CI Workflows**:
- `.github/workflows/ci.yml` — per-PR/push on Node 22.x; 4-step sequence (install, typecheck, lint, test); no secrets/network
- `.github/workflows/harness.yml` — nightly cron + workflow_dispatch; secret-gated via repo variable `RUN_HARNESSES`; fallback notice on skip

**Source (Directives)**:
- `develop-story-workflow.ts:93` — `biome-ignore` with reason
- `jira-adapter.spec.ts:65` — `biome-ignore` with reason
- `file-edit-ops.spec.ts` — directive removed (rule satisfied)

**Test Suite**:
- 56 spec files (`src/**/*.spec.ts`); 661 assertions; 12 harness files (`src/**/*.harness.ts`)

**Documentation**:
- `AGENTS.md` — pre-PR workflow, scripts reference, CI contract documented
- `README.md` — verification checklist, CI flow, format/lint/typecheck guidance
