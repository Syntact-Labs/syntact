# Task Review Report: Task 115 — Behavior-preserving decomposition of the QA-loop body god-function

**Reviewed:** 2026-07-15
**Review Depth:** Thorough
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD (after fixes) — was NEEDS REVISION on entry

> **Implementation Status**: ✅ All 9 recommendations implemented — 2026-07-15

---

## Executive Summary

Task 115 is an unusually well-researched refactoring task: its line anchors are accurate against `HEAD` (a rarity given `docs-truth-pass-decay`), its risk framing is honest, and its core thesis — extract by moving lines, gate on the existing suite — is architecturally endorsed by `coding-standards.md` ("the execute stays thin") and conflicts with no ADR.

Review 2 found **two defects that the task's own safety argument could not have caught**, both concerning the same blind spot: *what actually protects this refactor*. The `execute` closure's halt sites were miscounted (8 → 7) **and mislocated**, which hid a halt inside `commitPhase` (L1807) that the normative orchestrator sketch drops on the floor. Separately, the test surface nominated to gate the highest-risk phase is a **stub replica** that cannot fail when the production step regresses. Both are now fixed.

**Critical Issues:** 2 🚨 (both fixed)
**Important Issues:** 4 ⚠️ (all fixed)
**Optional Improvements:** 3 💡 (all fixed)

**User Clarifications:** 0 questions asked — pipeline autonomous mode (`develop-task` Step 2/8); all fixes auto-applied per the Step 8.5 default.
**Implementation Readiness:** 9/10 (was 6/10 on entry)
**Recommendation:** ✅ **READY TO IMPLEMENT**

---

## User Decisions & Clarifications

None — invoked by the `develop-task` orchestrator in autonomous mode. Per the pipeline's documented defaults: output format auto-answered "Comprehensive report"; Step 8.5 auto-answered "Yes, apply all critical + important fixes"; Step 9 auto-answered "Yes, fixes complete". No ambiguity required user adjudication — every finding was resolvable against the source of truth (the code itself), which is the correct way to settle a factual dispute in a task doc.

---

## Method

Two read-only pre-pass agents (architecture alignment; codebase already-implemented scan) ran in parallel, then **every load-bearing claim was independently verified against the source** rather than taken from the agents. That mattered: the codebase agent correctly flagged the `onHaltAt` miscount but did not draw out its consequence, and it reported two fullspine harnesses as "referencing `createQaLoopBodyStep`" when in fact only 3 files in `src/` do — the harnesses reach the step through the assembled spine. Direct verification produced both Critical findings.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present. OKF frontmatter conformant (`type: task` present; `description` present; `tags` a proper list). Filename follows `task.{id}.{descriptive-name}.md` with DOTS as structural separators. No placeholders or TBD markers. `github_issue: 442` present, verified OPEN, body cross-reference link matches. `estimated_effort_hours: 20` set and plausible against the rubric for 12 units + 2 characterization tests + 2 live dogfood runs.

No issues.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND → FIXED
**Hallucinations Detected:** 0

No invented libraries, paths, or APIs — every one of the 10 named files exists, every technology is in the tech stack, and all 21 `// Step` markers land where claimed. The failures here are **arithmetic and citation**, not fabrication.

### Critical

**🚨 C1 — The normative orchestrator silently drops a terminal.**
- **Location:** §3 Target architecture (the sketch), propagated to plan §Phase 2 (L172: `Promise<void>`), plan §Phase 6 (sketch), plan §Control flow.
- **Issue:** §3 is explicitly declared *"normative — it is the control-flow contract, not an illustration"*, and it called `await commitPhase(ctx);` with **no `PhaseResult` handling**. But the commit region (unit 10, L1734–L1814) contains `return (await onHaltAt('qa-pr-diverged', ...)) as never` at **L1807**. The plan made it worse by pinning the signature explicitly: `async function commitPhase(ctx): Promise<void>`.
- **Evidence:** `grep -n "return (await onHaltAt(" src/mastra/pipeline/loops/qa-loop-body-step.ts` → L678, L802, L1454, L1599, L1657, L1714, **L1807**. Step 10's marker is at L1796; the commit region ends L1814. L1807 is inside it.
- **Why it matters:** an implementer following the normative contract verbatim would drop the PR-diverged halt — a **behavior change in exactly the class the task guarantees zero of**. And it compounds with the next point: this halt has zero test coverage, so nothing would catch it.
- **Fix applied:** `commitPhase` now returns `PhaseResult`; the orchestrator propagates `c.kind === 'halt'`. Corrected in the task's §3 sketch, §6 Phase 2, and the plan's Control flow, Phase 2 (signature + call site), and Phase 6 sketch.

