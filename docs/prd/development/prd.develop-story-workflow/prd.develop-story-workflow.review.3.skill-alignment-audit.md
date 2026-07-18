---
title: PRD ↔ /develop-story Skill Alignment Audit (Review #3)
domain: development
feature: develop-story-workflow
type: review
of: prd.develop-story-workflow.md
prd_version_reviewed: 1.16
status: Resolved
resolved_in_prd_version: 1.17
resolved: 2026-06-04
created: 2026-06-04
author: gamaroff@gmail.com
---

# PRD ↔ `/develop-story` Skill Alignment Audit (Review #3)

> **✅ Resolved in PRD v1.17 (2026-06-04).** All 28 findings (R3-1 … R3-28) were applied to
> `prd.develop-story-workflow.md` after re-verifying each against current skill source. The three
> **drift** fixes (R3-3 Jira-priority parity, R3-7 board-warning-vs-silent-degrade, R3-10
> Jira-re-point-is-the-transition) corrected places where the PRD contradicted the as-built skill; the two
> status-switch gaps (R3-1/R3-2), the write-then-verify discipline (R3-4/R3-6), and the per-cycle report
> exclusion (R3-5) were the behaviour-changing criticals. See the PRD v1.17 change-log entry for the
> full per-finding FR/Story mapping. No skill-side changes were required (unlike Review #2's SF-1/2/3) —
> every finding was a PRD-spec gap, not a skill defect.

> **Scope.** A fresh, full cross-walk of the **current** `/develop-story` skill source (after the user's
> latest changes — the SF-1/2/3 validate-and-apply / WAIVED-exit / doc-link-repoint fixes, now committed
> into the skill) against PRD **v1.16**. Reviews #1 (G1–G17 / D1–D2) and #2 (R2-1…R2-15 / R2-D3 /
> SF-1/2/3) are **Resolved** and folded into v1.16; this pass does **not** re-open them. It re-reads
> every `SKILL.md`, `references/*` step/control/subagent file, the `*.sh` helpers, and the orchestrated
> `finalise` sub-skill as they stand today, and surfaces what the PRD still **omits**, **under-specifies**,
> or — in three cases — now **contradicts** (drift the PRD asserts that the current skill no longer does).

## Executive Summary

**Verdict: PRD v1.16 is faithful and ~95% behaviourally complete. The 8-stage spine, the QA/develop
loops, the gate-file and DoD schemas, the resume contract, the supervised-execution layer, and the
multi-repo reframing are all accurately captured. What remains is a tail of precision gaps concentrated
in three places: (1) the *status-branch vocabularies* the develop loop and the resolve stage switch on
(both skill switches carry an `accepted` short-circuit and an "any other status → HALT" catch-all the PRD
drops); (2) the *tracker write-then-verify* discipline finalise/start-signal apply (read-back + retry,
operator warning comments on board/close failure) which the PRD models as fire-and-forget; and (3) a
handful of *resume-detector signals* (`deltas_since_pause`, the earlier-stage-gap blocking halt, the
branch-missing-on-origin halt) that were not re-homed onto the Mastra suspend/resume gate.**

Three findings are genuine **drift** — the PRD as written would have a re-implementer build behaviour the
current skill explicitly forbids: **R3-3** (the PRD sets a P2 priority default on *all* trackers; the
skill deliberately auto-sets priority on GitHub Projects **only** and forbids it on Jira), **R3-7** (the
PRD says a missing board "degrades to no-board"; the skill mandates an operator-facing PR **warning
comment** and forbids silent skipping), and **R3-10** (the PRD orders the Jira Document-link re-point as a
separate step *before* the transition; in the skill the Jira re-point **is** the transition — one
sync-driven call — with the MCP transition only a fallback).

Every finding below was re-verified against the actual source line before being written. Findings carry an
`R3-` prefix to avoid collision with Reviews #1/#2.

| Severity | Count | Meaning |
| --- | --- | --- |
| 🔴 Critical | 5 | Behaviour lost/wrong (or a direct contradiction) if redeveloped from the PRD as written |
| 🟠 Important | 11 | Precision/completeness gap; redeveloper must infer, risking drift |
| 🟡 Minor | 11 | Polish, traceability, or internal-consistency cleanup |

---

## Methodology

Re-read in full and cross-walked against FR0–FR28 / NFR1–NFR10 / CR1–CR6 / State Model / Resume Artifact
Contract / QA gate-file schema / Epic-and-Story breakdown:

- **Skill spec:** `develop-story/SKILL.md`, `README.md`; every `references/*` file
  (`develop-pipeline-step-0…8`, `-autonomous-defaults`, `-lite-mode`, `-resume-contract`, `-pause`,
  `-hooks`, `document-status-lifecycle`, `jira-transition-protocol`, `platform-detection`, the subagent
  prompts — `loop-audit`, `test-failure-triage`, `qa-traceability-mapper`, `pipeline-resume-detector`,
  `tracker-state-poller`, `subagent-summary-artifact`; the `*.sh` helpers).
- **Orchestrated sub-skill (behavioural):** `finalise/SKILL.md` (the DoD/accept/close authority).

Five parallel cross-walks fed this report; the load-bearing and all three drift findings were
independently re-verified at the cited line by the author.

---

## Coverage Assessment — what v1.16 already captures correctly (spot-checked)

| Skill area | PRD coverage |
| --- | --- |
| Validate-and-apply review (SF-1), WAIVED loop-exit (SF-2), doc-link re-point note (SF-3) | FR5 / FR9 / FR10 ✅ |
| 8-stage spine + Phase -1/0, lite-mode three-condition rule, traceability >2-AC precondition | FR1/FR3/FR17 ✅ |
| Develop three-strikes + `next_file`; QA four halt conditions incl. `truncated_count>0` | FR7 / FR9 ✅ |
| QA gate-file schema (`gate/top_issues/quality_score/nfr_validation/evidence/waiver`) | Integration Approach ✅ |
| Finalise five DoD dimensions + accept matrix; PASS/WAIVED precondition; idempotent PR-comment upsert | FR10 ✅ |
| Jira ordered-candidate **no-fallback** transition; tracker non-blocking + 1s/2s/4s retry | FR14 / NFR2 ✅ |
| Lock-file + 2-hook + `.summaries` retirement → suspend/resume + snapshot + audit report | FR12/FR22 / Integration Approach ✅ |
| Resume artifact-proof table (qa needs qa.md+gate.yml+PR comment; finalise needs all three) | Resume Artifact Contract ✅ |
| Dual frontmatter/body status sync; per-run isolation; credentials/sandbox model | State Model / NFR8/NFR9 ✅ |
| EVAL_MODE markers / Sprint-Review summary deliberately scoped out | Out of Scope ✅ |

The items below are what a redeveloper would still get wrong or have to guess.

---

## Gap Findings & Task List

### 🔴 Critical

**R3-1 — The develop-loop status switch is incomplete: the `accepted` short-circuit-exit and the "any
other status → HALT" catch-all are missing.**
*Skill:* `develop-pipeline-step-3-develop-loop.md:106–110` branches on the loop-audit's verbatim
`audit.status` with **four** outcomes: `Ready for Review` → EXIT; **`accepted` → EXIT (treat as success;
log unexpected status; finalise re-runs anyway)**; `In Progress` → stall/cap; **"Any other status →
HALT; log the actual status in Issues Log."** *PRD:* FR6 / Story 5.3 model only the `Ready for Review`
exit + stall + 5-iteration cap. Rebuilt as written, a story the develop agent jumps to `accepted` never
satisfies the exit condition (it would trip the stall/MAX_ITER halt incorrectly), and an out-of-vocabulary
status has no defined behaviour.
*Task:* in FR6/Story 5.3, define the loop switch over the verbatim status: `Ready for Review` **or
`accepted`** → exit (success; `accepted` logged as an unexpected-but-terminal exit); `In Progress` →
stall/cap; **any other status → HALT and log the actual status.**

**R3-2 — The resolve stage has an "any other status → HALT" catch-all the PRD drops, so an unrecognized
status silently proceeds.**
*Skill:* `develop-pipeline-step-0-resolve-and-prepare.md:293` — the develop-story status table ends with
**"Any other status → HALT — status is unexpected. Report to user before proceeding."** *PRD:* FR2 / CR6
reconciliation #2 enumerate the halt statuses as exactly `Ready for Review` / `accepted` / `cancelled`,
with **no catch-all**. A typo'd, `blocked`, or otherwise out-of-enum status would fall through to "proceed"
instead of halting.
*Task:* add to FR2 (and Story 1.2 AC): any status **not** in the recognized lifecycle enum MUST HALT as
"unexpected status" rather than proceeding.

**R3-3 — Drift: the PRD sets a P2 priority default on *every* tracker; the skill auto-sets priority on
GitHub Projects only and explicitly forbids it on Jira.**
*Skill:* `develop-pipeline-step-0-resolve-and-prepare.md:340` — *"The Jira path intentionally does **not**
auto-set priority because Jira priority schemes are workflow- and project-specific — auto-setting risks
overwriting team conventions."* Only the GitHub Projects v2 path sets `Priority = P2` when unset. *PRD:*
FR4 and FR14 both state, unconditionally, "set a default Priority of **P2 (Medium)** when the field
exists and is unset" — across all three providers. This is a direct contradiction: a faithful port would
write Jira priority the skill says not to.
*Task:* qualify FR4/FR14 (and Story 3.2/3.3 ACs) — the P2-default applies to the **GitHub Projects board
only**; the Jira adapter MUST NOT auto-set priority (Bitbucket has no equivalent). Mirror the
`jira-transition-protocol` parity note.

**R3-4 — The tracker write-then-verify discipline (read-back + retry-once on a failed transition/close)
is unspecified; the PRD models tracker mutations as fire-and-forget.**
*Skill:* both the start-signal and finalise re-read the tracker after mutating it and retry once on a bad
post-condition: start-signal `step-0…:333–336` (Jira `getJiraIssue` confirm `In Progress`, retry once,
else warn) and `:476–489` (GitHub re-query board, `POST-CONDITION FAILED` if still `Todo`, retry once);
finalise `develop-pipeline-step-7-finalise.md:140–149` (poller confirms issue `CLOSED`) and `:188–195`
(poller confirms Jira Done/Closed/Resolved). The Step-7 completion checklist makes board-Done
verification a **blocking** item. *PRD:* FR4/FR10/FR14 describe transition/close/board-move as write
actions with generic 3× retry (NFR2) but never require **reading the resulting state back** and retrying
on mismatch; the PRD's `tracker-poll` agent is positioned purely as a Phase-0 resolve read, never as a
post-mutation verification gate; the Resume Artifact Contract stage-7 row checks "acceptance comment
posted" but not issue-closed / board-Done.
*Task:* state in FR4/FR10/FR14 (and the `tracker-poll`/adapter contract, Stories 3.2/3.3/4.5) that the
start-signal "In Progress" move and the finalise close/transition/board-move MUST be **post-condition
verified** (re-read via the poller) and retried once on a failed verification before logging a
non-blocking warning. Add the issue-closed/board-Done read-back to the stage-7 Resume Artifact row and
to the Story 4.5/4.6 IVs.

**R3-5 — The QA-fix per-cycle commit must exclude the implementation report; the PRD only excludes it
from the create-pr commit.**
*Skill:* `README.md:48` — *"qa-fix commits exclude the implementation report — the report is unstaged
before each `/commit-changes` in cycle. Step 8 owns the sole report commit."* The autonomous-defaults
table (`develop-pipeline-autonomous-defaults.md`, "Implementation report in create-pr commit | EXCLUDE")
covers only create-pr. *PRD:* FR8/FR11/FR19 and Story 5.4 exclude the report from the **create-pr** commit
and make the commit stage its sole committer, but the per-QA-cycle `fix(...)` commits (FR9) carry no
exclusion clause. Rebuilt as written, every QA-fix cycle would sweep the still-partial report into its
commit, violating the "Step 8 owns the sole report commit" invariant and polluting the loop history.
*Task:* add to FR9 (and the autonomous-defaults port / FR11) that each QA-fix-cycle commit MUST unstage
and exclude the in-progress implementation report; the commit stage remains its sole committer.

### 🟠 Important

**R3-6 — The start-signal "In Progress" move is a verify-and-retry-once procedure (see R3-4), not a
single call.** *Skill:* `step-0…:333–336` (Jira) / `:476–489` (GitHub) — already cited under R3-4; broken
out because it touches FR4 specifically (the *start* signal) whereas R3-4's finalise half touches FR10.
*PRD:* FR4 posts the start comment + moves to "In Progress" + sets P2 with retry, but no read-back.
*Task:* fold the start-signal post-condition verification into FR4 alongside R3-4's finalise verification
(one editing pass on the verify-then-warn semantics).

**R3-7 — Drift: a missing/failed project board MUST emit an operator-facing PR warning comment (and the
"Done" option is matched case-insensitively); the PRD says it "degrades to no-board."** *Skill:*
`develop-pipeline-step-7-finalise.md:151` — *"If the board move fails, post a comment on the issue warning
that the board was not updated"*; `finalise/SKILL.md:938–948` mandates an explicit **"⚠️ Project Board Not
Updated"** PR comment when the issue is on **no board** (*MUST NOT silently skip*) and `:972–982` a "Board
Update Failed" comment after retry; the Done option uses `ascii_downcase == "done"` (case-insensitive).
*PRD:* Story 3.2 says board moves "degrade to no-board if absent" — which *contradicts* the skill's "do
NOT silently skip — post a warning," and FR14 nowhere requires the operator-facing comment or the
case-insensitive option match.
*Task:* in FR14 / Story 3.2 / Story 4.5, replace "degrade to no-board" with: a board that is absent or
whose mutation fails MUST emit a non-blocking operator-facing PR/issue **warning comment** (not a silent
skip), and the board "Done" option MUST be matched case-insensitively.

**R3-8 — A null/indeterminate post-fix PR state is NOT a divergence: re-poll once, then proceed
optimistically as OPEN.** *Skill:* `develop-pipeline-step-5-6-qa-loop.md:310–314` — after each qa-fix push,
`OPEN` → continue; `MERGED`/`CLOSED` → HALT; **`null`/missing → log warning, re-poll once; if still null →
"proceeding optimistically (treating as OPEN)" — do NOT HALT** ("flaky `gh pr view` is more common than
mid-loop close"). *PRD:* FR9 / Story 5.4 capture only OPEN→continue and MERGED/CLOSED→halt; an
implementer could reasonably treat an unknown state as a divergence and halt — the opposite of intent.
*Task:* in FR9/Story 5.4 (and the `tracker-poll` contract), state a null/indeterminate post-fix PR state
triggers exactly one re-poll, then proceeds treating the PR as OPEN with a non-blocking warning; only a
confirmed `MERGED`/`CLOSED` halts.

**R3-9 — The resolve stage HALTs if the story lacks an `epic:` frontmatter field — a distinct halt,
prior to epic-file-not-found.** *Skill:* `step-0…:41` — HALT "Story must have an `epic:` frontmatter
field referencing a parent epic"; separately `:55` HALT if the epic file is not found on disk. *PRD:*
Story 1.2 AC captures only "HALTs if the parent epic file cannot be located"; the prior, distinct halt
(story missing the `epic:` reference altogether) is absent, and FR2 never states the `epic:` field is a
required precondition for deriving the epic branch.
*Task:* add to FR2/Story 1.2: HALT if the resolved story lacks an `epic:` frontmatter field (separate
from, and prior to, epic-file-location failure).

**R3-10 — Drift: the Jira Document-link re-point IS the Done transition (one sync-driven call); the PRD
orders them as two separate steps "re-point before transition."** *Skill:* `finalise/SKILL.md:790–807` —
the Jira finalise **first re-runs `sync-jira-{story|task} --doc-branch $DURABLE_BRANCH`**, which "drives
the status transition from frontmatter (`accepted` → Done), so the MCP transition below becomes a no-op
when it succeeds"; the MCP `transitionJiraIssue` (`:813+`) is the **fallback**. So for Jira the re-point
and the Done transition are the *same* operation, not two ordered steps. *PRD:* FR10 specifies "re-point
the Document link … **before** closing/transitioning" as two strictly-ordered steps — accurate for GitHub
(surgical body rewrite, then close) but mischaracterizing Jira.
*Task:* in FR10/FR14, add the Jira-specific note: the durable re-point is performed by re-running the
tracker sync with the durable branch pinned, which **also performs the Done transition idempotently**, with
the candidate-list MCP transition as the fallback when sync is unavailable.

**R3-11 — Acceptance writes `completed_date` (and backfills `updated`/`pr_number`) to frontmatter; the
PRD's dual-sync note covers only `status:`/`Status:`.** *Skill:* `finalise/SKILL.md:582–597` — on
acceptance the frontmatter MUST gain `status: accepted`, refresh `updated: <date>`, **add `completed_date:
<date>`**, and ensure `pr_number` is present. *PRD:* the State Model + dual-field-sync note (lines
529–536) sync only the two status fields; `completed_date`/`updated`/`pr_number` are absent everywhere,
and the Resume Artifact Contract stage-7 row checks only `status: accepted`.
*Task:* add to FR10/Story 4.5 (and the State Model) that acceptance also writes `completed_date`,
refreshes `updated`, and ensures `pr_number` in frontmatter.

**R3-12 — The per-iteration loop-audit HALTs on a JSON-parse failure (asymmetric with the initial
audit's inline-shell fallback); the PRD specifies neither.** *Skill:* `loop-audit-prompt.md:78–83`
("Caller Failure Semantics") + `step-3…:102,:119` — the **initial** audit retries once then falls back to
deterministic inline counting (`grep -cE '\[x\]'` + `git log -1`); the **per-iteration** audit retries
once then **HALTs** ("could mask a stuck loop"). *PRD:* Story 4.7 only says loop-audit "returns `{status,
completed, total, lastCommitHash}`" — the audit's own failure/HALT contract and the
initial-vs-per-iteration asymmetry are absent, leaving the stall guard undefined when the audit returns
unparseable output.
*Task:* add to FR6 / Story 4.7 / Story 5.3: the loop-audit caller retries once on parse failure; the
**initial** audit falls back to deterministic inline counting, the **per-iteration** audit **HALTs** on a
second failure (no silent fallback — it drives stall detection).

**R3-13 — Stall detection is an OR-test (more completed checkboxes OR a new commit); the PRD says only
"no forward progress."** *Skill:* `step-3…:109` / `:126` — forward progress = **"EITHER
`CURRENT_COMPLETED > LAST_COMPLETED` OR new commit."** (Both `lastCompleted` and `lastCommitHash` exist in
state for exactly this test.) *PRD:* the State Model lists both fields as "(stall detection)" and FR6 says
"halting if no forward progress," but never states the OR-semantics — an implementer could check only the
checkbox delta and falsely flag a stall on an iteration that committed work without ticking a box.
*Task:* in FR6 (or the State Model note), define forward progress as **completed-checkbox count increased
OR `lastCommitHash` changed**; a stall is neither advancing.

**R3-14 — A story branch recorded in state but missing on `origin` after re-clone must HALT with a
blocking issue; FR12a assumes the branch always exists.** *Skill:* `pipeline-resume-detector-prompt.md:90–94`
— a branch recorded in the lock/snapshot that "does not exist — manual recovery required" is a blocking
issue. *PRD:* FR12a re-clones and `git checkout state.storyBranch` "safe because every stage pushes to
`origin`," but a branch deleted on the remote (e.g. premature merge) would fail the checkout with no
defined blocking-issue/HALT path.
*Task:* add to FR12a/FR13: if `git checkout state.storyBranch` fails after re-clone (branch absent on
`origin`), emit a `blockingIssues[]` entry and HALT for manual recovery.

**R3-15 — External-edit-during-pause detection (`deltas_since_pause`) was not re-homed onto the Mastra
resume gate.** *Skill:* `pipeline-resume-detector-prompt.md:51,:129–145` — for each completed stage's
artifacts, compare mtime vs the stage's `completed_at`; if newer, append a delta with `concern: "external
edit during pause"`, which the orchestrator surfaces to the operator before proceeding
(`develop-pipeline-resume-contract.md:46–47`). *PRD:* FR13 / Story 6.3 re-verify artifact *existence/status*
but have no notion of an artifact externally edited during the pause (staleness-from-external-edit).
*Task:* add to FR13/Story 6.3 a `deltasSincePause[]` signal (artifacts modified since their owning stage
completed — comparable via snapshot timestamps or commit hashes now that `.summaries` is gone) surfaced to
the operator/audit report before skipping a stage.

**R3-16 — A proof-of-completion gap for a stage *earlier* than the resume stage is a blocking HALT, not a
silent idempotent re-run.** *Skill:* `pipeline-resume-detector-prompt.md:125–127` — a missing summary for an
earlier required step (a gap *before* the resume point) is a `blocking_issue` ("earlier step may have been
skipped or corrupted"), still conservatively recommending the lock step. *PRD:* FR13's re-verification
re-runs a missing-artifact stage idempotently; it gives no special treatment to a gap in a stage that
*precedes* the recommended resume stage (which signals corruption, not just incompleteness).
*Task:* state in FR13/Story 6.3 that when a stage *before* the recommended resume stage fails its
proof-of-completion, the gate MUST add a blocking issue and HALT rather than silently re-running.

### 🟡 Minor / Scoping

**R3-17 — Per-stage tracker progress comments ("Step N/8"), suppressed on a blocking-HALT path.**
*Skill:* `develop-pipeline-step-2-review.md:63–77` (skip-notice "📋 Review — Step 2/8") and `:151–191`
(outcome "📋 Story Review Complete — Step 2/8"), with `:189` "do NOT post the outcome comment when the
path leads to a blocking HALT." *PRD:* FR14 lists "posting comments" generically. *Task:* note in FR14 (or
Epic 3 stories) that each stage posts a structured "Step N/8" progress comment, suppressed on a
blocking-HALT path.

**R3-18 — The test-triage structured-output schema is under-specified relative to the gate-file schema.**
*Skill:* `test-failure-triage-prompt.md:27–44` — YAML carries `counts{real,flaky,unrelated}`, per-failure
`{name, classification, file, line, reason}`, `next_file`, `truncated_count`, and a literal `cap: 10`.
*PRD:* Story 4.7 captures bias-to-real, ≤10 cap, `truncated_count`, `next_file` — but not the `counts`
triple or the per-failure `file`/`line` the three-strikes `next_file` hint and the blocker doc consume.
*Task:* optionally specify the triage agent's full structured-output shape the way the QA gate-file schema
is specified (it is a load-bearing control artifact for FR7).

**R3-19 — The WAIVED loop-exit predicate (`gate==WAIVED && waiver.active`) is cross-referenced but not
co-located at the FR9 exit clause.** *Skill:* `develop-pipeline-step-5-6-qa-loop.md:215` — exit on
"`WAIVED` **with `waiver.active: true` and a documented reason/approver**." *PRD:* the gate-file schema
requires `active=true`+reason+approver, and FR9 exits on `WAIVED`, but FR9/Story 5.4's exit clause names
only the enum value. *Task:* write the WAIVED-exit predicate as `gate==WAIVED && waiver.active==true` at
the FR9/Story 5.4 exit condition, mirroring the "`PASS` with empty `top_issues`" precision already there.

**R3-20 — Deprecated status-synonym normalization on read.** *Skill:* `document-status-lifecycle.md:66–74`
— a deprecated-synonyms table skills tolerate on read (`Ready for QA`→`Ready for Review`,
`Completed`/`Ready for Done`→`Accepted`, `ready-for-dev`→`ready-for-development`). The resolve/skip/finalise
gates read real-world docs that may carry these. *PRD:* CR6 #2 maps away `documentation-standards.md`'s
enum but says nothing about tolerating these synonyms; FR2's already-complete check keys off exact strings.
*Task:* note in CR6 #2 / FR2 that the status reader normalizes the documented deprecated synonyms to their
canonical values before gating.

**R3-21 — `cancelled` is only ever read as a halt precondition, never written by any stage.** *Skill:*
`document-status-lifecycle.md:64,:143` — `cancelled` is set by "any skill / human (manual — no automated
transition)"; no develop-pipeline stage writes it. *PRD:* CR6 #2 correctly treats it as a terminal halt
input, but the dual-field-sync note's phrasing ("every status-writing stage: resolve's …terminal read
(FR2, including the `cancelled` terminal state)") risks implying a stage *writes* it. *Task:* clarify in
CR6 #2 / the dual-sync note that `cancelled` is read-only to this workflow (never written by any stage).

**R3-22 — Plan-freshness re-discovery fallback: after the single retry, proceed-with-latest + warn.**
*Skill:* `develop-pipeline-resume-contract.md:111` — "Cap re-discovery at 1 retry per resume … if still
stale after the retry, proceed with the latest plan and log a warning." *PRD:* FR6 captures the *single*
re-run but not the fallback when the plan is still stale (proceed-with-latest, no loop, no HALT).
*Task:* add to FR6/Story 2.4: after the one re-run, if still stale, proceed with the latest plan and warn
(do not loop, do not HALT).

**R3-23 — Commit-stage terminal-report assertions (Finished timestamp set, Final Status
Completed/Accepted, no `⏳ Pending` rows) as a post-condition/IV.** *Skill:*
`develop-pipeline-step-8-commit.md:77–85` — blocking assertions that the report's `Finished` is a real
timestamp (not `—`), `Final Status` is `Completed`/`Accepted`, and Pipeline Progress has no `⏳ Pending`
rows (addressing report-stuck-"In Progress" regressions). *PRD:* Story 6.4/NFR7 require the Completion
section and "finalise terminal status" callbacks, but not the explicit gating assertion that the run
must not complete with an unfinalised report. *Task:* add an IV to Story 6.4 / Story 4.6 asserting a
non-placeholder Finished timestamp and a Completed/Accepted Final Status before completion is emitted.

**R3-24 — The `has_success_criteria_table` / AC-present detection signal is computed at resolve and stored,
not re-derived.** *Skill:* `step-0…:162–165,:192` — Agent 3 returns `has_success_criteria_table`, consumed
downstream to gate the traceability mapper. *PRD:* FR17/Story 5.5 gate on "AC section AND >2 ACs" (the
net effect) but model the precondition as re-derived rather than a Phase-0 state signal. *Task:* optionally
note in FR3/Story 1.3 that the resolve tool emits the AC-table-present signal FR17 consumes (a stored state
field, not a re-derivation).

**R3-25 — The per-develop-iteration "Remaining Work Status" banner is not represented.** *Skill:*
`step-3…:109` — each `In Progress` iteration outputs a Remaining Work Status banner (tasks N/total) before
re-invoking. *PRD:* the audit report covers QA Iteration History and Pipeline Progress rows, not a
per-develop-iteration progress surface. *Task:* optionally note in FR6/Story 5.3 (or the audit-report
section) that each develop iteration appends a remaining-work entry to the report.

**R3-26 — The "don't re-dispatch completed-stage subagents on resume" replay guarantee is unstated.**
*Skill:* `develop-pipeline-resume-contract.md:72–74` / `subagent-summary-artifact.md:8–9` — on resume,
read persisted summaries for ✅ steps rather than re-running the subagent. *PRD:* Integration Approach says
suspend/resume "wholly replaces `.summaries/*.json`," and the snapshot persists `getStepResult()` values,
but the "completed-stage analysis-agent outputs are restored from the snapshot, not re-dispatched"
guarantee is never stated. *Task:* add one line to FR12/FR13 (or NFR3): completed-stage analysis-agent
outputs are restored from the persisted snapshot on resume and MUST NOT be re-dispatched.

**R3-27 — The `Stop` hook's "never yield mid-pipeline" guarantee is structurally inherited from `.then()`
sequencing — note it for traceability.** *Skill:* `develop-pipeline-hooks.md:31,:76–101` — the `Stop` hook
"strongly recommended … structurally forces the orchestrator to continue" through all 8 stages rather than
yielding. *PRD:* Integration Approach lumps both hooks as "no Mastra equivalent" — correct for `PreCompact`
(→ `suspend()`), but `Stop`'s anti-yield guarantee *is* re-homed (deterministic `.then()`/`.dountil`
sequencing has no inter-stage agent-yield boundary). *Task:* one clause noting the `Stop` hook's
guarantee is structurally provided by `.then()`/`.dountil` sequencing (distinguished from `PreCompact`'s
pause), so it needs no port.

