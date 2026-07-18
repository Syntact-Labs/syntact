---
id: story.5.1.plan
title: "Implementation Plan: Reconcile tech-stack.md to the real install"
type: plan
story-ref: story.5.1.reconcile-tech-stack.md
---

# Implementation Plan: Reconcile tech-stack.md to the real install

> Requirements and acceptance criteria: [story.5.1.reconcile-tech-stack.md](story.5.1.reconcile-tech-stack.md)

## Overview

Commit the `@mastra/core 1.38.0` upgrade that was already resolved in `node_modules/` (one declared dep —
`package.json` `^1.37.1` → `^1.38.0`, lockfile → `1.38.0`), then reconcile `docs/architecture/concepts/tech-stack.md`
to the now-committed lockfile: fix the drifted version rows, split the three not-yet-installed Epic-4
packages into a "Planned" subsection, and rewrite the "pinned 1.36.0 / no caret" narrative into the
caret + `@latest` + committed-lockfile policy the project actually uses. The only non-doc change is the
single-package `@mastra/core` bump (`package.json` + `package-lock.json`); no `src/mastra/` changes.

## Step 0: Commit the real install, then establish the authoritative numbers

```bash
# 1. Commit the @mastra/core upgrade already present (uncommitted) in node_modules:
npm install @mastra/core@^1.38.0
git diff package.json          # expect ONLY the @mastra/core line to change

# 2. Resolved versions from the (now-bumped) committed lockfile — immune to node_modules confusion:
git show HEAD:package-lock.json | python3 -c "import json,sys; p=json.load(sys.stdin)['packages']; \
[print(k.replace('node_modules/',''), p[k]['version']) for k in p if k.startswith('node_modules/@mastra/') and k.count('/')==2]"

# 3. Direct dep ranges as declared:
git show HEAD:package.json | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['dependencies']); print(d['devDependencies'])"
```

Expected after the bump (2026-06-03) — **re-verify live, do not hardcode from here**:

| Package | committed lockfile | package.json range |
| --- | --- | --- |
| `@mastra/core` | 1.38.0 | `^1.38.0` |
| `@mastra/libsql` | 1.11.1 | `^1.11.1` |
| `@mastra/duckdb` | 1.4.0 | `^1.4.0` |
| `@mastra/observability` | 1.14.0 | `^1.14.0` |
| `@mastra/loggers` | 1.1.1 | `^1.1.1` |
| `mastra` (CLI) | 1.10.2 | `^1.10.2` (devDep) |
| `zod` | 4.4.3 | `^4.4.3` |
| `typescript` | 6.0.3 | `^6.0.3` (devDep) |
| `@types/node` | 25.9.1 | `^25.9.1` (devDep) |
| `@mastra/memory` / `editor` / `evals` | **absent** | not declared |

> ⚠️ Owner decision (2026-06-03): the original draft reconciled docs to the older committed `1.37.1` and
> forbade bumping. The owner chose instead to **commit** the `1.38.0` upgrade so the docs, the epic AC
> text, and Story 5.2's operator checklist all converge on the same real version. Read versions only from
> the committed lockfile — never from memory or a recorded finding.

## Task-by-Task Implementation Guide

### Task 1: Commit the `@mastra/core 1.38.0` upgrade

`npm install @mastra/core@^1.38.0`, confirm `git diff package.json` touches only `@mastra/core`, and stage
`package.json` + `package-lock.json`. The 32-package transitive churn (1.38.0 slimmed its dependency tree)
is expected and fine.

### Task 3: Reconcile the Frameworks & libraries table

**File to modify:** `docs/architecture/concepts/tech-stack.md` (the Frameworks & libraries table).

**Exact changes** (verify line text before editing):

Before:
```markdown
| `@mastra/core` | **`1.36.0`** (pinned — no caret) | Agents, workflows, tools, storage, mastra instance |
...
| `@mastra/observability` | `^1.13.0` | `Observability`, exporters, `SensitiveDataFilter` |
...
| `mastra` (CLI, dev dep) | `^1.10.0` | `mastra dev` / `build` / `start` |
```

