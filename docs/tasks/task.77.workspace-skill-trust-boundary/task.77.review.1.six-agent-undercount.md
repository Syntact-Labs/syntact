---
id: task.77.review.1
title: "Task Review Report: task.77 — workspace-skill trust boundary"
type: review
task-ref: task.77.workspace-skill-trust-boundary.md
created: 2026-07-06
---

# Task Review Report: Task 77 — Trust boundary for target-repo workspace skills

**Reviewed:** 2026-07-06
**Review Depth:** Thorough (2 parallel Explore pre-pass agents + direct code verification)
**Task Status:** Planned
**Overall Assessment:** GOOD (one material factual error, corrected; otherwise unusually accurate)

> **Implementation Status**: ✅ All critical + important recommendations implemented — 2026-07-06

---

## Executive Summary

task.77 is a well-researched, ratified security-hardening task with a detailed companion plan and blast-radius audit. Anti-hallucination verification against the live codebase confirmed **every technical claim accurate except one** — and that one recurs across all three documents and directly affects the security guarantee: the skill-injection surface reaches **six** privileged agents, not five. The omitted agent is `qaStoryAgent` (story-QA / gate owner), wired with the skill tools by task.57. All other file:line citations verified (minor line drift only).

**Critical Issues:** 1 🚨 (fixed)
**Important Issues:** 2 ⚠️ (fixed)
**Optional Improvements:** 3 💡 (2 fixed, 1 noted)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after applied corrections)

---

## User Decisions & Clarifications

**Q1 — Audit correction scope.** Decision: *Fix task + plan; add a correction addendum to the audit* (leave the dated snapshot intact). → Applied: task doc §3/§9/§10 and plan "Key facts" corrected; a `⚠️ Correction addendum` prepended to the audit.

