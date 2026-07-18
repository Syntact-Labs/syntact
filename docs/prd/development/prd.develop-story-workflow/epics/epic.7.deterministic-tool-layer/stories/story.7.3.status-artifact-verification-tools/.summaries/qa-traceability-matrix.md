# QA Traceability Matrix

**Story**: story.7.3.status-artifact-verification-tools.md  
**Generated**: 2026-06-07

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Status tool reads frontmatter `status:` field, falls back to `## Status` body section, and normalizes the result; missing story file throws `ArtifactToolError` | `story-status.spec.ts` | `story-status.ts` | full | — |
| AC2: Artifact-verification tool asserts existence of review/qa/gate/dod artifacts matched by CR6 pattern `story.{epic}.{story}.{type}.{num}.{name}.{ext}` with correct extensions (gate→yml, rest→md) | `artifacts.spec.ts` | `artifacts.ts` | full | — |
| AC3: Artifact-verification tool exposes per-artifact-type existence signal: `exists` (boolean), `count` (integer), `latestNum` (highest `{num}` or null), and matched `files` (basenames) | `artifacts.spec.ts` | `artifacts.ts` | full | — |
| AC4: Both tools are rooted at per-run clone via `repoRoot(requestContext)` (FR21); resolution is anchored at the clone, never framework `process.cwd()` | `artifact-verification-tool.ts`, `story-status-tool.ts` | `artifact-verification-tool.ts`, `story-status-tool.ts` | partial | Tool wrappers covered by `tsc --noEmit` only; core pure-fs logic verified in unit specs |
| AC5: Both tools perform pure filesystem reads (no git, no network, no credential, no mutation) and add no new dependency; frontmatter parsed via small regex, no YAML library | `story-status.spec.ts` | `story-status.ts`, `artifacts.ts` | full | — |
| IV1: Fixture story dir with review.1 / qa.1 / qa.2 / gate.2 / dod.1 artifacts resolves documented flags and counts; fixture without artifacts resolves all-false; no throw | `artifacts.spec.ts` | `artifacts.ts` | full | — |
| IV2: Status resolution rooted at clone; frontmatter returns `Done`/`frontmatter`, body-only returns `Draft`/`body`, missing story file throws `ArtifactToolError` | `story-status.spec.ts` | `story-status.ts` | full | — |
| IV3: `tsc --noEmit` is clean; existing workflows unaffected; no edit to `src/mastra/index.ts` | `artifact-verification-tool.ts`, `story-status-tool.ts` | `artifact-verification-tool.ts`, `story-status-tool.ts` | unit | Type-checking only (tsc); no runtime test |
