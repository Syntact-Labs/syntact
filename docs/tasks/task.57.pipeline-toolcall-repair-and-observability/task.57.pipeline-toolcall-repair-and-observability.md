---
id: task.57
title: "Pipeline tool-call repair + finalise AC determinism + dogfood run observability"
type: task
description: "Fix the develop pipeline so agent tool calls survive provider JSON-escaping defects (a central repairToolCall seam), the finalise AC dimension no longer depends on a model tool-call, dogfood runs are observable end-to-end (PR comments not truncated by mid-run mastra-dev restarts), and develop/qa agents actually use the structured skill-discovery seam instead of bash-grep."
category: infrastructure
status: accepted
priority: Critical
created: 2026-06-30
updated: 2026-06-30
completed_date: 2026-06-30
assignee: pipeline
estimated_effort_hours: 16
tags: [pipeline, agents, tool-calls, model-config, finalise, dod, observability, skills, dogfood, deepseek]
github_issue: 295
pr_number: 296
---

# Task 57 — Pipeline tool-call repair + finalise AC determinism + dogfood run observability

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.57.review.1.pipeline-toolcall-repair-and-observability.md` implemented 2026-06-30; re-verified in `task.57.review.2.pipeline-toolcall-repair-and-observability.md` 2026-06-30. Phases 0–4 implemented (Phase 5 dogfood run deferred); develop validated 2026-06-30 (typecheck/lint/format clean, npm test 1288/1288, task.57 harnesses green).

## Definition of Done — PASSED ✅

**Status:** ACCEPTED (2026-06-30)

QA Gate: ✅ PASS (92/100) — `task.57.gate.1.*.yml`. NFRs all PASS. No blocking issues.

- ✅ **Success criteria (code):** central repair seam (15 call sites), deterministic finalise AC, skill-seam adoption, observability docs — all implemented + tested.
- ✅ **Tests:** `npm test` 1288/1288 + 32 new unit tests; harnesses (tool-call-repair 3/3, fullspine 14/14); typecheck/lint/format clean.
- ✅ **PR:** #296 → develop. **Security:** PASS. **Compliance:** N/A. **Docs:** runbook + dogfood doc updated.
- ⚠️ **Deferred (non-blocking):** Phase 5 clean dogfood `task.1` e2e proof — an operational run on a live `mastra start` server; production deployment CONDITIONAL on it (staging APPROVED; rollback `PIPELINE_TOOLCALL_REPAIR=0`).

**Detailed Verification Log:** see `task.57.dod.1.pipeline-toolcall-repair-and-observability.md`.

> Detailed implementation guide: [task.57.plan.pipeline-toolcall-repair-and-observability.md](task.57.plan.pipeline-toolcall-repair-and-observability.md)

## 1. Overview

A clean dogfood `developTaskWorkflow` run of `syntact-dogfood` `task.1`
(2026-06-29, PR [Gamaroff/syntact-dogfood#19](https://github.com/Gamaroff/syntact-dogfood/pull/19),
`MODEL_TIER_*=deepseek/deepseek-v4-*`) surfaced three defects in the syntact pipeline. This task fixes
them so dogfood runs on the OpenModel/DeepSeek gateway path are trustworthy and fully observable.

- **Scope:** the syntact framework (this repo) — NOT a `syntact-dogfood` fixture edit.
- **Key deliverables:**
  1. A central **`repairToolCall`** seam so a provider that emits malformed tool-call argument JSON
     (invalid escapes, code fences) no longer silently drops the tool call.
  2. **Deterministic finalise AC** — the AC dimension reads the work-item doc in code, never depending on
     a model tool-call firing.
  3. **Observable dogfood runs** — the QA Format Gate's mid-run commits no longer trigger a `mastra dev`
     rebundle/restart that truncates PR comments; runbook documents the stable invocation.
  4. **Skill-seam adoption** — develop/qa agents use `listSkills`/`getSkill`/`searchSkills` (task.28/29)
     instead of ad-hoc `bash grep` against vendored skill docs.
- **Expected outcome:** a clean dogfood `task.1` run on a stable server posts complete PR comments, the
  finalise AC dimension evaluates (not `readFileTool unavailable`), and no `Error converting tool call
  input to JSON` appears in the run log.

## 2. Motivation

**Current problems (observed in the live run):**

1. **Tool calls silently dropped on a provider escaping defect.** DeepSeek-v4 emits tool-call argument
   JSON with invalid escape sequences (e.g. a `grep` regex `a\|b` serialises a literal `\|`, which is not
   a legal JSON escape). `@mastra/core` throws `Error converting tool call input to JSON` and the call
   never reaches the tool. Seen 4× in QA cycle 1 alone.
2. **DoD AC dimension degraded.** The finalise agent's `readFileTool` calls die the same way, so it
   reports `readFileTool unavailable: cannot read task body to verify AC traceability` → AC =
   `NEEDS_MANUAL_REVIEW` (it surfaced as `❌ FAIL` on the prior PR #18). `readFileTool` IS correctly wired
   on both finalise agents (commit `620603b`, #288) — this is a runtime model-output defect, not wiring.
3. **Cloned skills never used.** The structured skill-discovery tools (`listSkills`/`getSkill`/
   `searchSkills`, task.28/29) were invoked **0 times**; the QA agent instead tried `bash grep` against the
   clone's vendored `.agents/skills/{develop-task,qa-task,qa-fix}/SKILL.md` — and all those calls failed
   via defect #1. The clone's skills were effectively not read.
4. **Truncated PR comments.** Each QA Format Gate cycle commits a formatting diff; that triggered
   `mastra dev` to rebundle and **SIGINT-restart the server mid-run**, tearing down the observability /
   tracker exporter. The git branch completed, but the `qa-cycle-2` and finalise DoD PR comments never
   posted.

**Benefits of the solution:**

- Tool-using agents become robust to provider JSON-escaping quirks (DeepSeek and any future gateway model)
  — fixes the AC degradation AND skill-read failures with one central change.
- The DoD AC verdict stops being a circular/unreliable advisory and becomes a deterministic signal.
- Dogfood runs are observable end-to-end — PR comments are complete, so the run is reviewable.
- The task.28/29 skill seam is actually exercised, so the dogfood validates what it was built to validate.

## 3. Technical Background

**Model routing (current).** `src/mastra/agents/model-config.ts` → `resolveTierModel(tier)` maps each tier
to a `ModelWithRetries[]` fallback chain, passing every entry through `viaOpenModel → viaDeepSeek →
viaOpenRouter`. `MODEL_TIER_CODE=deepseek/deepseek-v4-pro` routes via `viaDeepSeek` to a custom
OpenAI-compatible provider config `{ providerId: 'deepseek', modelId, url, apiKey }`. There is **no**
tool-call repair anywhere today (`grep -rn repairToolCall src/mastra` → none).

**Failure locus.** `@mastra/core` 1.45's AI-SDK-v5 stream transform parses the model's tool-call
`arguments` string as JSON; an invalid escape throws `Error converting tool call input to JSON` and the
tool call is discarded (the agent proceeds as if it never called the tool). The parse/assembly happens
*downstream* of the model's `doStream` — so a model-wrapping middleware may not see the raw `arguments`
string before the throw; Phase 0 must confirm the interception point (see Phase 0).

**Finalise (current).** `createFinaliseStep(finaliseAgent)` (`src/mastra/pipeline/steps/finalise-step.ts`)
runs the agent over the work-item doc; acceptance is already **gate-authoritative** (task.52 / commit
`d7d256b`): the deterministic QA gate decides `accepted`, and the agent's five DoD dimensions +
`blocker.halted` are advisory. The AC dimension is computed inside the agent's reasoning and depends on
`readFileTool` firing — which defect #1 prevents.

**Skill seam (current).** `src/mastra/pipeline/tools/skill-tools.ts` resolves per-run repo skills + a host
baseline (`skill-baseline.ts`) into `listSkills`/`getSkill`/`searchSkills` (task.28/29). These tools are
wired but the develop/qa agent prompts don't steer the model to them, so the model improvises with `bash`.

**Dev-server (current).** `npm run dev` = `mastra dev`, which watches and rebundles on file changes. A
QA-loop `git commit` of a formatting diff during the run triggers a rebundle → SIGINT restart →
observability exporter shutdown.

> Current vs target architecture and the exact repair-seam options are detailed in the plan file's
> "Decision Flow" and Phase 1.

## 4. Scope

**In scope:**

- ✅ A central `repairToolCall` mechanism for all pipeline agents (model-config or shared generate wrapper).
- ✅ Deterministic finalise AC dimension (read the doc in code; stop depending on the agent tool-call).
- ✅ Stable dogfood invocation: `mastra start` (no watcher) and/or a `mastra dev` watch-ignore for
  `src/mastra/public/` (the `mastra.db` WAL) + the workspace root; runbook update.
- ✅ Skill-seam adoption: prompt/wiring so develop/qa agents call `listSkills`/`getSkill`/`searchSkills`.
- ✅ Unit tests for the repair function and deterministic AC; a documented clean dogfood re-run as proof.

**Out of scope:**

- ❌ Editing `syntact-dogfood` source or fixtures (the dogfood invariant — it is built BY the pipeline).
- ❌ Changing the default model tiers away from `google/*` (the DeepSeek tiers are a deliberate `.env`
  A/B; this task makes the pipeline robust to such a choice, it does not mandate it).
- ❌ Patching `node_modules/@mastra/core` (the fix must live in app code / a supported seam).
- ❌ Re-architecting the QA gate or acceptance logic (task.52 already made acceptance gate-authoritative).

## 5. Breaking Changes

**None — internal pipeline behaviour only.** No public API, schema, or tracker-contract change.

- The repair seam is additive: when a model emits valid JSON, the repair function is a no-op pass-through.
- Deterministic AC changes only how the AC *advisory dimension* is computed; acceptance remains
  gate-authoritative (unchanged), so the accept/reject verdict for any run is unaffected.
- The dogfood invocation guidance changes (`mastra start` for runs) — a runbook/doc change, not a code API.

## 6. Implementation Plan

> Detailed implementation guide: [task.57.plan.pipeline-toolcall-repair-and-observability.md](task.57.plan.pipeline-toolcall-repair-and-observability.md)

### Phase 0 — Spike: confirm the repair seam (Risk: Medium)

> **Seam viability — verified during review (2026-06-30):** the originally-preferred `wrapLanguageModel`
> seam has two open problems. (a) `ai` is **not** an installed/declared dependency (only `@ai-sdk/provider`,
> `provider-utils-v5/v6`, `provider-v5/v6` are present) — `import { wrapLanguageModel } from 'ai'` fails as
> written and would need `ai` added or the symbol sourced from an installed package. (b) `resolveTierModel`
> returns model **strings / config objects** (`viaDeepSeek` → `{ providerId, modelId, url, apiKey }`), **not**
> `LanguageModelV2` instances — `wrapLanguageModel` wraps instances, so it cannot simply wrap the resolver
> output. The AI-SDK-native fix for *this exact* failure is `experimental_repairToolCall` on the
> generate path, so it is now the **primary** candidate (was "fallback"); `wrapLanguageModel` is the
> fallback, contingent on resolving (a) and (b).

- [x] **Primary (CONFIRMED — this is the seam):** `@mastra/core@1.45` dist forwards the AI-SDK
      `experimental_repairToolCall` option (`dist/_types/@internal_ai-sdk-v5` declares it; chunks destructure
      + invoke it). Threaded via `withToolCallRepair(...)` on the generate options — no `ai` dep needed.
- [x] **Fallback (evaluated, NOT needed):** `wrapLanguageModel` is unusable anyway — `resolveTierModel`
      returns config objects/strings, never `LanguageModelV2` instances, and `ai` is not installed. The
      primary seam works, so the fallback was not pursued.
- [x] Capture a minimal repro of the `\|` invalid-escape failure as a fixture string (`DEEPSEEK_MALFORMED_ARGS`
      in `tool-call-repair.spec.ts` / `.harness.ts`).

### Phase 1 — Central tool-call repair (Risk: Medium)

- [x] Added pure `repairToolCallArguments(raw)` util (re-escape stray backslashes, strip ```json fences),
      type-strip-safe, 18 unit tests (`tool-call-repair.spec.ts`).
- [x] Wired centrally via `withToolCallRepair(opts)` (adds `experimental_repairToolCall`, gated on
      `PIPELINE_TOOLCALL_REPAIR`) at all 15 pipeline `agent.generate` call sites (develop loop, qa loop,
      finalise, review, create-pr, commit, resume-detector).
- [x] Harness asserts the repair callback fixes the DeepSeek `\|` fixture so the tool call would fire
      (`tool-call-repair.harness.ts` IV1/IV2).

### Phase 2 — Deterministic finalise AC (Risk: Medium)

- [x] Compute the AC dimension in code via `computeAcDimension` (`finalise-ac.ts`), reading the doc from
      `state.resolvedWorkItemFile` — checkbox state + criteria-section presence + (story) AC→task mapping /
      Dev Agent Record, (task) Success Criteria + Progress Tracking. Overrides `out.dimensions.ac` in
      `finalise-step.ts`; 10 unit tests (`finalise-ac.spec.ts`).
- [x] Agent narrative stays advisory; `acceptByGate` untouched — acceptance remains gate-authoritative
      (task.52), no verdict change.

### Phase 3 — Dogfood run observability (Risk: Low)

- [x] Documented `mastra start` (built bundle, no watcher) as the stable-run requirement — prominent
      section + Prerequisites + Troubleshooting rows in `docs/runbooks/trigger-develop-pipeline.md`, and an
      observability caveat in `docs/development/syntact-dogfood-repo.md`.
- [x] No reliable `mastra dev` watch-ignore exists for the per-run clone + `mastra.db` WAL, so the
      `mastra start` requirement is documented prominently instead (the documented fix, not a config tweak).

### Phase 4 — Skill-seam adoption (Risk: Medium)

- [x] Wired `workspaceSkillInstructionFragment` + the real `workspace-skill`/`workspace-skill-read` tools
      into the un-wired agents: `develop-task-agent`, `qa-task-agent`, `qa-fix-task-agent`, and
      `qa-story-agent` (story-side `develop-agent`/`qa-fix-agent` already had them). The fragment steers the
      model to the skill tools instead of `bash grep`. (Naming correction: the agent-callable tools are
      `workspace-skill`/`workspace-skill-read`; there is no `searchSkills` tool.)
- [x] Harness (`tool-call-repair.harness.ts` IV3) asserts those agents expose the skill tools in a
      representative run. (The e2e "≥1 invocation" telemetry proof is Phase 5.)

### Phase 5 — Proof: clean dogfood re-run (Risk: Low)

- [ ] On a stable server, run `developTaskWorkflow` for dogfood `task.1`; verify complete PR comments,
      AC dimension evaluated (not `unavailable`), zero `Error converting tool call input to JSON`, and at
      least one skill-tool invocation. Record evidence in the implementation report.

## 7. Files Summary

**Core implementation:**
1. ✅ `src/mastra/agents/model-config.ts` — wire the central repair seam (or `wrapLanguageModel`).
2. ✅ `src/mastra/pipeline/tools/tool-call-repair.ts` *(new)* — pure `repairToolCallArguments` util.
3. ✅ `src/mastra/pipeline/steps/finalise-step.ts` — deterministic AC computation.
4. ✅ `src/mastra/pipeline/agents/require-agent-object.ts` — `generateStructured` (fallback wiring point).
5. ✅ `src/mastra/agents/develop-story/*` + `src/mastra/agents/develop-task/*` — skill-seam prompt updates.

**Tests:**
6. ✅ `src/mastra/pipeline/tools/tool-call-repair.spec.ts` *(new)* — escape/fence repair unit tests.
7. ✅ `src/mastra/pipeline/steps/finalise-step.spec.ts` — deterministic-AC unit tests.
8. ✅ A harness (`*.harness.ts`) asserting tool calls fire under a DeepSeek-shaped malformed-args fixture.

**Documentation:**
9. ✅ `docs/runbooks/trigger-develop-pipeline.md` — stable (`mastra start`) invocation for runs.
10. ✅ `docs/development/syntact-dogfood-repo.md` — note the observability caveat + stable-run guidance.

## 8. Testing Strategy

**Unit:** `repairToolCallArguments` over a table of malformed inputs (stray `\|`, `\d`, unterminated
fences, valid JSON pass-through) → all yield parseable JSON or an unchanged valid string. Deterministic AC
over fixture docs (all-checked / unchecked / missing Dev Agent Record). Command: `npm test`
(type-strip-safe specs) + `npm run harness` for the `@mastra/core`-dependent paths.

**Integration (harness):** drive an agent with a stubbed model that emits the `\|` malformed tool-call and
assert the tool executes after repair; assert a skill tool is invoked in a representative develop/qa run.

**End-to-end (proof):** a full dogfood `task.1` `developTaskWorkflow` run on a stable server — the
acceptance evidence in Phase 5.

**Baseline to capture:** the failing run's log (PR #19) — 4× `Error converting tool call input to JSON`,
AC `readFileTool unavailable`, 3 PR comments — is the before-state to measure the fix against.

## 9. Success Criteria

**Functional:**
- [ ] A clean dogfood `task.1` run posts complete PR comments (`pr-opened`, every `qa-cycle-N`, every
      `qa-fix-N`, and the finalise DoD).
- [x] Finalise AC dimension evaluates from a real doc read (no `readFileTool unavailable`) — `computeAcDimension`
      reads the doc in code; the AC dimension no longer depends on a model tool-call at all.
- [ ] Zero `Error converting tool call input to JSON` in the run log under the DeepSeek tiers.
- [ ] At least one skill-discovery tool invocation in a representative run — tracked by the **real** tool IDs
      `workspace-skill` (action `list`|`get`) and `workspace-skill-read` (there is no `searchSkills` tool;
      `listSkills`/`getSkill` are internal `skill-ops` helpers, not agent-callable tools).

**Performance / robustness:**
- [x] Repair is a no-op for valid JSON (no latency/behaviour change on well-formed providers) — try-parse
      fast path returns the input unchanged; `withToolCallRepair` is identity when `PIPELINE_TOOLCALL_REPAIR=0`.
- [ ] No new server restarts during a run (stable invocation).

**Code quality:**
- [x] `npm run typecheck` ✅, `npm run lint` ✅ (exit 0), `npm test` ✅ (1288/1288), task.57 harnesses ✅
      (`tool-call-repair` 3/3, `develop-task-fullspine` 14/14, `resume-run` 1/1 isolated). Two unrelated
      full-suite harness files are pre-existing flake/timeout (see implementation report).
- [x] New code co-located `.spec.ts` (`tool-call-repair.spec.ts`, `finalise-ac.spec.ts`); repair util +
      `finalise-ac` are type-strip-safe (no `@mastra/core` runtime import — verified under `npm test`).

**Migration / docs:**
- [x] Runbook + dogfood doc updated with the stable-run (`mastra start`) guidance.
- [ ] Implementation report records the before/after run evidence.

## 10. Risk Assessment

**HIGH**
1. **Repair seam not available where expected.**
   - Probability: Medium · Impact: High (blocks the central fix).
   - Mitigation: Phase 0 spike confirms the seam before committing. Primary candidate is the AI-SDK-native
     `experimental_repairToolCall` generate-option (contingent on Mastra 1.45 forwarding it); fallback is a
     `wrapLanguageModel` middleware, which is NOT a drop-in — `resolveTierModel` returns config objects (not
     `LanguageModelV2` instances) and `ai` is not an installed dependency, so both must be resolved first.
   - Rollback: feature-flag the repair (env `PIPELINE_TOOLCALL_REPAIR=0`) → pass-through, == today.

**MEDIUM**
2. **Over-aggressive repair corrupts valid args.**
   - Probability: Medium · Impact: Medium.
   - Mitigation: repair only on parse-failure (try `JSON.parse` first; repair+reparse only if it throws);
     extensive unit table incl. valid-JSON pass-through.
   - Rollback: env off-switch above.
3. **Deterministic AC diverges from the agent narrative and confuses readers.**
   - Probability: Low · Impact: Medium.
   - Mitigation: AC stays advisory; acceptance unchanged (gate-authoritative); the DoD artifact notes the
     dimension is computed deterministically.

**LOW**
4. **`mastra dev` offers no watch-ignore for the DB.**
   - Probability: Medium · Impact: Low.
   - Mitigation: standardise `mastra start` for runs; document it — no code dependency on the ignore.

## 11. Rollback Plan

**Immediate (< 1 hour):**
- Triggers: typecheck/lint/test/harness red after merge, or a dogfood run regresses (fewer comments, new
  tool failures).
- Steps: set `PIPELINE_TOOLCALL_REPAIR=0` (repair pass-through) and/or `git revert` the task's merge
  commit; redeploy/restart the dev loop.
- Validation: re-run the harness; confirm pre-task behaviour restored.

**Partial (1–2 hours):**
- Keep Phase 1 (repair) if proven; revert only Phase 2 (deterministic AC) or Phase 4 (skill prompts) if one
  of those is the regressor — phases are independent.

**Forward fix:**
- For non-blocking issues (e.g. a single malformed-arg shape still slips through), extend the repair table
  and add a regression fixture rather than reverting.

**Rollback triggers:**
- Critical: acceptance verdict changes for a previously-accepted run; pipeline can't complete a dogfood run.
- Non-critical: cosmetic DoD wording, a missed edge in the repair table → fix forward.

---

## Progress Tracking

- [x] Phase 0 — Spike: confirm repair seam (resolved in-code: `@mastra/core@1.45` forwards the AI-SDK repair hook; `ai`/`wrapLanguageModel` fallback not needed)
- [x] Phase 1 — Central tool-call repair (`tool-call-repair.ts` + `withToolCallRepair` wired at all 15 pipeline `agent.generate` call sites)
- [x] Phase 2 — Deterministic finalise AC (`finalise-ac.ts` `computeAcDimension`; AC dimension computed in code, advisory-only)
- [x] Phase 3 — Dogfood run observability (`mastra start` guidance in runbook + dogfood doc)
- [x] Phase 4 — Skill-seam adoption (`workspace-skill`/`workspace-skill-read` wired into develop-task/qa-task/qa-fix-task + qa-story agents)
- [ ] Phase 5 — Proof: clean dogfood re-run (operational: requires a live `mastra start` server; deferred to a follow-up run — see implementation report)

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Testing Date**: 2026-06-30
**Quality Score**: 92/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.57.qa.1.pipeline-toolcall-repair-and-observability.md](./task.57.qa.1.pipeline-toolcall-repair-and-observability.md)
- **Gate File**: [task.57.gate.1.pipeline-toolcall-repair-and-observability.yml](./task.57.gate.1.pipeline-toolcall-repair-and-observability.yml)

### Test Coverage Summary
- **Tests Executed**: full `npm test` 1288/1288 + 32 new task.57 unit tests; harnesses (tool-call-repair 3/3, fullspine 14/14)
- **Phases Verified**: 4/5 (Phase 5 = operational dogfood run, deferred)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No correctness bugs. The adversarial code review's advisory findings (checkbox false-FAIL on fenced
examples, heading anchoring, callback string-guard) were addressed and covered by new regression tests.
Production deployment is CONDITIONAL on the Phase 5 dogfood e2e proof (env off-switch is the rollback).

## QA Artifact Locations

- QA report: `task.57.qa.1.pipeline-toolcall-repair-and-observability.md`
- Bug reports (if any): `task.57.bug.N.<name>.md`
- Quality gate: `task.57.gate.1.pipeline-toolcall-repair-and-observability.yml`

## References

- Tracking issue: [#295](https://github.com/Gamaroff/syntact/issues/295)
- Failing run: PR [Gamaroff/syntact-dogfood#19](https://github.com/Gamaroff/syntact-dogfood/pull/19)
  (closed PR #18 was the prior instance with AC ❌ FAIL).
- `src/mastra/pipeline/steps/finalise-step.ts` (task.52 comments, ~L210–219) — already documents
  "workspace read tool-calls don't fire."
- Skill seam: task.28 (workspace skill discovery), task.29 (host baseline),
  `src/mastra/pipeline/tools/skill-tools.ts` / `skill-baseline.ts`.
- Gateway routing: `src/mastra/agents/model-config.ts` (`viaDeepSeek` / `viaOpenModel` / `viaOpenRouter`).

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-06-30 | Initial GitHub issue created (#295) |
<!-- github-sync-changelog-end -->

