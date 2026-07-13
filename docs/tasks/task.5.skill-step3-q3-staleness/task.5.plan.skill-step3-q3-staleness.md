---
id: task.5.plan
title: "Implementation Plan: Skill bundle fix — remove stale Q3 high-risk-gate text"
type: plan
task-ref: task.5.skill-step3-q3-staleness.md
---

# Implementation Plan: Skill bundle fix — remove stale Q3 high-risk-gate text

> Requirements and success criteria: [task.5.skill-step3-q3-staleness.md](task.5.skill-step3-q3-staleness.md)

## Overview

A one-paragraph rewrite (duplicated once per orchestrator variant) in a single shared skills source
file, followed by a bundle + re-vendor so both auto-generated copies in this repo carry the fix. The
goal is to make `develop-pipeline-step-3-develop-loop.md` agree with `develop-pipeline-step-0`'s
authoritative "No Q3 — qa-planning skip is silent (auto)" contract. **No `src/mastra` code changes.**

## Cross-repo map — where each file lives

| File | Repo | Role | Edit it? |
| --- | --- | --- | --- |
| `shared/resources/develop-pipeline-step-3-develop-loop.md` | **skills source repo** | canonical source | ✅ **yes — the only edit** |
| `.agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md` | this repo | auto-generated copy | ❌ no — produced by `npm run bundle` + vendor |
| `.agents/skills/develop-task/references/develop-pipeline-step-3-develop-loop.md` | this repo | auto-generated copy | ❌ no — produced by `npm run bundle` + vendor |
| `.agents/skills/develop-story/references/develop-pipeline-step-0-resolve-and-prepare.md` | this repo | reference contract | 📖 read only (lines 533, 573) |

The vendored copies in this repo each begin with:
`<!-- AUTO-GENERATED — DO NOT EDIT. Source: shared/resources/develop-pipeline-step-3-develop-loop.md. Regenerate via npm run bundle. -->`

## Phase-by-Phase Implementation Guide

### Phase 1: Edit the shared source (skills repo)

**File to modify (skills repo):** `shared/resources/develop-pipeline-step-3-develop-loop.md`

There are **two** high-risk-gate bullets to fix — one under `#### develop-story internal gates`,
one under `#### develop-task internal gates`. They are near-identical; apply the same correction to
both.

**Exact change — develop-story variant (currently the bullet at vendored line 78):**

Before:
```markdown
- **High-risk gate** (`risk_level: high`): Use the Q3 answer from Upfront Setup. The `/develop` skill presents three options: "Run `/qa-planning` now", "Skip, I've already planned", "Skip, low actual risk". If Q3 = "Skip qa-planning", automatically select **"Skip, I've already planned"** and log it. If Q3 = "Pause at that gate", let the user respond to the develop prompt interactively. Note: develop also offers a third option "Skip, low actual risk" — if develop presents this option in the context where Q3 = "Skip qa-planning", treat it as equivalent to "Skip, I've already planned" and select it; do not surface the distinction to the user.
```

After (proposed — keep wording consistent with step-0):
```markdown
- **High-risk gate** (`risk_level: high`): qa-planning skip is silent — the pipeline always auto-skips it (see `references/develop-pipeline-step-0-resolve-and-prepare.md`; there is **no** Q3 in Upfront Setup). The `/develop` skill presents up to three options: "Run `/qa-planning` now", "Skip, I've already planned", "Skip, low actual risk". Always automatically select **"Skip, I've already planned"** (treat "Skip, low actual risk" as equivalent if that is what develop offers) and log `"high-risk gate: auto-skipped qa-planning"` in the Decisions Log. Never pause for the user at this gate.
```

**Exact change — develop-task variant (currently the bullet at vendored line 84):**

Before:
```markdown
- **High-risk gate** (`risk_level: high`): Use the Q3 answer from Upfront Setup. The `/develop` skill presents three options: "Run `/qa-planning` now", "Skip, I've already planned", "Skip, low actual risk". If Q3 = "Skip qa-planning", automatically select **"Skip, I've already planned"** and log it. If Q3 = "Pause at that gate", let the user respond interactively.
```

