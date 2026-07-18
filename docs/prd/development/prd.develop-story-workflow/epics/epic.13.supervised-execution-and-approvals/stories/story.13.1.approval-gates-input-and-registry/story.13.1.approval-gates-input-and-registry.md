---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 1
title: "approvalGates input + gate registry + four State fields"
status: "accepted"
priority: "High"
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.1)"
story_type: "foundation / supervised-execution wiring"
risk_level: "low"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-11
completed_date: 2026-06-11
pr_number: 137
dependencies: ["12.1"]
github_issue: 134
---

# Story 13.1: `approvalGates` input + gate registry + four State fields

| Field | Value |
|-------|-------|
| GitHub Issue | [#134](https://github.com/Gamaroff/syntact/issues/134) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **Pre-built-schema story, not greenfield.** The `approvalGates` input field
> (`src/mastra/workflows/develop-story/input-schema.ts:35-38`) and the four `stateSchema` approval
> fields (`approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog` —
> `src/mastra/workflows/develop-story/state.ts:239-265`) are **already typed by the now-complete Epic 12**,
> which deliberately reserved the *behaviour* for this epic ("TYPED here so Epic 13 attaches
> suspend/resume gate behaviour without re-shaping state. No Epic 12 step reads/writes these.").
> This story's **net-new** work is therefore narrow: (1) **verify** the pre-typed fields match the gate
> contract, (2) **add the gate registry** (gate name → owning stage — not yet present in `src/`), and
> (3) **wire the input echo into state** so `state.approvalGates` reflects the operator's run input.
> It does **not** re-add or re-shape the schema. [Source: epic.13 §"Note (pre-built schema — Epic 12)"]

## Status

Accepted

**Review**: ✅ All review recommendations from `story.13.1.review.1.approval-gates-input-and-registry.md` implemented 2026-06-11
**QA**: ✅ PASS (100/100) — `story.13.1.gate.1.approval-gates-input-and-registry.yml` (2026-06-11)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.13.1.qa.1.approval-gates-input-and-registry.md`
**Gate File**: `story.13.1.gate.1.approval-gates-input-and-registry.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** All 5 ACs + IV1/IV2/IV3 met (full code + test coverage)
✅ **Unit Tests:** 592/592 passing (5 new in the `approval-gates` suite); `tsc --noEmit` exit 0
✅ **PR Review:** PR #137 → epic branch, QA-approved (PASS 100/100)
✅ **Documentation:** Change Log, Dev Agent Record, and QA Testing Results updated (CHANGELOG.md N/A — internal module, no public behaviour change)
✅ **Security Review:** ✅ PASS — registry holds only static gate→stage metadata, no secrets (NFR8)
✅ **Compliance Review:** N/A — headless framework module, no GDPR/PCI/WCAG/auth surface
✅ **NFRs:** Security / Performance / Reliability / Maintainability all PASS

**Story marked as ACCEPTED on:** 2026-06-11

**Detailed Verification Log:** See `story.13.1.dod.1.approval-gates-input-and-registry.md` for complete verification evidence.

## Story

**As a** framework operator,
**I want** to opt a run into approval gates,
**so that** I can supervise high-consequence steps without losing the autonomous default for everything else.

## Acceptance Criteria

1. **Given** the `developStoryWorkflow` `inputSchema` and `stateSchema` (Epic 12 global), **When** the
   supervision layer is added, **Then** the `inputSchema` carries
   `approvalGates: enum('review-clarifications','qa-clarifications','pre-finalise','on-halt')[]`
   (default `[]`) — verified present and gate-contract-correct (not re-added).
2. **And** the four State Model approval fields (`approvalGates`, `suspendedFor`, `pendingApproval`,
   `approvalLog`) are present on the existing `stateSchema` — verified, **no new store, no migration**
   (CR2/NFR6).
3. **And** a gate registry maps each gate name → the stage that owns it (the net-new artifact this
   story adds).
4. **And** the input `approvalGates` is echoed into `state.approvalGates` so downstream gate stages read
   the operator's opt-in (rather than the schema default). [Source: epic.13 §"Note (pre-built schema —
   Epic 12)" — "wire the input echo into state"]
5. **And** an empty/absent `approvalGates` takes **no** approval path — the autonomous baseline (FR19)
   is preserved (a pure `isGateActive` guard returns `false` for every gate when the list is empty).

**Integration Verification:**

- **IV1**: a default run (no gates) takes no suspend-for-approval path and matches the autonomous
  baseline — `isGateActive([], gate)` is `false` for all four gates; no stage branches on approval.
- **IV2**: existing workflows unaffected — the `weatherAgent` / `weather-tool` / scorers / composite
  store / composition load and run unchanged; the registry is a new, side-effect-free module.
- **IV3**: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.1.plan.approval-gates-input-and-registry.md](story.13.1.plan.approval-gates-input-and-registry.md)

