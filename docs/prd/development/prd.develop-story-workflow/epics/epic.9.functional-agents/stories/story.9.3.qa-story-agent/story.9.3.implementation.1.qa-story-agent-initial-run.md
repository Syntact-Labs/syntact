# Implementation Report: qaStoryAgent — gate result conforming to the QA gate-file schema

**Story**: `story.9.3.qa-story-agent.md`
**Run Number**: 1
**Started**: 2026-06-09 07:00
**Status**: Completed

---

## Summary

Initial run implementing the `qaStoryAgent` — a Mastra agent that emits a schema-valid QA gate result, persists it to the canonical gate-file path, and produces clarity/clarifications output.

---

## Pipeline Configuration

| Setting             | Value                         |
| ------------------- | ----------------------------- |
| Epic branch         | feature/epic.9.functional-agents (already exists) |
| Feature branch base | feature/epic.9.functional-agents |
| PR target           | feature/epic.9.functional-agents |
| qa-planning gate    | skipped (auto)                |
| Story risk level    | medium |
| Pipeline mode       | standard |
| Always-load files   | 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml) |
| Board status        | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
| ---- | ------ | ------------------ | ----- | -------------------- |
| 1a. create-epic-branch      | ✅ Done | Branch `feature/epic.9.functional-agents` exists in git | Already existed locally and remotely | — |
| 1b. create-story-branch     | ✅ Done | Branch `feature/story.9.3.qa-story-agent` exists in git | Created from epic branch; pushed to origin; issue #89 → In Progress | — |
| 2. review-story             | ✅ Done | `story.9.3.review.1.qa-story-agent.md` exists | Skipped — status Ready for Development + report already exists | — |
| 3. develop                  | ✅ Done | Story status == `Ready for Review` | Tasks 1–7 done; tsc clean; 28 new tests green; harness caught 2 real Gemini schema bugs (fixed); IV1–IV3 final assertions deferred to QA (transient 503) | — |
| 4. create-pr                | ✅ Done | PR URL targets `feature/epic.9.functional-agents`; issue comment posted | PR #96; commit 6e586a3 (impl report excluded); issue #89 commented | — |
| 5–6. qa-story / qa-fix loop | ✅ Done | `story.9.3.qa.1.qa-story-agent.md`; `story.9.3.gate.1.qa-story-agent.yml`; PR comment posted | Cycle 1: CONCERNS (90/100); qa-fix skipped (TEST-001 non-actionable infra gap); user accepted conditional | `.summaries/qa-traceability-matrix.md` |
| 7. finalise                 | ✅ Done | `story.9.3.dod.1.qa-story-agent.md`; story `status: accepted` | Accepted (conditional); DoD body + canonical summary on PR; issue #89 closed; board → Done; sprint-review-summary.md created | — |
| 8. commit-changes           | ✅ Done | All artifacts committed and pushed | Final commit 496d22b; pushed to PR #96; pipeline lock removed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent or for in-flight pipelines started before this column existed.

---

## Decisions Log

### Pipeline Startup — 2026-06-09

- Epic branch: feature/epic.9.functional-agents — already exists (local + remote); Step 1a skipped
- Feature branch base: feature/epic.9.functional-agents — epic branch (user confirmed)
- PR target branch: feature/epic.9.functional-agents — epic branch (user confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard (risk=medium, 14 tasks, multi-module scope)
- Always-load files: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml)
- Tracker: github / issue #89 (open, Backlog)
- Agents dispatched: tracker-state-poller (✅), lite-mode-detector (✅)

### Step 2 — 2026-06-09

- review-story skipped — story status is `Ready for Development` and review report exists at `story.9.3.review.1.qa-story-agent.md`
- Skip notice posted to GitHub issue #89

### Step 3 — 2026-06-09

- Pre-develop surface map: 20 files identified in develop-story agents/tools/workspace modules
  - Key deps confirmed: run-tests-tool.ts (9.2), qa-cycle.ts (gateLatest), story-status-tool.ts, repo-root.ts, sandbox.ts
  - New files to create: qa-gate-output.ts + spec, gate-file.ts + spec, gate-file-tool.ts, qa-story-agent.ts, index.ts update
  - Pattern refs: review-output.ts (clarificationSchema reuse), always-load-context.ts (YAML line-based)
