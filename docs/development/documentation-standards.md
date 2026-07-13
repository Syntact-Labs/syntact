# Documentation Standards

## PRDs, Epics, and Stories

### Full Doc-Tree Structure

```
docs/prd/[domain]/prd.[feature-name]/
├── prd.[feature-name].md                          # PRD file
├── prd.diagram.[n].[feature-name].md              # Optional diagram shards
└── epics/
    └── epic.[number].[name]/
        ├── epic.[number].[name].md                # Epic file
        └── stories/
            ├── story.[epic].[story].[name].md
            └── ...
```

### File Naming Conventions

**Use DOTS, hyphens in descriptive names only**

| Item | Format | Example |
| --- | --- | --- |
| PRD directory | `prd.[feature-name]/` | `prd.develop-story-workflow/` |
| PRD file | `prd.[feature-name].md` | `prd.develop-story-workflow.md` |
| PRD diagram shard | `prd.diagram.[n].[feature-name].md` | `prd.diagram.1.develop-story-workflow.md` |
| Epic directory | `epic.[number].[name]/` | `epic.163.wallet-security/` |
| Epic file | `epic.[number].[name].md` | `epic.163.wallet-security.md` |
| Story file | `story.[epic].[story].[name].md` | `story.163.1.seed-phrase-validator.md` |

> **Branch naming is NOT governed by this doc.** For all branch naming/source/target see
> `git-strategy.md` (Gitflow v3.1) — normative per CR5. In particular epic branches are
> `feature/epic.{n}.{name}` and story branches are `feature/story.{epic}.{story}.{name}`.

### Epic Numbering

**Globally unique** — the epic registry (`docs/development/epic-registry.md`) maintains the
canonical list. **NEVER reuse epic numbers.** (Registry maintenance / epic creation is upstream of
this workflow — out of scope here; the workflow only resolves an already-numbered epic.)

### Example Structure

```
docs/prd/development/prd.develop-story-workflow/
├── prd.develop-story-workflow.md
├── prd.diagram.1.develop-story-workflow.md
└── epics/
    └── epic.163.wallet-security/
        ├── epic.163.wallet-security.md
        └── stories/
            ├── story.163.1.seed-phrase-validator.md
            ├── story.163.2.biometric-auth.md
            └── story.163.3.encryption-at-rest.md
```

## YAML Frontmatter

All PRD/Epic/Story files should include YAML frontmatter, e.g.:

```yaml
---
epic: 163
story: 1
title: "Seed Phrase Validator"
status: "..."
priority: "high"
---
```

> **Status vocabulary — reconciliation (CR6).** The structural-process status
> values (`not-started`/`in-progress`/`ready-for-qa`/`qa-in-progress`/`completed`/`blocked`) are
> **illustrative** for this workflow. The resolve/skip/finalise gates (FR2/FR5/FR10) key off the
> `develop-story` skill's status vocabulary — `Draft`, `Ready for Review`, `accepted` (plus the
> un-promoted / needs-revision review outcomes of FR5). Treat the **structural** rules of this doc as
> normative and the status enum as non-binding.

**Status Indicators in filenames** (structural — normative):

- Use DOTS for numbers: `epic.163.name.md`, not `epic_163_name.md`
- Use hyphens for word separation in descriptive names: `wallet-security`, not `wallet_security`

## Documentation Anti-Patterns

❌ **NEVER**:

- Use underscores instead of dots: `epic_163_name.md` (WRONG)
- Mix naming conventions: `epic.163_wallet-security.md` (WRONG)
- Put stories directly in an epic directory (must be in the `stories/` subdirectory)
- Name a PRD directory or file without the `prd.` prefix: `develop-story-workflow/` (WRONG)