- [x] **Task 1: Verify the pre-typed input + State approval fields against the gate contract** (AC: 1, 2)
  - [x] Confirm `input-schema.ts:35-38` declares `approvalGates` as a `z.array(z.enum([...]))` with the
        exact four gate names and `.default([])` [Source: input-schema.ts:35-38]
  - [x] Confirm `state.ts:239-265` declares `approvalGates` (array, `.default([])`), `suspendedFor`
        (`enum('durability','approval')`, optional), `pendingApproval` (object `{ gate, payload,
        requestedAt }`, optional), and `approvalLog` (array of `{ gate, decision, at, by? }`,
        `.default([])`) [Source: state.ts:239-265]
  - [x] Confirm both schemas share the same four gate names; if they drift, the cross-check spec
        (Task 3) MUST fail — do **not** silently re-shape either schema (additive-only, CR2/NFR6)
  - [x] Document any mismatch as a blocking issue in the Dev Agent Record rather than editing the schema
        — **no mismatch found**; both schemas carry the identical four gate names in order.
- [x] **Task 2: Add the gate registry module** (AC: 3, 5)
  - [x] Create `src/mastra/workflows/develop-story/approval-gates.ts` — a strip-types-safe module
        (imports `zod` only; **no** `@mastra/core` import so it is unit-testable under
        `node --experimental-strip-types`) [Source: project memory — test-runner-strip-types-constraints]
  - [x] Export the canonical gate-name tuple `APPROVAL_GATE_NAMES` (`as const`) and
        `approvalGateEnum = z.enum(APPROVAL_GATE_NAMES)` plus the `ApprovalGate` type
  - [x] Export `GATE_REGISTRY: Record<ApprovalGate, { stage: string; crossCutting: boolean; description: string }>`
        mapping each gate → its **owning step `id`** (which equals the `currentStage` label for stages
        that write one): `review-clarifications → 'review-story'`, `qa-clarifications → 'qa-loop-body'`,
        `pre-finalise → 'finalise'`, `on-halt → '*'` (crossCutting — owns no single stage, fires at any
        Epic-10 HALT site) [Source: review-story-step.ts:25; qa-loop-body-step.ts:183; finalise-step.ts:22;
        epic.13 §Stories 13.3/13.4/13.7/13.8]
  - [x] Export the pure no-op guard `isGateActive(gates: readonly string[] | undefined, gate: ApprovalGate): boolean`
        (returns `false` for empty/absent `gates`) and `gatesForStage(stage, gates)` (active gates whose
        registry `stage` matches, plus crossCutting gates) — these are the seams Stories 13.2–13.8 call
  - [x] Add type-only re-exports/JSDoc noting behaviour (suspend/resume) is layered by Stories 13.2+