After:
```markdown
- **High-risk gate** (`risk_level: high`): qa-planning skip is silent — the pipeline always auto-skips it (see `references/develop-pipeline-step-0-resolve-and-prepare.md`; there is **no** Q3 in Upfront Setup). The `/develop` skill presents up to three options: "Run `/qa-planning` now", "Skip, I've already planned", "Skip, low actual risk". Always automatically select **"Skip, I've already planned"** (treat "Skip, low actual risk" as equivalent) and log `"high-risk gate: auto-skipped qa-planning"` in the Decisions Log. Never pause for the user at this gate.
```

> The exact "after" wording is a recommendation, not a contract — the binding requirement is: no `Q3`
> reference, no "Pause at that gate" branch, and semantic agreement with step-0's silent-skip rule.
> Leave the adjacent **Draft status / Draft-Planned status** and **Alignment mismatch** bullets
> untouched.

### Phase 2: Bundle & re-vendor

> **Where the skills source repo lives & how to re-vendor:** see
> [`docs/development/agent-tooling.md`](../../development/agent-tooling.md) — the canonical doc for the
> `.agents/` neutral-layer / AUTO-GENERATED vendoring model (source-first rule; never hand-edit the
> generated copies). If that doc does not yet record the literal skills-repo clone path and the
> `npm run bundle` → re-vendor command sequence, add them there (single source of truth) rather than
> restating them in this task.

**In the skills source repo:**
```bash
npm run bundle
```
This regenerates the vendored output (the consuming skills' `references/` copies) from
`shared/resources/`.

**Re-vendor into this repo** following the procedure in `docs/development/agent-tooling.md` (the same
step that produced the current `.agents/skills/**/references/` tree). The two files that must change here:
- `.agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md`
- `.agents/skills/develop-task/references/develop-pipeline-step-3-develop-loop.md`

Confirm each still opens with its YAML frontmatter (`name:` / `description:`) and the AUTO-GENERATED
banner on line 5.

### Phase 3: Verify consistency

```bash
# 1. No stale references survive in either copy
grep -rn -i "Q3" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md            # expect: no matches
grep -rn -i "pause at that gate" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md  # expect: no matches

# 2. The corrected paragraph is present in both copies
grep -rn -i "auto-skip" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md      # expect: 2 (story + task)

# 3. Scope discipline — nothing under src/mastra changed
git status src/mastra                                                                            # expect: clean

# 4. Cross-check the contract source (read only)
sed -n '533p;573p' .agents/skills/develop-story/references/develop-pipeline-step-0-resolve-and-prepare.md
```

Optionally run `npm test` once to prove the vendoring touched no executable code (suite stays green).

## Key Patterns and References

- **Source-first rule.** Every `.agents/skills/**/references/*.md` with an AUTO-GENERATED banner is
  derived from `shared/resources/<same-name>.md` in the skills repo. Editing the generated copy is
  always wrong — it is overwritten on the next bundle. Confirmed across the repo (e.g.
  `platform-detection.md`, `develop-pipeline-resume-contract.md`, `jira-transition-protocol.md` all
  carry the same banner).
- **Single source → two copies.** `develop-pipeline-step-3-develop-loop.md` is consumed by both
  `/develop-story` and `/develop-task`, so the one source file fans out to two vendored copies. This
  is why F7 appears twice (vendored lines 78 and 84) and why fixing the source resolves both.
- **The contract to match:** `develop-pipeline-step-0-resolve-and-prepare.md`
  - line 533: "qa-planning skip is silent — the pipeline always skips `/qa-planning`. Do **not** prompt for it. Record `\"qa-planning: skipped (auto)\"` in the Decisions Log."
  - line 573: "**No Q3** — qa-planning skip is silent (see paragraph above)."

## Testing Approach

No unit tests — text-only. Verification is the Phase 3 grep/diff set plus a single confirmatory
`npm test` in this repo to show nothing executable moved. The "test" of correctness is structural:
zero `Q3`/"pause at that gate" hits and semantic agreement with step-0.

## Post-implementation tracking edits (this repo)

> ✅ Both already completed at doc-creation (2026-06-13) by `/create-task`. Listed for traceability —
> do **not** redo.

1. `docs/tasks/task-registry.md` — task.5 row added. The **Next Available Task Number** is a global
   counter maintained centrally; it has since advanced to 14 as later tasks were created — do **not**
   reset it to 6.
2. `docs/development/pipeline-review-remediation-plan.md` — task.5 set to "📝 Doc created" in the
   Status Tracker with a Change Log row appended.
