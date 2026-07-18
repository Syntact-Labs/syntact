---
id: task.7
title: "ADR 0002 — skill-to-workflow porting map"
type: task
category: documentation
priority: Medium
status: accepted
created: 2026-06-13
updated: 2026-06-16
completed_date: 2026-06-16
assignee: unassigned
estimated_effort_hours: 4
risk_level: low
epic: null
github_issue: 158
pr_number: 184
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.7, Phase 2)"
---

# Task 7: ADR 0002 — skill-to-workflow porting map

**GitHub Issue**: [#158](https://github.com/Gamaroff/syntact/issues/158)

**Review**: ✅ All recommendations from `task.7.review.1.adr-porting-map.md` implemented 2026-06-16 — readiness 9.2/10, READY TO IMPLEMENT.

> Detailed implementation guide: [task.7.plan.adr-porting-map.md](task.7.plan.adr-porting-map.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — Phase 2, **task.7** (precedes Epic 14). Grounded in finding set F1–F11.
>
> **Relationship to epic.14 Story 1.6:** this task is the **executable vehicle** that authors ADR 0002. [Story 1.6](../../prd/development/prd.pipeline-framework/prd.pipeline-framework.md) of epic.14 (FR8) is the **PRD requirement frame and acceptance gate** over this output — it verifies the ADR against its criteria rather than re-authoring it. The two are intentionally retained; the ADR is produced here, accepted there. Do not duplicate the work.

## 1. Overview

**One-sentence description:** Author `adr.0002.skill-to-workflow-porting-map.md` — an Architecture Decision Record that, for each legacy `/develop-story` *skill* mechanism, records its Mastra-workflow replacement or its deliberate omission, and distils that inventory into a reusable porting template for future `/develop-*` ports.

**Scope:** A single ADR document under `docs/architecture/decisions/`, built on ADR 0001 as the structural template. It has two halves (both in scope, user-confirmed):
- **(A) Inventory** — a mechanism-by-mechanism table mapping each skill-era construct (lock file + `advance-pipeline-lock.sh`, PreCompact/Stop hooks, context-hygiene prose, the Q3/high-risk gate, bug-report artifacts, banners, lite-mode routing, tracker side-effects, etc.) to its Mastra replacement **or** a recorded "deliberately not ported" decision with the reason.
- **(B) Porting template** — the forward-looking distillation: a short, repeatable decision procedure ("for any skill mechanism, classify it as port-as-state / replace-with-engine-feature / omit-as-CLI-scaffolding") that `epic.14` (framework extraction) and `epic.15` (`/develop-task`) consume instead of re-litigating each decision.

**Key deliverables:**
1. `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` — the ADR (Status / Context / Decision / Consequences / References, mirroring ADR 0001).
2. The **Inventory table** (A) — every skill mechanism → Mastra replacement | deliberate omission, each row citing the in-repo evidence (file/epic/ADR/task).
3. The **Porting-template** section (B) — the reusable classification + decision procedure for the next `/develop-*` port.
4. Cross-links wired both ways: ADR 0002 references ADR 0001, the relevant epics (6–13), task.2 and task.3; the remediation plan's Phase 2 + Status Tracker row updated to point at the ADR.

**Expected outcome:** A single source of truth that prevents re-deriving "how does this skill construct map to Mastra?" during epic.14/epic.15. Where ADR 0001 governs *lifecycle & side-effect ownership invariants*, ADR 0002 governs *the skill→workflow translation decisions* — a porting template, not a new design.

## 2. Motivation

**Current problems:**
1. **Porting decisions are scattered and implicit.** The reasoning for *why* each skill mechanism was ported, replaced, or dropped lives across the remediation plan's prose (§Phase 2), epic narratives (6–13), ADR 0001's "non-portable scaffolding" note, and individual commit messages. No one document answers "what is the canonical mapping?".
2. **Re-litigation risk on the next port.** `epic.15` (`/develop-task`) and future `/develop-*` workflows will face the same questions (hooks? locks? Q3 gate? context hygiene? banners?). Without a recorded template, each port re-argues settled decisions — the exact failure mode ADR 0001 was created to prevent for lifecycle invariants.
3. **"Deliberate omission" is invisible.** Several skill mechanisms were *correctly not ported* (PreCompact/Stop hooks, lock files, context-hygiene prose). A reader of `src/mastra/` sees their absence but not the decision — making it look like an oversight rather than an intentional, reasoned omission. ADR 0001 flags the lock/`advance-pipeline-lock.sh` as "explicitly NON-portable" but does not enumerate the rest.
4. **No forward template for the framework extraction.** epic.14 splits pipeline-generic machinery from story-specific composition; it needs a stable reference for which constructs are framework-level (engine-owned) vs descriptor-level vs intentionally absent.

**Benefits of the solution:**
1. **Decisions recorded once.** The mapping is captured in an ADR (the project's canonical decision format), so epic.14/epic.15 cite it instead of reasoning from scratch.
2. **Omissions become explicit, defensible decisions** — each "not ported" carries its rationale, so future readers don't "restore" intentionally dropped CLI scaffolding.
3. **A reusable porting procedure** — the (B) template turns the one-off `develop-story` port into a repeatable method for the next workflow.
4. **Low-cost, high-leverage** — mostly distillation of content that already exists in the plan and epics; the value is consolidation and canonicalisation, not new analysis.

## 3. Technical Background

### Current state (verified 2026-06-13)

| Aspect | Current | Evidence |
| --- | --- | --- |
| ADR directory | One ADR exists | `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` |
| ADR 0001 coverage | Lifecycle & side-effect ownership invariants only | ADR 0001 §Decision (4 invariants); §Consequences flags lock + `advance-pipeline-lock.sh` + PreCompact as "explicitly NON-portable scaffolding" but does not enumerate the rest |
| Porting rationale | Scattered | remediation plan §Phase 2; epic narratives 6–13; commit history |
| Legacy skill source | `.agents/skills` / `.claude/skills` (markdown/bash) | ADR 0001 §Context |
| Mastra port | `src/mastra/{workflows,agents,tools,workspace}/develop-story/` | review verdict: full spine + bounded loops + 4 Epic-13 gates + resume + tracker adapters, 56 specs / 12 harnesses |

> **This task writes documentation only.** It introduces **no** `src/mastra` change. Its "implementation" is the ADR prose itself; correctness = the mapping accurately reflects the shipped port and ADR 0001's invariants.

### Mechanism inventory to capture (the (A) half — source material)

Each row of the ADR's inventory maps a skill mechanism to its disposition. Seed set (refine against the codebase during authoring):

| Skill mechanism | Disposition | Mastra replacement / reason |
| --- | --- | --- |
| Lock file `current_step` + `advance-pipeline-lock.sh` (self-advancing step counter) | **Omit (replaced)** | Engine-owned typed `stateSchema` + workflow graph owns sequencing (ADR 0001 inv. 1; Epic 12) |
| PreCompact / Stop hooks | **Omit** | Durable workflow state + suspend/resume make context-survival hooks unnecessary (Epic 11) |
| Context-hygiene prose (manual "clear context between steps") | **Replace** | Step boundaries / fresh step inputs in the workflow graph |
| `commit-changes` skill self-advance ("pipeline complete") | **Omit (replaced)** | Engine owns "run complete"; commit is a pure deterministic side-effect, single-owned + idempotent (ADR 0001 inv. 1 & 4) |
| Q3 / high-risk gate ("Pause at that gate") | **Omit (silent skip)** | Per step-0: "No Q3 — qa-planning skip is silent." Epic 13 gate system is the future home for a *supervised* variant (task.5 — ✅ complete — fixed the previously-stale step-3 text) |
| Bug-report artifacts (`.bug.N.*.md`) | **Port (as step side-effect)** | Deterministic step I/O in the QA loop, not an agent tool — delivered by **task.3** (ADR 0001 inv. 2 & 4) |
| Workspace file edits ("write code edits") | **Port (as workspace tools)** | FR6-guarded `@mastra/core/workspace` filesystem tools on developAgent/qaFixAgent — delivered by **task.2** |
| Banners / progress prose | **Replace** | Observability spans / structured run telemetry (Epic 11) |
| Lite-mode routing | **Port** | Implemented in the workflow (low-risk path) |
| Tracker side-effects (comment/close/transition/board-move) | **Port (idempotent adapters)** | Single-owned, marker-keyed, idempotent on re-entry (ADR 0001 inv. 4; Epic 8) |
| Resume / re-materialization | **Port (first-class)** | Epic 6 re-materialize gate + Epic 7 artifact-reconstruction tools + Epic 11 |
| Approval gates (Epic 13) | **Port** | Gates suspend *before* irreversible side-effects (ADR 0001 ref; Epic 13) |

### The (B) porting-template classification

The forward half distils the inventory into a 3-way classification the next port applies to any skill mechanism:

```mermaid
flowchart TD
    M[Skill mechanism] --> Q1{Is it CLI/context-survival scaffolding<br/>the durable engine makes unnecessary?}
    Q1 -- yes --> OMIT[OMIT — record as deliberate omission + reason]
    Q1 -- no --> Q2{Does a Mastra engine feature<br/>express it natively?}
    Q2 -- yes --> REPLACE[REPLACE — map to engine feature<br/>state / step boundary / span / gate]
    Q2 -- no --> Q3{Is it real pipeline behaviour<br/>that must survive the port?}
    Q3 -- yes --> PORT[PORT — as deterministic step side-effect<br/>or descriptor-supplied behaviour, per ADR 0001]
    Q3 -- no --> OMIT
```

## 4. Scope

**In scope:**
- ✅ Author one ADR: `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`, mirroring ADR 0001's section structure (frontmatter + Status / Context / Decision / Consequences / References).
- ✅ **(A) Inventory** — complete the mechanism→disposition table, each row citing in-repo evidence (file path, epic, ADR 0001 invariant, or task.2/task.3).
- ✅ **(B) Porting template** — the 3-way classification + decision procedure for future `/develop-*` ports.
- ✅ Cross-references: ADR 0002 → ADR 0001, Epics 6–13, task.2, task.3, task.5; remediation plan Phase 2 + Status Tracker row updated to link the ADR.
- ✅ Update this plan's Status Tracker row (task.7 → Done) + Change Log on merge.

**Out of scope:**
- ❌ **Any `src/mastra` code change.** ADR 0002 records decisions already realised by the shipped port + task.2/task.3; it does not implement anything.
- ❌ **Re-opening settled decisions.** If authoring surfaces a genuine mismatch between the port and a "correct" mapping, record it as a noted follow-up — do not redesign here.
- ❌ **epic.14 / epic.15 design.** The ADR feeds those; it does not pre-empt their `/create-epic` work or the `WorkItemDescriptor` contract design.
- ❌ **task.5's skill-text edit** (the step-3 Q3 paragraph — ✅ now fixed by task.5) — separate cross-repo task; ADR 0002 only *references* the silent-skip contract as the canonical decision.
- ❌ ADR 0001 edits beyond, at most, adding a "See also: ADR 0002" reference line.

## 5. Breaking Changes

**None.** This task adds one new documentation file and a handful of cross-reference links. No code, no API, no runtime behaviour, no existing-doc semantics change (the only edits to existing files are additive cross-reference links and the plan's tracker/change-log rows). No migration required.

## 6. Implementation Plan

> Detailed implementation guide: [task.7.plan.adr-porting-map.md](task.7.plan.adr-porting-map.md)

### Phase 1 — Harvest the source material (Risk: Low)

**Files (read-only):** remediation plan §Phase 2, ADR 0001, epic docs 6–13, task.2 & task.3 docs, `src/mastra/{workflows,agents,tools,workspace}/develop-story/`.

- [ ] Extract the mechanism list from the plan + ADR 0001 "non-portable scaffolding" note.
- [ ] For each mechanism, confirm its disposition against the shipped port (don't assert a mapping you can't point to in code/epic/ADR).
- [ ] Note any mechanism whose mapping is ambiguous → flag for the user, do not guess.

### Phase 2 — Draft the ADR skeleton (Risk: Low)

**Files:** `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` (new).

- [ ] Frontmatter mirroring ADR 0001 (`title`, `status: Accepted` or `Proposed`, `date`, `applies_to`, `tags`).
- [ ] **Status** + **Context** sections (why a porting map; relationship to ADR 0001).
- [ ] **Decision** section scaffold with the two halves: (A) Inventory table, (B) Porting template.

### Phase 3 — Complete the (A) inventory (Risk: Low)

- [ ] Fill the mechanism→disposition table; every row cites evidence (file/epic/ADR/task).
- [ ] Mark each disposition: **PORT** / **REPLACE** / **OMIT**, with a one-line reason.

### Phase 4 — Write the (B) porting template (Risk: Low)

- [ ] The 3-way classification (omit / replace / port) + the decision-procedure flowchart.
- [ ] A short "how epic.15 applies this" paragraph (forward usage).

### Phase 5 — Cross-link & finalise (Risk: Low)

- [ ] **References** section (ADR 0001, Epics 6–13, task.2, task.3, task.5, remediation plan).
- [ ] Add "See also: ADR 0002" to ADR 0001 (single additive line).
- [ ] Update remediation plan Phase 2 + Status Tracker row + Change Log (on merge).
- [ ] `documentation-standards-validator` pass on the new file (naming, frontmatter, structure).

**Dependencies:** None hard. **Recommended ordering:** authored after task.2 and task.3 land (both done) so their dispositions are real, not provisional — satisfied. Can precede epic.14 (it is an input to the framework extraction).

## 7. Files Summary

**Documentation (core deliverable):**
1. ✅ `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` — NEW: the ADR (inventory + porting template).

**Documentation (additive cross-references):**
2. ✅ `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` — MODIFY (minimal): add a "See also: ADR 0002" reference line.
3. ✅ `docs/development/pipeline-review-remediation-plan.md` — MODIFY (on merge): Phase 2 link to the ADR + Status Tracker row (task.7 → Done) + Change Log entry.

**Read-only inputs (no edits):**
- `docs/prd/.../epics/epic.{6..13}.*` (epic narratives), `docs/tasks/task.2.*`, `docs/tasks/task.3.*`, `src/mastra/{workflows,agents,tools,workspace}/develop-story/` — evidence for the inventory rows.

## 8. Testing Strategy

This is a documentation task; "testing" = verification of accuracy and standards compliance, not code.

**Accuracy verification (the core check):**
- Every inventory row's disposition is traceable to a concrete artifact (file path, epic, ADR 0001 invariant, or task.2/task.3). No unsupported "it was replaced by X" claims — the anti-hallucination rule applies.
- The "deliberate omission" rows match the actual *absence* in `src/mastra/` (e.g. no lock file, no PreCompact hook).
- The Q3 silent-skip row matches step-0's contract (the canonical decision), consistent with task.5's fix (✅ merged — step-3 text now agrees with step-0).

**Standards validation:**
- `documentation-standards-validator` on `adr.0002.*.md` — filename uses dots-as-separators + kebab-case, valid YAML frontmatter, correct heading structure (mirrors ADR 0001).
- Markdown links resolve (relative paths to ADR 0001, epics, tasks, plan).
- Mermaid block (the (B) decision flowchart) parses.

**No automated suite involvement:** `npm test` / `tsc` are not exercised — no source changes. (If task.6's CI lands first, the docs-only PR still passes `typecheck`/`lint`/`test` unchanged.)

## 9. Success Criteria

**FUNCTIONAL:**
- [x] `adr.0002.skill-to-workflow-porting-map.md` exists under `docs/architecture/decisions/`, structured like ADR 0001 (Status / Context / Decision / Consequences / References).
- [x] **(A) Inventory** present and complete: every seed mechanism (lock/advance, PreCompact/Stop hooks, context hygiene, commit self-advance, Q3 gate, bug reports, workspace edits, banners, lite mode, tracker side-effects, resume, gates) has a row with a PORT/REPLACE/OMIT disposition and a cited reason.
- [x] **(B) Porting template** present: the 3-way classification + decision procedure for future `/develop-*` ports, with a forward "how epic.15 applies this" note.
- [x] Cross-references wired: ADR 0002 → ADR 0001 + Epics + task.2/task.3/task.5; ADR 0001 gains a "See also" line. _(ADR→plan reference present; the reverse plan→ADR link is deferred to the epic.14 branch — see Phase 5 note.)_

**ACCURACY (replaces "Performance" for a doc task):**
- [x] No inventory claim is unsupported — each disposition cites a real in-repo artifact (anti-hallucination check passed — verified by 2-agent review pre-pass against `src/mastra/`).
- [x] "Deliberate omission" rows correspond to actual absence in `src/mastra/` (lock/advance, PreCompact/Stop hooks, commit self-advance all confirmed absent).

**CODE QUALITY (doc quality):**
- [x] `documentation-standards-validator` checks pass (naming dots+kebab, valid YAML frontmatter mirroring ADR 0001, correct heading structure).
- [x] All relative links resolve; the Mermaid flowchart is fenced and well-formed.
- [x] Prose is decision-record register (records *decisions + reasons*, not a tutorial) — consistent with ADR 0001's voice.

**MIGRATION / TRACKING:**
- [ ] Remediation plan Status Tracker row (task.7) → ✅ Done; Phase 2 links the ADR; Change Log appended on merge.
- [ ] If synced, the GitHub/Jira issue is closed on merge.

## 10. Risk Assessment

**LOW RISK (this is a documentation task; no runtime surface):**

1. **Inaccurate mapping (asserting a disposition the port doesn't actually implement).**
   - Risk: an inventory row claims "replaced by X" when the port did something else (or didn't address it).
   - Probability: Low–Medium; Impact: Medium (a wrong ADR misguides epic.15).
   - Mitigation: every row must cite a concrete artifact; verify each disposition against `src/mastra/` and the epic/ADR/task it claims. `review-task` / `qa-task` grade against the §9 accuracy criteria.
   - Rollback: edit the row; the ADR is prose, trivially correctable.

2. **Scope creep into redesign.**
   - Risk: authoring surfaces a "the port got this wrong" debate and the ADR drifts into proposing new design.
   - Probability: Low; Impact: Medium (turns an S task into an open-ended one).
   - Mitigation: §4 out-of-scope is explicit — record genuine mismatches as noted follow-ups, do not redesign. The ADR records *decisions already made/realised*, plus the reusable template.
   - Rollback: cut the redesign content; file a follow-up task.

3. **Staleness vs. task.5 — ✅ RESOLVED (2026-06-16).**
   - Original risk: the Q3 row could contradict the then-stale step-3 skill text task.5 was fixing.
   - Resolution: task.5 merged (PR #183; agent-skills v0.15.2 re-vendored) — the step-3 text now agrees with step-0's "No Q3 — silent skip" contract, so the contradiction no longer exists. The ADR cites step-0 as canonical and references task.5 as the completed fix.

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 15 min):**
- Triggers: the ADR is materially inaccurate or causes confusion in epic.14/epic.15 planning.
- Steps: revert the single, self-contained docs PR (one new file + a few additive cross-reference lines).
- Validation: `git status` clean; no source files touched; nothing else depends on the ADR at merge time.

**PARTIAL ROLLBACK (< 15 min):**
- When: only the (B) porting-template half is contested but the (A) inventory is sound.
- Steps: drop the (B) section, keep the inventory, file the template as a follow-up.

**FORWARD FIX:**
- When: a single inventory row is wrong or a link is broken.
- Approach: patch the ADR forward — no revert needed (prose, zero runtime risk).

**ROLLBACK TRIGGERS:**
- Critical: none possible (no runtime surface).
- Non-critical: a wrong disposition, broken link, or wording — fix forward.

---

## Progress Tracking

- [x] Phase 1 — harvest source material (mechanism list + verified dispositions — confirmed against `src/mastra/` by 2-agent review pre-pass)
- [x] Phase 2 — ADR skeleton (frontmatter + Status/Context/Decision scaffold, mirrors ADR 0001)
- [x] Phase 3 — (A) inventory table complete, every row cited with file-level evidence
- [x] Phase 4 — (B) porting template + decision flowchart
- [x] Phase 5 — cross-links + ADR 0001 "see also" + standards validation done; **remediation-plan tracker row deferred to the epic.14 branch** (where the plan is maintained) to avoid a cross-branch conflict
- [ ] QA review (`/qa-task`) — gate decision
- [ ] DoD accepted (`/finalise`)

## QA Artifacts (created by QA)

- QA report: `task.7.qa.{number}.adr-porting-map.md`
- Bug reports (if any): `task.7.bug.{N}.{name}.md`
- Quality gate: `task.7.gate.{number}.adr-porting-map.yml` (co-located in this directory)

## Next Steps

This skill produced documentation only. To implement, invoke
**`/develop-task docs/tasks/task.7.adr-porting-map/task.7.adr-porting-map.md`** as a separate step
(full cycle, user-confirmed — exercises the pipeline as a dogfood and gates the ADR's accuracy against
the codebase). The work is low-risk prose, so the pipeline may route it to **lite mode**; the §9
**accuracy** criteria are the substantive gate. task.2 and task.3 have landed, so the bug-report and
workspace-edit dispositions are real (not provisional). This ADR is an input to **epic.14** (framework
extraction) and **epic.15** (`/develop-task` pipeline) — land it before that planning where practical.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (`task.7.gate.1.adr-porting-map.yml`, 96/100)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** functional (4/4), accuracy (2/2), code-quality (3/3) met
- ✅ **Deliverable:** `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` — (A) inventory + (B) porting template, mirrors ADR 0001
- ✅ **Accuracy:** every disposition cites a real in-repo artifact; OMIT rows match real absence (verified against `src/mastra/` by 2-agent pre-pass)
- ✅ **Standards:** naming/frontmatter/structure, links resolve, Mermaid well-formed
- ⚠️ **Security / Compliance:** N/A — documentation-only, no code/runtime surface
- ✅ **PR:** #184 → develop; review.1 READY (9.2/10); QA cycle 1 PASS

**Deferred (by design):** remediation-plan tracker row (task.7 → Done) + Phase 2 ADR link handled on the epic.14 branch (avoids cross-branch conflict).

**Task marked as ACCEPTED on:** 2026-06-16

**Detailed Verification Log:** see `task.7.dod.1.adr-porting-map.md`.

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-13 | Task created from remediation plan (Phase 2, task.7). Decisions (user-confirmed): ADR scope = **Both (A) inventory + (B) porting template**; implementation path = **full `/develop-task` cycle**. ADR 0001 is the structural template; task.2/task.3 dispositions are real (both Done). Effort 4h, priority Medium, risk Low. Registry → next task #8. |
| 2026-06-16 | Interactive review (`/review-task`) — readiness **9.2/10, READY TO IMPLEMENT** (report `task.7.review.1.adr-porting-map.md`). Two-agent codebase pre-pass confirmed all 6 PORT/REPLACE dispositions against `src/mastra/` and all 3 OMIT absences; no hallucinations. Applied: refreshed ~5 stale task.5 references and marked Risk #3 (staleness vs task.5) **RESOLVED** (task.5 merged this session). Status `📋 Planned` → `✅ Ready for Development`. |
| 2026-06-16 | `/develop-task` pipeline run 1 (report `task.7.implementation.1.adr-porting-map-initial-run.md`): branch `feature/task.7.adr-porting-map` ← `task/7`; review skipped (already reviewed); **authored `adr.0002.skill-to-workflow-porting-map.md`** + ADR 0001 See-also; PR [#184](https://github.com/Gamaroff/syntact/pull/184) → develop; QA cycle 1 **PASS (96/100)**; **finalise → accepted** (DoD `task.7.dod.1.adr-porting-map.md`). Status `Ready for Review` → `accepted`. |
| 2026-06-16 | **Editorial fix during epic.14 Story 14.6 acceptance** (commit `2826b3f`, report `story.14.6.review.2.adr-porting-map.md`): the gate's ground-truth run found ADR 0002's Evidence column citing **pre-extraction paths** — epic.14's relocation (#166/#167/#168) moved the modules into `src/mastra/pipeline/`, so 8 of 12 rows no longer resolved. Refreshed those 8 rows to the post-extraction `pipeline/` paths (**citations only — no disposition changes**); all 16 paths now resolve. ADR decision and dispositions unchanged. Story 14.6 then accepted (gate PASS). |
</content>
