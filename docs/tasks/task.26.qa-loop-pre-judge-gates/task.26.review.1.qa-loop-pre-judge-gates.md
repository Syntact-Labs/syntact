# Task Review Report: Task 26 — Wire StaticGate + TestRunnerGate into QA Loop

**Reviewed:** 2026-06-21
**Review Depth:** Thorough
**Task Status:** 📋 Planned
**Overall Assessment:** MAJOR ISSUES

> **Implementation Status**: ✅ All 13 recommendations (3 critical + 7 important + 3 optional) implemented in the task document — 2026-06-21. The task doc now reflects the corrected APIs and the Q1–Q3 design decisions.

---

## Executive Summary

The task's intent and structure are sound, but its core implementation guidance is built on **three hallucinated APIs** that will not compile or run as written: the `QaGate` object shape, the `runTestRunnerGate()` signature, and `state.docHeadings`. Every embedded code block in the Technical Background and Implementation Plan needs rewriting against the real source. The high-level architecture (insert pre-judge gates + anti-stagnation indicator) is achievable and the anti-stagnation Step 2b is essentially correct; the gate-wiring steps (2c/2d) are not.

**Critical Issues:** 3 🚨
**Important Issues:** 7 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 3/10
**Recommendation:** 🚨 REQUIRES REWORK

---

## User Decisions & Clarifications

### Question Point 1: Output & Design

**Q1: Output format?**
- **Decision:** Comprehensive report.
- **Impact:** This file produced; fixes offered after.

