# Runbook: Human-in-the-loop (HITL) PR approval gates

**Purpose:** Turn on the pipeline's opt-in approval gates so a human can pause a run before it accepts and
closes a PR — either interactively (approve/deny in the terminal) or headlessly (suspend and leave the PR
open for review) — and verify the capability end to end.
**Audience:** Anyone who wants a review checkpoint on a develop-task / develop-story run, or who is
verifying the HITL wiring (task.82).
**Last verified:** 2026-07-05 against `scripts/pipeline.ts`, `scripts/e2e/dogfood-cycle.ts`,
`scripts/e2e/run-e2e-live.ts`, `src/mastra/pipeline/gates/resolve-approval-gates.ts` on `develop`.

> For the dogfood cycle itself (reset → run → archive → trend), see
> [`live-e2e-dogfood-run.md`](./live-e2e-dogfood-run.md). This runbook is the HITL-specific procedure that
> layers on top of it.

---

## What this is

The pipeline has a mature opt-in approval-gate subsystem (Epic 12/13/14). It ships **off** — an empty gate
set means fully autonomous, byte-identical to a run with no gates. This runbook enables the reused
**`pre-finalise`** gate: it suspends at Stage 7, *after* the PR is opened (Stage 4) and QA is green, but
*before* the run accepts the work item, comments the DoD on the PR, and closes the tracker issue. That is
exactly "review the PR before the run accepts and closes it."

Two drivers, two interaction models:

| Driver | Interaction | Use when |
|---|---|---|
| `npm run pipeline` | **Interactive** — prompts approve/deny (+ note) in the terminal | You are at the keyboard and want a full approve **or** deny decision |
| `npm run dogfood:cycle` / `run-e2e-live` | **Pause-and-leave-open** — headless; suspends, exits `4`, leaves the PR open | Automated/CI-style runs where a human reviews/merges on GitHub afterward |

The four gate names (`review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt`) are all
driven interactively by `npm run pipeline`; the dogfood cycle only *pauses* at whichever gate fires.

---

## Prerequisites

Read from `.env` (the npm scripts run with `--env-file-if-exists=.env`):

| Requirement | Detail |
|---|---|
| `GOOGLE_API_KEY` | Required by the dogfood cycle preflight and the committed `google/*` fallback. |
| `DEEPSEEK_API_KEY` | Optional — the committed default primary; without it the run falls back to `google/*`. |
| `CRED_GAMAROFF_GIT_TOKEN` | GitHub PAT for the dogfood repo (`repo` + `workflow` scope). `credentialsRef: gamaroff` resolves to this env var; optional `CRED_GAMAROFF_GIT_USERNAME`. |
| Runnable fixture | The target work item's frontmatter `status` on dogfood `develop` must be `ready-for-development` (the reset enforces this). |

Confirm the effective models first (free): `npm run models:show`.

> These paths run against the **`Gamaroff/syntact-dogfood`** sandbox and spend **real tokens**. Never
> hand-edit that repo — it is built by the pipeline ([invariant](../development/syntact-dogfood-repo.md)).

---

## Quick reference

| Command | What it does |
|---|---|
| `npm run pipeline -- --kind task --file 1 --gates pre-finalise --repo-url https://github.com/Gamaroff/syntact-dogfood.git --credentials-ref gamaroff --base-branch develop` | Interactive run against dogfood; suspends at `pre-finalise`, prompts approve/deny |
| `npm run dogfood:cycle -- --gates pre-finalise --keep-branches` | Headless cycle; suspends, exits `4`, leaves the PR **OPEN** for review |
| `npm run dogfood:cycle -- --keep-branches` | Autonomous accept, but skip teardown so the accepted PR stays open |
| `npm run dogfood:cycle` | Autonomous baseline — accept → teardown → PR auto-closes (exit `0`) |
| `npm run dogfood:reset -- --kind task` | Close leftover pipeline PR + delete branch + verify fixture (re-runnability) |

**Config knobs** (env alternatives to the flags):

| Flag | Env | Applies to |
|---|---|---|
| `--gates <list>` | `PIPELINE_APPROVAL_GATES` (interactive) / `E2E_LIVE_APPROVAL_GATES` (cycle→runner) | comma list; validated — unknown name fails loud |
| `--keep-branches` | `E2E_LIVE_KEEP_BRANCHES` | dogfood cycle / runner |

Unset ⇒ `[]` ⇒ fully autonomous.

---

## Path A — interactive approve / deny (`npm run pipeline`)

The interactive runner answers the gate in the **same terminal session** that started the run.

```bash
# 1. Make the dogfood fixture runnable
npm run dogfood:reset -- --kind task

# 2. Run with the gate active
npm run pipeline -- \
  --kind task --file 1 \
  --gates pre-finalise \
  --repo-url https://github.com/Gamaroff/syntact-dogfood.git \
  --credentials-ref gamaroff \
  --base-branch develop
```

The run proceeds create-branch → review → develop → create-pr (opens a PR on dogfood) → QA, then
**suspends** and prints the DoD summary + PR URL + `Approve finalise? [y/N]`.