**🚨 C2 — The nominated test surface does not gate the task's own HIGH RISK #1.**
- **Location:** §7 Files Summary (items 7–9), §9 Success Criteria, §10 HIGH RISK #1 mitigation; plan §Phase 0, §Phase 5, §Key Patterns, §Testing Approach.
- **Issue:** §10's HIGH RISK #1 (breaking suspend/resume idempotency) named `qa-clarifications-gate.harness.ts` as the per-micro-step gate, and §7 warned that "omitting these leaves the highest-risk area ungated". **The inverse is true.** That harness's own docstring (L9–L11) reads: *"composes a **gate stub** that **replicates** `qaLoopBodyStep`'s Task-4 two-suspend-point logic … over STUB qa-story / qa-fix outputs"*. It never imports the production step, so **it stays green through any Phase-5 regression**. `on-halt-gate-step.harness.ts` is likewise a *"Mirror"* (its L93–L94) of the primitive.
- **Evidence:** only **3 files in `src/` reference `createQaLoopBodyStep`** — `create-develop-pipeline.ts`, `qa-loop-body-step.harness.ts`, and the step itself. Separately, `qa-loop-body-step.harness.ts` sets `resumeData: undefined` in **all 6** of its state fixtures (L129/635/718/782/843/1185) and declares no resume/waiver test among its 24 tests — so it doesn't cover resume either.
- **Compounding:** §7 listed `develop-story-fullspine-fixture.ts` as a test that "must stay green", but it **declares zero tests** and exports only machinery — it never executes standalone. Its actual runners — `develop-story-fullspine.harness.ts` (2 tests) and `develop-task-fullspine.harness.ts` (16 tests) — **were absent from §7 entirely**. Those are the only tests that drive the production step through the real spine (`createDevelopPipeline` → `resumeDevelopStoryRun` round-trip, asserting `atSuspend` against the live suspend point so "a route change fails loudly").
- **Why it matters:** §9's criterion *"The three out-of-directory tests (§7 items 7–9) pass unchanged"* was **fully satisfiable while a Phase-5 resume regression ships undetected** — the task's central safety claim resting on tests that structurally cannot fail.
- **Fix applied:** §7 restructured into "tests that gate the production path" vs "replicas that don't", with the distinction stated as a rule and the two fullspine harnesses added. §9, §10 HIGH RISK #1, §8, and the plan's Phase 0 / Phase 5 / Key Patterns / Testing Approach all re-pointed at the real gate.

### Important

**⚠️ I1 — `onHaltAt` miscount and mislocation.**
- **Location:** §3 (twice: the gate-region bullet, and invariant 2), §6 Phase 3; plan L27, §Control flow, §Phase 3, §Key Patterns, §Phase 0 checklist.
- **Issue:** the doc claimed *"Contains **8** `onHaltAt` early-returns"* **in the gate region**. Actual: **7** in the entire file, of which only **2** (L678, L802) are in the gate region. The plan was self-contradicting — L27 said "**8 call sites**" and then listed seven.
- **Correct distribution:** L678 → unit 1; L802 → unit 2; L1454, L1599 → unit 8; L1657, L1714 → unit 9; **L1807 → unit 10**. Five units, not one.
- **Why it matters:** this is the error that *concealed C1*. Believing the halts were concentrated in the gate region is precisely why `commitPhase` looked like a `void` tail.
- **Fix applied:** replaced with a verified distribution table in §3 (mapping every site to its unit) and corrected at all six propagation points.

**⚠️ I2 — Wrong citation: `create-develop-pipeline.ts:176` → `:131`.**
- **Location:** §5 Breaking Changes; plan §Key Patterns, §Landmarks.
- **Issue:** the 2-arg call `createQaLoopBodyStep(descriptor.agents.qa, descriptor.agents.qaFix)` is at **L131**; L176 is the `.dountil` wiring. The substance is right (the `testTriageAgent` default is load-bearing, task.99) — only the anchor was wrong, but it appeared in both docs.
- **Fix applied:** corrected in both, with the `.dountil` note so it isn't "re-corrected" back.

**⚠️ I3 — An accepted ADR line-pins into the refactor target, and no phase updates it.**
- **Location:** §7 "Not modified", §9, Phase 6.
- **Issue:** `adr.0003.library-skill-standards-enforcement-seam.md:193` reads *"Step 2d wiring `src/mastra/pipeline/loops/qa-loop-body-step.ts:597-617`"* — **already stale** (Step 2d is L809–L830; L597 is the `withStepInfraBoundary` open) and this refactor moves Step 2d into `runTestGatePhase`. The task scheduled no doc-update deliverable, so an accepted ADR would keep pointing at a region that no longer exists.
- **Verified:** this is the *only* accepted-ADR reference line-pinning this file (`grep -rn "qa-loop-body-step.ts:" docs/architecture/`).
- **Fix applied:** Phase 6 now carries an ADR-0003 refresh item, re-pointing at the **symbol** (`runTestGatePhase`) rather than a line range so it cannot rot again.

