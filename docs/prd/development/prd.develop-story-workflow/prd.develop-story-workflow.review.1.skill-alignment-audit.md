---
title: PRD ↔ /develop-story Skill Alignment Audit
domain: development
feature: develop-story-workflow
type: review
of: prd.develop-story-workflow.md
prd_version_reviewed: 1.12
status: Resolved
resolved_in_prd_version: 1.13
resolved: 2026-06-04
created: 2026-06-04
author: gamaroff@gmail.com
---

# PRD ↔ `/develop-story` Skill Alignment Audit (Review #1)

> **✅ Resolved in PRD v1.13 (2026-06-04).** All 17 gap findings (G1–G17) and both decision rulings
> (D1, D2) below were applied to `prd.develop-story-workflow.md`. Rulings: **D1 → confirm the autonomous
> default** (qa-fix picks and records an approach; halt-on-ambiguity is opt-in via `qa-clarifications`);
> **D2 → preserve the halt snapshot** (a default HALT stays resumable-from-halt-step; FR23/FR26
> reconciled). See the PRD v1.13 change-log entry for the per-finding mapping.

## Executive Summary

**Verdict: structurally strong, functionally near-complete — close 5 Critical and 9 Important gaps
before the PRD is implementation-ready.**

The PRD (`prd.develop-story-workflow.md`, v1.12) is a high-quality brownfield spec. It correctly
captures the 8-stage spine, the state model (a faithful port of the lock file), the durability /
resume design (Mastra `suspend`/`run.resume` replacing the hook apparatus), the multi-repo
provisioning model (Phase -1 + per-`runId` working dirs), the tracker adapter, and the optional HITL
gate registry (FR24–FR28). The **branch-naming standardization** the user requested has already been
applied as part of this work (Part A): `git-strategy.md` (now v3.1), the PRD, `naming-conventions.md`,
and `documentation-standards.md` all use `feature/epic.{n}.{name}`, matching the source skill — so
there is no longer any branch-naming divergence to reconcile.

What remains is **behavioural completeness**: the PRD was last authored (Jun 1) before the most recent
skill changes (Jun 3), and a full cross-walk of the current `SKILL.md` + every `references/*` step
file + the `scripts/` against the PRD's FR/NFR/CR set surfaced a set of behaviours the PRD either omits
or under-specifies. The most consequential is a **staleness defect introduced by the recent skill
change** — the PRD still describes a "3-hook" apparatus including `PostToolUse`, which the user removed
(the skill now has 2 hooks). The rest are precision gaps: behaviours the redeveloper would have to
infer or would silently lose (the review stage *edits* the story doc; the implementation-report
template and the per-step resume contract are unspecified; `qa-fix` has a 4th HALT condition).

Two items are **intentional divergences** where the PRD deliberately changes the skill's behaviour;
both deserve an explicit recorded decision rather than silent encoding (see *Decisions Required*).

| Severity | Count | Meaning |
| --- | --- | --- |
| 🔴 Critical | 5 | Behaviour would be lost or wrong if redeveloped from the PRD as written |
| 🟠 Important | 9 | Precision/completeness gap; redeveloper must infer, risking drift |
| 🟡 Minor | 3 | Polish / explicit-scoping |
| ⚖️ Decision | 2 | Intentional divergence needing a recorded ruling |

---

## Methodology

Compared, in full:

- **Skill spec:** `.agents/skills/develop-story/SKILL.md`, every file under `references/`
  (`develop-pipeline-step-0…8`, `-autonomous-defaults`, `-hooks`, `-pause`, `-resume-contract`,
  `-lite-mode`, `document-status-lifecycle`, `jira-transition-protocol`, the subagent prompts, the
  `*.sh` helpers), and `scripts/` (`install-hooks.sh`, `on-precompact.sh`, `on-stop.sh`).
- **Orchestrated sub-skills (behavioural level):** `create-branch`, `review-story`, `develop`,
  `create-pr`, `qa-story`, `qa-fix`, `finalise`, `commit-changes`.
- **PRD:** `prd.develop-story-workflow.md` (v1.12, FR0–FR28 / NFR1–NFR10 / CR1–CR6 / state model /
  epic breakdown) and the companion `prd.diagram.1.develop-story-workflow.md`.

