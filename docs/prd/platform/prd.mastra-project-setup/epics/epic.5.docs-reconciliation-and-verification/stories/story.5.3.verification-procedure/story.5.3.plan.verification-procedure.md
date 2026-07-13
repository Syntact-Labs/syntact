---
id: story.5.3.plan
title: "Implementation Plan: Verification procedure in README/AGENTS"
type: plan
story-ref: story.5.3.verification-procedure.md
---

# Implementation Plan: Verification procedure in README/AGENTS

> Requirements and acceptance criteria: [story.5.3.verification-procedure.md](story.5.3.verification-procedure.md)

## Overview

Create the two planned-but-missing root docs — `README.md` (canonical FR17 verification procedure) and `AGENTS.md` (short agent/contributor orientation that cross-links it) — by surfacing the already-verified `docs/runbooks/run-mastra-server.md` into a concise entry point, then validating the procedure with a real run on this checkout. Doc-only; the runtime is verified, not changed.

## Task-by-Task Implementation Guide

### Task 1: Author `README.md`

**Files to create:**
- `README.md` (repo root) — does not exist yet.

**Structure (skeleton — keep it short; link the runbook for depth):**

```markdown
# syntact

A [Mastra](https://mastra.ai) runtime project. The composition root is `src/mastra/`
(`index.ts` registers agents, scorers, storage, logger, observability, editor); the
example **Weather Agent** is the Studio-verifiable smoke test.

## Prerequisites

- **Node ≥ 22.13.0** (`node --version`) — see `engines.node` in `package.json`.
- A local `.env` (git-ignored) with the provider key matching the agent's `model`
  string. Copy the template: `cp .env.example .env`. The default `weatherAgent`
  uses `google/gemini-2.5-flash` → set **`GOOGLE_API_KEY`** (not
  `GOOGLE_GENERATIVE_AI_API_KEY`).

## Verify the runtime (repeatable procedure)

| Step | Command | Expected |
|---|---|---|
| 1. Install | `npm install` | Clean install, no errors |
| 2. Type-check | `npx tsc --noEmit` | Exit 0 |
| 3. Build | `npm run build` | "Build successful…", artifacts in `.mastra/output/` |
| 4. Boot | `npm run dev` | Studio on http://localhost:4111 |
| 5. Invoke | Studio → Agents → **Weather Agent** → "What's the weather in London?" | A returned response |

Headless invocation:

\```bash
curl -s http://localhost:4111/api/agents
curl -s -X POST http://localhost:4111/api/agents/weather-agent/generate \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"What is the weather in London?"}]}'
\```

> The runtime **boots** without a provider key, but **invoking** the agent needs one.
> `weatherTool` returns synthetic data (`21°C, Clear`) — the only outbound call is the LLM.
> Port 4111 busy? `MASTRA_DEV_PORT=4222 npm run dev`.

**Full environment setup, troubleshooting, and rollback:** see
[`docs/runbooks/run-mastra-server.md`](docs/runbooks/run-mastra-server.md).
```

**Exact sourcing (no invention):**
- Steps/commands ← `package.json#scripts` + `docs/runbooks/run-mastra-server.md#build-and-boot`.
- Provider-key gotcha + synthetic data ← runbook `#environment-setup`, `#verify-an-agent`.
- Port override ← runbook `#port-override` (NFR4).
- Project blurb ← `source-tree.md` registration facts + `src/mastra/index.ts` (read-only).

### Task 2: Author `AGENTS.md`

**Files to create:**
- `AGENTS.md` (repo root) — does not exist yet.

**Structure (short — no duplicated step list):**

```markdown
# AGENTS.md

Guidance for humans and AI agents working in this repo.

## What this repo is

A Mastra runtime (`src/mastra/`) developed via a docs-driven workflow: PRDs/epics/stories
under `docs/prd/`, reusable skills under `.agents/` and `.claude/`.

## Before you start

Read the always-load architecture concepts:
- `docs/architecture/concepts/coding-standards.md`
- `docs/architecture/concepts/tech-stack.md`
- `docs/architecture/concepts/source-tree.md`

## Verifying your change

Run the verification procedure in the [README](README.md#verify-the-runtime-repeatable-procedure)
(`npm install` → `tsc --noEmit` → `mastra build` → `mastra dev` → invoke the example agent)
before opening a PR. Deep reference: `docs/runbooks/run-mastra-server.md`.

## Conventions

- Strict ESM (`package.json#type: module`), Node ≥ 22.13.0.
- Gitflow v3.0 + Conventional Commits.
- Never commit `.env` or secrets (only `.env.example` is tracked).
```

**Sourcing:** always-load list ← `skills-config.yaml#devLoadAlwaysFiles`; conventions ← `tech-stack.md`/`coding-standards.md` + epic.5 Compatibility Requirements. The verification link points at the README anchor (single source of truth).

### Task 3: Validate against a real run (AC2 / NFR5)

**Run on this checkout and record results in the QA Handoff / Dev Agent Record:**

```bash
node --version                 # ≥ 22.13.0
npm install                    # expect clean
npx tsc --noEmit               # expect exit 0
npm run build                  # expect "Build successful", .mastra/output/ populated
npm run dev &                  # Studio on :4111
sleep 8
curl -s http://localhost:4111/api/agents | grep -q weather-agent && echo OK
# If GOOGLE_API_KEY present, invoke and confirm synthetic 21°C/Clear response.
kill $(lsof -ti:4111) 2>/dev/null
```

If any documented command/expected-result is wrong, fix `README.md` so the documented procedure is the one that works. If no provider key is available, stop at the registration boundary and document invocation as the key-gated manual step — do **not** fabricate a response.

### Task 4: Doc-only boundary + source-tree marker flip

**Edit:** `docs/architecture/concepts/source-tree.md` lines ~28–37 — drop the `(planned, Story 5.3)` qualifier on the `README.md`/`AGENTS.md` rows; adjust the trailing note that lists them as "shown as planned".

**Verify boundary:**

```bash
git status --short -- src/mastra package.json package-lock.json tsconfig.json | grep . \
  && echo "VIOLATION" || echo "OK — runtime untouched"
```

## Key Patterns and References

- **DRY over the runbook:** `docs/runbooks/run-mastra-server.md` is the verified deep reference (Story 1.6, PR #13). README surfaces the short canonical procedure and links to it — never duplicates it.
- **Reconcile-to-reality discipline (Stories 5.1/5.2):** the documented procedure must be the one that actually runs (AC2); flip `source-tree.md` planned→real once the files exist (NFR8/FR16 hygiene).
- **Doc-only boundary (IV1/NFR3):** the only source-tree-relevant writes from a boot are the git-ignored `.mastra/` and `src/mastra/public/` — never tracked source.

## Testing Approach

No automated suite (`npm test` is a stub). Verification = run the procedure (AC2) + `grep` content checks (AC1) + `git status` boundary check (IV1), all enumerated in the story's **Manual Testing Steps**.
