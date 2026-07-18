---
title: PRD ↔ /develop-story Skill Alignment Audit (Review #2)
domain: development
feature: develop-story-workflow
type: review
of: prd.develop-story-workflow.md
prd_version_reviewed: 1.14
status: Resolved
resolved_in_prd_version: 1.15
resolved: 2026-06-04
created: 2026-06-04
author: gamaroff@gmail.com
---

# PRD ↔ `/develop-story` Skill Alignment Audit (Review #2)

> **✅ Resolved in PRD v1.15, reconciled with the fixed skills in v1.16 (2026-06-04).** All 15 findings
> (R2-1 … R2-15) and the decision (R2-D3) were applied to `prd.develop-story-workflow.md`. Ruling
> **R2-D3 → validate-and-apply is canonical** (the corrected, promoted story is the review stage's
> output). The skill owner then **applied all three recommended skill fixes (SF-1/2/3)** — the
> review-stage contradiction is now resolved in the skill via a dedicated `validate-and-apply`
> (`APPLY=true`) sub-mode — so v1.16 re-reconciled the PRD to the as-built behaviour (the orchestrated
> review writes the canonical `…review.{n}.{name}.md`, not `.validate.{date}.md`). See the PRD v1.15 and
> v1.16 change-log entries and the "Recommended skill fixes" section below (each SF marked ✅ APPLIED).

> **Scope.** A fresh, full cross-walk of the **current** `/develop-story` skill source against PRD
> **v1.14**, run *after* Review #1 (G1–G17 + D1/D2) was applied as v1.13. Review #1 closed the
> staleness and precision gaps known then; this pass re-reads every `SKILL.md`, `references/*`, and
> the orchestrated sub-skills (`review-story`, `develop`, `qa-story`, `qa-fix`, `finalise`,
> `create-pr`, `commit-changes`) as they stand today and surfaces what the PRD still omits,
> under-specifies, or — in two cases — encodes from a side of a **contradiction that exists inside the
> skill itself**. Review #1's findings are not re-listed.

## Executive Summary

**Verdict: the PRD is structurally excellent and ~93% behaviourally complete — but a small number of
load-bearing control artifacts and one genuine source-skill contradiction must be resolved before it
is a faithful, redeployable spec.**

The headline is **R2-1 / R2-D3**: the source skill is **internally contradictory** about the review
stage. `develop-story` *always* runs `review-story` in **validate mode** (`review-story/SKILL.md:135,
:424`), and validate mode is defined as **read-only, skipping the apply-fixes (Step 9.5) and
status-promotion (Step 10) steps** (`:407`, `:1818`) and writing its report as **`.validate.{date}.md`**
(`:407`, `:1252`, `:1355`) — yet the same skill's *pipeline notes* tell the orchestrated review to
**auto-apply all critical+important fixes and promote the status** (`:1820`; develop-story
`SKILL.md` skill-specific defaults; `develop-pipeline-step-2-review.md:139`), and the orchestrator
then `ls`-es for a **`.review.*.md`** file (`develop-pipeline-step-2-review.md:21,:94`) that validate
mode never writes. The PRD (FR5, via Review #1's G2) encoded the **"modify + promote"** side — which is
almost certainly the *intended* behaviour, because `/develop` needs a corrected, promoted story — but
it inherited the **`.review.{num}.md`** artifact name into the **Resume Artifact Contract**, which the
autonomous path does not actually produce. This needs a recorded ruling **and** a corresponding skill
fix.

Beyond that, two control artifacts are **load-bearing but unspecified** in the same way Review #1's G4
found the implementation-report schema unspecified: the **QA gate file `.gate.{num}.yml` schema**
(R2-2) — the QA loop's exit signal, the resume QA-cycle counter's key, and the waiver contract
(FR28/NFR10) all depend on its fields — and the **finalise DoD verification dimensions** (R2-3) — the
source fans out four structured checks (AC-traceability / security / compliance / docs-changelog) plus
NFR validation, which the PRD collapses to "verify DoD criteria." The remainder are precision and
scoping gaps (status lifecycle's `Cancelled` + QA back-edge, finalise PR-comment idempotency, the
exact QA-loop exit condition, the develop agent's restricted write surface, Jira's no-fallback
transition contract, and a few notes).

| Severity | Count | Meaning |
| --- | --- | --- |
| 🔴 Critical | 3 | Behaviour lost/wrong, or a control artifact unspecified, if redeveloped from the PRD as written |
| 🟠 Important | 6 | Precision/completeness gap; redeveloper must infer, risking drift |
| 🟡 Minor | 6 | Polish, scoping, or internal-consistency cleanup |
| ⚖️ Decision | 1 | A source-skill contradiction the PRD must rule on (paired with R2-1) |

---

## Methodology

Re-read in full and cross-walked against FR0–FR28 / NFR1–NFR10 / CR1–CR6 / State Model / Resume
Artifact Contract / Epic breakdown:

- **Skill spec:** `develop-story/SKILL.md`; every `references/*` step file
  (`develop-pipeline-step-0…8`, `-resume-contract`, `-lite-mode`, `-autonomous-defaults`, `-hooks`,
  `-pause`, `document-status-lifecycle`, `jira-transition-protocol`, the subagent prompts, the `*.sh`
  helpers); `scripts/`.
- **Orchestrated sub-skills (behavioural level):** `create-branch`, `review-story`, `develop`,
  `create-pr`, `qa-story`, `qa-fix`, `finalise`, `commit-changes`.

Every finding below was **re-verified against the actual source file** (path + line) before being
written, not taken from a summary. Findings carry a new `R2-` prefix to avoid collision with Review
#1's `G`/`D` IDs.

---

## Coverage Assessment — what v1.14 already captures correctly (spot-checked)

| Skill area | PRD coverage |
| --- | --- |
| 8-stage spine + Phase 0/-1, step ordering | FR0–FR11 ✅ |
| 2-hook apparatus mapped to native suspend/resume (Review #1 G1) | Integration Approach ✅ |
| Review stage edits + promotes the story (Review #1 G2) | FR5 ✅ *(but see R2-1 — artifact name + skill contradiction)* |
| QA `truncated_count > 0` unconditional halt (Review #1 G3) | FR9 ✅ |
| Implementation-report schema (Review #1 G4) | Integration Approach / NFR7 ✅ |
| Per-stage Resume Artifact Contract (Review #1 G5) | Integration Approach / FR13 ✅ *(but see R2-1 — stage-2 row)* |
| Lite-mode exact thresholds; traceability AC-count precondition | FR3 / FR17 ✅ |
| Develop three-strikes + stall detection + first-iter context | FR6 / FR7 ✅ |
| finalise Document-link re-point to durable branch (Review #1 G9) | FR10 ✅ (verified at `finalise/SKILL.md:807`) |
| PR-body summariser as a 7th analysis agent (Review #1 G10) | FR8 / Story 4.7 ✅ |
| Full autonomous-defaults set inc. retry 1s/2s/4s, qa-planning silent-skip | FR19 / NFR2 ✅ |
| Dual status-field sync (frontmatter + body) | State Model note ✅ *(but enum incomplete — R2-4)* |
| Tracker non-blocking + retry; input-`repoUrl`-keyed detection | FR14–FR16 / CR4 ✅ |
| HALT-snapshot resumability (Review #1 D2) | FR23 / FR26 ✅ |

The PRD is in good shape. The items below are what a redeveloper would still get wrong or have to
guess.

---

## Gap Findings & Task List

### 🔴 Critical

**R2-1 — The orchestrated review's real output is a *validate-mode* report, not a `.review.{num}.md`;
the Resume Artifact Contract names the wrong artifact, and the skill contradicts itself on whether the
review even mutates the story.**
*Skill:* `develop-story` forces `review-story` into **validate mode** every time
(`review-story/SKILL.md:135` "Called programmatically by `develop-story` … always use validate mode";
`:424`). Validate mode writes its report to **`[dir]/story.{epic}.{story}.validate.{date}.md`**
(`:407`, `:459`, `:1252`, `:1355`) — **not** `.review.{n}.{name}.md` (that is the *interactive* mode's
artifact, `:70`, `:1371`, `:1718`). But `develop-pipeline-step-2-review.md` looks for
**`story.{epic}.{story}.review.*.md`** (`:21`, `:94`) and, finding none, logs "did not produce a
review report file" (non-blocking) and proceeds. *PRD:* the **Resume Artifact Contract** stage-2 row
(Integration Approach, ~line 457) asserts the proof-of-completion is
"`story.{epic}.{story}.review.{num}.{name}.md` exists (or a skip was logged)" — an artifact the
autonomous path does not reliably create.
*Task:*
1. Change the stage-2 proof-of-completion in the Resume Artifact Contract from the review-report file
   to the **reliable signal: story status promoted to `Ready for Development`** (the develop stage's
   readiness gate already keys off this; `develop-pipeline-resume-contract` does too). Keep "or a skip
   was logged" as the alternative.
2. State in FR5 that the orchestrated review runs in **validate (non-interactive GO/NO-GO) mode** and
   that the produced report artifact in that mode is `…validate.{date}.md` (so CR6/artifact-existence
   tooling matches reality — see R2-15).
3. See **R2-D3** — this finding also exposes a contradiction the PRD must rule on.

**R2-2 — The QA gate file (`.gate.{num}.yml`) schema is load-bearing but unspecified.**
*Skill:* `qa-story` emits a structured gate YAML (`finalise/SKILL.md:169–172`, qa-gate skill) with
fields the pipeline reads directly: `gate: PASS|CONCERNS|FAIL|WAIVED`, `status_reason`, `top_issues[]`
(`{issue, severity, suggested_action}`), `quality_score` (`100 − 20·FAIL − 10·CONCERNS`),
`nfr_validation` (security/performance/reliability/maintainability), `evidence.trace`
(`ac_covered[]`/`ac_gaps[]`), and `waiver: {active, reason, approver}`. The QA loop's **exit
condition** (R2-7), the **resume QA-cycle counter** (Story 2.4), **finalise's accept/halt decision**
(R2-6), and the **waiver contract** (FR28/NFR10 require `approver` + `reason`) all key off these
fields. *PRD:* `qaStoryAgent` (Story 4.3) "emits a gate result" with no schema; only the
*implementation-report* schema was specified (Review #1 G4). The gate file is the QA loop's control
signal — its shape is exactly as load-bearing.
*Task:* specify the `.gate.{num}.yml` required fields in the PRD (an Integration-Approach subsection or
appendix, paralleling the report-schema), and tie `qaStoryAgent`'s `structuredOutput` (Story 4.3) to
it. Name `gate ∈ {PASS, CONCERNS, FAIL, WAIVED}` and the `waiver.{active, reason, approver}` sub-object
that FR28/NFR10 depend on.

**R2-3 — The finalise DoD verification is a four-dimension parallel fan-out; the PRD collapses it to
"verify DoD criteria."**
*Skill:* `finalise` dispatches **four read-only checks in parallel** — **AC-traceability, security
review, compliance review, docs/changelog** (`finalise/SKILL.md:14`, `:58`, `:298–338`, prompts
`finalise-dod-{ac,security,compliance,docs}-prompt.md`) — each returning structured YAML with an
`overall ∈ {PASS, FAIL, PARTIAL, NEEDS_MANUAL_REVIEW}`, plus **NFR validation** (security /
performance / reliability / maintainability, `:160`, `:177`). The acceptance decision is a matrix over
all of them (`:455–479`). *PRD:* FR10 / Story 4.5 say "verify Definition-of-Done criteria" with no
dimensions named, so a redeveloper cannot reproduce *what* DoD means or that it decomposes.
*Task:* enumerate the DoD verification dimensions (AC-traceability, security, compliance,
docs/changelog, NFR validation) and the accept-if-all-pass decision matrix in FR10, and note finalise
fans them out (the finalise analogue of the analysis-agent roster). Tie each to the four
`finalise-dod-*-prompt` ports.

### 🟠 Important

**R2-4 — Status lifecycle omits `Cancelled` (terminal) and the QA back-edge `Ready for Review → In
Progress`.**
*Skill:* `document-status-lifecycle.md:16–21` defines `Draft → Planned → Ready for Development → In
Progress → Ready for Review → Accepted`, with **`Cancelled` reachable from any non-terminal state**
(`:19`, `:38–44`, `:64`) and an explicit **QA back-edge** `Ready for Review → In Progress` (`:21`,
`:35` — "QA FAIL → qa-fix → re-submit"). *PRD:* CR6 reconciliation #2 / FR5 / the dual-sync State-Model
note enumerate only `Draft → Ready for Development → In Progress → Ready for Review → Accepted`.
(`Planned` is **task-only** per `:59`/`:139`, so correctly omitted from a story workflow — call that
out so it reads as deliberate, not missed.) *Task:* (a) add **`Cancelled`** as a terminal state and
have **FR2's already-complete/terminal halt** treat `cancelled` (not just `Ready for Review`/`accepted`)
as a halt-before-side-effects status; (b) add the **`Ready for Review → In Progress`** back-edge to the
QA loop (FR9) and the dual-sync transition list — qa-fix moves the story back to `In Progress`, which
develop/QA then re-promotes.

**R2-5 — The finalise PR comment must be idempotent (upsert by marker), not a fresh post each time.**
*Skill:* `finalise` posts a **canonical PR comment keyed by `<!-- finalise-canonical-summary -->`**,
searching for an existing comment and **editing it in place** rather than duplicating
(`finalise/SKILL.md:665`, `:693`, `:717–721`, Bitbucket variant `:741`). *PRD:* FR10/FR14 say "post
the full Definition-of-Done body as a PR comment" — on a re-finalise (DoD `{num}` increments) this
would duplicate. *Task:* specify the DoD/finalise PR comment is an **upsert keyed by a stable marker**
(edit-in-place if present), in FR10 and the `TrackerAdapter.postPRComment` contract (FR14).

**R2-6 — finalise's acceptance precondition (QA gate PASS *or* WAIVED; FAIL never accepts) is
unstated.**
*Skill:* acceptance requires the QA gate be **PASS or WAIVED**; a **FAIL gate blocks acceptance even
if manual checks pass** (`finalise/SKILL.md:184`, `:202–205`, `:473–476`; lifecycle `:63` "DoD
checklist passed, QA gate PASS or WAIVED"). *PRD:* FR10 says "missing DoD criteria or a non-accepted
status MUST halt" but never ties acceptance to the gate value. *Task:* state in FR10 that finalise
accepts only when the latest QA gate is `PASS` or `WAIVED` (with a documented `waiver`), and that a
`FAIL` gate forces the halt-with-gaps path regardless of DoD checks.

**R2-7 — The QA-loop exit condition is more precise than "exit on a passing gate."**
*Skill:* exit is **`PASS` *and* no `top_issues`**; **a `PASS` carrying `top_issues`, or `CONCERNS`, or
`FAIL` → run qa-fix** (`develop-pipeline-step-5-6-qa-loop.md:214–215`). *PRD:* FR9 "exit on a passing
gate, otherwise invoke the QA-fix agent" would wrongly exit on a PASS-with-open-issues gate. *Task:*
tighten FR9's exit condition to "`PASS` with an empty `top_issues`" and route `PASS`-with-`top_issues`
(and `CONCERNS`) into the fix branch.

**R2-8 — The develop agent has a restricted story-document write surface; the PRD doesn't constrain
it.**
*Skill:* `/develop` may modify **only** Tasks/Subtasks checkboxes, the **Dev Agent Record**, and
**Status** — and **MUST NOT** touch Acceptance Criteria, Dev Notes, or Testing sections (develop
`SKILL.md` "Authorized Story Updates"). *PRD:* the `reviewAgent` is (correctly) allowed to edit the doc
(FR5), but Story 4.2 / FR6 place no such guard on the `developAgent`, so a port could let develop
rewrite ACs. *Task:* add the develop agent's allowed-sections constraint to FR6 / Story 4.2 (only
Tasks/checkboxes, Dev Agent Record, Status; ACs/Dev-Notes/Testing are read-only to develop).

**R2-9 — The Jira `transitionStatus` contract (ordered candidate lists, no-fallback) is unspecified.**
*Skill:* `jira-transition-protocol.md` (used at create-pr and finalise) matches an **ordered candidate
list** and **MUST NOT fall back** to an unrelated transition: PR-open uses
`["In Review","Code Review","Ready for Review"]` (`develop-pipeline-step-4-create-pr.md`), finalise uses
`["Done","Closed","Resolved"]` (`develop-pipeline-step-7-finalise.md:184`); if none match, **log a skip
and leave the issue's state unchanged**. *PRD:* FR14 lists the transition *names* but not the
ordered-candidate + no-fallback semantics the adapter must implement. *Task:* specify
`TrackerAdapter.transitionStatus` takes an ordered candidate list and never falls back to a
non-matching transition (it logs-and-skips), in FR14 / Story 3.3.

### 🟡 Minor / Scoping

**R2-10 — review-story promotion threshold.** *Skill:* `review-story` promotes to `Ready for
Development` only on **≥8/10 readiness and 0 critical issues** (`document-status-lifecycle.md:60`).
*PRD:* FR5 describes the promote-vs-HALT outcomes without the numeric bar. *Task:* note the ≥8/10 /
0-critical promotion precondition in FR5 (or scope it as a `reviewAgent` instruction detail).

**R2-11 — Test-triage output contract.** *Skill:* `test-failure-triage-prompt.md` returns ≤10 failure
bullets with `truncated_count` and a `cap: 10`, plus `next_file` and a **bias-to-`real`-on-ambiguity**
rule. *PRD:* FR7 / Story 4.7 capture `next_file` and the bias but not the ≤10 cap / truncation. *Task:*
add the cap/truncation to the test-triage agent's schema (Story 4.7) — distinct from FR9's QA-findings
`truncated_count`.

**R2-12 — Resume-detector `blocking_issues → HALT`.** *Skill:* `pipeline-resume-detector-prompt.md`
returns `blocking_issues[]`; non-empty → **HALT pending manual resolution**. *PRD:* FR13 / Story 6.3
describe recommend-stage + artifact re-verification but not the blocking-issues halt. *Task:* add the
`blocking_issues`-non-empty → halt path to FR13.

**R2-13 — Coverage thresholds are target-repo policy, not framework constants.** *Skill:* `/develop`
completion encodes **80%+ overall / 95%+ financial-security** coverage. These are `test-mastra`/syntact
domain policy. *PRD:* silent. *Task:* add an explicit note (Out-of-Scope or FR6) that coverage gates
are **read from the target repo's own config**, not hard-coded into the framework — otherwise a port
risks baking syntact's numbers into a generic tool.

**R2-14 — PRD-internal inconsistency: Phase-0 "analysis agents" vs deterministic tools.** *PRD:* the
Integration Approach (~line 343) calls Phase-0 **story resolution** and **lite-mode + always-load
detection** "read-only analysis agents … dispatched concurrently," but Epic 1 implements them as
deterministic **tools** (Stories 1.2/1.3) and they are absent from the named seven-agent roster
(~line 338). In the source they are Explore subagents; in the Mastra design they are tools. *Task:*
reword line ~343 so the Phase-0 concurrent fan-out is described as deterministic tools (+ the
tracker-poll agent), removing the "analysis agents" mislabel for resolution/lite-mode.

**R2-15 — CR6 artifact-pattern list omits the review/validate artifact.** *PRD:* CR6 enumerates
`.qa/.gate/.bug/.risk/.test-design/.dod` (and notes `.implementation`) but lists neither the
interactive `.review.{n}.{name}.md` nor the validate-mode `.validate.{date}.md` the review stage
produces. *Task:* add the review artifact type(s) to the CR6 pattern list so artifact-existence/skip
tooling (Story 2.3) and the Resume Artifact Contract (R2-1) reference real filenames.

---

## ⚖️ Decision Required (a source-skill contradiction — record a ruling)

**R2-D3 — Does the orchestrated (validate-mode) review *modify and promote* the story, or is it
read-only?**
The current skill asserts **both**, contradictorily:
- **Read-only side:** `develop-story` always uses validate mode (`review-story/SKILL.md:135,:424`);
  validate mode "skip[s] … Steps 9.5 and 10" (`:407`) and "is read-only and never modifies the story
  document" (`:1818`).
- **Modify-and-promote side:** the pipeline notes inside the same skill say the orchestrated review
  must "auto-answer **Yes, apply all critical + important fixes**" (`:1820`) and promote
  `Draft → Ready for Development` (`develop-pipeline-step-2-review.md:139`; the post-review table
  **HALTs if the story is still Draft**, `:121`).

The PRD (FR5, from Review #1 G2) encoded the **modify-and-promote** side — which is the behaviour that
makes the pipeline coherent (`/develop` needs a corrected, promoted document, and the resume gate keys
off the `Ready for Development` promotion). That is very likely the intended design.
*Decision:* **confirm modify-and-promote as canonical** (recommended) and **fix the skill** — either
have `develop-story` use a dedicated "validate-and-apply" mode, or amend validate mode's read-only
clause for the orchestrated path, and reconcile the `.validate.{date}.md` vs `.review.*.md` filename so
the Step-2 lookup matches what is written. Whichever is ruled, record it in FR5 and reconcile R2-1 /
R2-15 accordingly. *(This is a defect in the source skill the user changed; the PRD can only be made
faithful once the skill's review-stage contract is made self-consistent.)*

---

## Suggested sequencing

1. **R2-D3 + R2-1** — get the review-stage ruling first; it determines the FR5 wording, the Resume
   Artifact Contract stage-2 row, and CR6 (R2-15). It also needs a **skill fix**, so flag it back to
   the skill owner.
2. **R2-2, R2-3** — specify the gate-file schema and the DoD dimensions (the two remaining load-bearing
   control artifacts, mirroring Review #1's G4); needed before Epic 4 (agents) and Epic 5 (QA loop)
   implementation.
3. **R2-4, R2-6, R2-7** — fold the lifecycle (`Cancelled` + QA back-edge), finalise accept-precondition,
   and QA exit-condition into FR2/FR9/FR10 in one editing pass.
4. **R2-5, R2-8, R2-9** — idempotent finalise comment, develop write-surface guard, Jira no-fallback
   transition contract.
5. **R2-10 … R2-15** — polish, scoping notes, and the two internal-consistency cleanups.

## Cross-reference

This audit does **not** re-open Review #1's resolved G1–G17 / D1–D2. Where it touches the same
machinery it sharpens it: **R2-1** refines G5 (resume contract), **R2-2/R2-3** are the QA-gate and DoD
analogues of G4 (report schema), and **R2-4** extends G6/G14 (status vocabulary + dual-field sync) with
the two states/edges G6 did not enumerate.

---

## Recommended skill fixes — ✅ ALL APPLIED 2026-06-04 (PRD reconciled in v1.16)

The PRD changes above make the *spec* faithful, but three of the findings exposed **genuine defects or
latent inconsistencies in the source skills themselves**. They were originally described here for
separate action; **the skill owner has since applied all three** (see each SF's status note). The PRD
was then re-reconciled in **v1.16** to match the as-built skill behaviour — most notably that the
orchestrated review writes the canonical `story.{epic}.{story}.review.{n}.{name}.md` (not the
`.validate.{date}.md` the v1.15 PRD provisionally assumed).

### SF-1 (Critical) — Reconcile the review-stage contract (the R2-1 / R2-D3 defect) — ✅ APPLIED

> **Applied:** `review-story` now has a dedicated **validate-and-apply** sub-mode (`MODE=validate` +
> `APPLY=true`, set by `develop-story`/`po`). Standalone `--validate` stays strictly read-only
> (`.validate.{date}.md`); the orchestrated path applies critical+important fixes, promotes
> `Draft → Ready for Development` on a GO, and writes the **canonical
> `story.{epic}.{story}.review.{n}.{story-name}.md`** report — which the Step-2 `…review.*.md` lookup
> finds, eliminating the prior "did not produce a review report file" mislog. `develop-story`
> defaults table, `develop-pipeline-step-2-review.md`, and review-story Steps 9.5/10 were updated to
> match. This is a cleaner resolution than the original suggestion (canonical `.review.{n}` name rather
> than a new `.review.{date}` form). The original recommendation follows for the record:

The skill contradicts itself: `develop-story` always runs `review-story` in **validate mode**
(`review-story/SKILL.md:135,:424`), validate mode is documented **read-only / skips Steps 9.5 & 10**
(`:407`, `:1818`), yet the pipeline notes auto-apply fixes and promote (`:1820`,
`develop-pipeline-step-2-review.md:139`). As written, a strict reader of validate mode would leave the
story un-promoted and `develop` would have nothing to run against.

**Fix (recommended):** give the orchestrated review a coherent **"validate-and-apply"** contract —
e.g. a `review-story --validate --apply` invocation (or an explicit orchestrated-mode clause) that runs
the GO/NO-GO scoring **and** applies critical+important fixes **and** promotes
`Draft → Ready for Development` on a ≥8/10 / 0-critical pass. Then the generic validate mode can keep
its true read-only contract for standalone callers, and the pipeline gets a self-consistent one.
Update the read-only assertion at `:1818` so it no longer claims to apply in the orchestrated path.

**Plus the artifact-name mismatch:** validate mode writes `…validate.{date}.md` (`:407,:1252,:1355`)
but `develop-pipeline-step-2-review.md:21,:94` `ls`-es for `…review.*.md`, so the orchestrator *always*
logs "review-story did not produce a review report file" even on success. Align them — either have the
orchestrated review write `…review.{n}.{name}.md`, or change the Step-2 glob to `…validate.*.md`. (The
Step-2 *gate* correctly proceeds on the **status** promotion, so this only corrupts the logged
report-path today — but it will mislead the resume contract and any audit that trusts the log.)

### SF-2 (Minor) — Add `WAIVED` to the QA-loop exit branch — ✅ APPLIED

> **Applied:** `develop-pipeline-step-5-6-qa-loop.md` now exits on `WAIVED` (with `waiver.active: true`
> + documented reason/approver) alongside `PASS`-with-no-`top_issues` (shared file → story + task).
> Matches finalise's accept-eligible treatment and PRD FR9/FR10. Original recommendation:

`develop-pipeline-step-5-6-qa-loop.md:214–215` exits only on `PASS` with no `top_issues`; **`WAIVED`
is not handled**, so it falls into the `else → qa-fix` branch. finalise, however, treats `WAIVED` as
accept-eligible (`finalise/SKILL.md:202–205,:476`). Today this is latent (autonomous runs never produce
`WAIVED` — there is no human to waive), but a pre-waived gate would wrongly trigger a qa-fix cycle.
**Fix:** add `WAIVED` to the loop-exit condition alongside `PASS`-with-empty-`top_issues`, matching the
finalise contract (and the PRD's FR9/FR10).

### SF-3 (Cosmetic) — Restate the finalise Document-link re-point in the Step-7 orchestration reference — ✅ APPLIED

> **Applied:** `develop-pipeline-step-7-finalise.md` now carries a one-line note that `/finalise`
> re-points the tracker `## Document` link to the durable branch before close/transition, plus a
> matching completion-checklist item (propagated to the develop-task and qa-story/qa-task copies).
> Documentation parity only; no behavioural change. Original recommendation:

The `finalise` skill re-points the tracker Document link to the durable branch
(`finalise/SKILL.md:807`), but `develop-pipeline-step-7-finalise.md` (the orchestration view) never
mentions it. Behaviour is correct (finalise owns the action), but the orchestration reference reads as
if close/board-move are the only finalise tracker effects. **Fix (optional):** add a one-line note to
the Step-7 reference so the orchestrator's documented contract matches what `finalise` actually does —
purely for reviewer/auditor clarity; no behavioural change.

> SF-1 is the only one that blocks a faithful redevelopment from the *skill* (the PRD already encodes
> the intended behaviour). SF-2 prevents a real-but-currently-unreachable wrong branch; SF-3 is
> documentation hygiene.