Each finding names the skill source, the PRD section/FR to change, and a severity. Branch naming is
excluded — it was fixed directly (Part A); see the PRD v1.12 change-log entry.

---

## Coverage Assessment — what the PRD already captures correctly

| Skill area | PRD coverage |
| --- | --- |
| 8-stage spine + Phase 0/-1 ordering | FR0–FR11 ✅ |
| State model (lock-file port + repo/workspace/auth/approval fields) | State Model ✅ (superset) |
| Story-ref resolution (path/dir/bare/issue/Jira) + already-complete halt | FR2 ✅ |
| Lite vs standard detection + lite QA routing | FR3, FR17 ✅ (thresholds imprecise — see G12/G13) |
| Bounded develop loop (MAX_ITER=5) + stall detection + first-iter context | FR6 ✅ |
| Test-failure triage (classify real/flaky/unrelated) | FR7 ✅ (3-strikes missing — G8) |
| Bounded QA loop (≤5) + empty-diff & PR-diverged halts | FR9 ✅ (4th halt missing — G3) |
| Finalise: DoD verify, promote `accepted`, DoD body to PR (both modes) | FR10 ✅ (link re-point missing — G9) |
| Durability via native suspend/resume + re-materialize-on-resume | FR12/FR12a/FR13 ✅ |
| Lock file → per-`runId` isolation | FR22 ✅ |
| Provider-agnostic tracker adapter + auto-detection (rekeyed to `repoUrl`) | FR14/FR15/CR4 ✅ |
| Per-run credentials + sandbox isolation | NFR8/NFR9 ✅ |
| Optional HITL gates (review/QA clarifications, pre-finalise, on-halt) | FR24–FR28 ✅ |
| Always-load context set (`skills-config.yaml` → concept-doc default) | FR20 ✅ |
| Git-strategy compliance (branching/commits/PR) | CR5 ✅ (now aligned, Part A) |
| Conforming-`docs/`-tree + artifact naming | CR6 ✅ |

---

## Gap Findings & Task List

### 🔴 Critical

**G1 — "3-hook" / `PostToolUse` references are stale.**
*Skill:* `references/develop-pipeline-hooks.md` now documents **two** hooks (`PreCompact`, `Stop`); the
`PostToolUse:Skill` auto-advance hook was removed (it mis-fired because the Skill tool runs inline and
there is no skill-*completion* event). *PRD:* the Enhancement Description and Integration Approach say
"lock-file + **3-hook** resume apparatus" and list "the **PreCompact/Stop/PostToolUse** hooks" (≈
lines 91, 148, 369).
*Task:* replace "3-hook" → "2-hook" and drop `PostToolUse` everywhere it appears. Optionally note the
two hooks are a Claude Code harness concern with **no Mastra equivalent** (durability is native via
`suspend`/`run.resume`), which the PRD's mapping already covers.

**G2 — The review stage *edits* the story document; the PRD only describes reviewing it.**
*Skill:* `develop-pipeline-step-2-review.md` + `SKILL.md` skill-specific defaults — review-story
auto-answers "**Yes, apply all critical + important fixes**" (Step 9.5) and "**Yes, update status**" to
`Ready for Development` (Step 10) when READY; HALTs when NEEDS REVISION / REQUIRES REWORK. The story
file is **mutated** so develop runs against a corrected doc. *PRD:* FR5/FR19 describe producing a
review report and promoting status, but never state that the review agent **applies fixes to the story
document** before develop.
*Task:* extend FR5 (and the `reviewAgent` description in the agent list) to state the review agent
applies critical+important corrections to the story doc and promotes Draft→Ready for Development, with
HALT on rework — i.e. the stage's output is a corrected, promoted story, not just a report.

**G3 — `qa-fix` "too many findings" HALT is missing from FR9.**
*Skill:* `qa-fix` HALTs unconditionally when the findings ingest returns `truncated_count > 0` (more
findings than can be handled in one pass). *PRD:* FR9 lists only three halt conditions (empty-diff,
PR-diverged, 5-cycle cap).
*Task:* add a **fourth** halt condition to FR9: QA findings exceed the single-pass budget
(`truncated_count > 0`) → HALT with an "issues exceed one-pass capacity" escalation.

