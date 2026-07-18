# Handoff / fork checklist

This repository is intended to be cloned and used as a **base for your own system**.
It has been scrubbed for handoff, but a few owner-specific references remain and must
be repointed at **your** accounts and infrastructure before the pipeline will run
against your repos.

## What was already done for you

- **Secrets:** no credentials are committed, and none ever were — `.env` is gitignored
  and was never in history. Only `.env.example` (a placeholder template) is tracked.
- **Personal notes removed:** the original author's `.plans/` scratchpad was deleted.
- **`docs/` is the project's development record** and is kept in full — PRDs, epics,
  stories, tasks, and every per-run pipeline artifact (implementation reports, QA
  reports, DoD checklists, plan files, sprint-review summaries, `.summaries/`, and
  traceability matrices) under `docs/prd/**` and `docs/tasks/**`. The `*.gate.*.yml`
  and `*.review.*.md` files also serve as the golden dataset that `npm run eval`
  grades agents against.

> **Note on history:** this handoff keeps full git history, including the removed
> `.plans/` notes. If you want them permanently gone, run a history rewrite
> (`git-filter-repo` / BFG) on your fork.

## What YOU must change (owner-specific references)

The original author is `Gamaroff`. These files hardcode that org / personal identity
and will not work for you until repointed:

| File | What to change |
| --- | --- |
| `package.json` | `homepage`, `bugs.url`, `repository.url` → your repo; `author` → you |
| `project.yml` | `owner: Gamaroff` and the project-board URL → your GitHub org/board |
| `.agents/skills/create-skill/scripts/package_skill.py` | `SOURCE_URL` → your skills repo |
| `.agents/skills/develop-story/references/develop-pipeline-install-hooks.sh` | `curl ... Gamaroff/agent-skills/...` → your skills repo |
| `.agents/skills/develop-task/references/develop-pipeline-install-hooks.sh` | same as above |
| `scripts/dogfood-task1-run.sh` | `Gamaroff/syntact-dogfood` repo URL + `credentialsRef` |
| `src/mastra/pipeline/workspace/phase-spine-input.harness.ts` | `Gamaroff/syntact-dogfood` test fixtures |

Cosmetic references to `Gamaroff` / the author's email remain in ~470 `docs/**` files
(sprint reviews, PRD authorship, etc.). They don't affect runtime — sweep them at your
leisure with a find/replace if you want a clean brand:

```sh
grep -rlI 'Gamaroff' docs/    # list them
```

## Required credentials

The develop-story / develop-task pipelines resolve git credentials from a namespaced
env-var contract (see `.env.example` for the full annotated list):

```
CRED_<UPPER_SNAKE(credentialsRef)>_GIT_TOKEN      # GitHub PAT or App token
CRED_<UPPER_SNAKE(credentialsRef)>_GIT_USERNAME   # matching git username
CRED_<UPPER_SNAKE(credentialsRef)>_TRACKER_TOKEN  # optional issue-tracker token
```

Plus at least one model-provider key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`,
`GOOGLE_API_KEY`, `DEEPSEEK_API_KEY`, …). Copy `.env.example` → `.env` and fill in.

## Getting started

See `README.md` (Prerequisites → Verify the runtime) and
`docs/development/getting-started.md`.