**Q2: What should happen on Static Gate FAIL (since qa-fix can't add a missing doc section)?**
- **Decision:** **HALT directly.** A missing doc section is an operator/dev problem, not an LLM-fixable one.
- **Impact:** Step 2c must synthesize a *terminal HALT* via the existing `onHaltAt(...)` mechanism, not a `FAIL`-verdict `QaGate` that flows into qa-fix. This eliminates the dead-end and most of the synthesized-`QaGate` complexity for the static path.

**Q3: Where should the gates be inserted?**
- **Decision:** **Before the mapper.** Insert 2c/2d immediately after `storyText` is read (~line 475), before the lite-mode/traceability-mapper block.
- **Impact:** Realizes the token-saving goal — a gate FAIL now also skips the `traceabilityMapperAgent` LLM call (line ~501), not just `qaStoryAgent`.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

All required sections present and well-written. Frontmatter complete except:

- **Important** — `github_issue: ~` (unlinked). The tracker is GitHub (frontmatter uses `github_issue`). No issue is linked. Per skill policy this is an opt-in sync; flagged but not auto-created. Run `/sync-github-task` (or have `/develop-task` create it) when ready.

---

## 2. Technical Accuracy — 🚨 3 Hallucinations

### 🚨 Critical 1 — The `QaGate` object shape is hallucinated

The task synthesizes (Technical Background line 127–138; Plan Steps 2c/2d):

```typescript
const gate: QaGate = {
  status: 'FAIL',
  findings: [{ id, severity: 'critical', description, file, line }],
  truncated_count: 0,
  clarifications: [],
};
```

**The real `QaGate`** (`src/mastra/agents/develop-story/qa-gate-output.ts:28-61`) has **none** of those fields:

```typescript
{
  schema: number;            // not 'status'
  story: string;
  story_title: string;
  gate: 'PASS'|'CONCERNS'|'FAIL'|'WAIVED';   // the verdict field is `gate`, not `status`
  status_reason: string;
  reviewer: string;
  updated: string;           // ISO-8601
  top_issues: { id; severity; finding; suggested_action; suggested_owner }[];  // not `findings`
  waiver: { active: boolean; reason?; approved_by? };
  quality_score: number;
  evidence: { tests_reviewed; risks_identified; trace: { ac_covered; ac_gaps } };
  nfr_validation: { security; performance; reliability; maintainability };  // each {status, notes}
}
```

Consequences:
- `satisfies QaGate` (the task's own safety mechanism) **fails `tsc`** — every required field is missing and `status`/`findings`/`truncated_count`/`clarifications` are excess properties.
- `severity: 'critical'` is **invalid** — `SEVERITY = ['low','medium','high']` (no `critical`).
- Runtime: a non-exit `FAIL` gate flows to **Step 11 `writeGateFile()` → `serializeGateYaml(gate)`** which reads `gate.story_title`, `gate.evidence`, `gate.nfr_validation`, `gate.waiver`, etc. The minimal object throws (`.replace` on `undefined`).
- `truncated_count` belongs to the **test-triage** output (`triageOut.truncated_count`, line 621); `clarifications` belongs to `qaAgentOutputSchema`. The task conflated three different schemas into one.

**Fix (informed by Q2):** For the **Static** path, do **not** synthesize a `QaGate` — call `onHaltAt('qa-static-gate', ...)` (the existing terminal-HALT helper, line 335) which only needs a `qaGate` *string* label. For the **Test Runner** path (which the task does want to route into qa-fix so the literal output reaches the fixer), build a **full, valid `QaGate`** with `gate: 'FAIL'`, a populated `top_issues: [{ id, severity: 'high', finding: <literal output>, suggested_action, suggested_owner: 'dev' }]`, `waiver: { active: false, reason: null, approved_by: null }`, zeroed `evidence`, and all four `nfr_validation` entries (`{ status: 'PASS', notes: '' }`), plus `schema`, `story`, `story_title`, `status_reason`, `reviewer`, `updated`. Validate with `qaGateSchema.parse(...)` or `satisfies QaGate`.

### 🚨 Critical 2 — `runTestRunnerGate()` signature is hallucinated

The task calls (Technical Background line 95; Plan Step 2d line 252):

```typescript
const testVerdict = runTestRunnerGate(workingDir, testCmd);   // sync, (string, string[])
if (testVerdict.status === 'FAIL') { ... }
```

**The real signature** (`src/mastra/pipeline/gates/test-runner-gate.ts:30-33`) is:

```typescript
export async function runTestRunnerGate(
  runner: TestRunner,                       // (cmd, args) => Promise<{exitCode, stdout, stderr}>
  testCommand: string[] | undefined,
): Promise<TestRunnerVerdict>
```

- First arg is a **runner function**, not `workingDir` (a string) → `tsc` error.
- It is **`async`** → must be `await`ed; the task reads `.status` off a `Promise`.
- The gate's own doc comment (lines 11-14) states the intended wiring: **`runTestRunnerGate((cmd, args) => runRepoCommand(sandbox, cmd, args), testCommand)`** — the NFR9 sandbox seam. "This gate spawns no host process."
- `package.json` should likewise be read through the sandbox, exactly as the existing `runRepoTests()` helper does (line 119: `runRepoCommand(sandbox, 'cat', ['package.json'])`), **not** host `readFileSync(path.join(workingDir, 'package.json'))`.

**Fix:** Get `sandbox` from `requestContext.get('sandbox')`; read package.json + extract command via the sandbox; `const verdict = await runTestRunnerGate((cmd, args) => runRepoCommand(sandbox, cmd, args), testCmd)`. Note verdict `status` is `'PASS' | 'FAIL' | 'SKIP'` (SKIP falls through to the judge).

**Side effect:** This invalidates **Risk #3** ("`readFileSync` on a sandbox path"). The gate is *designed* for the sandbox seam, so there is no host-path problem to mitigate. Remove/rewrite Risk #3.

### 🚨 Critical 3 — `state.docHeadings` does not exist

Plan Step 2c (line 219) reads `state.docHeadings as Record<string, string>`. The state schema (`work-item-extension.ts`) has **no `docHeadings` field**. `docHeadings` lives on **`requestContext`** — set by `resolve-task-step.ts:67` (`requestContext.set('docHeadings', ...)`) and read elsewhere via `requestContext.get('docHeadings')` (`dev-record-tool.ts:71`).

Because of the `as` cast + state passthrough, this compiles but `state.docHeadings` is **always `undefined` at runtime** → the gate silently always uses the hardcoded fallback `['Success Criteria', 'Implementation Record', 'Status']`. The "derive required sections from the doc" feature never actually runs.

**Fix:** Read `requestContext.get('docHeadings') as DocHeadings | undefined` and `Object.values(...)` it, with the hardcoded list as fallback. (Confirm the `DocHeadings` shape — values are heading labels.)

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

- ⚠️ **Important 4 — Gate placement misses the mapper LLM.** Per Q3, insert 2c/2d after `storyText` is read (~line 475) and **before** the lite-mode/mapper block (line 477+). The task's literal "between Step 2 and Step 3" leaves `traceabilityMapperAgent.generate(...)` (line ~501, an LLM call on cycle 1) running ahead of the gates, defeating the token-saving goal on a gate FAIL.
- ⚠️ **Important 5 — `extractTestCommand` / `readFileSync` import claims are correct, but the *usage* is wrong.** Phase 1 correctly notes `extractTestCommand` (line 15), `readFileSync` (line 7), `path` (line 6) are already imported, and `runStaticGate`/`runTestRunnerGate` are not. Accurate. But Step 2d should not use host `readFileSync` for package.json (see Critical 2).
- ⚠️ **Important 6 — Synthesized gate must populate `top_issues` for qa-fix to work.** The task says qa-fix should receive "literal error output," but qa-fix consumes `prioritizeIssues(gate.top_issues, gate.nfr_validation)` (line 656). If `top_issues` is empty, the fixer gets nothing. The literal test output must go into `top_issues[0].finding`.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

- ⚠️ **Important 7 — "Zero token cost / bypass the LLM judge entirely" is overstated.** On a gate FAIL the synthesized gate is `FAIL` (not a gate-exit per `isQaGateExit`), so the loop continues into **Step 4 `testTriageAgent`** (LLM, line 613) and **Step 8 `qaFixAgent`** (LLM, line 671). Only `qaStoryAgent` (Step 3) — and, with Q3's placement, the mapper — are skipped. "≥1 LLM turn eliminated" is accurate; "zero token cost" / "bypass the LLM judge entirely" is not. (Q2's HALT-directly decision for the static path *does* make that path genuinely token-free, since a HALT returns before Step 4 — update the prose accordingly.)
- ⚠️ **Important 8 — Double test execution.** Step 2d runs the full suite; on PASS, Step 4 `runRepoTests()` runs it **again** for truncation triage. Note the redundancy or reuse the gate's `rawOutput`.
- ⚠️ **Important 9 — Agent name inconsistency.** The doc mixes `qaStoryAgent` (the real factory param / the code at lines 252, 537) and `qaTaskAgent` (prose, Success Criteria). Even on a task run the variable is `qaStoryAgent` (generic factory). Normalize; assertions should target the injected qa agent, not a non-existent `qaTaskAgent` symbol.
- 💡 **Optional — Test strategy & strip-types.** `qa-loop-body-step.ts` imports `@mastra/core/workflows`, which does **not** load under the repo's `npm test` runner (`node --experimental-strip-types`) — see project memory `test-runner-strip-types-constraints`. The proposed `qa-loop-body-step.spec.ts` is fine **only** if run via `node --import tsx --test` (as the task's command shows) AND excluded from the strip-types `npm test` glob, OR follow the existing split (pure logic in `*.spec.ts`, step behavior in a `*.harness.ts` — the pattern the sibling gates already use). Recommend the harness pattern for the three new paths.

