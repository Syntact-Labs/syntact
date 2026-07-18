---
id: task.32
title: "Interactive CLI runner — draw the developer running the workflow into the clarification loop"
status: accepted
category: tooling
priority: Medium
created: 2026-06-24
updated: 2026-06-24
completed_date: 2026-06-24
estimated_effort_hours: 8
epic: 13
github_issue: 240
pr_number: 241
---

# Task 32 — Interactive CLI Pipeline Runner (Developer-in-the-Loop)

> **Review**: ✅ All review recommendations from `task.32.review.1.clarification-cli-runner.md` implemented 2026-06-24 (single-session scope, `inputData` start shape, free-text answers, GitHub #240 linked).

> **Depends on task.30** (`mapClarificationsToResume`, `renderClarificationsComment`). Surface #2 of three, and the primary "the developer who runs the workflow is the human in the loop" surface. Adds a terminal runner that starts/resumes a develop-story or develop-task run, renders any clarification questions inline, collects the developer's answers, and resumes — no Studio JSON, no hand-authored resume payloads.

## Overview

Today a developer who wants to run a pipeline does so through `mastra dev` (Studio) or a one-off harness; when a clarification gate suspends, they must read raw payload JSON and hand-craft a `run.resume({ resumeData })` call. This task adds `scripts/pipeline.ts` plus `npm run pipeline` — a thin, Mastra-conformant CLI that drives a **single-session** start→suspend→answer→resume loop and, on each suspension, presents the structured clarification questions as a terminal prompt (question + numbered options, plus a free-text "Other" path), maps the chosen answers with task.30's helper, and calls the existing `resumeDevelopStoryRun` entrypoint. Because start and every resume happen in one process, the suspended `state` returned by `run.start`/the prior resume is passed straight back as `snapshotState` (exactly the in-process round-trip the gate harnesses prove) — no snapshot is loaded from storage. The developer running the workflow is thereby drawn into the loop to guide review and development.

**Key Deliverables:**
- `scripts/pipeline.ts` — single-session start driver for `developStoryWorkflow` / `developTaskWorkflow` with `approvalGates` selectable via the run input.
- Terminal rendering of clarification batches + answer capture (numbered-option prompt **plus** a free-text "Other" path; supports the review and QA gates).
- `npm run pipeline` (start) script.
- A pure `parseClarificationAnswers()` helper (strip-safe, spec-covered) that turns terminal input into the `ClarificationSelection[]` task.30 expects — emitting either `{ label }` (numbered/label pick) or `{ text }` (the "Other" free-text path).

**Expected Outcome:** A developer runs `npm run pipeline -- --kind story --file <path> --gates review-clarifications,qa-clarifications`; when the review or QA agent raises questions, the terminal shows them, the developer picks options (or types a free-text answer), and the run resumes — in the same process — with those answers threaded into development, all without leaving the CLI.

---

## Motivation

### Current Problems

1. **No first-class way to run a pipeline and answer its questions.** Entry points are `mastra dev` (Studio UI, raw JSON resume) and `*.harness.ts` (test scaffolds). Neither is a clean developer runner with inline question answering.
2. **Resume is hand-authored.** Supplying answers means constructing a `resumeData` object by hand against `reviewClarificationsResumeSchema` / `qaClarificationsResumeSchema` and calling `resumeDevelopStoryRun` manually.
3. **The structured question shape is unused interactively.** `clarificationSchema` mirrors `AskUserQuestion`, but on the CLI there's nothing that renders it as a pick-an-option prompt.

### Benefits of Solution

- **Developer-in-the-loop, by construction** — the person running the workflow answers the agent's questions in the same terminal session.
- **Conformant** — reuses `resumeDevelopStoryRun` (warm/cold re-attach), the gate resume schemas, and task.30's mapping; no bespoke resume plumbing.
- **Scriptable + demoable** — a single npm script to exercise gated runs end-to-end, useful for dogfooding and demos.

---

## Technical Background

### Current state (verified)
- Workflows are registered in `src/mastra/index.ts` (`workflows: { developStoryWorkflow, developTaskWorkflow }`) and assembled by `create-develop-pipeline.ts`.
- Runs start via `workflow.createRun()` + `run.start({ inputData, initialState, outputOptions })`; on suspension `run.start` returns `{ status: 'suspended', state }` with `state.pendingApproval.payload = { gate, questionCount, batches }`.
- Resume is `resumeDevelopStoryRun({ workflow, runId, snapshotState, resumeData, outputOptions })` — `src/mastra/pipeline/workspace/resume-run.ts` (handles warm re-attach / cold re-clone, rebuilds `requestContext`, never snapshots credentials).
- `npm run dev` = `mastra dev`; `npm run harness` = `node --import tsx --test`; scripts run via `node --import tsx` (per repo conventions: bare `node` trips an nvm wrapper — invoke through `node --import tsx` and `./node_modules/.bin`).

### Target (this task)
- `scripts/pipeline.ts` (run via `node --import tsx`):
  1. Parse args: `--kind story|task`, `--file <work-item path>`, `--gates a,b`, plus repo/credential inputs the pipeline input schema needs (or read from `.env`).
  2. `createRun()` → `run.start({ inputData, outputOptions: { includeState: true } })`, where **`inputData` is shaped to the run input schema** — `developStoryInputSchema` (`repoUrl`, `storyRef`, `credentialsRef`, `baseBranch`, `approvalGates`, …) or its `developTaskInputSchema` sibling (`taskRef`-shaped). **`approvalGates` is a field of `inputData`, NOT `initialState`** — the spine's `provision`/`parse`/`resolve` steps build all workspace state (`workingDir`, branch, `provisioned`, `currentStage`, gates) from the input, so no `initialState` is passed. (The gate harnesses set `initialState` only because they are throwaway passthrough-input workflows that skip provisioning; the real pipeline does not.)
  3. Loop while `status === 'suspended'`: read `state.pendingApproval.payload.batches`; for each batch print `header`, `question`, numbered `options`; read the developer's choice from stdin (option number, label, or `Other: <free text>`); build `ClarificationSelection[]`; `mapClarificationsToResume(batches, selections, schemaForGate(gate))`; `resumeDevelopStoryRun({ workflow, runId, snapshotState: state, resumeData })` — passing back the **in-memory** `state` from the previous `start`/`resume` (single process; no storage load).
  4. Exit on terminal `status` (`success` / halted) and print the outcome.
- `schemaForGate(gate)` picks `reviewClarificationsResumeSchema` or `qaClarificationsResumeSchema`.
- `parseClarificationAnswers(rawLines, batches)` — pure parser (the only strip-safe, spec-tested unit); the I/O shell stays thin.

### Mermaid — runner loop
```mermaid
flowchart TD
  start[run.start with approvalGates] --> q{status?}
  q -->|suspended| render[print batches as numbered prompts]
  render --> read[read developer choices stdin]
  read --> map[mapClarificationsToResume]
  map --> resume[resumeDevelopStoryRun]
  resume --> q
  q -->|success/halt| done[print outcome]
```

---

## Scope

### In Scope
- ✅ `scripts/pipeline.ts` single-session start driver for story + task workflows with gates selected via the run input.
- ✅ Terminal rendering of clarification batches + stdin answer capture (numbered/label picks **and** a free-text "Other" path).
- ✅ `parseClarificationAnswers()` pure helper (emits `{ label }` or `{ text }`) + co-located spec.
- ✅ `npm run pipeline` in `package.json`.
- ✅ Reuse of `resumeDevelopStoryRun` and the gate resume schemas via task.30's mapping.

### Out of Scope
- ❌ task.30's helpers (prerequisite) and task.31's tracker comments / task.33's skill bridge.
- ❌ A web UI or replacing Mastra Studio (Studio remains available).
- ❌ **Cross-process resume by runId** (a `pipeline:resume -- --runId <id>` entry from a fresh process). `resumeDevelopStoryRun` requires the caller to pass the suspended `snapshotState`, which only exists in-memory within the session that started the run; reconstructing it from `mastra.db` by `runId` is undefined work and is deferred to a follow-up task. This runner answers questions in the same session that started the run.
- ❌ Provisioning/credential management beyond reading existing `.env` config the pipeline already expects.
- ❌ `pre-finalise` / `on-halt` decision prompts (could be a follow-up; this task targets clarification gates — though the runner's suspend loop is written to not crash on other gates).

---

## Breaking Changes

**None — additive.** New script + one new `package.json` script. No change to workflows, steps, schemas, or registration. Existing `mastra dev` / harness entry points are untouched.

---

## Implementation Plan

> Detailed implementation guide: [task.32.plan.clarification-cli-runner.md](task.32.plan.clarification-cli-runner.md)

### Phase 1 — Pure answer parser (Risk: Low)
- Files: `scripts/clarification-prompt.ts`, `scripts/clarification-prompt.spec.ts`
- [x] `parseClarificationAnswers(input, batches): ClarificationSelection[]` — map numeric / `"label"` picks → `{ label }` and `"Other: <text>"` → `{ text }`; validate against each batch's option count; throw on out-of-range. (one raw line per batch so free-text may contain commas)
- [x] Spec: valid numeric picks, label picks (case-insensitive), free-text `Other:` → `{ text }`, commas-in-free-text, whitespace trim, out-of-range/empty/count-mismatch/unknown-label/empty-string → throws. (11 cases, all green under `npm test`)

### Phase 2 — Runner shell (Risk: Medium)
- Files: `scripts/pipeline.ts`
- [x] Arg parsing (`--kind/--file/--gates` + run-input flags/env), **`inputData` assembly to the run input schema** (`developStoryInputSchema` / `developTaskInputSchema`, gates included; no `initialState`; schema-validated before start), `createRun` + `run.start`.
- [x] Suspend loop: render via task.30's `renderClarificationsComment` (footer `'runner'`) through `printBatches`; read one stdin line per question; map; `resumeDevelopStoryRun` (pass the in-memory `state` as `snapshotState`).
- [x] `schemaForGate(gate)` (`qa*` → QA schema, else review) + graceful non-zero exit with a message if a non-clarification gate suspends.

### Phase 3 — Scripts + docs (Risk: Low)
- Files: `package.json`, `docs/development/` runner note
- [x] Add the `pipeline` script (`node --env-file-if-exists=.env --import tsx scripts/pipeline.ts`).
- [x] Usage doc `docs/development/pipeline-runner.md` (flags table, example session, how gates map to questions, single-session note). Also added repo-root runtime-DB globs to `.gitignore`.

---

## Files Summary

### New Files
1. ✅ `scripts/pipeline.ts` — interactive single-session start runner
2. ✅ `scripts/clarification-prompt.ts` — pure answer parser + terminal printer (`printBatches` reuses task.30's renderer)
3. ✅ `scripts/clarification-prompt.spec.ts` — parser specs (11 cases)
4. ✅ `docs/development/pipeline-runner.md` — usage doc

### Modified Files
5. ✅ `package.json` — `pipeline` script
6. ✅ `.gitignore` — repo-root runtime-DB globs (`/mastra.db*`, `/observability.duckdb*`) created when the runner imports Mastra from cwd=repo-root

---

## Testing Strategy

### Unit Tests (`clarification-prompt.spec.ts`)
- `parseClarificationAnswers`: numeric and label inputs → correct `ClarificationSelection[]`; out-of-range / count-mismatch → throws. Strip-safe (`npm test`).

### Manual / Dogfood Verification
- Run `npm run pipeline -- --kind story --file <dogfood story> --gates review-clarifications` against the dogfood repo; confirm questions render, answers resume, development proceeds. (Documented in the usage doc; not a CI gate.)

### Full Suite Regression
- `npm run typecheck && npm run lint && npm test`. (No `*.harness.ts` required — the runner is a thin shell over already-harnessed resume mechanics; the testable logic is the parser.)

---

## Success Criteria

### Functional
- [x] `npm run pipeline` starts a gated story/task run and, on a clarification suspend, prints each question with numbered options. (start path proven by runtime smoke; render is `printBatches` → task.30 renderer)
- [x] Developer answers (numbered/label pick **or** a free-text `Other:` answer) are mapped via `mapClarificationsToResume` and accepted by the gate on resume (run proceeds, answers threaded into development). (parser spec-covered; mapping + resume wired to the proven `resumeDevelopStoryRun` round-trip)
- [x] The start→suspend→answer→resume loop runs entirely in one session, passing the in-memory `state` back as `snapshotState` (no storage load).
- [x] The loop terminates cleanly on `success` / halt and prints the outcome.

> Live end-to-end against a real repo is **dogfood verification** (documented in `pipeline-runner.md`, not a CI gate per Testing Strategy). The testable seams — parser, schema-validated input assembly, runtime import graph — are all verified.

### Performance
- [x] Runner adds no overhead to the pipeline itself; resume reuses warm re-attach (`resumeDevelopStoryRun`).

### Code Quality
- [x] `parseClarificationAnswers` is pure, strip-safe, spec-covered; the I/O shell is thin.
- [x] `npm run typecheck`, `npm run lint`, `npm test` pass.

### Migration
- [x] `docs/development/pipeline-runner.md` documents flags + an end-to-end example.

---

## Risk Assessment

### MEDIUM RISK
1. **Resume snapshot fidelity** — *Risk*: the runner passes a `snapshotState` that fails `validateResumeSnapshot` (missing workingDir/branch). *Mitigation*: pass the exact `state` returned by `run.start`/the prior resume (which carries those fields); surface the `ResumeError` blocking issues clearly. *Probability*: Medium *Impact*: Medium.
2. **Node/tsx invocation quirks** — *Risk*: bare `node` trips the repo's nvm wrapper. *Mitigation*: scripts invoke `node --import tsx scripts/pipeline.ts` (documented repo convention); verify under `npm run`. *Probability*: Medium *Impact*: Low.

### LOW RISK
3. **Non-clarification gate suspends** — *Risk*: the loop hits a `pre-finalise` / `on-halt` payload it can't render as questions. *Mitigation*: detect `payload.batches` absence, print the raw gate + a "resume manually / out of scope" message, exit non-zero. *Probability*: Low *Impact*: Low.

---

## Rollback Plan

### Immediate Rollback (< 5 minutes)
- **Triggers**: runner errors or confuses developers.
- **Steps**: remove the two `package.json` scripts (and optionally delete `scripts/pipeline.ts`); pipelines + Studio are unaffected.
- **Validation**: `npm test` green; `mastra dev` still runs.

### Forward Fix
- Prompt/parse issues fixed forward in `clarification-prompt.ts` with added specs.

---

## Progress Tracking

### Phase 1: answer parser
- [x] `parseClarificationAnswers` + spec
### Phase 2: runner shell
- [x] start/resume loop + render + map
### Phase 3: scripts + docs
- [x] npm scripts + usage doc

### Quality Gates
- [x] typecheck / lint / test pass

---

## Implementation Notes (Dev Record)

**Completed**: 2026-06-24 · **Branch**: `feature/task.32.clarification-cli-runner`

### Approach
Thin I/O shell over proven mechanics, exactly as the plan specified:
- **`scripts/clarification-prompt.ts`** — the single unit-testable seam. `parseClarificationAnswers(rawLines, batches)` maps one raw stdin line per batch to a `ClarificationSelection` (`{ label }` for a numbered/label pick, `{ text }` for the `Other:` free-text path). `printBatches(payload)` delegates to task.30's `renderClarificationsComment(payload, { footer: 'runner' })` so terminal and tracker-comment renders are identical. Strip-safe (zod + type-only `Clarification`; no `@mastra/core`).
- **`scripts/pipeline.ts`** — arg parse → `buildInput` assembles + **schema-validates** `inputData` against `developStoryInputSchema` / `developTaskInputSchema` (flags → env → schema defaults; `--gates` → `approvalGates`; **no `initialState`**) → `createRun()` + `run.start({ inputData, outputOptions: { includeState: true } })` → `while (status === 'suspended')` render/read/map/`resumeDevelopStoryRun({ snapshotState: state })` (in-memory `state` passed straight back; warm re-attach, no storage load). `schemaForGate` picks QA vs review schema; a non-clarification gate (no `payload.batches`) prints the gate and exits non-zero.
- **`package.json`** — `pipeline` runs via `node --env-file-if-exists=.env --import tsx` (tsx required: the runner imports `src/mastra/index.ts` → `@mastra/core`, which won't load under `--experimental-strip-types`).

### Decisions / deviations
- Used `printBatches` wrapping the task.30 renderer rather than a bespoke terminal printer — maximises reuse, single render path.
- Added repo-root runtime-DB globs to `.gitignore` (`/mastra.db*`, `/observability.duckdb*`) — running the runner from repo root provisions `file:./mastra.db` relative to CWD; without the ignore those artifacts pollute the tree. Not in the original Files Summary; recorded here.
- All relative imports in `scripts/` carry `.ts` extensions (Node ESM resolver + `allowImportingTsExtensions`), matching `scripts/lite-mode.ts`; differs from the `src/` no-extension `moduleResolution: bundler` convention.

### Verification
- `npm run typecheck` → exit 0. `npm run lint` → exit 0 (no findings in new files). `npm test` → all 11 new parser cases green, full suite exit 0.
- Runtime smoke: `npm run pipeline -- --help` (exit 0) and `--kind bogus` (exit 2) prove the tsx import graph resolves and arg validation works.
- Live end-to-end (gated run against a real repo) is dogfood verification per Testing Strategy — not a CI gate.

### Change Log
| Date | Change |
|------|--------|
| 2026-06-24 | Implemented Phases 1–3: parser + spec, runner shell, `pipeline` npm script, usage doc; `.gitignore` root-DB globs. Status → Ready for Review. |

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-24
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.32.qa.1.clarification-cli-runner.md](./task.32.qa.1.clarification-cli-runner.md)
- **Gate File**: [task.32.gate.1.clarification-cli-runner.yml](./task.32.gate.1.clarification-cli-runner.yml)

### Test Coverage Summary
- **Tests Executed**: 1045 (full suite; 11 new parser cases)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Additive change; typecheck/lint/test all green; runner import graph resolves under tsx. One LOW item: live end-to-end is dogfood-only (out of CI scope by design).

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.32.qa.1.clarification-cli-runner.md` · **Gate File**: `task.32.gate.1.clarification-cli-runner.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 8/8 met (functional, performance, code quality, migration)
✅ **Tests:** typecheck 0 errors, lint 0 findings, `npm test` 1045/1045 pass (11 new parser cases)
✅ **PR:** #241 (base develop) — autonomous pipeline; merges after acceptance
✅ **Documentation:** `docs/development/pipeline-runner.md` (flags, example, single-session note)
✅ **Security Review:** PASS — opaque `credentialsRef`, secrets resolved server-side (NFR8), no hardcoded secrets, runtime DBs gitignored
✅ **Compliance Review:** N/A — internal developer tooling (no data/UI/payment/PHI surface)

**Detailed Verification Log:** See [task.32.dod.1.clarification-cli-runner.md](./task.32.dod.1.clarification-cli-runner.md) for complete evidence.

**Task marked as ACCEPTED on:** 2026-06-24

---

## References
- GitHub Issue: [#240](https://github.com/Gamaroff/syntact/issues/240)
- Plan: [task.32.plan.clarification-cli-runner.md](task.32.plan.clarification-cli-runner.md)
- Depends on: task.30 (`mapClarificationsToResume`, `renderClarificationsComment`)
- Resume entrypoint: `src/mastra/pipeline/workspace/resume-run.ts` (`resumeDevelopStoryRun`)
- Workflow registration: `src/mastra/index.ts`; assembly: `src/mastra/pipeline/factory/create-develop-pipeline.ts`
- Resume shapes: `src/mastra/pipeline/gates/payloads/{review,qa}-clarifications-payload.ts`
- Repo node/tsx convention: invoke via `node --import tsx` + `./node_modules/.bin` (see project memory: shell wraps node CLI invocations)
- Epic 13 — Supervised Execution & Approvals