**G4 — The implementation-report template is unspecified.**
*Skill:* `develop-pipeline-step-0-resolve-and-prepare.md` §0e defines a concrete report schema:
header (filename / run number / started / status), **Pipeline Configuration** table, **Pipeline
Progress** table (8 rows: Status / Required Artifacts / Notes / Subagent-summary ref), **Decisions
Log**, **Issues Log**, **QA Iteration History**, and a **Completion** section (Finished / Final Status
/ Branch / PR / QA Iterations / DoD Summary). *PRD:* refers to an "implementation-report-equivalent /
audit report" (NFR7, Integration Approach) and `state.reportPath` but never specifies its required
sections — so the redeveloper cannot reproduce it.
*Task:* add a PRD subsection (or appendix) specifying the report's required sections, and tie it to the
deterministic report tool that appends at each stage transition. This is the human-facing audit trail
(NFR7) and the primary recovery artifact, so its shape is load-bearing.

**G5 — The per-step resume artifact contract is unspecified.**
*Skill:* `develop-pipeline-resume-contract.md` maps **each step → the artifact that proves it
completed** (branch exists; review report exists; story checkboxes/status; PR open; gate file `{num}`;
DoD file; final commit), used to re-verify ✅ steps before skipping them on resume. *PRD:* FR13 says
"deterministically re-verify the artifacts of completed stages" but lists no contract.
*Task:* add the per-stage artifact-verification table to FR13 (or an appendix) so resume re-verifies
against the re-materialized clone deterministically. Note QA-cycle count is reconstructed from the
`{num}` in CR6 artifact names (`*.gate.{num}.*`).

### 🟠 Important

**G6 — Full status vocabulary the gates depend on.** *Skill:* `document-status-lifecycle.md` —
`Draft → Ready for Development → In Progress → Ready for Review → Accepted`, with both frontmatter
(lowercase-kebab) and body (Title Case) kept in sync. Gates key off all five (esp. **Ready for
Development** as the post-review target and **In Progress** during develop). *PRD:* FR2/FR5 mention
only `Draft`/`Ready for Review`/`accepted`; CR6 reconciliation #2 calls the intermediates
"illustrative." *Task:* enumerate the full status set the gates read, and name `Ready for Development`
as the explicit post-review promotion target in FR5.

**G7 — Step 2 skip matrix nuance.** *Skill:* the skip decision is a matrix of *status × review-report
exists* (e.g. `Ready for Development` **with no** review report → still run review). *PRD:* FR5
collapses this to "skip if status past Draft AND review artifact exists." *Task:* capture the matrix so
a promoted-but-unreviewed story is still reviewed.

**G8 — Develop 3-strikes test-failure escalation.** *Skill:* `/develop` halts after repeated
(three-strikes) test failures within an iteration. *PRD:* FR7 covers triage *classification* but not
the in-iteration failure-escalation threshold. *Task:* add the bounded retry/escalation to FR6/FR7.

**G9 — Finalise re-points the tracker Document link.** *Skill:* `finalise` re-points the tracker
issue's Document link to the durable branch (`develop`/default) on acceptance. *PRD:* FR10 omits it.
*Task:* add Document-link re-pointing to FR10's finalise tracker operations.

**G10 — PR-body generation mechanism is unnamed.** *Skill:* `create-pr` dispatches a diff→PR-description
summariser subagent (`pr-body-summariser-prompt.md`) to render the PR body from the diff per the
template (with `Closes #N`). *PRD:* FR8 says the description "follows the PR template" but names no
agent/tool to produce it. *Task:* add a PR-body summariser to the analysis-agent roster (the list has
6; this is a 7th) or as a deterministic tool, and reference it from FR8.

**G11 — Autonomous-defaults reconciliation.** *Skill:* `develop-pipeline-autonomous-defaults.md`
(shared table) + the `SKILL.md` skill-specific defaults encode the full default set: qa-planning
**silent skip** (no Q3), tracker retry **3× backoff (1s/2s/4s)**, lowercase canonical `accepted`,
review fix-apply + promotion, alignment "align code to document," draft-gate auto-yes, lite directive.
*PRD:* FR19 captures a subset. *Task:* reconcile FR19 against the full autonomous-defaults table so no
default is dropped in the port.

**G12 — Lite-mode precise thresholds.** *Skill:* lite = `risk_level` low/absent **AND** `< 3` Tasks
**AND** single-module scope (all three). *PRD:* FR3 lists the signals without thresholds. *Task:* state
the exact thresholds in FR3.