- Plan file found: story.9.3.plan.qa-story-agent.md — included as implementation context
- Always-load files: docs/architecture/concepts/coding-standards.md (1 file)
- qa-planning: skipped (auto)
- Draft gate: n/a (status was Ready for Development); risk_level medium → no high-risk gate
- Deviation: `structuredOutput` wired as a `.generate()` option (re-export schema), not a constructor field — matches 9.2 verified pattern against @mastra/core 1.38.0
- Deviation: `schema: z.number()` not `z.literal(1)` — harness caught Gemini 400 on numeric enum; version owned by serializeGateYaml
- Deviation: dropped `reviewer` `.default()` — input/output type divergence broke tsc; agent sets it explicitly
- Harness finding (Epic 10 contract): callers MUST pass `structuredOutput: { schema, model }` — `model` triggers the separate structuring pass (Gemini rejects tools + JSON in one request). Documented in agent JSDoc
- Dev tooling: added `tsx` devDependency (user-requested) to run the throwaway harness
- IV1–IV3: harness ran the full tool loop + confirmed the separate structuring pass; final behavioral assertions blocked by 4× transient Gemini 503 — deferred to QA step

---

## Issues Log

- **Gemini schema 400 (resolved)**: harness caught `z.literal(1)` → numeric enum rejected by Gemini structured-output/tool dialect. Fixed by `schema: z.number()` (version owned by serializeGateYaml).
- **Gemini tools+JSON 400 (resolved)**: tools + JSON response mime type in one request is unsupported. Fixed by passing `structuredOutput: { schema, model }` so Mastra runs a separate structuring pass; documented as the Epic 10 caller contract in the agent JSDoc.
- **Gemini 503 UNAVAILABLE (resolved)**: `gemini-2.5-flash` returned sustained transient `503` ("high demand") on the heavy agentic calls. Resolved by a shared native model-fallback chain (`gemini-2.5-flash → gemini-3.5-flash`, tuned retries) in `model-config.ts`, wired into all four functional agents — the agent now rides out transient 503s via failover. (PR #96, commit 69a958b.)

### Post-acceptance hardening — 2026-06-09 (TEST-001 follow-up)

User re-engaged to close TEST-001 once the Google key was funded. Running the IV harness against live Gemini surfaced two real issues beyond the 503, both now fixed:
- **Flash skips side-effecting tools**: `gateFileTool` was never invoked → no persistence. Fixed by moving gate persistence **caller-side** (ADR 0001): the agent returns the gate object; the deterministic caller calls `writeGateFile(out.gate)`. **IV1 now passes reliably.**
- **Separate-model structuring drops nested fields on flash**: fixed by adopting `jsonPromptInjection: true` (Story 9.1 DoD-named Epic-10 mitigation); documented as the Epic 10 caller contract.
- Also: schema robustness (`waiver.*` → nullish), clarity consistency rule, shared `model-config.ts` (de-duplicates the 4 hardcoded model strings).

**Residual (narrowed TEST-001)**: IV3 (`clarity.deterministic === false` on a genuinely-unresolved gate) is judged unreliably by flash; needs a reasoning model (`gemini-2.5-pro`, currently throttled). The `decideGate` deterministic-flag logic is unit-tested; the agent JSDoc + `model-config.ts` document the reasoning-model recommendation. Gate remains CONCERNS (90/100) — residual narrowed from "IV1–IV3 deferred (503)" to "IV3 deterministic-signal needs a reasoning model."

---

## QA Iteration History

### QA Cycle 1 — 2026-06-09
**Gate Result**: CONCERNS (90/100)
**Issues Found**: 1 medium — TEST-001: IV1–IV3 throwaway-harness behavioral assertions deferred (transient Gemini 503; harness ran full tool loop + confirmed separate structuring pass + caught/fixed 2 real Gemini schema issues — no code defect)
**Action**: Decision point — sole concern is a non-code external-infra verification gap (qa-fix cannot address it). Mirrors Story 9.2 (CONCERNS 90/100 → accepted conditional).
**Resolution**: User chose "Accept conditional, finalise" — qa-fix skipped (no actionable code fix for a transient Gemini 503); CONCERNS treated as non-blocking. IV1–IV3 harness re-run remains documented Deferred Work. Proceeding to Step 7 finalise.

---

## Completion

**Finished**: 2026-06-09
**Final Status**: Completed (accepted — conditional; IV1–IV3 harness re-run deferred on transient Gemini 503)
**Branch**: feature/story.9.3.qa-story-agent
**PR**: #96 — https://github.com/Gamaroff/syntact/pull/96
**QA Iterations**: 1 (CONCERNS 90/100 → accepted conditional)
**DoD Summary**: story.9.3.dod.1.qa-story-agent.md