---

## 5. Risk & Rollback Assessment

**Status:** GAPS FOUND

- ⚠️ Risk #1 (gate shape mismatch) is **real and underrated** — it's a guaranteed compile failure, not a "Medium probability." Promote to the headline rework item (Critical 1).
- ✅ Risk #2 (resume branch protection) is **correct and valuable** — Steps 2b/2c/2d must live inside the first-pass `else` block (lines 448-584), after `cycleNum` is assigned (line 451). The task got this right.
- 🗑 Risk #3 (sandbox path for `readFileSync`) is **moot** — the test-runner gate is designed for the sandbox runner seam; rewrite per Critical 2.
- ✅ Risk #4 (`satisfies` TS version) — non-issue; repo is TS 5.x. Keep as Low or drop.
- 💡 **Optional — Rollback "Forward Fix" cites `state.repoDir`, which does not exist.** Use `state.storyDir` (line 115) or `repoRoot(requestContext)` / the `workingDir` local.

---

## Summary of Recommendations

### Must Fix (Critical) — 3
1. Rewrite every synthesized-`QaGate` literal against the real `qa-gate-output.ts` shape. For the **static** path use `onHaltAt(...)` (Q2: HALT directly) — no `QaGate` needed. For the **test-runner** path build a full valid `QaGate` (`gate: 'FAIL'`, populated `top_issues`, all required fields). Validate with `satisfies QaGate`.
2. Rewrite Step 2d to the real `async runTestRunnerGate(runner, testCommand)` API — `await` it, pass `(cmd,args)=>runRepoCommand(sandbox,cmd,args)`, read package.json via the sandbox. Delete Risk #3.
3. Read `docHeadings` from `requestContext.get('docHeadings')`, not `state.docHeadings`.

### Should Fix (Important) — 7
4. Insert gates before the traceability-mapper block (~line 475), per Q3.
5. Keep the accurate import notes; fix the package.json read to use the sandbox.
6. Populate `top_issues[0].finding` with the literal test output so qa-fix receives it.
7. Correct the "zero token cost / bypass LLM entirely" prose (static HALT path is token-free; gate-FAIL path still runs triage + qa-fix).
8. Note/avoid the double test run (Step 2d vs Step 4).
9. Normalize `qaStoryAgent` vs `qaTaskAgent` references.

### Consider (Optional) — 3
- Adopt the `*.harness.ts` test pattern (strip-types constraint).
- Fix the `state.repoDir` reference in Rollback → `state.storyDir`/`workingDir`.
- Link a GitHub issue (`github_issue: ~`).

---

## Implementation Readiness Assessment

**Score: 3/10**

- Template Compliance: 8/10
- Technical Accuracy: 1/10 (three hallucinated APIs in the core code)
- Implementation Clarity: 4/10 (intent clear; every code block needs rewrite)
- Consistency: 5/10
- Risk Management: 5/10 (Risk #2 good; #1 underrated; #3 moot)

**Confidence Level:** Low

**Recommendation:** 🚨 **REQUIRES REWORK** — the architecture is viable but the implementation guidance must be regenerated against the real `QaGate`, `runTestRunnerGate`, and `requestContext.docHeadings` APIs before any developer (or `/develop-task`) acts on it.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-21
- **Review Depth:** Thorough
- **Task File:** docs/tasks/task.26.qa-loop-pre-judge-gates/task.26.qa-loop-pre-judge-gates.md
- **Sources Consulted:** `qa-gate-output.ts`, `qa-loop-body-step.ts`, `static-gate.ts`, `test-runner-gate.ts`, `qa-loop-check.ts`, `run-tests.ts`, `work-item-extension.ts` (state), `resolve-task-step.ts`, `dev-record-tool.ts`