**G13 — Traceability-mapper preconditions.** *Skill:* the mapper runs only when **standard mode AND**
the story has an Acceptance Criteria section **AND `> 2` ACs**. *PRD:* FR17 mentions only the lite-mode
skip. *Task:* add the AC-count precondition to FR17.

**G14 — Dual status-field sync.** *Skill:* every status change updates **both** frontmatter
(lowercase-kebab) and body `Status:` (Title Case); finalise enforces it. *PRD:* not stated as a
cross-cutting rule. *Task:* note the dual-field sync requirement (applies to FR2/FR4/FR5/FR10 status
writes).

### 🟡 Minor

**G15 — Signal-Work-Started default Priority value.** *Skill:* sets GitHub board Priority to **P2
(Medium)** when unset. *PRD:* FR4/FR14 say "set a default Priority" without a value (PRD already
self-flagged this). *Task:* specify the default (P2/Medium) or state it is tracker-configurable.

**G16 — Pause/suspend tracker notice.** *Skill:* the `PreCompact` hook posts a "Pipeline Paused"
PR/issue comment before compaction. *PRD:* the suspend model (FR12) + non-blocking tracker (FR16) cover
durability but not surfacing a pause notice. *Task:* note an **optional, non-blocking** "suspended"
tracker comment on `suspend()` (consistent with FR16), or explicitly scope it out.

**G17 — Sprint-Review artifact.** *Skill:* `finalise` also generates a Sprint Review summary
(`sprint-review-summary.md`). *PRD:* not mentioned. *Task:* decide in/out of scope; if out, state so
explicitly under Out-of-Scope (parallels the existing eval-harness exclusion).

---

## ⚖️ Decisions Required (intentional divergences — record a ruling)

**D1 — `qa-fix` ambiguity: autonomous vs halt-by-default.**
*Skill default* (no gate): qa-fix **HALTs** on ambiguous findings (Step 2a — multiple options /
unclear priority / vague recommendation) and asks the human. *PRD:* FR28 makes ambiguity a *suspend*
**only** when the `qa-clarifications` gate is set; with the gate unset (default) the QA loop is "fully
autonomous." This **changes the default**: where the skill stops and asks, the PRD proceeds.
*Decision:* confirm the autonomous default (qa-fix picks an approach and records it) **or** restore
halt-by-default on ambiguity. Whichever is chosen, state it explicitly in FR28/FR19.

**D2 — HALT resumability: teardown vs preserved halt-snapshot.**
*Skill default:* on terminal HALT, writes `develop-pipeline.last-halt.json` and the next invocation
offers "Resume from {halt_step}" or "Start fresh." *PRD:* FR23 tears down the per-run working dir on
HALT by default; a halted run is resumable **only** when the `on-halt` gate is set (FR26, which
suspends instead of terminating). So a default HALT under the PRD is **not** resumable without
re-running from Phase -1.
*Decision:* confirm whether a default HALT should preserve resume context (persist a halt snapshot /
skip working-dir teardown so re-materialize-on-resume can pick up), or accept teardown-on-HALT as the
intended simplification (resumability is opt-in via `on-halt`). Reconcile FR23/FR26 with the ruling.

---

## Cross-reference: PRD's own open items

The PRD already self-flags ~11 staleness/placeholder items (Story 1.5 follow-up spike sequencing,
`mastra api` resume verb, remote-sandbox scoping, traceability output shape, DoD template, board
Priority value, report-exclusion tooling, stall-detection metric, surface-map sampling, resume-detector
algorithm, Checklist Results placeholder). This audit does **not** re-list those except where they
overlap: **G4** (report/DoD template), **G5** (resume-detector/artifact contract), **G15** (Priority
value). Close those here; the remainder are tracked by the PRD's Checklist Results / architecture
handoff.

---

## Suggested sequencing

1. **G1** (stale hooks) — quick correctness fix; do first.
2. **G4, G5** (report template + resume contract) — needed before Epic 1/6 implementation; they define
   reproducible artifacts.
3. **G2, G3, G6–G14** — fold into the relevant FRs in one editing pass.
4. **D1, D2** — get a ruling, then encode into FR28/FR23/FR26.
5. **G15–G17** — polish / explicit scoping.
