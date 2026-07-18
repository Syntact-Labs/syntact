---
id: task.39.review.5
title: "Review report — develop-task live dogfood run, post-task.58 re-validation (2026-06-30 PM)"
type: review
task-ref: task.39.dogfood-controlled-run.md
created: 2026-06-30
author: gamaroff@gmail.com
---

# Review report — develop-task end-to-end dogfood run, post-task.58 (2026-06-30 PM)

A fresh autonomous live run of `developTaskWorkflow` against `Gamaroff/syntact-dogfood` task.1, driven
via [`scripts/dogfood-task1-run.sh`](../../../scripts/dogfood-task1-run.sh) against `mastra dev` on
`:4111`. This is the **post-merge re-validation of [task.58](../task.58.qa-concerns-unfixable-escape/task.58.qa-concerns-unfixable-escape.md)**
(the `concerns-unfixable` escape) and the token-cost ledger (task.60), following
[task.39.review.4](task.39.review.4.dogfood-rerun-2026-06-30.md).

**Headline.** The deliverable is correct, but the run **dead-ended at non-acceptance again** — the exact
failure review.4 documented (Finding 3 / F-QA1), reproduced *after* task.58 shipped. task.58's escape
covers a CONCERNS whose issues are *all* non-actionable; this run's judge marked the CONCERNS
**actionable**, so it bypassed the escape, routed to qa-fix, produced a no-op diff, and hit the generic
empty-diff HALT → non-acceptance. **F-QA1 is not closed.**

## Run metadata