- [x] **Task 3: Cross-check spec for the registry and schema parity** (AC: 1, 2, 3, 5)
  - [x] Create `src/mastra/workflows/develop-story/approval-gates.spec.ts` (`node:test`, strip-types-safe)
        [Source: testing-strategy — package.json `test` script, coding-standards.md]
  - [x] Assert `APPROVAL_GATE_NAMES` equals the four contract names in order
  - [x] Assert `approvalGateEnum.options` (registry) === `developStoryStateSchema.shape.approvalGates`
        element enum options === the input-schema `approvalGates` element enum options (parity guard)
  - [x] Assert `GATE_REGISTRY` has exactly one entry per gate name and each `stage` is a non-empty string
  - [x] Assert `isGateActive([], g)` is `false` and `isGateActive([g], g)` is `true` for every gate (IV1)
  - [x] Assert `gatesForStage('finalise', ['pre-finalise'])` returns `['pre-finalise']` and that a
        crossCutting `on-halt` is returned for any stage when active
- [x] **Task 4: Wire the input echo into state** (AC: 4)
  - [x] In `parse-repo-url-step.ts` (the canonical "echo input contract → state" step), add
        `approvalGates: inputData.approvalGates ?? []` to the `setState({ ... })` call alongside the
        existing `repoUrl` / `baseBranch` echoes [Source: parse-repo-url-step.ts:39-46]
  - [x] Confirm the echo is additive — no other field in the `setState` call changes
  - [x] Note: the step's two early-return blocking paths (missing `repoUrl`; `RepoUrlParseError`)
        intentionally do **not** echo `approvalGates` — they are bail/HALT outcomes, not happy-path
        state writes, so the echo belongs only in the success `setState` [Source: parse-repo-url-step.ts:34-46]
- [x] **Task 5: Verify the autonomous baseline + typecheck** (AC: 5; IV1, IV2, IV3)
  - [x] Run `npm test` — the new spec passes (592/592 total); existing specs unaffected
  - [x] Run `npx tsc --noEmit` — exit 0 (IV3)
  - [x] Confirm no change to `src/mastra/index.ts` (registration untouched — IV2; byte-identical to HEAD)

## Dev Notes

### Previous Story Insights

This is the **first** story of Epic 13; there is no prior Epic-13 story. The immediately-relevant
upstream is **Epic 12 (✅ Complete)**, whose Story 12.1 added the four approval State fields and the
`approvalGateEnum` const to `state.ts` deliberately partial, reserving behaviour for this epic. Key
carry-forward facts verified against HEAD:

- The shared enum const `approvalGateEnum` already exists in `state.ts:6-11` (not exported) and is reused
  for the four state fields. [Source: state.ts:6-11]
- `parseRepoUrlStep` is the established "echo the Run-Input Contract into state" step — it already copies
  `repoUrl`, `repoHost`, `repoOwner`, `repoName`, `baseBranch` from `inputData` into `state` via
  `setState`. `approvalGates` is the one input field it does **not** yet echo. [Source: parse-repo-url-step.ts:39-46]
- The spec suite runs under `node --experimental-strip-types`; `@mastra/core` and octokit/jira.js do
  **not** load there, so step files have no co-located spec and logic is tested via type-strip-safe
  helpers. `zod` **does** load — `state.spec`-style parses run fine. [Source: project memory —
  test-runner-strip-types-constraints; develop-story-workflow.spec.ts:1-8]

### Data Models

This story adds **no new database entities and no migration** — the four approval State fields ride the
existing `developStoryStateSchema` (Epic 12) and approval suspends reuse the existing LibSQL snapshot
store (CR2/NFR6). [Source: epic.13 §"Incremental Technical Setup"; state.ts:237-265]

The four pre-typed approval State fields (verify-only — do not re-shape):

- `approvalGates: z.array(approvalGateEnum).default([])` — config echo of the input contract; empty ⇒
  fully autonomous (FR19). [Source: state.ts:239-242]
- `suspendedFor: z.enum(['durability','approval']).optional()` — why the run is suspended; both reasons
  skip working-dir cleanup (FR23/NFR10). [Source: state.ts:243-246]