**⚠️ I4 — The documented pure-core seam is declined without a stated rationale.**
- **Location:** §4 Scope.
- **Issue:** `tech-stack.md` names type-strip-safe helper extraction as the response to the `@mastra/core`/strip-types constraint; `coding-standards.md` codifies the pure-sibling rule; and this very directory is the precedent (`qa-loop-check.ts`, `qa-decision-ledger.ts`, each with a per-PR `npm test` spec). Keeping all 12 units inside the `@mastra/core`-importing module leaves them harness-gated (nightly) rather than `npm test`-gated (per-PR) — so the task adds 12 named units and zero per-PR test surface. Declining this is defensible; declining it *silently* invites a reviewer to re-lit igate it.
- **Fix applied:** added to §4 "Out of scope" **with** the rationale — it is a logic reshaping rather than a move-lines lift, so it would forfeit the zero-behavior-change guarantee; flagged as a natural follow-up once phase boundaries stabilise. Cross-referenced from the plan's Testing Approach.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

The 12-unit extraction map is the task's strongest asset: each unit is sized against a measured `// Step` region, ordered low→high risk, and lands under the ~250-line cap. Phase dependencies are explicit and the low→high risk ordering genuinely supports the partial-rollback story.

One structural gap found and fixed:

**⚠️ §3's "normative" sketch omitted unit 9.** It showed `evaluateDecision` covering "Steps 4–8", while §1 lists `runQaFixPhase` as a distinct deliverable and the plan's own Phase-6 sketch calls it separately. For a sketch declared normative, an omitted phase is a contract gap. **Fix applied:** §3's sketch now calls `runQaFixPhase` explicitly with unit numbers annotated, matching the plan.

**Phase 2 is no longer "lowest risk" as written** — it owns L1807, the one halt with zero coverage. **Fix applied:** Phase 2 now opens with a step 0 requiring the `qa-pr-diverged` characterization test *before* the lift, and says plainly that the phase is not the safe pattern-validator it appears to be until that test exists.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fixes)

Internal consistency is otherwise strong — Files Summary matched the phases, rollback maps to phase boundaries, success criteria are measurable and traceable to §2's benefits. Scope/complexity is appropriate: 7 phases against one file, with a defensible partial-ship story at Phase 4. **No split recommended** — the phases are tightly coupled to one closure and the ordering is the risk control.

Two consistency defects (C1's sketch/plan divergence; §3's omitted unit 9) are fixed above.

**⚠️ The §2 safety claim was overstated.** *"the extensive existing test surface is a **complete** safety net"* — demonstrably false given the two confirmed holes. **Fix applied:** softened to "carries most of the safety net — but it is not complete", with the holes named and the sharper framing: *"'Move lines, run the suite' is the right method only once the suite actually covers the lines being moved."*

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (after re-rating)

Rollback is genuinely well-designed: per-phase commits, low→high risk ordering, and a partial-rollback outcome (ship Phases 2–4, leave the resume demux inline) that is honestly described as "a genuinely useful partial outcome". Triggers are concrete and testable.

**⚠️ LOW RISK #4 was under-rated.** It read *"Phase-0 reveals an untested branch — Probability: High · Impact: **Low** (surfaces work, doesn't break anything)"*. That framing treats coverage gaps as hypothetical. **Two are now confirmed**, one of them on the region Phase 2 lifts *first*:
- `qa-pr-diverged` (L1807) — zero coverage repo-wide; `fetchPrState` (L356) is module-private, so characterizing it needs `mock.module` or an additive export.
- Production resume branches (L609–L668) — uncovered by the primary harness and by the stub replica; reachable only via the fullspine harnesses.

**Fix applied:** re-rated to **MEDIUM RISK #4** with Probability **Certain** (already observed) and Impact Medium, gaps enumerated, and Phase 0 reframed from *baselining* to **net-building** — with the two tests made explicit blockers on Phases 2 and 5 respectively.

HIGH RISK #1 and #2 are well-calibrated; #1's mitigation is now pointed at tests that can actually fail.

---

## 6. Mermaid Diagram Validation

**Status:** PASS

One `flowchart TD` in §3. Type matches content (branching control flow → flowchart with decision nodes). It correctly encodes the two load-bearing invariants — the resume branches converge on `skipToCommit?` via "fall through" edges rather than returning, and the `withStepInfraBoundary` subgraph visibly wraps every phase including both suspends. Halt/suspend propagation is drawn as dotted edges to a single exit, which reads accurately. It does not restate the Implementation Plan — it carries information the prose can't. No changes needed.

