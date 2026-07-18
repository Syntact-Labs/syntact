# Story Review Report: Story 14.3 — Extract `pipeline/tracker` + `pipeline/gates` + `pipeline/loops` (move-only)

**Reviewed:** 2026-06-15
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD
> **Implementation Status**: ✅ All recommendations implemented — 2026-06-15

---

## Executive Summary

Story 14.3 is a high-quality, unusually precise move-only relocation story whose file inventory and intra-module import claims verify exactly against the current codebase. The single material finding is an **incomplete consumer enumeration in Task 4**: seven genuine importers of the moved files (four reaching `auth/`, two reaching `resume-gate-decision`, one reaching `qa-loop-check`) were not listed — and three of them are runtime `.ts`-extension imports, which intersects the story's own headline `.ts`-preservation risk. All findings have been applied to the story.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered (apply scope; output format)
**Implementation Readiness:** 8.5/10
**Recommendation:** READY TO IMPLEMENT (post-fix)

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: How should the review fixes be applied to the story document?**
- **User Decision:** Apply Important + Optional.
- **Impact:** Task 4 completed with the 7 missing consumers (`.ts`-runtime ones flagged), Scope Partition note corrected, stale `56`→`57` spec count and `~25`→`~30` consumer-count refreshed, `[Source]` line refs corrected.

**Q2: Output format — saved report or inline action plan?**
- **User Decision:** Save report file.
- **Impact:** This `story.14.3.review.1.…md` report generated alongside the story.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes incl. Testing + Manual Testing Steps, Change Log, QA Handoff, QA Report, Bug Reports). Filename follows `story.{epic}.{story}.{name}.md` with DOT separators. Title uses canonical form. No unfilled placeholders in core sections (the `[Date]`/`[Name]` tokens in QA Handoff are template-expected, developer-filled at handoff). `github_issue: 167` present and body cross-reference link `[#167]` consistent.

No issues.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story implements the third code slice of Epic 14's extraction chain (14.1 state → 14.2 workspace/tools → **14.3 tracker/gates/loops** → 14.4 factory → 14.5 agents). ACs map cleanly to the epic's `pipeline/tracker|gates|loops` deliverables. The Scope Partition correctly defers story-flavoured composition (payload builders, loop body steps, `.dountil` wiring) to 14.4/14.5 and the two judgment calls (`auth/` placement, `loop-audit-agent`) are documented with alternatives-considered rationale. Dependencies on 14.1 + 14.2 are declared in frontmatter and verified merged (`pipeline/state`, `pipeline/workspace`, `pipeline/tools` all present).

No issues.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Direct codebase verification confirmed every structural claim:

- **AC1 inventory** — `tools/develop-story/tracker/` holds exactly the 12 modules (8 with specs) named; `tools/develop-story/auth/` holds the `git-auth`/`secret-backend` pair (+specs). Targets `pipeline/tracker/` correctly do not exist yet.
- **AC2 inventory** — all 7 gate modules (5 with specs) + 3 moving harnesses present in `workflows/develop-story/`; `resume-gate-decision`(+spec) in `steps/`; staying payload builders present.
- **AC3 inventory** — `develop-loop-check`(+spec), `qa-loop-check`(+spec) in `steps/`; `loop-audit-agent.ts` in `agents/develop-story/`. `tracker-poll-agent` confirmed STAY.
- **Intra-module imports** — verified exact, including the `.ts` extensions the story flags: `resolve-tracker → './creds.ts' + './tracker-adapter'`; `tracker-hooks → './with-retry.ts' + './resolve-tracker.ts' + './tracker-adapter'`; `publish-tracker-adapter → './resolve-tracker.ts' + './tracker-adapter'`; `develop-loop-check → '../../../tools/develop-story/story-status.ts'`. `qa-loop-check.ts` confirmed relative-import-free.

#### Optional

- **Stale `[Source]` line numbers:** `develop-story-workflow.ts:23-27` → actual imports at lines 31/34; `index.ts:16,40` → actual 20/57. Trivial citation drift; corrected in the applied fix.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (now resolved)

#### Important — Task 4 consumer enumeration was incomplete

Task 4 is the operative checklist a developer follows to re-path import sites; for a move-only story it is the highest-risk surface. Codebase grep found **seven genuine importers of moved files not listed**:

| Missed consumer | Imports (moved file) | Kind |
|---|---|---|
| `pipeline/tools/commit.ts` | `GitCredential` ← `auth/git-auth` | type-only |
| `pipeline/tools/commit-push-tool.ts` | `GitCredential` ← `auth/git-auth` | type-only |
| `pipeline/tools/commit.spec.ts` | `toAuthenticatedUrl` ← `auth/git-auth.ts` | **runtime `.ts`** |
| `pipeline/workspace/provision.spec.ts` | `toAuthenticatedUrl` ← `auth/git-auth.ts` | **runtime `.ts`** |
| `workflows/develop-story/steps/resume-detector-gate-step.ts` | `./resume-gate-decision` | runtime |
| `pipeline/workspace/resume-gate.harness.ts` | `…/steps/resume-gate-decision` | runtime |
| `workflows/develop-story/qa-clarifications-payload.spec.ts` | `isQaGateExit` ← `./steps/qa-loop-check.ts` | **runtime `.ts`** |