- `pendingApproval: z.object({ gate, payload: z.unknown(), requestedAt: z.string() }).optional()` — the
  in-flight approval request. [Source: state.ts:247-254]
- `approvalLog: z.array(z.object({ gate, decision: z.string(), at: z.string(), by: z.string().optional() })).default([])`
  — the decision audit trail; a `WAIVED` decision requires `by` + reason (enforced in Story 13.8, not
  here). [Source: state.ts:255-265]

The **input** field (verify-only):

- `approvalGates: z.array(z.enum(['review-clarifications','qa-clarifications','pre-finalise','on-halt'])).default([])`
  — opt-in supervised-execution gates; empty ⇒ fully autonomous. [Source: input-schema.ts:35-38]

### API Specifications

No HTTP/REST surface in this story (headless Mastra workflow). The "contract" here is the typed
`inputSchema` / `stateSchema` and the new registry module's exported API:

```ts
// src/mastra/workflows/develop-story/approval-gates.ts (NEW)
export const APPROVAL_GATE_NAMES = [
  'review-clarifications', 'qa-clarifications', 'pre-finalise', 'on-halt',
] as const;
export type ApprovalGate = (typeof APPROVAL_GATE_NAMES)[number];
export const approvalGateEnum = z.enum(APPROVAL_GATE_NAMES);

export interface GateRegistryEntry { stage: string; crossCutting: boolean; description: string }
export const GATE_REGISTRY: Record<ApprovalGate, GateRegistryEntry>;

export function isGateActive(gates: readonly string[] | undefined, gate: ApprovalGate): boolean;
export function gatesForStage(stage: string, gates: readonly string[] | undefined): ApprovalGate[];
```

> **Single-source-of-truth note:** to stay additive (CR2/NFR6) this story does **not** refactor
> `state.ts` / `input-schema.ts` to import the registry tuple — those keep their own literal enums, and
> the registry's Task-3 parity spec is the guard that keeps all three in lockstep. A future DRY refactor
> (point both schemas at `APPROVAL_GATE_NAMES`) is optional and out of scope here. [Source: epic.13
> §"Note (pre-built schema — Epic 12)" — "not to re-add or re-shape the schema"]

### Owning-stage mapping (gate registry)

The registry's `stage` values are the **owning step `id`** so a future gate step can look up "is my
stage gated?" by its own `id`. For `review-story` and `finalise` the step `id` also equals the
`currentStage` label the step writes; `qaLoopBodyStep` writes loop counters rather than `currentStage`,
so its `id` (`qa-loop-body`) is the stable handle:

| Gate                    | Owning step `id` | crossCutting | Owning step / site |
| ----------------------- | ---------------- | ------------ | ------------------ |
| `review-clarifications` | `review-story`   | false        | `reviewStoryStep` (Stage 2, FR5) [Source: review-story-step.ts:25] |
| `qa-clarifications`     | `qa-loop-body`   | false        | `qaLoopBodyStep` (Stages 5–6, FR9) [Source: qa-loop-body-step.ts:183] |
| `pre-finalise`          | `finalise`       | false        | `finaliseStep` (Stage 7, FR10) [Source: finalise-step.ts:22] |
| `on-halt`               | `*`              | true         | any Epic-10 HALT site (FR6/FR7/FR9/FR19) — owns no single stage [Source: epic.13 §Story 13.4] |

### Component Specifications

N/A — headless workflow, no UI component. Suspended approvals surface in Mastra Studio's suspended-run
UI like any registered workflow (transport is Story 13.5, not here). [Source: epic.13 §Compatibility
Requirements]

### File Locations

- **New:** `src/mastra/workflows/develop-story/approval-gates.ts` — registry + canonical tuple + pure
  helpers (co-located with the workflow it serves; kebab-case module). [Source: coding-standards.md
  §Naming; source-tree.md]
