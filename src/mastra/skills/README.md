# Syntact baseline skills

A small, curated set of **develop-relevant** Agent-Skills that syntact ships and layers *beneath* the
skills a target repo commits at `.agents/skills/`. They give the `develop` / `qa-fix` agents a sensible
default set even when a target repo ships no skills of its own.

## Precedence — repo skills always win

At run time the skill tools resolve an **ordered** provider list: the target-repo provider first, this
baseline second (see `src/mastra/pipeline/tools/skill-tools.ts` → `resolveRunSkills`). The merge logic in
`skill-ops.ts` de-duplicates by skill name keeping the **first** (repo) entry, so:

- A repo skill named the same as a baseline skill **overrides** it — the repo body is what loads.
- Baseline skills with names no repo skill uses still appear alongside the repo's skills.
- With **no** repo `.agents/skills/`, the agents see this baseline only.

Baseline skills are labelled `source: 'baseline'` in `workspace-skill` `list` output; repo skills are
labelled `source: 'repo'`. That label is how an operator can tell which layer a listed skill came from.

## Why this lives here (not in the clone)

The per-run filesystem is a `LocalFilesystem({ contained: true })` rooted at the cloned target repo, so a
baseline placed inside the workspace would (a) escape `contained` and (b) be swept into the target repo's
PR by `git add -A`. This directory is therefore **host-resident** syntact source, read via a separate
module-singleton provider (`skill-baseline.ts`) that never touches the per-run `workingDir`.

> **Not** the orchestration skills. This is intentionally **not** the 111-skill `.agents/skills/` set of
> this repo (those are pipeline orchestration skills — noise for a target-repo develop agent). Keep this
> set minimal and develop-relevant.

## What does *not* belong here

Stack-specific **validator / enforcer** skills (e.g. `response-envelope-enforcer`,
`platform-separation-validator`, `nestjs-patterns`) are **not** baseline skills. Per
[ADR 0003](../../../docs/architecture/decisions/adr.0003.library-skill-standards-enforcement-seam.md)
and [ADR 0004](../../../docs/architecture/decisions/adr.0004.skills-single-source-of-truth.md):

- **Lintable** standards are enforced by running the *target repo's own* linter via `runLintGate`
  (`src/mastra/pipeline/gates/lint-gate.ts`) — the repo's lint config is the single source of truth.
- **Judgment** standards are a dimension in the QA-judge rubric (`buildQaInstructions`), not a skill.
- **Stack-specific advisory** guidance belongs in that repo's own `.agents/skills/`, discovered per-run.

Adding such a skill here would hardcode one product's stack into the generic engine (ADR 0001) and
create a second surface to keep in sync (ADR 0004). See
[task.41](../../../docs/tasks/task.41.mastra-baseline-skill-migration/task.41.mastra-baseline-skill-migration.md)
for the full per-skill disposition.

## Adding a baseline skill

1. Create `src/mastra/skills/<skill-name>/SKILL.md` with valid frontmatter (agentskills.io):
   ```markdown
   ---
   name: <skill-name>
   description: One line — what it does and when to use it.
   version: 1.0.0
   ---
   # <Title>
   …body…
   ```
2. Optionally add `references/<file>.md` or `scripts/<file>` inside the skill directory (readable via
   the `workspace-skill-read` tool).
3. Keep it broadly applicable across target repos — repo-specific guidance belongs in that repo's
   `.agents/skills/`, not here.
4. The packaging step (`scripts/copy-baseline-skills.ts`, run as `postbuild`) ships this whole directory
   into the `mastra build` output so the baseline is present in deployed runs as well as under `mastra dev`.

## Operator override / off-switch

`SYNTACT_SKILL_BASELINE_DIR` overrides where the baseline provider reads from:

- **Set to a directory of skills** → use that as the baseline instead of the shipped `src/mastra/skills/`.
- **Set to a missing or empty path** → disables the baseline (the provider yields nothing), reverting to
  Task 28 repo-only discovery without a code change — the documented rollback.
- **Unset** (default) → resolve the shipped baseline relative to this module (`mastra dev` source layout,
  or the `.mastra/output/skills/` copy in a built run).
