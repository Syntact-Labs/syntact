---
id: task.30
title: "Clarification surfacing core — shared renderer + answer-mapping helpers for review/QA gates"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-24
updated: 2026-06-24
completed_date: 2026-06-24
pr_number: 238
estimated_effort_hours: 4
epic: 13
---

# Task 30 — Clarification Surfacing Core (Shared Renderer + Answer-Mapping Helpers)

> **Foundation task.** Prerequisite for task.31 (tracker comments), task.32 (CLI runner), and task.33 (skill bridge). Each surface depends on the two pure helpers delivered here. No surface is wired in this task — only the shared core + its specs.

**Review**: ✅ All review recommendations from `task.30.review.1.clarification-surfacing-core.md` implemented 2026-06-24 (free-text answers, `tracker:`-namespaced marker registered in `TRACKER_MARKERS`, QA `point`/`gateVerdict` rendering, payload-typing/wording corrections).

## Overview

The develop-story / develop-task pipelines already emit structured `clarifications[]` from the review and QA agents and already suspend on the opt-in `review-clarifications` / `qa-clarifications` gates, storing the questions in `state.pendingApproval.payload`. What is missing is a shared, tested way to (a) **render** those questions legibly for a human and (b) **map a human's selections back** into the gate's resume shape. This task delivers exactly those two pure helpers so the three downstream surfaces reuse one implementation instead of each hand-rolling rendering and answer-marshalling.

**Key Deliverables:**
- `renderClarificationsComment(payload)` — a Markdown renderer for a clarifications payload (review: `{ gate, questionCount, batches }`; QA: same plus `point` and optional `gateVerdict`, which are surfaced when present), sibling to the existing `renderApprovalRequestComment`.
- `mapClarificationsToResume(batches, selections, resumeSchema)` — maps chosen option labels (or free-text answers) into the validated gate resume shape `{ decision, answers: [{ question, answer }] }`.
- New clarification transport marker following the `tracker:` namespace, registered in `TRACKER_MARKERS`, so posted questions can be upserted idempotently.
- Co-located `.spec.ts` for both helpers (pure, type-strip-safe).

**Expected Outcome:** A single import surface (`clarification-surface.ts`) the downstream tasks consume, with the rendering and answer-mapping logic proven by specs and zero behaviour change to any running pipeline (nothing is wired yet).

---

## Motivation

### Current Problems

1. **No legible rendering of clarification questions.** The only existing renderer, `renderApprovalRequestComment` (`src/mastra/pipeline/gates/approval-transport.ts`), dumps `JSON.stringify(payload)` inside a `<details>` block — fine for a finalise approval context, unusable for presenting a batch of `{ question, header, options }` to a human who must pick answers.
2. **Answer-marshalling would be duplicated.** Each of the three planned surfaces (tracker comments, CLI runner, skill bridge) needs to turn a human's choices into the gate resume payload. Without a shared helper, three subtly-different implementations would drift against `reviewClarificationsResumeSchema` / `qaClarificationsResumeSchema`.
3. **No reuse seam.** The `clarificationSchema` shape (`src/mastra/agents/develop-story/clarification.ts`) intentionally mirrors Claude Code's `AskUserQuestion`, but nothing exploits that 1:1 mapping in shared code.

### Benefits of Solution

- **Single source of truth** for rendering + answer-mapping → no drift across the three surfaces.
- **Schema-validated answers** — `mapClarificationsToResume` returns data already conformant to the gate resume schemas, so each surface just calls `resume`/posts a comment.
- **Pure + type-strip-safe** — both helpers avoid `@mastra/core`, so they get fast co-located `.spec.ts` coverage under `npm test`.

---

## Technical Background

