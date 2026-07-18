---
type: review
review-ref: task.92.story-qa-gate-finalise-discovery.md
reviewed: 2026-07-09
review_depth: standard
---

# Task Review Report: Task 92 — story QA gate finalise discovery (NFR parity)

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-07-09

**Reviewed:** 2026-07-09
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task 92 is a well-formed, repro-first bug task with accurate source references, clean OKF frontmatter,
and a complete section set. The one substantive issue is that its two hypotheses (A: not persisted / B:
"finalise's glob" fails) under-specify the actual finalise architecture and could send an implementer to
fix a deterministic glob that is already stem-agnostic. The review sharpened the hypotheses toward the
real culprit (the LLM finalise agent's own `qaCycleTool` re-discovery) and named concrete files.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT

---

## Verification of Technical Claims (anti-hallucination)

All claims cross-checked against source — **no hallucinations**:

| Claim in task | Verified |
|---|---|
| `writeGateFile` at `qa-loop-body-step.ts:220` | ✅ (kind-aware `gateFileName`, line 230) |
| `persistGateOnce` at `:545`; callers `:1275/1332/1547/1624` | ✅ once-per-cycle guard, line 546 |
| `loadFinaliseGate` globs work-item dir | ✅ `finalise-deterministic.ts:77`, called `finalise-step.ts:262` |
| Gate schema `nfr_validation` block | ✅ `instruction-baselines.ts:184` |
| github_issue 375 | ✅ OPEN, title matches |
| Out-of-scope task.93 (Dev Agent Record / ac:FAIL) | ✅ exists |
| task.55 persistence contract | ✅ comment block `qa-loop-body-step.ts:536-543` |

---

## 1. Template Structure Compliance — PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan).
Filename follows `task.{n}.{descriptive-name}.md`. OKF frontmatter: `type: task` ✅, `description` ✅,
`tags` list ✅, `estimated_effort_hours: 4` ✅, `github_issue: 375` ✅. No placeholders.

## 2. Technical Accuracy — 1 Important refinement

### ⚠️ Important — A/B hypotheses under-specify the finalise architecture (risks a wrong fix)

The task frames the fix as **A** (gate not persisted) or **B** ("finalise's glob or the finalise agent
looks at a different path/segment"). The code shows two *independent* discovery paths that the framing
conflates:

1. **Deterministic** `loadFinaliseGate(workItemDirAbs)` uses `GATE_FILE_RE = /\.gate\.(\d+)\..+\.ya?ml$/`
   — **stem-agnostic**, no epic/story segment, matches `story.*` and `task.*` identically. It feeds
   `acceptByGate` and produced the observed `gate=PASS`. A glob/segment fix here is a **red herring**.
2. **Agent-driven NFR dimension** — the `nfr: NEEDS_MANUAL_REVIEW — no .gate.*.yml found` text is in
   **no deterministic code**. It is emitted by the LLM `finaliseAgent`, instructed at
   `instruction-baselines.ts:276` (+ Dimension 5, `:309-314`) to *re-discover* the gate via
   `qaCycleTool` (`kind`/`epic`/`story`/`storyDir`) + `readFileTool` (`finalise-agent.ts:56-62`). This
   LLM-parameterized re-discovery is the path that can miss the story gate while the task gate binds.

**Architecturally-consistent fix** (already hinted in the plan, now promoted): feed the
deterministically-loaded gate's `nfr_validation` into the finalise-agent prompt (`finalise-step.ts:181`),
mirroring `qaStoryAgent`'s "You do NOT fetch it yourself; it is in the prompt" contract
(`instruction-baselines.ts:205`).

**Applied:** Section 3 rewritten with the two-path distinction + weighted hypotheses (A / B′); Phase 2
and Files Summary updated; plan discovery trace + fix branch sharpened.

## 3. Implementation Plan Completeness — GOOD

Repro-first, phased, risk-tagged, checkboxed. After edits, Phase 2 names the concrete injection point and
warns off the deterministic glob.

## 4. Consistency & Completeness — PASS

Overview, Motivation, Scope, Success Criteria, and Testing Strategy are mutually consistent. Out-of-scope
boundaries (task.93 for ac/Dev Agent Record; docs:PARTIAL advisory) are explicit.

### 💡 Optional (applied)
- `lastQaGate=PASS` ⟹ the gate object was parsed ⟹ **post-gate** exit ⟹ task.55's `persistGateOnce`
  contract already covers it → hypothesis **A is largely pre-closed**; weight investigation to B′.
- Files Summary item 2 now enumerates concrete files (`finalise-agent.ts`, `instruction-baselines.ts`,
  `finalise-step.ts:181`, `qa-cycle-tool.ts`) rather than "locate under src/mastra/pipeline".

## 5. Risk & Rollback — ADEQUATE

Two LOW risks (mis-scoped fix; masking a real NFR concern) each carry a mitigation. Rollback is a
single-commit revert to the verdict-only fallback with a clear trigger table. No gaps.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 10/10
- Technical Accuracy: 8/10 (one under-specified hypothesis, now corrected)
- Implementation Clarity: 8/10
- Consistency: 9/10
- Risk Management: 9/10

**Recommendation:** ✅ **READY TO IMPLEMENT** — repro-first design self-corrects; the applied edits stop
an implementer from chasing the stem-agnostic deterministic glob.

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-07-09
- **Task File:** docs/tasks/task.92.story-qa-gate-finalise-discovery/task.92.story-qa-gate-finalise-discovery.md
- **Source consulted:** `qa-loop-body-step.ts`, `finalise-deterministic.ts`, `finalise-step.ts`,
  `instruction-baselines.ts`, `finalise-agent.ts`, `qa-cycle-tool.ts`
