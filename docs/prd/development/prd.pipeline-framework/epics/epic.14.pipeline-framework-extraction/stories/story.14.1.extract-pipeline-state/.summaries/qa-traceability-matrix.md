# QA Traceability Matrix

**Story**: story.14.1.extract-pipeline-state.md
**Generated**: 2026-06-14

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Base schema exists and is work-item-agnostic | `src/mastra/pipeline/state/pipeline-state.spec.ts` (test suite: defaults, round-trip, enum canary) | `src/mastra/pipeline/state/pipeline-state.ts` (33 base fields: repo/workspace, pipeline-progress, loop counters, gates, tracker, timing) | full | — |
| AC2: develop-story extends base additively | `src/mastra/workflows/develop-story/approval-gates.spec.ts` (lines 31-39: schema enum-parity after `.extend()`); `src/mastra/pipeline/state/pipeline-state.spec.ts` (lines 112-115: `.shape.approvalGates` canary) | `src/mastra/workflows/develop-story/state.ts` (pipelineStateSchema.extend({...14 story fields...})); 35+ consumers importing from state.ts unchanged | full | — |
| AC3: State specs relocate and pass unchanged | `src/mastra/pipeline/state/pipeline-state.spec.ts` (new base spec: 3 test blocks, defaults + round-trip + CR2/IV2 superset); `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` (composed-schema assertions unedited); `src/mastra/workflows/develop-story/approval-gates.spec.ts` (three-way enum parity, unedited) | `src/mastra/pipeline/state/pipeline-state.ts` (base zod-only, no @mastra/core); `src/mastra/workflows/develop-story/state.ts` (composed schema stays in place) | full | — |
| IV1: All 56 specs + 12 harnesses pass unchanged | All 57 spec files pass (667 tests, 21 suites, 0 failures); 12 develop-story harnesses reference composed schema state | All harnesses exercise state transitions unchanged (approve-gate-step.harness.ts, approval-transport.harness.ts, deny-teardown.harness.ts, on-halt-gate-step.harness.ts, pre-finalise-gate.harness.ts, qa-clarifications-gate.harness.ts, review-clarifications-gate.harness.ts, resume-represent.harness.ts, resume-run.harness.ts, etc.) | full | — |
| IV2: Pre-reshape snapshot deserializes cleanly (CR2) | `src/mastra/pipeline/state/pipeline-state.spec.ts` (lines 67-110: "a pre-reshape base+story snapshot deserializes cleanly" + "base-only payload parses against composed schema"); canary at lines 112-115 | Composed schema byte-equivalent (47 fields, 0 dropped/added); base+story snapshot round-trips through developStoryStateSchema.parse() | full | — |
| IV3: No serialization regression; tsc clean | `npm test` (667 tests pass, 0 failures, no assertions edited); `npx tsc --noEmit` (clean); field-by-field diff confirms 47-field parity | `src/mastra/pipeline/state/pipeline-state.ts` + `src/mastra/workflows/develop-story/state.ts` (move-only reshape, no logic change); strip-types runner compatible (zod-only base module) | full | — |

---

**Summary**: Story 14.1 establishes the base-schema + `.extend()` pattern. AC1 verified by the 33-field base module and co-located spec. AC2 verified by composed-schema tests (approval-gates enum parity, `.shape.approvalGates` canary, state.ts unmodified import paths). AC3 verified by co-located base spec + unedited downstream specs (develop-story-workflow.spec.ts, approval-gates.spec.ts). IV1–IV3 covered by the full 667-test / 21-suite pass (0 failures) + tsc clean + byte-equivalence field diff + pre-reshape snapshot round-trip.

**Test Results**: 667 tests / 21 suites, 0 failures; tsc --noEmit clean; biome lint clean; npm test duration 126.2s.