| Field | Value |
|---|---|
| Workflow | `developTaskWorkflow` (raw HTTP API via `scripts/dogfood-task1-run.sh`) |
| Server | `mastra dev` on `:4111` (⚠ runbook prefers `mastra start` — observability caveat, task.57) |
| Repo / task | `syntact-dogfood` · `docs/tasks/task.1.eslint-prettier-config/…` |
| credentialsRef / base | `gamaroff` (`CRED_GAMAROFF_*` in `.env`) · `develop` |
| Approval gates | none (fully autonomous) |
| Run id | `c217a705-b3cd-4521-99bc-c63082a21f07` |
| Wall clock | ~6 min (22:30→22:36) |
| Workflow status | **`success`** |
| `terminalReason` | **`non-acceptance`** ⟵ the work item was **NOT accepted** |
| PR produced | [syntact-dogfood#22](https://github.com/Gamaroff/syntact-dogfood/pull/22) → `develop` (open, mergeable) |
| Token cost | ✅ **reported** — `1,146,822` total (in 1,116,473 / out 30,349), 9 calls, 0 without usage |

A second run executed earlier in the same `mastra dev` session (`gate=PASS`, **accepted**) is used below
as the **Run A** comparison point; this report's run is **Run B**.

## What went right (regressions held)

| Prior finding | Status this run |
|---|---|
| **task.39 F2** — token usage "unavailable" | ✅ **FIXED** — `tokenUsage` fully populated on the non-acceptance terminal (task.60 ledger) |
| **task.39 F1** — runner misreports non-accept as success | ✅ held — workflow `status=success` + `terminalReason=non-acceptance` is by design; `run-outcome.ts` reconciles for the production runner (see F6 caveat) |
| Deliverable correctness | ✅ PR #22 is clean & mergeable; `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `package.json` scripts (`lint`/`format`/`format:check`), `ci.yml` with the intentional `if: false` (per fixture spec L132) — all correct |

## Stage timeline (Run B)

```
phase-1 provision      clone syntact-dogfood @ develop                 OK
stage-1 create-branch  feature/task.1.eslint-prettier-config           OK
stage-2 review         task review agent                               OK
stage-3 develop        iteration 1/5 — converged first try             OK
stage-4 create-pr      → develop, PR #22                               OK
stage-5-6 qa           cycle 1 — Format Gate HEALED; judge → CONCERNS;
                       isNonActionableConcerns=false → qa-fix → no-op diff → empty-diff HALT
stage-7 finalise       accepted=false; gate=CONCERNS → terminalReason='non-acceptance'
stage-8 commit         (no *.gate.*/*.dod.* artifact on the branch)
```

Verbatim finalise line (Run B):
> `finalise verdict — accepted=false; gate=CONCERNS; advisory(dimensions)=ac:FAIL,security:PASS,`
> `compliance:PASS,docs:PASS,nfr:NEEDS_MANUAL_REVIEW; … advisoryGaps=Dimension 'ac': FAIL — 2 unchecked`
> `checkbox(es) found — all must be [x] before acceptance; Progress Tracking section absent … | Dimension`
> `'nfr': NEEDS_MANUAL_REVIEW — No .gate.{num}.{name}.yml file exists in the task directory …`

QA-loop step output: `{ qaCycleCount: 1, qaHalted: true, lastQaGate: "CONCERNS" }` (the `onHaltAt`
`haltedOutput` shape — confirms a HALT, not a clean `isQaGateExit`). `terminalReason` was set to
`'halt'` by the loop and **flattened to `'non-acceptance'`** by finalise (`run-outcome` only preserves
`'concerns-unfixable'`, not `'halt'`).

## Findings

### F1 — task.58's `concerns-unfixable` escape does NOT cover an *actionable-looking* CONCERNS (**HIGH**)

**Symptom.** Same clean task.1 deliverable; the judge returned `CONCERNS` on cycle 1. The escape
(`qa-loop-body-step.ts:1291`) requires `isNonActionableConcerns(gate)` — *all* `top_issues` low-severity,
non-dev-owned, non-code-edit (or empty). The judge marked ≥1 issue dev-actionable (almost certainly the
incomplete task doc, see F2), so the predicate returned **false**, the escape was skipped, the issue
routed to qa-fix, qa-fix produced a **no-op diff** (it cannot edit the work-item doc — Step 8b excludes
it), and the run hit the generic empty-diff "unfixable" HALT → non-acceptance.

**Why it matters.** This is **exactly review.4 Finding 3 / F-QA1, reproduced after task.58 merged**
(`bf5851b` is an ancestor of the running HEAD; `mastra dev` started 23:33, post-merge). task.58 narrowed
the escape to the *non-actionable* case; the *actionable-but-structurally-unfixable* case — judge flags a
real-sounding concern that qa-fix has no lever to change — still dead-ends a correct, mergeable
deliverable with no path forward in an autonomous run. The escape's `isNonActionableConcerns` gate is too
narrow: "can qa-fix actually change anything?" is the property that matters, not "are all issues
low/non-dev?".

**Confidence.** HIGH on the outcome and the routing (state + code paths are unambiguous). The exact
`top_issues` text could not be captured — the sandbox was cleaned and the gate artifact is not on the
branch (see F3). A targeted re-run with gate capture should confirm the precise issue the judge raised.

### F2 — develop agent ships code but leaves the task doc incomplete (**MEDIUM**)

**Symptom.** finalise `ac` dimension **FAIL**: "2 unchecked checkbox(es) found — all must be [x] before
acceptance" + "Progress Tracking section absent". The develop agent implemented every file correctly but
did **not** tick the task's Subtasks checkboxes or add a Progress Tracking / Dev Agent Record section.

**Why it matters.** This is both (a) a DoD `ac`-dimension blocker and (b) the most likely **trigger** for
the actionable CONCERNS in F1 — the QA judge sees an unfinished-looking task doc and raises a concern
qa-fix cannot resolve (it excludes the work-item doc from its diff by design). Fixing the agent's
doc-completion behaviour would remove the trigger at source. The task.1 fixture front-loads many
`- [ ]` Subtasks (L40–L182); the agent must check them off as it completes each phase.

### F3 — finalise cannot discover the QA gate file; `nfr` always degrades (**MEDIUM**, reproducible in BOTH runs)

**Symptom.** finalise `nfr` dimension = **NEEDS_MANUAL_REVIEW** — "No `.gate.{num}.{name}.yml` file
exists in the task directory — gate must be produced by the QA cycle before finalisation". This appears in
**both Run A (gate=PASS, accepted) and Run B (gate=CONCERNS)** — i.e. it is systematic, not path-specific.

**Analysis.** task.55's `persistGateOnce` (`qa-loop-body-step.ts:516`) writes
`task.{id}.gate.{num}.qa-task.yml` to the work-item dir via the loop-local `writeGateFile`
(`:212`, name stem = `qa-task`). finalise's `nfr` agent is instructed to "discover the latest
`.gate.{num}.{name}.yml` … via `qaCycleTool`" (`instruction-baselines.ts:285`). The gate verdict still
reaches finalise (via `state.lastQaGate`), so acceptance is unaffected — but the **physical artifact is
not found**, so `nfr` can never be confirmed deterministically. Lead hypotheses: (a) `qaCycleTool`'s glob
/ `{name}` expectation does not match the `qa-task` stem, or (b) the agent reads the wrong directory.
Because it reproduces across a PASS exit *and* a HALT, it is a discovery/naming defect, not a
write-path-specific miss.

### F4 — finalise advisory agent intermittently has no `readFileTool` (**MEDIUM**, intermittent)

**Symptom.** In **Run A**, finalise `ac` = NEEDS_MANUAL_REVIEW — "readFileTool unavailable: cannot read
task body to verify AC traceability; cannot verify Tasks/Subtasks checkbox state / Dev Agent Record /
Success Criteria mapping". In Run B the same agent **did** have the tool (it read the body and found the
2 unchecked checkboxes). So the finalise advisory agent's tool availability is **non-deterministic**
across runs, silently degrading the `ac` dimension when absent.

