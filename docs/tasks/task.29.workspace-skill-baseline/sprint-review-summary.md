# Sprint Review Summary — Task 29

**Task:** Curated syntact baseline skills layered under target-repo workspace skills
**Status:** ✅ Accepted (2026-06-21)
**PR:** [#237](https://github.com/Gamaroff/syntact/pull/237) → develop
**Issue:** [#235](https://github.com/Gamaroff/syntact/issues/235)

## Summary

Layered a host-resident syntact **baseline** skill provider beneath the Task 28 target-repo provider, so
the develop/qa-fix agents always have develop-relevant default skills even when a target repo ships none —
while a repo's own skill always wins on a name collision. The baseline is a module-singleton provider that
reads syntact's own `src/mastra/skills/` from the host (never the per-run clone), so it can never pollute a
target repo's PR.

## Success Criteria Met

- 14/14 success criteria verified (Functional, Performance, Code Quality, Migration) — 0 gaps.
- Repo-wins precedence, baseline-only fallback, `source: 'baseline'` labelling, absent-dir tolerance.

## Key Features Delivered

- `src/mastra/skills/` baseline content (`repo-conventions` starter skill + README).
- `skill-baseline.ts` lazy host-rooted singleton `SkillProvider`; `resolveRunSkills` → `[repo, baseline]`.
- Parameterized `adaptWorkspaceSkills(skills, source)`.
- Candidate-offset path resolution (env override → source layout → built bundle) + `postbuild` copy into `.mastra/output/skills/`.
- Operator off-switch: `SYNTACT_SKILL_BASELINE_DIR`.

## Testing & QA

- typecheck, lint, unit (805 assertions), harness (IV1–IV8 + absent-dir, local + remote-stub), and
  `mastra build` + postbuild + post-build resolution assertion — all green.
- QA Gate: PASS (100/100). NFRs Security/Performance/Reliability/Maintainability all PASS.

## Files

New: `src/mastra/skills/README.md`, `src/mastra/skills/repo-conventions/SKILL.md`,
`src/mastra/pipeline/tools/skill-baseline.ts`, `scripts/copy-baseline-skills.ts`.
Modified: `skill-tools.ts`, `skill-ops.spec.ts`, `skill-tools.harness.ts`, `package.json`,
`docs/development/dogfood-test-repo.md`, `docs/architecture/decisions/adr.0002.*`.

## Notes / Follow-ups

- Breaking changes: none (additive over Task 28).
- Follow-up (out of scope): add a second baseline skill.
- CI registry-drift (`task-registry.md`) regenerated as part of acceptance to keep the PR's `verify` job green.