- **New:** `src/mastra/workflows/develop-story/approval-gates.spec.ts` — co-located `node:test` spec.
  [Source: coding-standards.md; test-co-location convention]
- **Edit (one line):** `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts` — add the
  `approvalGates` echo to the existing `setState`. [Source: parse-repo-url-step.ts:39-46]
- **Verify-only (no edit):** `src/mastra/workflows/develop-story/state.ts`,
  `src/mastra/workflows/develop-story/input-schema.ts`. [Source: epic.13 pre-built-schema note]
- **Untouched:** `src/mastra/index.ts` (registration additive baseline, IV2).

### Testing Requirements

- Tests are **co-located** `*.spec.ts` files run via `node --experimental-strip-types --test "src/**/*.spec.ts"`
  (`npm test`). Keep new test modules import-only of strip-types-safe code (`zod`, the new registry,
  `state.ts`); never import `@mastra/core` from a spec. [Source: package.json `test` script; project
  memory — test-runner-strip-types-constraints]
- Step files (`parse-repo-url-step.ts`) have **no** co-located spec — they import `@mastra/core`. The
  one-line echo is covered transitively by `tsc --noEmit` + the registry/schema parity spec; do not add
  a step spec that would fail to load under strip-types. [Source: develop-story-workflow.spec.ts:1-8]
- Required assertions are enumerated in Task 3 (tuple order, three-way enum parity, registry
  completeness, `isGateActive` no-op guarantee, `gatesForStage`).
- Use `node:test` + `node:assert/strict`, matching `develop-story-workflow.spec.ts`. [Source:
  develop-story-workflow.spec.ts:1-2]

### Manual Testing Steps

**Prerequisites:**

- Repo checked out on the story branch; deps installed.
- This is a **headless** workflow (no app screens). "Manual testing" = running the type-check and the
  test suite, plus an optional Studio smoke check.

**Verification Steps:**

- **AC1/AC2 (schema verify):** `npx tsc --noEmit` → exit 0; open `state.ts:239-265` and
  `input-schema.ts:35-38` and confirm the four gate names + defaults are present and unchanged.
- **AC3 (registry):** `npm test` → the `approval-gates.spec.ts` suite passes, including the registry
  completeness + three-way enum parity assertions.
- **AC4 (input echo):** confirm `parse-repo-url-step.ts` `setState` includes `approvalGates:
  inputData.approvalGates ?? []` — and the parity/typecheck both stay green.
- **AC5 / IV1 (autonomous baseline):** `isGateActive([], g)` returns `false` for every gate (asserted in
  spec); no step file references the registry yet to branch the happy path.
- **IV2 (existing workflows):** `npx mastra build` (or `mastra dev` boot) succeeds; the `weatherAgent`
  and composition load unchanged; `src/mastra/index.ts` is byte-identical to HEAD.

**Edge Cases / Key Risks:**

- The three-way enum parity is the highest-value guard — if a future hand re-shapes one schema's enum,
  the parity spec must red. Verify the spec actually reads the live schema shapes (not a hard-coded
  copy).
- `on-halt`'s `crossCutting: true` is intentionally not tied to a single `currentStage` label — confirm
  `gatesForStage` returns it for *any* stage when active, not just one.

### Rollback Plan

- **What to revert:** the new `approval-gates.ts` + `approval-gates.spec.ts`, and the one-line
  `approvalGates` echo in `parse-repo-url-step.ts`.
- **Revert steps:** revert the PR (single commit/branch). No migration, no store change, no schema
  reshape — the Epic-12 approval State fields and input field pre-date this story and stay in place.
- **Impact of rollback:** `state.approvalGates` falls back to the schema `.default([])` (no operator
  echo); since no gate behaviour ships in this story, the autonomous baseline is unaffected either way.
- **Rollback complexity:** **Simple** (revert PR). No database migration involved.

### Technical Constraints

