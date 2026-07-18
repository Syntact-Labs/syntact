# Interactive Pipeline Runner

`scripts/pipeline.ts` (via `npm run pipeline`) is a thin terminal driver that starts a gated
`developStoryWorkflow` / `developTaskWorkflow` run and, whenever a **clarification gate** suspends,
renders the agent's structured questions in your terminal, collects your answers, and resumes the run —
**all in one process**. It draws the developer who runs the workflow into the review/QA clarification
loop without Studio JSON or hand-authored `run.resume({ resumeData })` calls.

It is a thin shell over already-proven mechanics:

- `run.start({ inputData, outputOptions: { includeState: true } })` to begin (task 15.x spine),
- task.30's `mapClarificationsToResume` to turn your picks into the gate's resume payload,
- the existing `resumeDevelopStoryRun` entrypoint to resume — handed the **in-memory** suspended `state`
  as `snapshotState` (warm re-attach; no storage load).

## Usage

```bash
npm run pipeline -- --kind story --file <ref> --gates review-clarifications,qa-clarifications
npm run pipeline -- --kind task  --file docs/tasks/task.32.clarification-cli-runner/task.32.clarification-cli-runner.md --gates review-clarifications
npm run pipeline -- --help
```

### Flags

| Flag | Maps to | Source order | Notes |
|------|---------|--------------|-------|
| `--kind story\|task` | which workflow | required | Selects `developStoryWorkflow` or `developTaskWorkflow`. |
| `--file <ref>` | `storyRef` / `taskRef` | required | Work-item reference (path / dir / bare id / GH issue / Jira key), relative to the repo clone. |
| `--gates a,b` | `approvalGates` | flag | Opt-in gates. **Omitted ⇒ `[]` ⇒ fully autonomous (no prompts).** Clarification gates: `review-clarifications`, `qa-clarifications`. |
| `--repo-url <url>` | `repoUrl` | flag → `PIPELINE_REPO_URL` | Canonical clone URL. |
| `--credentials-ref <ref>` | `credentialsRef` | flag → `PIPELINE_CREDENTIALS_REF` | Opaque secret reference (never the secret). |
| `--base-branch <name>` | `baseBranch` | flag → `PIPELINE_BASE_BRANCH` → `develop` | Branch the work-item branch forks from / PR targets. |
| `--jira-base-url <url>` | `jiraBaseUrl` | flag → `PIPELINE_JIRA_BASE_URL` → `JIRA_URL` | Presence selects Jira as tracker. |
| `--tracker <github\|jira\|bitbucket>` | `trackerOverride` | flag → `PIPELINE_TRACKER` | Explicit tracker; otherwise auto-detected. |
| `--repo-host <github\|bitbucket>` | `repoHost` | flag → `PIPELINE_REPO_HOST` | Host-type override for self-hosted hosts. |

The run input is validated against `developStoryInputSchema` / `developTaskInputSchema` before the run
starts, so a missing/invalid field (e.g. a non-URL `repoUrl`) fails fast with a clear message.

## How gates map to questions

When the `review-clarifications` or `qa-clarifications` gate is active and the review/QA agent raises
questions, the run **suspends** with `state.pendingApproval.payload = { gate, questionCount, batches }`.
The runner prints each batch as a numbered prompt (reusing task.30's renderer with the `runner` footer)
and reads one line per question:

- an **option number** — `2`
- an **option label** (case-insensitive) — `write`
- the **free-text "Other" path** — `Other: use the legacy scope`

Answers are mapped to the gate's resume schema and the run resumes with them threaded into development.
A gate with no `--gates` entry never suspends — the run is fully autonomous.

## Example session

```
$ npm run pipeline -- --kind story --file '#137' --gates review-clarifications
▶ Starting story run 1a2b… (gates: review-clarifications)

### ❓ Clarifications needed — `review-clarifications` (1)

#### 1. Auth scope

Which auth scope should the gate request?

1. **read** — Read-only access
2. **write** — Read + write access

Pick an option for each question in your terminal.

Auth scope > 1

✔ Pipeline finished — status: success
```

## Single-session only

The runner answers questions in the **same session that started the run**. `resumeDevelopStoryRun`
requires the suspended `snapshotState`, which lives only in this process's memory. Cross-process resume
by `runId` (a `pipeline:resume --runId <id>` entry from a fresh process) is **out of scope** — it would
need the snapshot reconstructed from `mastra.db`, deferred to a follow-up task.

## Notes

- **`tsx`, not strip-types.** The runner imports `src/mastra/index.ts` (→ `@mastra/core`), which does not
  load under `node --experimental-strip-types`. The npm script runs it via `node --import tsx`. The pure
  parser `scripts/clarification-prompt.ts` is strip-safe and its spec runs under `npm test`.
- **Non-clarification gates.** If a run suspends on a `pre-finalise` / `on-halt` gate (no `batches` in the
  payload), the runner prints the gate name and exits non-zero rather than crashing — resume those from
  Studio or a dedicated decision runner.
- **Studio is unaffected.** `mastra dev` and the `*.harness.ts` scaffolds remain available; this is an
  additive entry point.

## Token cost (per-run report + cross-task ledger)

Each run's total token usage is aggregated vendor-neutrally as the pipeline executes — every agent call
folds its `{inputTokens, outputTokens, totalTokens}` into one counter on `requestContext`, identically for
Gemini, OpenModel (DeepSeek/GLM/Qwen) and OpenRouter (task.46 + task.59 in
`src/mastra/pipeline/agents/usage-accounting.ts`).

- **Per-run report.** The work-item's `*.implementation.{N}.md` carries a `Token Cost` row, stamped on
  every terminal — success, failure, halt and hard error (the failure hook reads the live `requestContext`
  counter, so a run that errors before commit still records a real figure).
- **Cross-task ledger.** `docs/development/token-cost-ledger.md` is auto-maintained at the commit terminal
  (`src/mastra/tools/develop-story/token-cost-ledger.ts`): one row per work item, `Total tokens` summed
  across all its runs, idempotent on resume (keyed by report stem). It is committed with the PR, so it
  aggregates committed (success) runs. Do not hand-edit its hidden data block.
