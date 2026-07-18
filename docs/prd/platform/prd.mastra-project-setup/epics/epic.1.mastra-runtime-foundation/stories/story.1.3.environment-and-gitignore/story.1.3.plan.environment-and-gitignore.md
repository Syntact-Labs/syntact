---
id: story.1.3.plan
title: "Implementation Plan: Environment & gitignore"
type: plan
story-ref: story.1.3.environment-and-gitignore.md
---

# Implementation Plan: Environment & gitignore

> Requirements and acceptance criteria: [story.1.3.environment-and-gitignore.md](story.1.3.environment-and-gitignore.md)

## Overview

Document the runtime's environment variables in a committed `.env.example` (provider keys + model-router format) and guard secrets/artifacts by **extending** the existing `.gitignore`. No code.

## Task-by-Task Implementation Guide

### Task 1: Create `.env.example`

**File to create:** `.env.example` (repo root)

```bash
# Model provider API keys — set the one(s) for the provider you use.
# Models are referenced as model-router "provider/model-name" strings,
# e.g. google/gemini-3.5-flash, anthropic/claude-..., openai/gpt-...
# (validated via the mastra skill's provider-registry.mjs at impl time).
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=
```

- Placeholders only — never a real key. Later epics append storage/observability vars (e.g. `MASTRA_PLATFORM_ACCESS_TOKEN`); not in scope here.

### Task 2: Extend the existing `.gitignore`

**File to modify:** `.gitignore` (repo root). It already contains `.agents/state/` **and** — since commit `a89e0e9` — `node_modules/`, `dist/`, `build/`, `.mastra/`, `.env`, `.env.local`, `.env.*.local`, logs, OS, editor, and `.claude/`. **Append only the generated-DB patterns** (the base ignores already exist — do not duplicate, do not overwrite):

```gitignore
# Generated runtime DBs under src/mastra/public/ (never authored) — Story 1.3
src/mastra/public/*.db
src/mastra/public/*.duckdb
src/mastra/public/*-memory.db
```

> AC2's `node_modules/`, `.env`, `.mastra/`, `dist/` are already satisfied by `a89e0e9` — verify with `git check-ignore -v node_modules .env .mastra dist`, don't re-add them.

### Task 3: Verify

```bash
git status --short                                   # AC3/IV1 — nothing tracked vanishes
git check-ignore -v .env src/mastra/public/mastra.db # AC2 — these match
git check-ignore .env.example || echo "tracked OK"   # .env.example must NOT be ignored
```

## Key Patterns and References

- DB artifacts live under `src/mastra/public/` and are runtime-generated. [source-tree.md#where-things-go]
- Secret hygiene: `.env` ignored, `SensitiveDataFilter` (later, Epic 3) keeps secrets out of traces. [coding-standards.md#patterns-to-avoid]
- Conventional Commit example: `chore(mastra): add .env.example and runtime gitignore entries`.

## Testing Approach

- No unit tests. `git check-ignore` / `git status` inspection is the verification, mapped to AC2/AC3/IV1.
