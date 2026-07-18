# QA Traceability Matrix

**Task**: task.24.static-gate-structural-validator.md
**Generated**: 2026-06-20

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `runStaticGate('/nonexistent.md', {requiredDocSections:[]})` returns `{ status: 'FAIL', failedCheck: 'doc-exists', actionableFeedback: <non-empty string> }` | `src/mastra/pipeline/gates/static-gate.spec.ts` (Test a, lines 23–30) | `src/mastra/pipeline/gates/static-gate.ts` (lines 22–28) | full | — |
| SC2: `runStaticGate(docPath, { requiredDocSections: ['Missing Section'] })` returns `{ status: 'FAIL', failedCheck: 'missing-section:Missing Section' }` when that heading is absent | `src/mastra/pipeline/gates/static-gate.spec.ts` (Test b, lines 33–42) | `src/mastra/pipeline/gates/static-gate.ts` (lines 32–42) | full | — |
| SC3: `runStaticGate(docPath, { requiredDocSections: ['Present Section'], requiredFiles: ['/nonexistent'] })` returns `{ status: 'FAIL', failedCheck: 'missing-file:/nonexistent' }` | `src/mastra/pipeline/gates/static-gate.spec.ts` (Test c, lines 45–57) | `src/mastra/pipeline/gates/static-gate.ts` (lines 44–52) | full | — |
| SC4: All constraints satisfied → `{ status: 'PASS', actionableFeedback: '' }` | `src/mastra/pipeline/gates/static-gate.spec.ts` (Test d, lines 60–73) | `src/mastra/pipeline/gates/static-gate.ts` (lines 54–55) | full | — |
| SC5: Empty constraints → always `{ status: 'PASS' }` | `src/mastra/pipeline/gates/static-gate.spec.ts` (Test e, lines 76–83) | `src/mastra/pipeline/gates/static-gate.ts` (lines 54–55) | full | — |
| SC6: Heading match is case-insensitive | `src/mastra/pipeline/gates/static-gate.spec.ts` (Test f, lines 86–93) | `src/mastra/pipeline/gates/static-gate.ts` (lines 34 with `'im'` flags) | full | — |
| Code Quality: `node --import tsx --test static-gate.spec.ts` → all 6 tests PASS | `src/mastra/pipeline/gates/static-gate.spec.ts` (full suite) | `src/mastra/pipeline/gates/static-gate.ts` | unit | Execution tested in task description under "Implementation Record" |
| Code Quality: `tsc --noEmit` → 0 errors | — | `src/mastra/pipeline/gates/static-gate.ts` | unit | Type checking validated in task description; no explicit spec file |
| Code Quality: `biome lint` → 0 errors, 0 warnings | `src/mastra/pipeline/gates/static-gate.spec.ts` | `src/mastra/pipeline/gates/static-gate.ts` | unit | Linting validated in task description; enforcement via CI |
| Code Quality: Zero `import ... from '@mastra/core'` in new files (verified by grep) | `src/mastra/pipeline/gates/static-gate.spec.ts` | `src/mastra/pipeline/gates/static-gate.ts` | unit | Verified via grep in Implementation Record; no Mastra imports |
| Code Quality: `StaticGateVerdictSchema.parse(result)` succeeds for every return path | `src/mastra/pipeline/gates/static-gate.spec.ts` (lines 25, 37, 53, 69, 80, 90) | `src/mastra/pipeline/gates/static-gate.ts` (all return statements) | full | Schema validation inlined in every test |
| Code Quality: No existing tests broken — full suite `npm test` → 952 pass / 0 fail after file creation | — | — | integration | Verified in Implementation Record; no regression reported |

**Coverage Summary**: 6/6 functional success criteria at `full` coverage; 6 code quality criteria with unit + integration validation. All tests co-located in `static-gate.spec.ts` with single source of truth in `static-gate.ts`.
