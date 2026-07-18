---
id: story.1.5.plan
title: "Implementation Plan: Operator/version verification spike"
type: plan
story-ref: story.1.5.operator-verification-spike.md
---

# Implementation Plan: Operator/version verification spike

> Requirements and acceptance criteria: [story.1.5.operator-verification-spike.md](story.1.5.operator-verification-spike.md)

## Overview

Analysis-only spike: record the installed `@mastra/core` version, verify the FR11 operator checklist against the package's embedded docs/types, and write any divergence vs the develop-story PRD's `1.36.0` assumptions as Epic 5 reconcile items — escalating a pin-vs-`@latest` decision to a human if a divergence is breaking. No runtime code changes; the develop-story PRD stays read-only.

## Task-by-Task Implementation Guide

### Task 1: Record version + find the source of truth

```bash
npm ls @mastra/core            # exact installed version
ls node_modules/@mastra/core/dist/docs/   # embedded API docs (source of truth)
find node_modules/@mastra/core -name '*.d.ts' | head   # typings
```

### Task 2: Walk the checklist

For each item, grep the embedded docs/`.d.ts` and mark **present / changed / absent** with a citation:

| Operator / export | Where to look | Verdict |
| --- | --- | --- |
| `stateSchema` / `setState` | workflow docs + workflow `.d.ts` | |
| `.branch` | workflow builder type | |
| `.dountil` | workflow builder type | |
| `.map` | workflow builder type | |
| `suspend` / `run.resume` | workflow/run types | |
| agent `structuredOutput` (→ `result.object`) | agent docs/type | |
| `createRunAsync` | workflow/run API | |
| `Workspace` / `LocalFilesystem` / `LocalSandbox` | `@mastra/core/workspace` exports | |

### Task 3: Write findings

- Append a "Operator verification (Story 1.5)" findings block to this PRD's reconcile list, one entry per divergence, each tagged for **Story 5.2** (develop-story flagging) / **Story 5.1** (version reconcile).
- For any breaking divergence, add a short **pin-vs-`@latest` recommendation** (what breaks, cost of pinning to a known-good version vs adapting downstream) for a human to decide.
- Do **not** edit `docs/prd/development/.../prd.develop-story-workflow*` — confirm with `git status`.

## Key Patterns and References

- Source of truth = installed package docs/types, never memory. [coding-standards.md#patterns-to-avoid]
- Divergence handling: surface, don't absorb. [PRD #version-divergence-risk]
- Conventional Commit example: `docs(mastra): record @mastra/core operator-verification findings`.

## Testing Approach

- No code/tests. "Done" = every checklist row has a cited verdict and every divergence is a reconcile item (with an escalation note where breaking).