### Current state (verified)
- Clarification shape: `clarificationSchema = { question, header (≤12 chars), options: [{ label, description }] (2–4) }` — `src/mastra/agents/develop-story/clarification.ts`.
- Review payload + resume schema: `buildReviewClarificationsPayload`, `reviewClarificationsResumeSchema`, `extractAnswers` — `src/mastra/pipeline/gates/payloads/review-clarifications-payload.ts`.
- QA payload + resume schema: `buildQaClarificationsPayload`, `qaClarificationsResumeSchema` — `src/mastra/pipeline/gates/payloads/qa-clarifications-payload.ts`.
- Existing comment renderer + marker: `renderApprovalRequestComment`, `APPROVAL_REQUEST_MARKER` (`'<!-- tracker:approval-requested -->'`, kept identical to `TRACKER_MARKERS.approvalRequested`) — `src/mastra/pipeline/gates/approval-transport.ts`, `src/mastra/pipeline/tracker/tracker-hooks.ts`.
- Marker convention: every tracker marker uses the `tracker:` prefix and lives in `TRACKER_MARKERS` (`tracker-hooks.ts`); the marker-keyed upsert is substring-based (`body.includes(marker)`), so the new clarification marker must follow the same `tracker:` convention and be registered alongside the others.
- The two clarification payloads share a **common subset** `{ gate, questionCount, batches: Clarification[] }`. They are **not identical**: `buildQaClarificationsPayload` always adds `point: 'qa-gate' | 'qa-fix'` and optionally `gateVerdict`. Both `build*Payload` functions return `Record<string, unknown>`, and `state.pendingApproval.payload` is typed `unknown`.

### Target (this task)
- New module `src/mastra/pipeline/gates/clarification-surface.ts` exporting:
  - `renderClarificationsComment(payload: ClarificationsPayload): string` — heading + per-question block (header chip, question, numbered `options` with descriptions), plus a short "how to answer" footer parameterised by surface. When the payload carries QA context (`point` and/or `gateVerdict`), surface it under the heading. Validate/parse the incoming payload (it arrives as `unknown` from `pendingApproval.payload`) rather than trusting a cast.
  - `mapClarificationsToResume(batches, selections, resumeSchema): { decision: 'approve'; answers: { question; answer }[] }` — pairs each batch with the selected option's `label`, **or accepts a free-text answer** (AskUserQuestion's "Other" path) when the selection carries explicit free text; validated against a resume schema passed in (review or QA).
  - `CLARIFICATION_REQUEST_MARKER` constant for idempotent comment upsert (sibling of `APPROVAL_REQUEST_MARKER`), using the `tracker:` namespace and registered in `TRACKER_MARKERS`.
- `ClarificationsPayload` includes the optional QA fields: `{ gate, questionCount, batches, point?, gateVerdict? }`.
- `ClarificationSelection` carries either a chosen option `label` or a free-text answer (e.g. `{ label?: string; text?: string }`).
- Pure functions; no sandbox, no network, no `@mastra/core` import.

### Mermaid — where this fits
```mermaid
flowchart LR
  agent[review/qa agent] -->|clarifications[]| gate[suspend gate]
  gate -->|payload.batches| core[clarification-surface.ts]
  core -->|render| s1[task.31 tracker comment]
  core -->|render+map| s2[task.32 CLI runner]
  core -->|render+map| s3[task.33 skill bridge]
```

---

## Scope

### In Scope
- ✅ `renderClarificationsComment` + `mapClarificationsToResume` in a new `clarification-surface.ts`.
- ✅ Clarification transport marker constant(s).
- ✅ Co-located `clarification-surface.spec.ts` covering both review and QA payload shapes.
- ✅ Additive type exports needed by the downstream surfaces.

### Out of Scope
- ❌ Wiring any gate's `onSuspend` (task.31).
- ❌ The CLI runner (task.32) and skill bridge (task.33).
- ❌ Any change to the gates, payloads, resume schemas, or answer-consumption code (already complete).
- ❌ `pre-finalise` / `on-halt` rendering (those already post via `renderApprovalRequestComment`).

---

## Breaking Changes

**None — purely additive.** A new module + new exports + new spec file. No existing signature, schema, or pipeline behaviour changes. Empty `approvalGates` runs remain byte-identical.

---

## Implementation Plan

> Detailed implementation guide: [task.30.plan.clarification-surfacing-core.md](task.30.plan.clarification-surfacing-core.md)