**R3-28 — Per-iteration test-output scratch cleanup — confirm it is moot under Mastra.** *Skill:*
`develop-pipeline-step-8-commit.md:50–62` — commit cleanup removes `.claude/state/test-output-*.log`
(transient develop-loop test logs) in addition to the lock. *PRD:* FR11 retires the lock (FR22) and clears
"transient workflow state," but never names per-iteration test-output scratch. *Task:* confirm Mastra
step-scoped state makes these moot (likely — no shared `.claude/state`), or add a one-line FR11/Story 6.4
note that per-iteration test-output scratch is cleaned on clean completion.

---

## Suggested sequencing

1. **R3-1, R3-2** — the two status-switch vocabularies (develop loop + resolve catch-all); fold into
   FR6/Story 5.3 and FR2/Story 1.2 in one pass. They change rebuilt control flow.
2. **R3-3, R3-7, R3-10** — the three **drift** fixes (Jira priority parity, board-warning-vs-silent-degrade,
   Jira re-point=transition); these make the PRD *contradict* the skill, so prioritize. Touch FR4/FR10/FR14
   and Stories 3.2/3.3/4.5.
3. **R3-4, R3-6, R3-11** — the tracker write-then-verify discipline + `completed_date` backfill; one editing
   pass on FR4/FR10/FR14 + the State Model + Resume Artifact stage-7 row.