After (using the bumped, committed lockfile values):
```markdown
| `@mastra/core` | `^1.38.0` | Agents, workflows, tools, storage, mastra instance |
...
| `@mastra/observability` | `^1.14.0` | `Observability`, exporters, `SensitiveDataFilter` |
...
| `mastra` (CLI, dev dep) | `^1.10.2` | `mastra dev` / `build` / `start` |
```

Leave `@mastra/libsql`, `@mastra/duckdb`, `@mastra/loggers`, `@types/node` rows unchanged (already match).
Keep the single consistent cell format (bare caret range) the existing rows use.

### Task 4: Split out the not-yet-installed Epic-4 packages

Remove these three rows from the installed table:
```markdown
| `@mastra/memory` | `^1.19.0` | Per-agent `Memory` |
| `@mastra/editor` | `^0.9.0` | `MastraEditor` |
| `@mastra/evals` | `^1.2.2` | Eval/scoring support |
```

Add a subsection after the installed table / policy blockquote:
```markdown
### Planned (Epic 4) — not yet installed

These packages are roadmapped for `epic.4.memory-evals-editor` but are **not** in `package.json`, **not**
in the committed `package-lock.json`, and **not** imported by `src/mastra/` yet. The versions below are
aspirational targets, not installed versions.

| Package | Planned version | Role |
| --- | --- | --- |
| `@mastra/memory` | `@latest` (Epic 4) | Per-agent `Memory` |
| `@mastra/editor` | `@latest` (Epic 4) | `MastraEditor` |
| `@mastra/evals` | `@latest` (Epic 4) | Eval/scoring support |
```

### Task 5: Rewrite the pin narrative → caret/@latest/lockfile policy

**Top-of-file note:** strengthen to name the committed lockfile as the authoritative source of truth.

**The pinned blockquote:**

Before:
```markdown
> **`@mastra/core` is pinned to exactly `1.36.0`.** Treat that version as the API contract; the
> installed package — not memory or older skill text — is the source of truth for available operators.
> Re-verify if the pin is bumped.
```

After:
```markdown
> **`@mastra/*` packages are installed at `@latest` and declared with caret ranges in `package.json`; the
> committed `package-lock.json` is the authoritative source of version truth** — not memory or older skill
> text. The docs previously carried an aspirational `1.36.0` pin that was never the installed reality.
> Treat the lockfile-resolved version (`@mastra/core` → `1.38.0`) as the API contract for available
> operators, and re-verify when the committed lockfile moves.
```

Then grep the file for any other "pinned"/"no caret"/active "1.36.0" claims and reword.

### Task 6: Verify (IV1 / NFR8)

Run the commands in the story's Manual Testing Steps. Acceptance gate: every installed-stack row equals
the committed-lockfile resolved version; no active statement contradicts the lockfile; no surviving
assertion that `@mastra/core` is pinned.

## Key Patterns and References

- Authoritative version source: the committed `package-lock.json` (`git show HEAD:package-lock.json`), NOT
  `node_modules/` prose or memory.
- Doc conventions: `docs/development/documentation-standards.md`.
- PRD policy rationale (install `@latest`, reconcile docs): `prd.mastra-project-setup.md` Change Log,
  Initial draft locked decision #3.
- Prior reconcile record: `prd.mastra-project-setup.md#reconcile-findings` (now superseded — recorded
  `1.37.1`; committed lockfile is `1.38.0` after Task 1).

## Testing Approach

No automated tests (no runner configured). Verification = content cross-check against the committed
lockfile via the grep/python snippets in Manual Testing Steps, plus an optional `npm run dev` smoke test
that `@mastra/core 1.38.0` boots. The story is "done" when AC1, AC2, and IV1 all verify clean.

## Out of Scope (do NOT touch)

- `package.json` / `package-lock.json` beyond the single `@mastra/core` bump (no other dependency changes).
- Anything under `src/mastra/`.
- `source-tree.md` (Story 5.2), `README.md`/`AGENTS.md` (Story 5.3).
- `prd.develop-story-workflow` PRD — owner-reviewed, flagged not edited (CR5). The `createRunAsync` →
  `createRun()`/`run.startAsync()` divergence and the Epic-4-not-installed gap belong to Story 5.2 /
  owner follow-up, not here.
