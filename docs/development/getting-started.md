# Getting Started

The day-one path from a fresh clone to a verified runtime with working memory and skills.

This guide is a **router**, not a manual: each step is a short hook plus a link to the
authoritative source. It deliberately does not restate the README's runtime procedure or
AGENTS.md — follow the links for the detail.

---

## 1. Prerequisites

- **Node ≥ 22.13.0** (`engines.node` in `package.json`) — check with `node --version`.
- A local, git-ignored `.env` with the provider key matching the agent's `model` string.

Full list and the **`GOOGLE_API_KEY` gotcha**: [README → Prerequisites](../../README.md#prerequisites).

---

## 2. One-command setup

```bash
npm run setup
```

This runs [`scripts/setup-dev.sh`](../../scripts/setup-dev.sh): it checks Node, scaffolds `.env`
(only if absent — it never overwrites yours), installs dependencies, and runs a `typecheck` smoke,
then prints a **ready / still-needed** summary.

It automates what a repo script *can* and **guides** what it cannot. Preview the actions
without touching anything:

```bash
npm run setup -- --dry-run     # read-only; see also --help, --skip-install, --vendor-skills
```

---

## 3. Fill in your `.env`

`npm run setup` creates `.env` from [`.env.example`](../../.env.example) and lists the keys still
holding placeholder values, split into two tiers:

- **Needed now** — `GOOGLE_API_KEY`, which the default `weatherAgent` (`google/gemini-2.5-flash`)
  requires. (Mind the gotcha: the router reads `GOOGLE_API_KEY`, *not* `GOOGLE_GENERATIVE_AI_API_KEY`
  — see the README note linked above.)
- **Needed later** — the other provider keys (only if you point a model tier at them) and the
  **pipeline credentials** `CRED_*_GIT_*`, which are required **only** for the `/develop-task` and
  `/develop-story` pipelines. A fresh runtime does not need them.

---

## 4. Verify the runtime

Run the six-step procedure to reproduce a working runtime — **do not** repeat the steps here:

> [README → Verify the runtime (repeatable procedure)](../../README.md#verify-the-runtime-repeatable-procedure)

Deep environment setup, troubleshooting, port overrides, and rollback live in the
[run-mastra-server runbook](../runbooks/run-mastra-server.md).

---

## 5. Skills (optional refresh)

A fresh clone already ships committed skills in `.claude/skills/` — nothing to do for day one.
To refresh them from the upstream `agent-skills` repo:

```bash
SYNTACT_AGENT_SKILLS_DIR=/path/to/agent-skills npm run setup -- --vendor-skills
```

This is an update/refresh action, not a first-run requirement.

---

## 6. Where to go next

- [AGENTS.md → Before you start](../../AGENTS.md#before-you-start) — the three always-load
  architecture concepts every change should respect.
- [AGENTS.md → Verifying your change](../../AGENTS.md#verifying-your-change) — the pre-PR gate
  (`npm run typecheck && npm run lint && npm run sync-registry -- --check && npm test`).
- Architecture concepts:
  [coding-standards](../architecture/concepts/coding-standards.md),
  [tech-stack](../architecture/concepts/tech-stack.md),
  [source-tree](../architecture/concepts/source-tree.md).
- Task workflow: author a task with `/create-task`, then run it end-to-end with `/develop-task`.