### Phase 1 — Helper module (Risk: Low)
- Files: `src/mastra/pipeline/gates/clarification-surface.ts`, `src/mastra/pipeline/tracker/tracker-hooks.ts`
- [x] Implement `renderClarificationsComment(payload)` — Markdown: a marker-prefixed heading, optional QA context line (`point` / `gateVerdict`) when present, then for each batch a `#### {header}` + question + numbered options (`1. **{label}** — {description}`), and a parameterised footer (`runner`/`comment`/`skill`). Parses the incoming `unknown` payload via a local zod schema before rendering.
- [x] Implement `mapClarificationsToResume(batches, selections, resumeSchema)` — zips batches↔selections; for each, resolves the answer from the selection's free-text **or** the matching option `label`; builds `{ decision: 'approve', answers: [{ question, answer }] }`, parses through the supplied resume schema, throws on length mismatch (and on a label that is neither a known option nor free-text). Generic over `<S extends z.ZodTypeAny>`, returns `z.infer<S>`.
- [x] Added `clarificationRequested: '<!-- tracker:clarification-requested -->'` to `TRACKER_MARKERS`; the module declares its own `CLARIFICATION_REQUEST_MARKER` literal (duplicated, not cross-imported — mirrors how `APPROVAL_REQUEST_MARKER` duplicates `TRACKER_MARKERS.approvalRequested`, preserving the pure module's strip-types-safe import discipline).

### Phase 2 — Specs (Risk: Low)
- Files: `src/mastra/pipeline/gates/clarification-surface.spec.ts`
- [x] Render: 2-question review payload + a QA payload (with `point`/`gateVerdict`); assert marker is first line, every option rendered, header chips passed through, QA context line surfaced, all three footer variants, resumeLabel blockquote, and a defensive-parse throw on an invalid payload.
- [x] Map: selections → schema-valid resume object for both `reviewClarificationsResumeSchema` and `qaClarificationsResumeSchema`; assert a free-text selection is accepted and carried verbatim; assert throw on length mismatch and on a label that is neither a known option nor free-text; assert marker constants (`=== '<!-- tracker:clarification-requested -->'`, `!== APPROVAL_REQUEST_MARKER`).

### Phase 3 — Type surface + barrel (Risk: Low)
- Files: `src/mastra/pipeline/gates/clarification-surface.ts` (exports), any local index/barrel if present
- [x] Exported `ClarificationsPayload` (`{ gate, questionCount, batches, point?, gateVerdict? }`), `ClarificationSelection` (label-or-free-text), and `ClarificationFooter` from the module. Verified no `index.ts` barrel exists in `gates/` — downstream tasks 31–33 import the module by path (the directory's prevailing style); no barrel edit needed.

---

## Files Summary

### New Files
1. ✅ `src/mastra/pipeline/gates/clarification-surface.ts` — renderer + answer-mapping helpers + `CLARIFICATION_REQUEST_MARKER` + exported types
2. ✅ `src/mastra/pipeline/gates/clarification-surface.spec.ts` — unit specs (16 cases, all passing)

### Modified Files
1. ✅ `src/mastra/pipeline/tracker/tracker-hooks.ts` — added `clarificationRequested` to `TRACKER_MARKERS` (single new stable marker; no behaviour change to existing markers).

(If a gates barrel/index file exists, add the new exports there.)

---

## Testing Strategy

### Unit Tests (`clarification-surface.spec.ts`)
- Render: review + QA payloads → assert structure (marker, per-question blocks, all options, footer variants); QA payload with `point`/`gateVerdict` → assert that context is surfaced.
- Map: valid label selections → schema-conformant resume object; a free-text selection → accepted and carried as the answer; invalid (length mismatch, label neither option nor free-text) → throws. Logic stays `@mastra/core`-free; run via `npm test`.

### Full Suite Regression
- `npm run typecheck && npm run lint && npm test`.

---

## Success Criteria

### Functional
- [x] `renderClarificationsComment` renders every question + option from both review and QA payloads, with the upsert marker present; QA `point`/`gateVerdict` is surfaced when present.
- [x] `mapClarificationsToResume` returns an object that parses cleanly against `reviewClarificationsResumeSchema` and `qaClarificationsResumeSchema`, accepting both option-label and free-text answers.
- [x] Invalid selection input is rejected (throws), not silently coerced.
- [x] `CLARIFICATION_REQUEST_MARKER` uses the `tracker:` namespace, is registered in `TRACKER_MARKERS`, and differs from `APPROVAL_REQUEST_MARKER`.

### Performance
- [x] Both helpers are synchronous, allocation-light, and free of network/sandbox calls.

### Code Quality
- [x] Module is `@mastra/core`-free and type-strip-safe; both helpers covered by specs.
- [x] `npm run typecheck`, `npm run lint`, `npm test` pass (1031/1031 tests pass; lint 0 errors; typecheck clean).

### Migration
- [x] No consumers yet (foundation) — downstream tasks import the new module. No docs migration required beyond this task doc.

---

## Risk Assessment

### LOW RISK
1. **Schema drift between helper and gate resume schemas** — *Risk*: helper builds an object the gate later rejects. *Mitigation*: helper parses through the actual resume schema and returns its output type; specs cover both gates. *Probability*: Low *Impact*: Medium.
2. **Marker collision with the existing approval marker** — *Risk*: clarification comments clash with finalise approval comments. *Mitigation*: distinct `clarificationRequested` value in `TRACKER_MARKERS` (`tracker:` namespace); spec asserts it differs from `APPROVAL_REQUEST_MARKER`. *Probability*: Low *Impact*: Low.
3. **Free-text answer rejected by the mapper** — *Risk*: a human's "Other"/free-text answer (always available in AskUserQuestion, esp. task.33) matches no option `label` and the mapper throws, blocking resume. *Mitigation*: `ClarificationSelection` carries either a label or free text; the mapper accepts free text as the answer string; spec covers the free-text path. *Probability*: Medium *Impact*: Medium.

---

## Rollback Plan

### Immediate Rollback (< 5 minutes)
- **Triggers**: helper module fails CI or is found unnecessary.
- **Steps**: delete `clarification-surface.ts` + its spec, and revert the single `clarificationRequested` line added to `TRACKER_MARKERS`; nothing imports either yet (foundation), so removal is inert.
- **Validation**: `npm test` green; no other module references the deletion.

### Forward Fix
- Rendering/format issues fixed forward in `clarification-surface.ts` with an added spec assertion.

---

## Progress Tracking

### Phase 1: helper module
- [x] renderer + answer-mapping + marker
### Phase 2: specs
- [x] render + map coverage (review & QA)
### Phase 3: type surface
- [x] exported types/barrel for downstream tasks

### Quality Gates
- [x] typecheck / lint / test pass

---

## Implementation Record

**Implementation Summary:** Delivered the shared `clarification-surface.ts` module — `renderClarificationsComment` (defensive-parse + legible Markdown render of a review/QA clarifications payload, with QA `point`/`gateVerdict` context and three surface-specific footers) and `mapClarificationsToResume` (generic over the gate resume schema; free-text-or-label answer marshalling with strict validation) — plus the `clarificationRequested` entry in `TRACKER_MARKERS`. The reuse seam for tasks 31–33. Nothing is wired yet, so all pre-existing pipeline behaviour is byte-identical.

**Implementation Approach:**
- Mirrored `approval-transport.ts`: a pure, `@mastra/core`-free module with a strip-types-safety header comment and named exports.
- Resolved the review's one open verification: `tracker-hooks.ts` is itself strip-types-safe, but the established convention is to *duplicate* the marker literal rather than cross-import (as `APPROVAL_REQUEST_MARKER` does). So the module declares its own `CLARIFICATION_REQUEST_MARKER` literal AND the value is registered in `TRACKER_MARKERS` — the two are kept identical by a stable string, with cross-referencing comments in both files.
- `renderClarificationsComment` parses the incoming `unknown` payload through a local zod schema (subset + optional QA fields) before rendering — no blind cast.
- `mapClarificationsToResume<S extends z.ZodTypeAny>(...)` takes the resume schema as a generic param and returns `z.infer<S>`, so the module never imports the gate payload/resume modules (dependency-light, no cycle). Callers pass `reviewClarificationsResumeSchema` or `qaClarificationsResumeSchema`.

**Testing Results:** 16 co-located spec cases (render: marker-first, both question blocks, all options, QA context line, all three footers, resumeLabel, defensive-parse throw; map: review & QA schema-valid resumes, free-text accepted, length-mismatch + unknown-label throws; marker identity/distinctness). Full suite: **1031/1031 pass, 0 fail**. `tsc --noEmit` clean; `biome lint .` 0 errors.

**Completion Date:** 2026-06-24

**Deferred Work:** None. Downstream wiring is explicitly out of scope (tasks 31–33).

**CHANGELOG.md:** Not updated — new internal module with no observable external behaviour change (nothing imports it yet); per the develop skip rule for internal-only additions.

## Change Log
| Date | Change |
|------|--------|
| 2026-06-24 | Implemented `clarification-surface.ts` (renderer + mapper + marker) and `clarification-surface.spec.ts`; registered `clarificationRequested` in `TRACKER_MARKERS`. Status → Ready for Review. |
| 2026-06-24 | QA cycle 1: gate **PASS** (100/100); all 6 success criteria met, all NFRs PASS, 0 issues (1 LOW noted). |

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Testing Date**: 2026-06-24
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.30.qa.1.clarification-surfacing-core.md](./task.30.qa.1.clarification-surfacing-core.md)
- **Gate File**: [task.30.gate.1.clarification-surfacing-core.yml](./task.30.gate.1.clarification-surfacing-core.yml)

### Test Coverage Summary
- **Tests Executed**: 1031/1031 pass (12 new clarification-surface cases)
- **Phases Verified**: 3/3
- **Critical Issues**: 0 (1 LOW, non-blocking)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Pure, type-strip-safe, additive foundation module; full validation green. One LOW observation (header ≤12-char constraint not enforced — pre-existing schema behaviour, out of scope).

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.30.qa.1.clarification-surfacing-core.md`
**Gate File**: `task.30.gate.1.clarification-surfacing-core.yml`
**Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria verified (4 parallel DoD checks, all PASS):

✅ **Success Criteria:** 6/6 met (Functional ×4, Performance ×1, Code Quality ×2, Migration ×1), each mapped to code + test evidence.
✅ **Unit Tests:** 12 co-located cases; full suite 1031/1031 pass; typecheck clean; lint 0 errors.
✅ **PR:** #238 → develop (QA gate PASS is the autonomous-pipeline approval signal).
✅ **Security:** PASS — pure rendering/mapping, no token channel (NFR8 parity with `approval-transport.ts`), defensive zod-parse of the `unknown` payload, no new deps.
✅ **Compliance:** N/A across GDPR/PCI/WCAG/HIPAA (internal dev-tooling module); licensing PASS (zod = MIT).
✅ **Docs/Changelog:** Task doc complete; code self-documenting (module + per-export JSDoc); CHANGELOG correctly skipped (internal-only additive, no importers).

**Detailed Verification Log:** See [task.30.dod.1.clarification-surfacing-core.md](./task.30.dod.1.clarification-surfacing-core.md).

**Task marked as ACCEPTED on:** 2026-06-24

---

## References
- Plan: [task.30.plan.clarification-surfacing-core.md](task.30.plan.clarification-surfacing-core.md)
- Epic 13 — Supervised Execution & Approvals (`docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/`)
- Reuse: `src/mastra/pipeline/gates/approval-transport.ts` (`renderApprovalRequestComment`, `APPROVAL_REQUEST_MARKER`)
- Reuse: `src/mastra/agents/develop-story/clarification.ts` (`clarificationSchema`)
- Reuse: `src/mastra/pipeline/gates/payloads/{review,qa}-clarifications-payload.ts` (payload + resume schemas)
- Coding standards: `docs/architecture/concepts/coding-standards.md`
- Downstream: task.31 (tracker comments), task.32 (CLI runner), task.33 (skill bridge)
