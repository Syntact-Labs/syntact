# Document & Artifact Naming Conventions

> **Branch naming deliberately omitted.** For ALL branch naming/source/target, `git-strategy.md` is
> normative (CR5): epic branches are `feature/epic.{n}.{name}`, story branches are
> `feature/story.{epic}.{story}.{name}`.

## Core Principle — DOTS for structure, hyphens within names

**All structural separators use DOTS (`.`)**; hyphens (`-`) only within descriptive names:

- ✅ `story.1.1.1.core-architecture` — NOT `story-1-1-1-core-architecture`
- ✅ `epic.2.auto-hide-system` — NOT `epic-2-auto-hide-system`
- ✅ `task.1.cache-lib` (dot separates ID from name)

## Documentation File Naming

### Epic Files

**Format**: `epic.[number].[descriptive-name].md`

- Whole numbers for major epics: `epic.1.`, `epic.2.`
- Decimal numbers for intermediate epics: `epic.1.5.`, `epic.2.5.`

**Examples**: `epic.1.core-foundation.md`, `epic.1.5.settings-integration.md`

### Story Files

**Format**: `story.[epic].[story].[descriptive-name].md`

**Examples**: `story.0.1.complete-groups-module.md`, `story.1.1.1.group-creation-backend.md`

### Story Artifact Naming — Complete Canonical Pattern

All story QA and completion artifacts follow the same pattern:

```
story.{epic}.{story}.{type}.{num}.{name}.{ext}
```

| Type segment          | Skill        | Extension | Notes                                      |
| --------------------- | ------------ | --------- | ------------------------------------------ |
| `.review.{num}.`      | review-story | `.md`     | Story review report                        |
| `.qa.{num}.`          | qa-review    | `.md`     | QA review report                           |
| `.gate.{num}.`        | qa-review   | `.yml`    | Quality gate decision (PASS/FAIL/CONCERNS) |
| `.bug.{num}.`         | qa-review   | `.md`     | Bug report                                 |
| `.risk.{num}.`        | qa-planning | `.md`     | Risk assessment (pre-dev)                  |
| `.test-design.{num}.` | qa-planning | `.md`     | Test design document (pre-dev)             |
| `.dod.{num}.`         | finalise    | `.md`     | Definition of Done verification            |

**Rules:**

- `{num}` starts at 1 and increments for re-runs or iterations
- All types are co-located in the story's own subdirectory
- No centralised QA assessment directory — everything lives with the story

> **Workflow extension (CR6 note).** This workflow adds one artifact type not in the original table —
> the implementation/audit report `story.{epic}.{story}.implementation.{N}.md` (`type=implementation`)
> — which follows the same pattern. See FR8/FR11 and `state.reportPath`.

**Example — full lifecycle for story 312.1:**

```
story.312.1.bsv-transaction-signing/
├── story.312.1.bsv-transaction-signing.md              ← story document
├── story.312.1.risk.1.bsv-transaction-signing.md       ← qa-planning (pre-dev)
├── story.312.1.test-design.1.bsv-transaction-signing.md ← qa-planning (pre-dev)
├── story.312.1.qa.1.bsv-transaction-signing.md         ← qa-review (first review)
├── story.312.1.gate.1.bsv-transaction-signing.yml      ← gate (CONCERNS)
├── story.312.1.bug.1.signing-edge-case.md              ← bug found in review
├── story.312.1.qa.2.bsv-transaction-signing.md         ← qa-review (re-review)
├── story.312.1.gate.2.bsv-transaction-signing.yml      ← gate (PASS)
└── story.312.1.dod.1.bsv-transaction-signing.md        ← finalise
```

For tasks: same pattern with `task.{id}.{type}.{num}.{name}.{ext}`.

**Location**: all of the above co-located with the story in `docs/prd/[domain]/[feature]/.../stories/`.

### Task Files

**Format**: `docs/development/tasks/task.[ID].[descriptive-name]/task.[ID].[descriptive-name].md`

- Use dots (`.`) for structural separators: `task.[ID].[name]`; hyphens within descriptive names
- Sequential ID numbering; the task has its own directory matching the filename (minus extension)

**Example**: `docs/development/tasks/task.1.cache-lib-simplification/task.1.cache-lib-simplification.md`

> Tasks are the sibling `develop-task` workflow's concern and are **out of scope** for the
> develop-story PRD (story-branch lane only) — retained here only to document the shared artifact-naming pattern.