### F5 — QA judge is non-deterministic on identical input (**LOW / observed**)

Run A → `PASS` (accepted); Run B → `CONCERNS` (dead-end), same task, same fixture, same session. Model
variance flips the outcome between "accepted" and "blocked forever". With F1 unresolved, the downside of
the variance is a hard non-acceptance rather than a soft advisory.

### F6 — the dogfood proof script reports raw API `status` with no `terminalReason` reconciliation (**LOW / harness**)

`scripts/dogfood-task1-run.sh` polls `…/execution-result` (or `runs`) and surfaces the workflow
`status` (`success`) directly. task.39 Finding 1 was fixed in the **production runner**
(`scripts/pipeline.ts` → `run-outcome.ts`), but this **proof script bypasses that path**, so an operator
running the script sees a green `success` for a non-accepted run unless they inspect `terminalReason`
by hand. The proof harness should reconcile the same way the runner does.

## Prioritisation

| # | Finding | Severity | Type | Resolution |
|---|---------|----------|------|------------|
| **F1** | task.58 escape misses actionable-but-unfixable CONCERNS → dead-end | **HIGH** | QA-loop / acceptance design | **New task** — broaden the escape (or qa-fix no-op handling) so a structurally-unfixable CONCERNS terminates legibly instead of dead-ending |
| **F2** | develop agent leaves task checkboxes / Progress Tracking incomplete | **MEDIUM** | develop agent prompt | **New task** (or fold into F1 task) — agent must complete the work-item doc; removes the F1 trigger at source |
| **F3** | finalise can't discover the `.gate.*.yml`; `nfr` always NEEDS_MANUAL_REVIEW | **MEDIUM** | finalise / qaCycleTool glob | **New task** — reconcile gate-file naming (`qa-task` stem) with the nfr discovery glob; add a harness round-trip |
| **F4** | finalise advisory agent intermittently lacks `readFileTool` | **MEDIUM** | agent tool wiring | **Investigate** — make finalise's `readFileTool` deterministically available |
| **F5** | QA judge verdict non-determinism | LOW | model variance | Mitigated once F1 makes the bad branch legible; no direct fix |
| **F6** | proof script reports unreconciled raw `status` | LOW | test harness | Quick fix to `scripts/dogfood-task1-run.sh` |

## Go / No-Go

**NO-GO for an unattended multi-item sweep.** A correct deliverable is still left un-accepted (F1), and
the two finalise advisory dimensions (`ac` via F4, `nfr` via F3) cannot be deterministically confirmed.
The single-item **deliverable** (PR #22) is clean and mergeable; the **pipeline's ability to accept it
autonomously** is the gap. F1 is the blocker; F2/F3 are the supporting defects that, fixed together,
would let task.1 reach a clean autonomous `accepted`.
