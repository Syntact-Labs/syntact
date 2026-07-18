# Sprint Review Summary — Task 28

**Task:** Per-run workspace skill discovery (target-repo `.agents/skills/`)
**Status:** ✅ Accepted — 2026-06-21
**PR:** [#234](https://github.com/Gamaroff/syntact/pull/234) → develop
**GitHub Issue:** [#233](https://github.com/Gamaroff/syntact/issues/233) (closed)

## Summary

The develop/qa-fix pipeline agents can now discover and load Agent-Skills (`SKILL.md`) committed in the
**target repo being developed**, at the convention path `.agents/skills/`. Because this codebase bypasses
Mastra's workspace→agent auto-injection, the capability is delivered as hand-rolled `createTool` wrappers
(`skillTool`, `skillReadTool`) that resolve the per-run `Workspace.skills` interface off `requestContext`,
mirroring the proven file-edit-tools seam.

## Key Features Delivered

- `skillTool` (list/get) and `skillReadTool` (references/scripts) registered on `developAgent` + `qaFixAgent`.
- `skills: ['.agents/skills']` on `createRunWorkspace` (clone-relative; provider-agnostic).
- Type-strip-safe `skill-ops.ts` over an ordered provider list (first-match wins) — sets up the Task 29
  baseline layer + search with no tool rework.
- Safe-by-default: a repo with no `.agents/skills/` yields empty discovery, never an error.

## Testing & QA

- typecheck/lint clean; `npm test` 982/982; `skill-ops.spec.ts` 11/11; `skill-tools.harness.ts` 4/4
  (local IV1–IV5 + remote-stub IV6 graceful degradation).
- QA Gate: **PASS** (100/100); all four NFRs PASS.

## Files

- New: `skill-ops.ts`, `skill-ops.spec.ts`, `skill-tools.ts`, `skill-tools.harness.ts` (`src/mastra/pipeline/tools/`)
- Modified: `workspace.ts`, `develop-agent.ts`, `qa-fix-agent.ts`, `dogfood-test-repo.md`, `task-registry.md`

## Known Limitations / Future Work

- `skillSearchTool` + syntact baseline layer → **Task 29** (needs a configured `searchEngine`).
- Binary `assets/` reads deferred (text references/scripts only).
- Skill discovery under the offline `remote-stub` degrades to empty (no `readdir`); a real remote
  filesystem provider will enable it with no tool change.

## Impact

Per-repo extensibility with zero syntact-side change — a target repo teaches the agents by committing
skills. Purely additive; no breaking changes; resume path unaffected.
