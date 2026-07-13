# QA Traceability Matrix

**Task**: task.28.workspace-skill-discovery.md
**Generated**: 2026-06-21

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: A `SKILL.md` under a clone's `.agents/skills/` is discoverable via `skillTool.list` and loadable via `skillTool.get`. | `src/mastra/pipeline/tools/skill-ops.spec.ts` (listSkills, getSkill tests) | `src/mastra/pipeline/tools/skill-tools.ts` (skillTool, adaptWorkspaceSkills) `src/mastra/pipeline/workspace/workspace.ts` (skills config) | full | — |
| SC2: `skillReadTool` reads a skill's `references/` or `scripts/` file (text). | `src/mastra/pipeline/tools/skill-ops.spec.ts` (readSkillFile tests) `src/mastra/pipeline/tools/skill-tools.harness.ts` (IV3) | `src/mastra/pipeline/tools/skill-tools.ts` (skillReadTool, REFERENCES_PREFIX, SCRIPTS_PREFIX dispatch) `src/mastra/pipeline/tools/skill-ops.ts` (readSkillFile) | full | — |
| SC3: A clone with no `.agents/skills/` yields empty discovery and no error. | `src/mastra/pipeline/tools/skill-ops.spec.ts` (empty provider test) `src/mastra/pipeline/tools/skill-tools.harness.ts` (IV4) | `src/mastra/pipeline/tools/skill-tools.ts` (resolveRunSkills graceful degradation) `src/mastra/pipeline/tools/skill-ops.ts` (listSkills empty provider handling) | full | — |
| SC4: Both agents expose the two tools (`skillTool`, `skillReadTool`). | `npm run typecheck` `npm run lint` validation | `src/mastra/agents/develop-story/develop-agent.ts` (skillTool, skillReadTool registration) `src/mastra/agents/develop-story/qa-fix-agent.ts` (skillTool, skillReadTool registration) | full | — |
