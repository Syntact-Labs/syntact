---
id: story.1.6.plan
title: "Implementation Plan: Studio smoke test & foundation sign-off"
type: plan
story-ref: story.1.6.studio-smoke-test.md
---

# Implementation Plan: Studio smoke test & foundation sign-off

> Requirements and acceptance criteria: [story.1.6.studio-smoke-test.md](story.1.6.studio-smoke-test.md)

## Overview

Prove the foundation end-to-end: build, boot Studio on `localhost:4111`, invoke the example agent, capture the repeatable verification procedure (for Story 5.3), and confirm the boot wrote only into git-ignored locations. Then sign off Epic 1's DoD. No new committed source.

## Task-by-Task Implementation Guide

### Task 1: Build + boot

```bash
cp .env.example .env   # then fill the provider key matching the agent's model string
npx tsc --noEmit       # sanity (should already be clean from 1.4)
mastra build           # AC1 — expect success
mastra dev             # AC1 — Studio on http://localhost:4111
# If 4111 is taken, use the documented port override and note it in the procedure.
```

### Task 2: Invoke in Studio

- Open `http://localhost:4111` → Agents → **Weather Agent**.
- Send "What's the weather in London?" → confirm a response returns (AC2). A real trace/exporter is **not** required yet (Epic 3).

### Task 3: Capture procedure + verify non-destructive + sign off

- Write the canonical procedure block (hand to Story 5.3, do not author README here):

  ```
  1. npm install            # Node >=22.13.0
  2. npx tsc --noEmit       # zero errors
  3. mastra build           # succeeds
  4. mastra dev             # Studio on localhost:4111 (note override if 4111 busy)
  5. invoke Weather Agent   # returns a response
  ```

- Confirm non-destructiveness:

  ```bash
  git status --short   # only .mastra/ + src/mastra/public/ artifacts, and they must be ignored
  git check-ignore .mastra src/mastra/public/mastra.db
  ```

- Sign off against the epic DoD (all 6 stories' ACs, `tsc --noEmit` clean, `mastra build` ok, fresh-clone reproducible, 1.5 findings recorded, toolchain unchanged, no secrets committed).

## Key Patterns and References

- Studio + `mastra api` are the runtime surface; agent must be discoverable. [PRD FR10/FR17, NFR4]
- Generated artifacts are git-ignored (`.mastra/`, `src/mastra/public/`). [source-tree.md]
- Conventional Commit example (if anything is committed, e.g. a notes file): `chore(mastra): record foundation smoke-test procedure`.

## Testing Approach

- This story *is* the manual smoke test; the procedure block is the deliverable. No automated runner.