- **Approve:** type `y` → the run accepts, comments the DoD on the PR, closes the tracker issue.
- **Deny:** type `n` (or anything non-`y`) → the run `bail()`s — the work item is left **un-accepted**, the
  tracker is **untouched**, and the fixture stays `ready-for-development`.

`on-halt` (if you add it to `--gates` and a HALT fires) prompts `continue / abort / override` the same way.

> `npm run pipeline` does **not** run dogfood teardown (that is the cycle's job), so a run leaves its branch
> and PR behind. Clean up with `npm run dogfood:reset -- --kind task` when done.

You can drop the run-input flags by setting them in `.env` (`PIPELINE_REPO_URL`,
`PIPELINE_CREDENTIALS_REF`, `PIPELINE_BASE_BRANCH`, `PIPELINE_APPROVAL_GATES=pre-finalise`), then just
`npm run pipeline -- --kind task --file 1`.

---

## Path B — headless pause-and-leave-open (`npm run dogfood:cycle`)

The dogfood live runner cannot prompt mid-run, so HITL here is **pause-and-leave-open**: suspend, leave the
PR + branch intact, exit on a non-failure code; the human reviews/merges on GitHub.

```bash
npm run dogfood:cycle -- --gates pre-finalise --keep-branches
echo "exit: $?"
```

**Expected:** reset → live run → opens a PR on dogfood → `⏸  SUSPENDED at gate "pre-finalise" — PR left
OPEN` + the PR URL + an interactive resume hint → `run suspended … skipping archive/trend/analytics` →
`dogfood cycle complete — exit 4`.

**Verify:**
- `echo $?` prints **4** (`CYCLE_EXIT.suspended` — a "human must act" outcome, ranked *below* a regression
  so it never masks one under `--kind all`).
- The PR is **OPEN** on <https://github.com/Gamaroff/syntact-dogfood/pulls>.
- The `feature/task.1.*` branch still exists on the dogfood remote.

**Resume it interactively** (optional) with the hint the runner prints, e.g.:

```bash
npm run pipeline -- --kind task --file 1 --gates pre-finalise \
  --repo-url https://github.com/Gamaroff/syntact-dogfood.git --credentials-ref gamaroff --base-branch develop
```

**Cleanup / re-runnability:** the next cycle's reset closes the leftover pipeline PR and deletes the
branch before the next run — or run `npm run dogfood:reset -- --kind task` yourself.

---

## Verification checklist (task.82)

Run these to prove the capability end to end:

- [ ] **Interactive approve** — Path A, type `y` → run accepts, DoD comment on the PR, tracker closed.
- [ ] **Interactive deny** — reset, Path A, type `n` → run un-accepted, tracker untouched, fixture stays `ready-for-development`.
- [ ] **Headless keep-open** — Path B → exit `4`, PR OPEN on the pulls page, branch intact.
- [ ] **Autonomous parity** — `npm run dogfood:cycle` (no flags) → accept → teardown → PR auto-closes → exit `0` (byte-identical to pre-task.82).

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Invalid run input: Unknown approval gate "…"` | Typo in `--gates` / `PIPELINE_APPROVAL_GATES` | Use one of `review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt` |
| Interactive run exits 2 with "gate this runner cannot drive" | Suspended on a gate `npm run pipeline` doesn't map | Only the four named gates are driven; resume from Studio for anything else |
| Cycle exits `4` but you expected `0` | A gate was active (`--gates` / `E2E_LIVE_APPROVAL_GATES` set) | Expected — that is the suspended/leave-open outcome; unset the gate for an autonomous run |
| Exit 3 before anything ran | Missing `GOOGLE_API_KEY` / `CRED_GAMAROFF_GIT_TOKEN`, or fixture in terminal status | Set the key; revert PR on dogfood to restore `ready-for-development` |
| PR auto-closed after an accepted run | No `--keep-branches` / gate — teardown deleted the head branch | Use `--gates pre-finalise` or `--keep-branches` to keep it open |

---

## How it is wired (reference)

- Gate resolution: `resolveApprovalGates(explicit?, env)` — `src/mastra/pipeline/gates/resolve-approval-gates.ts`.
- Interactive resume loop: `scripts/pipeline.ts` (routes `pre-finalise` / `on-halt` / clarification gates).
- The gate itself (suspend before accept, deny → `bail()`): `src/mastra/pipeline/steps/finalise-step.ts`.
- Headless suspend + conditional teardown + exit `4`: `scripts/e2e/run-e2e-live.ts`; env forwarding in
  `scripts/e2e/dogfood-cycle.ts`; flags + exit-code contract in `scripts/e2e/dogfood-cycle-core.ts`.
- Programmatic equivalent: the four `state.approvalGates` gates in
  `src/mastra/pipeline/gates/approval-gates.ts` (default empty = autonomous).

## Related

- [`live-e2e-dogfood-run.md`](./live-e2e-dogfood-run.md) — the dogfood cycle this layers on.
- [`../tasks/task.82.hitl-pr-approval-config/task.82.hitl-pr-approval-config.md`](../tasks/task.82.hitl-pr-approval-config/task.82.hitl-pr-approval-config.md) — the task that shipped this.