4. **R3-5, R3-8, R3-12, R3-13** — the loop-precision gaps (qa-fix report exclusion, null-PR re-poll, audit
   parse-failure HALT, stall OR-semantics) into FR9/FR6/Story 4.7/5.3/5.4.
5. **R3-14, R3-15, R3-16** — the three resume-detector signals (branch-missing HALT, deltas-since-pause,
   earlier-stage-gap HALT) into FR12a/FR13/Story 6.3.
6. **R3-17 … R3-28** — polish, traceability, and the two "confirm-moot" cleanups.

## Cross-reference

This audit does **not** re-open Reviews #1/#2. Where it touches the same machinery it sharpens it:
**R3-1/R3-2** extend G6/R2-4 (status vocabulary) with the `accepted`-exit and the unexpected-status
catch-all those passes did not enumerate; **R3-4/R3-6/R3-7** are the write-then-verify and operator-warning
analogues of the non-blocking-tracker contract (FR16/NFR2); **R3-14/R3-15/R3-16** extend R2-12
(`blocking_issues → HALT`) with the three specific resume signals beyond the generic list; **R3-19**
co-locates SF-2's WAIVED exit predicate at the FR9 site; **R3-5** is the QA-cycle analogue of the create-pr
report-exclusion already in FR8.

> Net: PRD v1.16 is a faithful, ~95%-complete spec. The five Critical items (two status-switch gaps, the
> Jira-priority drift, the missing write-then-verify discipline, and the per-cycle report exclusion) are
> the only ones that change *behaviour* if rebuilt as written; the rest are precision and traceability.