- **Versions:** Node ≥22.13, `@mastra/core ^1.38.0`, `zod ^4.4.3`, TypeScript `^6.0.3` strict / ES2022 /
  `moduleResolution: bundler` (no file extensions on relative imports). [Source: tech-stack.md]
- **Additive-only:** never alter/remove existing registrations or reshape the pre-built schema; register
  nothing new in `src/mastra/index.ts` for this story. [Source: coding-standards.md §Registration;
  epic.13 §Compatibility Requirements]
- **No secrets:** the registry holds only static gate→stage metadata — no tokens, no resolved secrets
  (NFR8). [Source: coding-standards.md §Patterns to avoid]
- **No-op guarantee (FR24/FR19):** empty/absent `approvalGates` must add no happy-path branching and no
  latency — the registry helpers are pure and only *consulted* by later stories' gate steps. [Source:
  epic.13 §Enhancement Details / Success criteria]

## Change Log

| Date       | Version | Description                              | Author   |
| ---------- | ------- | ---------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master    | SM Agent |
| 2026-06-11 | 1.1     | Review passed (9.5/10) — ready for development; O1/O2 fixes applied | Review-Story |
| 2026-06-11 | 1.2     | Implemented: verified pre-typed schemas (no reshape), added `approval-gates.ts` registry + spec, echoed `approvalGates` into state. 592/592 tests pass, `tsc --noEmit` clean, `index.ts` unchanged. Status → Ready for Review. | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (develop-story pipeline, Step 3 `/develop`)

### Debug Log References

- `npm test` → 592/592 passing, 0 fail (includes the new `approval-gates registry — Story 13.1` suite, 5 tests).
- `npx tsc --noEmit` → exit 0 (IV3).
- `git diff --stat src/mastra/index.ts` → empty; `index.ts` byte-identical to HEAD (IV2).

### Completion Notes

**Implementation Summary**: Strictly-additive foundation story for Epic 13. Verified the Epic-12
pre-typed `approvalGates` input field + four approval State fields are gate-contract-correct (no
reshape), added the net-new `approval-gates.ts` registry module with pure `isGateActive` /
`gatesForStage` helpers and `GATE_REGISTRY`, and echoed `inputData.approvalGates` into
`state.approvalGates` in `parseRepoUrlStep`'s success-path `setState`.

**Implementation Approach**:
- **Task 1 (verify-only)**: Confirmed `input-schema.ts:35-38` and `state.ts:6-11,239-265` both declare
  the identical four gate names (`review-clarifications`, `qa-clarifications`, `pre-finalise`,
  `on-halt`) in the same order. No drift → no schema reshape (CR2/NFR6 honoured). The input schema uses
  an inline `z.enum([...])`; state reuses the module-local `approvalGateEnum` const — both option lists
  match, parity holds.
- **Task 2**: Created `approval-gates.ts` importing `zod` only (no `@mastra/core`) so it loads under
  `node --experimental-strip-types`. Exports `APPROVAL_GATE_NAMES` (`as const`), `ApprovalGate` type,
  `approvalGateEnum`, `GateRegistryEntry`, `GATE_REGISTRY`, and the pure guards `isGateActive` /
  `gatesForStage`. Registry maps each gate → owning step `id`; `on-halt` is `crossCutting: true` with
  `stage: '*'`.
- **Task 3**: Created `approval-gates.spec.ts` (`node:test` + `node:assert/strict`). The three-way enum
  parity test reads the live schema shapes via a zod-v4 `.def`-based `elementOptions` helper (verified
  against installed zod 4.4.3 — `.def.innerType` → `.def.element` → `.options`), so a future reshape of
  any of the three enums goes red. Also covers tuple order, registry completeness, `isGateActive`
  no-op (IV1), and `gatesForStage` stage-owned + cross-cutting behaviour.
