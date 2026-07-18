# QA Traceability Matrix

**Task**: task.67.e2e-findings-to-task-loop.md
**Generated**: 2026-07-02

Source section: `## 9. Success Criteria` (task doc → `SC` row prefixes).

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `diffRunReport` emits `Finding`s validated by the shared schema, each carrying `frameworkSha` | `src/mastra/evals/finding.spec.ts`, `src/mastra/evals/run-report-diff.spec.ts` | `src/mastra/evals/finding.ts`, `src/mastra/evals/run-report-diff.ts` | full | — (finding.spec asserts schema accept/reject on `frameworkSha`; run-report-diff.spec asserts emitted findings carry `frameworkSha`/`stage` in both strict & structural builders) |
| SC2: On regression, both runners persist `result.regressions` to `./.e2e/findings/<scenario>.json` (live runner uses `live.` prefix) | — | `scripts/e2e/run-e2e-file.ts` (`${scenario.name}.json`), `scripts/e2e/run-e2e-live.ts` (`live.${SCENARIO}.json`) | partial | Runner file-write path has no unit spec; serialization is guaranteed by `serializeFindings` (round-trip + validation covered in `finding.spec.ts`). Actual persistence is manual/e2e-verified only |
| SC3: `npm run e2e:findings` renders a valid draft task-doc stub + `/create-task` hint to `./.e2e/findings/`, and a re-run does not re-ingest its own emitted stubs | `scripts/e2e/findings-to-task-stub.spec.ts` | `scripts/e2e/findings-to-task-stub.ts` | partial | Spec covers the pure `renderTaskStub` (well-formed stub, Success-Criteria section, `/create-task` body, severity escalation). The `*.json`-only glob / no-re-ingest guarantee (findings-to-task-stub.ts:146-147, stubs emitted as `*.stub.md`) is code-guaranteed + manual-verified, not asserted by an automated re-run test |
| SC4: The generator makes NO change under `docs/tasks/` or to `task-registry.md` (advisory only) | `scripts/e2e/findings-to-task-stub.spec.ts` | `scripts/e2e/findings-to-task-stub.ts` (writes only to `FINDINGS_DIR` = `.e2e/findings`) | partial | Spec asserts the embedded advisory-warning text (`task-registry.md` mention); non-mutation of the filesystem is guaranteed by code design (single write dir) + manual verification (docs/tasks count + registry md5 unchanged), not by an automated filesystem-diff test |
| SC5: CI uploads findings (`.e2e/findings/*.json` in both upload sets) + prints the hint on regression; `npm test` (1352/1352) / typecheck / lint green | — | `.github/workflows/e2e.yml` (`failure()` hint step + `path: .e2e/findings/*.json`), `.github/workflows/e2e-live.yml` (same), `package.json` (`e2e:findings`) | partial | CI workflow config is not exercised by unit tests; the `failure()` hint step and upload `path:` additions are validated at CI runtime + by inspection. Test/typecheck/lint green is a manual gate (manual-only) |

## Coverage summary

- Total Success Criteria: 5
- full: 1 (SC1)
- partial: 4 (SC2, SC3, SC4, SC5) — each backed by src implementation + adjacent spec/manual verification; the partial rating reflects manual/CI-only aspects (runner file I/O, re-run glob safety, filesystem non-mutation, CI config) not exercised by dedicated unit specs
- none: 0

Every criterion has confirmed implementation coverage in source; SC2/SC5 include manual-only verification aspects (runner persistence, CI upload + green gate), and SC3/SC4 have manual-only aspects (re-run non-re-ingest, filesystem non-mutation) beyond their unit specs.
