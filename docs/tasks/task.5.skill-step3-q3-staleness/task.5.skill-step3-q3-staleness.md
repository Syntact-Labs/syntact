---
id: task.5
title: "Skill bundle fix — remove stale Q3 high-risk-gate text from develop-pipeline step-3"
type: task
category: documentation
priority: Low
status: accepted
created: 2026-06-13
updated: 2026-06-15
completed_date: 2026-06-15
pr_number: 183
assignee: unassigned
estimated_effort_hours: 2
risk_level: low
epic: null
github_issue: 156
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.5, Phase 0)"
---

# Task 5: Skill bundle fix — remove stale Q3 high-risk-gate text

**GitHub Issue**: [#156](https://github.com/Gamaroff/syntact/issues/156)

**Review**: ✅ All Important recommendations from `task.5.review.1.skill-step3-q3-staleness.md` implemented 2026-06-15.

> Detailed implementation guide: [task.5.plan.skill-step3-q3-staleness.md](task.5.plan.skill-step3-q3-staleness.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — finding **F7** (Low), Phase 0.

> **⚠️ Cross-repo task.** The fix is authored in the **skills source repo** (`shared/resources/develop-pipeline-step-3-develop-loop.md`), regenerated via `npm run bundle`, then **re-vendored** into this repo. The `.agents/skills/**/references/*.md` copies in this repo are **AUTO-GENERATED — never hand-edit them**; they carry an explicit `<!-- AUTO-GENERATED — DO NOT EDIT -->` banner. This task doc is tracked here because the vendored copies live here, but the editable change happens in the skills repo.

## 1. Overview

**One-sentence description:** Rewrite the stale high-risk-gate paragraph in the develop-pipeline step-3 reference so it matches step-0's authoritative "No Q3 — qa-planning skip is silent (auto)" contract, then re-bundle and re-vendor so both the develop-story and develop-task copies are consistent.

**Scope:** Documentation/skill-text only. One paragraph (appearing once per orchestrator variant) in a single shared source file. No code, no Mastra workflow, no agent logic — the Mastra port already implements the correct silent-skip behaviour (it follows step-0). This is purely an internal-consistency fix to a human-and-agent-read instruction file.

**Key deliverables:**
1. The high-risk-gate paragraph in `shared/resources/develop-pipeline-step-3-develop-loop.md` (skills repo) rewritten to remove all references to a non-existent **Q3** answer and to the removed **"Pause at that gate"** option.
2. `npm run bundle` run in the skills repo to regenerate the vendored copies.
3. The regenerated `develop-pipeline-step-3-develop-loop.md` re-vendored into this repo, updating **both** auto-generated copies (`develop-story` and `develop-task`).

**Expected outcome:** step-3 and step-0 agree: the pipeline always auto-skips `/qa-planning` and auto-selects "Skip, I've already planned" at the develop skill's high-risk gate, logging the decision — with no reference to an Upfront-Setup Q3 that no longer exists. No agent reading step-3 will look for a Q3 answer that step-0 never collects.

## 2. Motivation

**Current problems:**
1. **Internal contradiction.** `develop-pipeline-step-0-resolve-and-prepare.md:533` states "qa-planning skip is silent — the pipeline always skips `/qa-planning`. Do not prompt for it." and `:573` states "**No Q3** — qa-planning skip is silent." But `develop-pipeline-step-3-develop-loop.md:78` (develop-story) and `:84` (develop-task) still instruct the agent to "Use the Q3 answer from Upfront Setup" and to honour a "Pause at that gate" branch.
2. **References a removed question.** There is no Q3 in the current Upfront Setup question set (step-0's count-check table lists only Q1.x and Q2). An agent following step-3 literally would look for an answer that was never collected.
3. **Risk of divergent behaviour.** If a future maintainer "implements" step-3 as written (restoring an interactive Q3/"Pause at that gate" branch), the pipeline would diverge from the documented silent-skip contract and from the already-correct Mastra port.
4. **Two copies drift together.** Because step-3 is shared by both orchestrators, the stale text is duplicated into both `develop-story` and `develop-task` vendored copies — doubling the surface for confusion until the single source is fixed.

**Benefits of the fix:**
1. step-0 and step-3 tell one consistent story about the high-risk gate (single source of truth restored).
2. Removes a latent trap that could re-introduce an interactive pause the pipeline deliberately removed.
3. Keeps the skill spec aligned with the Mastra implementation it specifies (the port already matches step-0).
4. One source edit fixes both vendored copies via the existing bundle pipeline — no per-copy hand-editing.

## 3. Technical Background

**Current architecture (skill bundling):**
- Canonical skill content lives in the **skills source repo** under `shared/resources/*.md`.
- `npm run bundle` (in the skills repo) copies/vendors shared resources into each consuming skill's `references/` directory and stamps an `<!-- AUTO-GENERATED — DO NOT EDIT. Source: shared/resources/<file>. Regenerate via `npm run bundle`. -->` banner.
- The bundled output is then vendored into **this** repo at `.agents/skills/<skill>/references/`. Because `develop-pipeline-step-3-develop-loop.md` is consumed by both `/develop-story` and `/develop-task`, it appears twice here:
  - `.agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md`
  - `.agents/skills/develop-task/references/develop-pipeline-step-3-develop-loop.md`

**The stale content (current, in both copies):**

> **High-risk gate** (`risk_level: high`): Use the Q3 answer from Upfront Setup. The `/develop` skill presents three options: "Run `/qa-planning` now", "Skip, I've already planned", "Skip, low actual risk". If Q3 = "Skip qa-planning", automatically select **"Skip, I've already planned"** and log it. If Q3 = "Pause at that gate", let the user respond to the develop prompt interactively. Note: …

**The authoritative contract (step-0, already correct):**

> **qa-planning skip is silent** — the pipeline always skips `/qa-planning`. Do **not** prompt for it. Record `"qa-planning: skipped (auto)"` in the Decisions Log. … **No Q3** — qa-planning skip is silent (see paragraph above).

**Target content (target):** the step-3 high-risk-gate paragraph rewritten to drop every Q3 / "Pause at that gate" reference and to state unconditional auto-skip behaviour — automatically select "Skip, I've already planned" (treating any "Skip, low actual risk" option as equivalent), log it, never pause interactively.

**Clarifications:**
- The Mastra port is **not** affected — it already implements silent auto-skip (it follows step-0). No `src/mastra/**` change is in scope.
- The `/develop` skill itself still legitimately *presents* its high-risk gate options when run standalone; step-3 only governs how the **pipeline** auto-answers that gate. The rewrite changes how the pipeline answers, not the develop skill's own UI.

## 4. Scope

**In scope:**
- ✅ Editing `shared/resources/develop-pipeline-step-3-develop-loop.md` in the **skills source repo** (the single editable source).
- ✅ Running `npm run bundle` in the skills repo to regenerate vendored output.
- ✅ Re-vendoring the regenerated file into this repo — updating both the `develop-story` and `develop-task` auto-generated copies.
- ✅ A verification pass confirming no `Q3` / "Pause at that gate" reference remains in any vendored step-3 copy and that step-3 now agrees with step-0.

**Out of scope:**
- ❌ Any change under `src/mastra/**` — the implementation is already correct.
- ❌ Hand-editing the auto-generated `.agents/skills/**/references/*.md` copies (forbidden; they regenerate).
- ❌ Changing the `/develop` skill's own high-risk-gate option set or its standalone behaviour.
- ❌ Re-introducing or redesigning a supervised "pause at high-risk gate" feature (a future Epic 13 gate concern, tracked separately).
- ❌ Auditing every other bundled reference for unrelated staleness (only the F7 paragraph is in scope; opportunistic adjacent fixes are a judgement call for the implementer, not required).

## 5. Breaking Changes

**None — instructional text only.** This task changes guidance an agent reads; it changes no API, schema, file naming, or runtime behaviour. The pipeline already behaves per step-0, so the corrected step-3 *documents the existing behaviour* rather than altering it. No migration path required for any consumer.

## 6. Implementation Plan

> Detailed implementation guide: [task.5.plan.skill-step3-q3-staleness.md](task.5.plan.skill-step3-q3-staleness.md)

### Phase 1: Edit the shared source (skills repo)

- **Risk:** Low
- **Files (skills repo):** `shared/resources/develop-pipeline-step-3-develop-loop.md`
- **Changes:**
  - [ ] Rewrite the **develop-story** high-risk-gate bullet to remove the "Q3 answer from Upfront Setup" and "Pause at that gate" references; state: always auto-select "Skip, I've already planned" (treat "Skip, low actual risk" as equivalent), log `"high-risk gate: auto-skipped qa-planning"` in the Decisions Log, never pause interactively.
  - [ ] Apply the identical correction to the **develop-task** high-risk-gate bullet in the same file.
  - [ ] Sanity-check the surrounding draft/alignment-gate bullets still read correctly after the edit.
- **Dependencies:** none.

### Phase 2: Bundle & re-vendor

- **Risk:** Low
- **Files:** generated `develop-pipeline-step-3-develop-loop.md` → both vendored copies in this repo.
- **Changes:**
  - [ ] Run `npm run bundle` in the skills repo.
  - [ ] Re-vendor the regenerated `develop-pipeline-step-3-develop-loop.md` into this repo at `.agents/skills/develop-story/references/` and `.agents/skills/develop-task/references/` (per the repo's existing vendoring procedure).
  - [ ] Confirm the `<!-- AUTO-GENERATED -->` banner and frontmatter are intact in both copies.
- **Dependencies:** Phase 1.

### Phase 3: Verify consistency

- **Risk:** Low
- **Changes:**
  - [ ] `grep -rn -i "Q3\|pause at that gate" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md` returns **no** matches.
  - [ ] Diff the high-risk-gate paragraph against step-0's silent-skip contract — wording is consistent (both say auto-skip, no prompt).
  - [ ] Confirm no `src/mastra/**` files changed.
- **Dependencies:** Phase 2.

## 7. Files Summary

**Skills source repo (editable source):**
1. ✏️ `shared/resources/develop-pipeline-step-3-develop-loop.md` — rewrite both high-risk-gate bullets (develop-story + develop-task variants).

**This repo (auto-generated — updated only via re-vendor, never hand-edited):**
2. 🔄 `.agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md` — regenerated copy.
3. 🔄 `.agents/skills/develop-task/references/develop-pipeline-step-3-develop-loop.md` — regenerated copy.

**Reference only (read for the canonical contract — not modified):**
- 📖 `.agents/skills/develop-story/references/develop-pipeline-step-0-resolve-and-prepare.md:533,573` — the silent-skip contract the rewrite must match.
- 📖 `docs/development/agent-tooling.md` — the `.agents/` neutral-layer / AUTO-GENERATED vendoring model (source-first rule; never hand-edit generated copies). Consult for the skills-repo location and `npm run bundle` → re-vendor procedure.

**Tracking docs (this repo) — ✅ already completed at doc-creation (2026-06-13):**
4. ✅ `docs/tasks/task-registry.md` — task.5 row added (Next Available Task Number is maintained globally; it has since advanced to 14 as later tasks were created — do **not** reset it).
5. ✅ `docs/development/pipeline-review-remediation-plan.md` — task.5 status set to "📝 Doc created" and a Change Log row appended.

## 8. Testing Strategy

There is no executable code path to test; verification is textual/structural.

**Verification checks (manual + grep):**
- Scope: the rewritten paragraph and its consistency with step-0.
- Actions:
  - `grep -rn -i "Q3" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md` → 0 matches.
  - `grep -rn -i "pause at that gate" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md` → 0 matches.
  - Side-by-side read of step-3 high-risk-gate bullet vs step-0 `:533`/`:573` — wording agrees.
  - `git status src/mastra` → no changes (proves scope discipline).

**Regression guard:**
- `npm test` (this repo's existing spec suite) should remain green — expected trivially, since no source changed; run it once to prove the vendoring touched nothing executable.

**No performance or consumer testing** applies — text-only change.

## 9. Success Criteria

**FUNCTIONAL:**
- [ ] No `Q3` reference remains in any vendored `develop-pipeline-step-3-develop-loop.md`.
- [ ] No "Pause at that gate" reference remains in any vendored `develop-pipeline-step-3-develop-loop.md`.
- [ ] step-3's high-risk-gate guidance states unconditional auto-skip of `/qa-planning`, consistent with step-0 `:533`/`:573`.
- [ ] Both the develop-story and develop-task copies are updated identically (single source → two copies).

**PROCESS / CORRECTNESS:**
- [ ] The edit was made in `shared/resources/...` (skills repo) and the vendored copies were produced by `npm run bundle`, **not** by hand-editing the `.agents/skills` files.
- [ ] The `<!-- AUTO-GENERATED -->` banner and YAML frontmatter are intact in both regenerated copies.

**CODE QUALITY:**
- [ ] `git status src/mastra` shows no changes (scope held to docs/skill text).
- [ ] `npm test` remains green in this repo (no executable regression).

**MIGRATION / TRACKING:** ✅ completed at doc-creation (2026-06-13) — verify still present, do not redo:
- [x] `task-registry.md` row for task.5 added. (The global "Next Available Task Number" is maintained centrally and has since advanced to 14 — do **not** reset it.)
- [x] `pipeline-review-remediation-plan.md` task.5 status updated to "📝 Doc created" with a Change Log entry.

## 10. Risk Assessment

**HIGH RISK:** None.

**MEDIUM RISK:** None.

**LOW RISK:**
1. **Editing the wrong (auto-generated) copy.**
   - Risk: editing `.agents/skills/**/references/...` directly; the change is silently overwritten on the next `npm run bundle`.
   - Probability: Medium · Impact: Low
   - Mitigation: the AUTO-GENERATED banner is explicit; this task doc and plan both call out the source-first rule. Verify the diff lands in `shared/resources/...` in the skills repo.
   - Rollback: re-run bundle from the correct source.
2. **Copies drift (only one variant updated).**
   - Risk: re-vendoring updates develop-story but not develop-task (or vice versa).
   - Probability: Low · Impact: Low
   - Mitigation: Phase 3 grep covers both copies via the `*/references/` glob; success criteria require both updated identically.
   - Rollback: re-run bundle/vendor for the missed copy.
3. **Wording drift from step-0.**
   - Risk: the rewrite introduces new phrasing that subtly disagrees with step-0.
   - Probability: Low · Impact: Low
   - Mitigation: the plan file pins the exact replacement text against step-0's contract; reviewer diffs the two.
   - Rollback: re-edit source, re-bundle.

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 15 min):**
- Triggers: a vendored copy is malformed (broken banner/frontmatter), an unintended file changed, or the new wording is judged inconsistent with step-0.
- Steps:
  1. `git checkout -- .agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md .agents/skills/develop-task/references/develop-pipeline-step-3-develop-loop.md` (revert vendored copies in this repo).
  2. In the skills repo, `git checkout -- shared/resources/develop-pipeline-step-3-develop-loop.md`.
- Validation: `grep` shows the original text restored; `git status` clean.

**PARTIAL ROLLBACK (N/A):** single-paragraph change — no partial state worth preserving.

**FORWARD FIX:**
- When to use: the intent is right but wording needs tightening.
- Approach: re-edit `shared/resources/...`, re-run `npm run bundle`, re-vendor. Cheaper than reverting given the change is one paragraph.

**ROLLBACK TRIGGERS:**
- Critical: vendored file corrupted / wrong files touched.
- Non-critical: wording nitpicks → forward fix.

---

## QA Artifact Locations (created later)

- QA report: `task.5.qa.1.skill-step3-q3-staleness.md`
- Bug reports (if any): `task.5.bug.N.<name>.md`
- Quality gate: `task.5.gate.1.skill-step3-q3-staleness.yml`

## Progress Tracking

- [x] Phase 1 — Edit shared source (skills repo) — `agent-skills` `shared/resources/develop-pipeline-step-3-develop-loop.md`, both gate bullets
- [x] Phase 2 — Bundle & re-vendor — `npm run bundle` in agent-skills, released as v0.15.2, re-vendored via `setup-consumer.sh`
- [x] Phase 3 — Verify consistency — no "Pause at that gate" / "Use the Q3 answer" survive; banner + frontmatter intact in both copies
- [ ] Registry + remediation-plan tracker updated — deferred: `pipeline-review-remediation-plan.md` is maintained on the epic.14 branch; sync task.5 → ✅ Complete there to avoid a cross-branch edit conflict