`tsc --noEmit` (the story's stated canary) would catch the type/path breakages, but the three runtime `.ts` imports risk being re-pathed *without* preserving the `.ts` extension — precisely the strip-types failure mode the story's Edge Cases section warns about. Leaving them unlisted undercut the story's "precise, mechanical" contract.

**Resolution (applied):** added all seven to Task 4 (with the runtime `.ts` ones explicitly flagged "keep the `.ts` extension"), in the appropriate tracker/auth, gate, and loop bullets.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (minor; resolved)

#### Important — Scope Partition narrative understated cross-subsystem coupling

The "Intra-`pipeline/` cross-subsystem imports are fine" note claimed only `pipeline/workspace/` (from 14.2) reaches `pipeline/tracker/auth/`. In fact the `pipeline/tools/` commit family (`commit.ts`, `commit-push-tool.ts`, +spec) also imports from `auth/`. This is the same generic→generic direction the note blesses (so not a layering problem), but the stated set was incomplete and consistent with the Task 4 omission above.

**Resolution (applied):** the note now reads "`pipeline/workspace/` **and `pipeline/tools/` (the commit family…)** reach `pipeline/tracker/auth/`".

#### Optional — stale fixed counts

- "**56 specs**" appeared as a pass-assertion in ~5 places (IV1, Task 6, Testing Requirements, QA checklist, intro). Actual suite = **57 specs** (`find src -name '*.spec.ts'`); harnesses = 12 ✓. A developer running `npm test` would see 57 and the hardcoded assertion would read stale. **Resolution (applied):** updated 56→57 throughout.
- "**~25 consumer files**" (×3) understates the post-fix blast radius (~29–30 distinct files incl. specs). **Resolution (applied):** bumped to ~30.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 9/10
- Acceptance Criteria: 9/10 (precise, file-level, each tied to an IV)
- Tasks/Subtasks: 8/10 (excellent structure; the one gap was the now-fixed consumer list)
- Dev Notes: 10/10 (Scope Partition table, transitional-seam table, edge cases, rollback — exemplary)
- Testing Guidance: 9/10 (grep proofs, strip-types discipline, unedited-assertions drift-proof)

**Overall Clarity:** 9/10

This is a model move-only story: the Scope Partition is the single design judgment and it is reasoned with alternatives-considered notes; the transitional-outbound-seam table pre-empts false QA layering flags; the `.ts`-extension and `../`-depth risks are called out explicitly. Not oversized despite breadth — it is one cohesive relocation with a hard "no behavioural change" invariant. No split recommended. No UI/wireframe applicable (deterministic module move).

No remaining issues.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The story correctly inherits 14.1's base-schema/in-place-re-export pattern (why moved gate steps still type-import `DevelopStoryState` from `workflows/develop-story/state`) and resolves 14.2's three declared `auth/` transitional seams (`provision.ts`, `re-materialize.ts`, `resume-run.ts`). The review additionally surfaced that 14.2 also left `pipeline/tools/` commit-family and the `provision.spec.ts`/`commit.spec.ts` reaching `auth/` — now folded into Task 4 so 14.2's seam is fully closed, not partially.

No issues.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. ✅ Complete Task 4's consumer enumeration with the 7 missed importers; flag the 3 runtime `.ts`-extension imports; correct the Scope Partition note (`pipeline/tools/` also reaches `auth/`). **Applied.**

### Consider (Optional) — 2
1. ✅ Refresh `56`→`57` specs and `~25`→`~30` consumer files. **Applied.**
2. ✅ Correct stale `[Source]` line refs (`develop-story-workflow.ts`, `index.ts`). **Applied.**

---

## Implementation Readiness Assessment

**Score:** 8.5/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 9/10
- Completeness: 7/10 → 9/10 (post-fix)
- Consistency: 8/10 → 9/10 (post-fix)
- Quality & Clarity: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the one Important gap was a documentation-completeness omission (not a behavioural/architectural defect) and has been corrected in-place. `tsc --noEmit` + `npm test` remain the enforcing gates.

---

## Next Steps

Story is ready for `/develop`. The developer should pay particular attention to:
1. The expanded Task 4 — all consumers including `pipeline/tools/commit*` and the three runtime `.ts` imports.
2. Preserving `.ts` extensions on `creds.ts`, `with-retry.ts`, `resolve-tracker.ts`, `story-status.ts`, `git-auth.ts`, `qa-loop-check.ts` runtime imports.
3. Re-deriving `../` depth for every unmoved target; `tsc --noEmit` is the canary.

---

## Review Metadata

- **Reviewer:** Review-Story (interactive)
- **Review Date:** 2026-06-15
- **Review Depth:** Standard
- **Story File:** `story.14.3.extract-pipeline-tracker-gates-loops.md`
- **Parent Epic:** `epic.14.pipeline-framework-extraction.md`
- **Architecture Docs Consulted:** `docs/architecture/concepts/coding-standards.md`, `adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` (referenced)
- **Verification Method:** direct `git grep` / `ls` / `find` against the current `feature/epic.14.pipeline-framework-extraction` branch
