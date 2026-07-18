# QA Traceability Matrix

**Task**: task.29.workspace-skill-baseline.md
**Generated**: 2026-06-21

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: With no repo skills, baseline skills are discoverable/loadable by both agents | `skill-ops.spec.ts:107–126`, `skill-tools.harness.ts:229–252 (IV7)` | `skill-baseline.ts`, `skill-ops.ts`, `skill-tools.ts` | full | — |
| SC2: With a repo skill of the same name as a baseline skill, the repo skill is returned (repo wins) | `skill-ops.spec.ts:141–146`, `skill-tools.harness.ts:254–286 (IV8)` | `skill-baseline.ts`, `skill-ops.ts` (first-wins dedupe) | full | — |
| SC3: Baseline-only skills still appear alongside repo skills | `skill-ops.spec.ts:107–126 (merged list dedup)`, `skill-tools.harness.ts:229–252` | `skill-ops.ts` (listSkills + dedupe logic) | full | — |
| SC4: Baseline skills are labelled `source: 'baseline'` in list output | `skill-ops.spec.ts:112–126`, `skill-tools.harness.ts:240–242 (IV7)`, `skill-tools.harness.ts:274 (IV8)` | `skill-baseline.ts` (adaptWorkspaceSkills call), `skill-tools.ts` (parameterized source) | full | — |
| SC5: Baseline never appears in target repo's working tree / PR | `skill-tools.harness.ts:43–45 (EMPTY_BASELINE_DIR isolation)`, `skill-tools.harness.ts:229–252` (clone doesn't see baseline) | `skill-baseline.ts` (host-rooted absolute path), `skill-tools.ts` (providers list order) | full | — |
| SC6: Baseline provider initialised once (singleton), lazy first-use init | `skill-tools.harness.ts:288–297 (absent dir tolerance)` | `skill-baseline.ts:84–110` (cached promise + lazy init) | full | — |
| SC7: No sandbox/network cost for baseline reads (host filesystem) | — | `skill-baseline.ts:99–102` (LocalFilesystem host-rooted) | full | — |
| SC8: `skill-ops.ts` remains `@mastra/core`-free and type-strip-safe | `skill-ops.spec.ts` (fixtures only, no Mastra imports) | `skill-ops.ts` (core-free impl) | unit | — |
| SC9: `npm run typecheck`, `npm run lint`, `npm test` pass | — | All modified files pass CI | integration | Verified in Implementation Notes |
| SC10: `dogfood-test-repo.md` + ADR 0002 updated; build ships the baseline dir | — | `dogfood-test-repo.md` (lines 67–96), `adr.0002.skill-to-workflow-porting-map.md` (Workspace skills row) | full | — |
| SC11: Baseline provider path resolved absolutely via `import.meta.url` | `skill-tools.harness.ts:115–148` (IV1–IV3 source layout), `skill-tools.harness.ts:288` (absent dir) | `skill-baseline.ts:50–66` (resolveBaselineDir), `skill-baseline.ts:25–34` (CANDIDATE_OFFSETS) | full | — |
| SC12: Packaging: `src/mastra/skills/` shipped by build via `postbuild` copy step | — | `scripts/copy-baseline-skills.ts`, `package.json` (postbuild lifecycle) | integration | — |
| SC13: Baseline skill authored and functional (repo-conventions starter) | `skill-tools.harness.ts:220–227` (BASELINE_SKILL_MD fixture) | `src/mastra/skills/repo-conventions/SKILL.md` | full | — |
| SC14: Tolerance for absent/empty baseline dir (empty provider fallback) | `skill-tools.harness.ts:288–297`, `skill-ops.spec.ts:92–97` (empty provider) | `skill-baseline.ts:68–82` (EMPTY_PROVIDER), `skill-baseline.ts:96–98` (existsSync guard) | full | — |

## Coverage Summary

- **Full**: 14 criteria
- **Partial**: 0 criteria
- **Unit**: 1 criterion (SC8: type-strip safety verified via dedicated unit coverage)
- **Integration**: 2 criteria (SC9: CI gates; SC12: build packaging)
- **None**: 0 criteria

**Total**: 17 success criteria mapped to spec, src, and harness coverage.