Note: the diagram already showed `commitPhase` → `reportTailPhase` as a linear edge, consistent with the pre-fix sketch. It remains accurate at its level of abstraction (it doesn't claim to show every halt edge, and the `F -.->` / `H -.->` dotted edges are illustrative of the pattern), so no edit was required.

---

## Summary of Recommendations

### Must Fix (Critical) — 2 issues → ✅ both fixed

1. ✅ **`commitPhase` must return `PhaseResult`** — the normative sketch dropped the L1807 `qa-pr-diverged` halt. Fixed in the task's §3/§6 and the plan's Control flow/Phase 2/Phase 6.
2. ✅ **Re-point the test surface at tests that can actually fail** — §7 restructured (real gate vs replica), the two fullspine harnesses added, §9/§10/§8 and the plan's Phase 0/Phase 5/Key Patterns/Testing Approach corrected.

### Should Fix (Important) — 4 issues → ✅ all fixed

3. ✅ `onHaltAt` distribution corrected (8-in-gate-region → 7-in-file across 5 units) with a verified mapping table.
4. ✅ `create-develop-pipeline.ts:176` → `:131` in both docs.
5. ✅ ADR-0003 line-pinned pointer refresh scheduled in Phase 6, re-pointing at the symbol.
6. ✅ Pure-core seam explicitly declined in §4 with rationale.

### Consider (Optional) — 3 items → ✅ all fixed

7. ✅ §9's "no `any`-typed escapes" marked **manual review** — `biome.jsonc` keeps `noExplicitAny` at `warn` deliberately, so `npm run lint` will not enforce it.
8. ✅ Conditional `source-tree.md` update added to Phase 6 for the optional `qa-loop-body/` sub-module (`loops/` is documented as flat; no filename convention covers phase modules).
9. ✅ §3's normative sketch aligned with the 12-unit map (unit 9 `runQaFixPhase` added).

---

## Implementation Readiness Assessment

**Score:** 9/10 (entry: 6/10)

**Scoring Breakdown:**

- Template Compliance: 10/10
- Technical Accuracy: 9/10 — was 5/10; anchors were exceptional, arithmetic was not
- Implementation Clarity: 9/10 — the 12-unit map is exemplary
- Consistency: 9/10 — was 6/10 (sketch vs map vs plan divergence)
- Risk Management: 9/10 — was 6/10 (mitigation pointed at a test that can't fail)

**Confidence Level for Successful Implementation:** High

**Justification:** The task's method (move lines, gate on the suite, extract riskiest last) is sound and architecturally endorsed. Its two real defects were both instances of the same failure — a confident but unverified belief about what protects the change — and both are now corrected with the evidence recorded inline so an implementer can re-verify rather than re-trust. The remaining risk is inherent to the work, not the plan.

**Recommendation:** ✅ **READY TO IMPLEMENT**

---

## Next Steps

Task is ready for implementation. The developer should:

1. **Start with Phase 0 as net-building, not baselining.** Write the two known-missing characterization tests (`qa-pr-diverged`; production resume branches) — they block Phases 2 and 5.
2. **Re-anchor every line number against the live file first** (`docs-truth-pass-decay`). The anchors were exact as of 2026-07-15 at `4d1b481`, but the file is the codebase's most-churned.
3. Follow the 12-unit map in order, one commit per unit, full suite green per commit.
4. **Check which tests actually cover a branch before trusting a green run** — the replica/real distinction in §7 is the durable lesson of this review.
5. Phase 6: diff the live dogfood run against the Phase-0 reference; refresh the ADR-0003 pointer.

---

## Review Metadata

- **Reviewer:** Claude (`/review-task`, autonomous mode via `develop-task` Step 2/8)
- **Review Date:** 2026-07-15
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.115.qa-loop-body-decomposition/task.115.qa-loop-body-decomposition.md`
- **Prior Review:** `task.115.review.1.qa-loop-body-decomposition.md` (2026-07-14 — recommendations applied at `4d1b481`; not re-litigated here)
- **Verified Against:** `src/mastra/pipeline/loops/qa-loop-body-step.ts` @ `4d1b481` (1,894 lines), its harness + 4 co-located specs, `create-develop-pipeline.ts`, the 2 fullspine harnesses + fixtures, `qa-clarifications-gate.harness.ts`, `on-halt-gate-step.harness.ts`, `package.json`, `biome.jsonc`
- **Architecture Docs Consulted:** `concepts/coding-standards.md`, `concepts/tech-stack.md`, `concepts/source-tree.md`, `concepts/agent-loops.md`, `decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`, `decisions/adr.0003.library-skill-standards-enforcement-seam.md`
- **Pre-pass Agents:** 2 (architecture alignment → `drift`; codebase scan → `not-started`). Both findings independently re-verified against source; one agent claim (fullspine harnesses referencing `createQaLoopBodyStep`) was **corrected** by direct verification.