- **Task 4**: Added the single additive line `approvalGates: inputData.approvalGates ?? []` to the
  success-path `setState` in `parse-repo-url-step.ts` only — the two early-return blocking paths
  (missing `repoUrl`; `RepoUrlParseError`) intentionally do not echo it.
- **Task 5**: All verifications green (see Debug Log References).

**Testing Results**: 592/592 tests passing (5 new in the approval-gates suite). `tsc --noEmit` clean.

**Risk Acknowledgement**: risk_level `low`; pipeline auto-proceeded past the draft gate (review-story
already validated the story in Step 2). No `/qa-planning` run.

**Completion Date**: 2026-06-11

**Deferred Work**: None. Gate *behaviour* (suspend/resume, deny→bail, waiver) is intentionally out of
scope — layered by Stories 13.2–13.8, which call the seams added here.

### File List

- **New**: `src/mastra/workflows/develop-story/approval-gates.ts` — gate registry + canonical tuple +
  pure `isGateActive` / `gatesForStage` helpers.
- **New**: `src/mastra/workflows/develop-story/approval-gates.spec.ts` — co-located `node:test` cross-check
  spec (tuple order, three-way enum parity, registry completeness, no-op guard, gatesForStage).
- **Modified**: `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts` — one additive line:
  echo `approvalGates` into the success-path `setState`.

## QA Handoff

**Completed**: 2026-06-11
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: feature/story.13.1.approval-gates-input-and-registry
**PR**: _added at Step 4_

### Summary of Changes

Additive-only foundation story. Verified (no reshape) the Epic-12 pre-typed `approvalGates` input field
and four approval State fields, added the net-new `approval-gates.ts` registry module (canonical
`APPROVAL_GATE_NAMES` tuple, `GATE_REGISTRY`, pure `isGateActive` / `gatesForStage` helpers) plus its
co-located cross-check spec, and added a single line echoing `inputData.approvalGates` into
`state.approvalGates` in `parseRepoUrlStep`. No new registration, no migration, no schema reshape.

### Testing Instructions for QA

1. `npm test` → 592/592 passing, including the `approval-gates registry — Story 13.1` suite (5 tests).
2. `npx tsc --noEmit` → exit 0 (IV3).
3. `git diff src/mastra/index.ts` → empty (IV2 — registration untouched).
4. Inspect `state.ts:239-265` + `input-schema.ts:35-38` → four gate names + defaults present, unchanged.
5. Confirm `parse-repo-url-step.ts` success-path `setState` includes
   `approvalGates: inputData.approvalGates ?? []` (and the two blocking early-returns do not).

### Areas Requiring Special Attention

- **Three-way enum parity** (highest-value guard): the spec reads the *live* schema shapes via a zod-v4
  `.def` introspection helper. Confirm it actually reads the schemas (not a hard-coded copy) so a future
  reshape of any of the three enums reds the test.
- **`on-halt` cross-cutting**: `gatesForStage` must return `on-halt` for *any* stage when active, not
  just one — verified in the spec.

### Known Limitations

Gate *behaviour* (suspend/resume, deny→bail, waiver) is intentionally not implemented here — it is
layered by Stories 13.2–13.8 which consume the seams (`isGateActive`, `gatesForStage`, `GATE_REGISTRY`)
added by this story. No step branches on approval yet, so the autonomous baseline (FR19) is unchanged.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-11
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.13.1.qa.1.approval-gates-input-and-registry.md](./story.13.1.qa.1.approval-gates-input-and-registry.md)
- **Gate File**: [story.13.1.gate.1.approval-gates-input-and-registry.yml](./story.13.1.gate.1.approval-gates-input-and-registry.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 5/5 (+ IV1/IV2/IV3)
- **Tests Executed**: 592 (5 new in the approval-gates suite)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Strictly-additive: schemas verified without reshape, net-new registry +
pure guards added with a three-way enum-parity guard spec, input echo wired. 592/592 tests pass,
`tsc --noEmit` clean, `index.ts` byte-identical to HEAD.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