**Q2 — Sibling runtime-isolation task.** Decision: *Create a GitHub issue now.* → Applied: [#350](https://github.com/Gamaroff/syntact/issues/350) filed (runtime isolation + secret/egress containment), cross-linked from §4, §10, and the audit addendum.

---

## 1. Template Structure Compliance — PASS

- Frontmatter OKF-conformant: `type: task` ✅, `description` ✅, `tags`/`status: planned`/`priority: High`/`estimated_effort_hours: 8`/`github_issue: 347` all present and well-formed.
- All required sections present (Overview → Rollback Plan + Change Log). File name follows the dotted convention.
- GitHub issue linkage consistent (frontmatter `347` ↔ body `[#347]`; issue verified OPEN).
- **Optional:** `assignee: TBD` placeholder remains (LOW — intentional until pickup).
- **Optional:** no dedicated `## References` section — cross-links are inline (plan + audit). Acceptable; not flagged as a gap.

## 2. Technical Accuracy — ISSUES FOUND (1 critical, corrected)

Two independent Explore agents verified the task's and audit's code claims against the working tree.

### 🚨 Critical (Hallucination-class factual error) — FIXED

- **Skill-reading agent count is 5 in the docs, 6 in reality.**
  - **Location:** task §3 (prose "wired onto five agents" + agent table row "qa-story agent — ❌ no skill tool" + "Verified: … `qa-story` steps have **no** skill tool"); §9 success criterion ("all five skill-carrying agents"); §10 severity anchor ("any of the 5 agents"); plan "Key facts" ("exactly five agents … `qa-story` … no skill tool"); audit §1 capability table.
  - **Evidence:** `src/mastra/agents/develop-story/qa-story-agent.ts:85-86` imports and wires `skillTool` / `skillReadTool`; the instruction fragment is appended at `:74` (task.57). The agent is registered live at `src/mastra/index.ts:56`. It also carries `runTestsTool` (`:83`) → transitive host code execution via the target repo's `npm test`. Capability profile = `qaTaskAgent` (runTests + skills; no `runCommandTool`/write/edit).
  - **Why it matters:** the docs assert the story-QA path *cannot* read skills; it can. Control C (shared `resolveRunSkills` chokepoint) covers `qaStoryAgent` automatically, so the *hard* boundary is intact — but the Phase-2 firewall-fragment audit and any per-agent verification keyed to "five" would silently skip the gate owner. The blast-radius understatement also affects the SEVERE sizing.
  - **Fix applied:** all five doc locations corrected to **six**; `qaStoryAgent` added to the §3 table with a correction note; §9 enumerates all six and flags that `qaStoryAgent` must carry the *refined* Phase-2 wording (not the pre-task.77 fragment); audit addendum records the omission.

### Everything else verified ACCURATE

- `resolveRunSkills` builds `[...repo, baseline]`, repo included whenever `workspace.skills` present, no trust gate today (`skill-tools.ts:39-57`). ✅
- `adaptWorkspaceSkills.list()` name/description/path (+ a `source` label), `.get()` returns full body (`skill-adapter.ts:35-47`). ✅
- Tool ids `workspace-skill` / `workspace-skill-read`; fragment appended, kept out of byte-locked templates. ✅
- Baseline = host `src/mastra/skills/` (`repo-conventions` + README) via `getBaselineSkillProvider` (`skill-baseline.ts`). ✅
- No pre-existing `skillTrust`/allowlist/hash/lockfile logic — task is **not** partially implemented. ✅
- Audit claims all ACCURATE: `runCommandTool` free-form no allowlist, carried only by `qaFixAgent` + `qaFixTaskAgent`; sandbox `isolation:"none"` (no real remote/microVM provider); file-edit path-guarded but reads unrestricted; `--env-file-if-exists=.env` loads `CRED_*` + LLM keys; git push not held by agents; `buildEnv` scrubs child-process env inheritance. ✅

### 💡 Optional — minor line drift (partially fixed)

- `skill-ops.ts` helpers cited `:59/:78/:98`, actual `:57/:74/:93` — **fixed** in task §3 and plan.
- `develop-task-agent.ts:45` → actually spans `:45-46` — **fixed**.
- `skill-adapter.list()` also emits a `source` label (docs say name/description/path "only") — cosmetic, left as-is.

## 3. Implementation Plan Completeness — COMPLETE

Four phases, each with explicit files, exact code snippets, and risk levels. Phase 4 (A′ lockfile) correctly staged as optional. Type-strip constraint called out. `spec.ts` note below is the only gap.

- **💡 Note (not a defect):** the plan/task reference `skill-tools.spec.ts` as "new/extended", but the existing unit spec is `skill-ops.spec.ts` (no `skill-tools.spec.ts` exists yet). The task already says "new/extended", so this is consistent — just be aware the trust-gate unit tests will create `skill-tools.spec.ts` fresh (or extend `skill-ops.spec.ts`), whichever keeps type-strip loadable.

## 4. Consistency & Completeness — ISSUES FOUND (corrected)

### ⚠️ Important — FIXED

- **§10 risk-list numbering muddle.** HIGH used 1,2; MEDIUM restarted at 2,3 (duplicate "2", no "1"); LOW jumped to 4. → Renumbered continuously (HIGH 1-2, MEDIUM 3-4, LOW 5).
- **§10 LOW risk contradicted the ratified design.** "Allowlist curation drift — allowed lists go stale" describes the *rejected* naive allowlist; the ratified A′ binds trust to a definition **hash** (drift auto-breaks trust, fail-closed — the opposite of silent staleness). → Rewritten to describe the real residual risk (re-approval friction / silent drop on unlogged drift) with a log-visibility mitigation.

Internal consistency otherwise strong: Files Summary matches the phase files; Testing Strategy covers each control; Breaking Changes (one, deliberate) aligns with the fail-closed default; rollback is single-file reverts.

## 5. Risk & Rollback — ADEQUATE (strengthened)

Risk section is thorough and honest (explicitly flags task.77 as necessary-but-not-sufficient). The sibling runtime-isolation risk is now tracked as **#350** and linked from §4/§10 + the audit. Rollback plan is realistic (revert one function; firewall fragment is inert/non-breaking).

---

## Summary of Recommendations

### Must Fix (Critical) — 1 → ✅ done
1. Correct the 5→6 agent count across task §3/§9/§10, plan "Key facts", and the audit (addendum); enumerate `qaStoryAgent` and require the refined Phase-2 firewall wording on it.

### Should Fix (Important) — 2 → ✅ done
1. Renumber the §10 risk list continuously.
2. Replace the stale "allowlist curation drift" LOW risk with the correct A′ hash-lockfile residual risk.

### Consider (Optional) — 3
1. ✅ Fixed line drift (`skill-ops` helpers, `develop-task-agent`).
2. 💡 `assignee: TBD` — assign at pickup.
3. 💡 During implementation, confirm `qaStoryAgent`'s fragment is swapped to the refined wording rather than double-appended.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 8/10 (one material recurring error, now corrected)
- Implementation Clarity: 10/10
- Consistency: 8/10 (numbering + stale risk, now corrected)
- Risk Management: 9/10

**Confidence:** High.

✅ **READY TO IMPLEMENT** — with the corrections above applied. The one substantive risk to the security outcome (an un-enumerated sixth injection channel) is closed at the doc level; because Control C gates the shared chokepoint, the hard boundary already covers it, but implementers must now verify the Phase-2 firewall wording lands on all six agents.

---

## Next Steps

1. Implement Phase 1 + Phase 3 in one change (fail-closed gate + mark dogfood/live `skillTrust: 'trusted'`).
2. Phase 2 firewall: wrap trusted `get`/`readFile` bodies in per-run nonce tokens; append the authority-scoping wording — and **swap** `qaStoryAgent`'s task.57 fragment to the refined version.
3. Assert the boundary in `skill-tools.harness.ts` (untrusted → baseline-only) and add trust-gate unit coverage.
4. Track the runtime-isolation severity driver via **#350** (ship both).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-06
- **Task File:** docs/tasks/task.77.workspace-skill-trust-boundary/task.77.workspace-skill-trust-boundary.md
- **Verification:** 2× Explore agents (task-doc claims + audit claims) + direct grep/read confirmation of `qaStoryAgent` wiring and registration
- **Artifacts consulted:** task doc, plan, blast-radius audit, `skill-tools.ts`, `skill-adapter.ts`, `skill-ops.ts`, `skill-baseline.ts`, the 6 agent files, `src/mastra/index.ts`, `run-command-tool.ts`, `run-tests-tool.ts`, `sandbox.ts`, `package.json`
