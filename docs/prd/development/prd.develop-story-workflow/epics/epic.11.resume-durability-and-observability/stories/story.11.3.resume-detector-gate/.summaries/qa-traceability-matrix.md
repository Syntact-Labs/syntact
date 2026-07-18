# QA Traceability Matrix

**Story**: story.11.3.resume-detector-gate.md
**Generated**: 2026-06-10

| Acceptance Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Resume-detector recommends stage, emits blockingIssues[], and HALTs on non-empty list before any stage runs (FR13) | `resume-gate-decision.spec.ts` (9 cases); `develop-story-workflow.spec.ts` | `resume-detector-gate-step.ts` (lines 98–204); `resume-gate-decision.ts` (lines 52–79) | full | — |
| AC2: Deterministic gate re-verifies completed-stage artifacts in re-materialized clone against Resume Artifact Contract; missing artifact re-runs that idempotent stage | `resume-gate-decision.spec.ts` (test: verifyStages marks a stage verified only when its proof artifact is present, stage 2 needs BOTH review + status, missing qa OR gate leaves stage unverified) | `resume-detector-gate-step.ts` (lines 156–166, verifyStages call); `resume-gate-decision.ts` (verifyStages function lines 52–69) | full | — |
| AC3: Preserved halt snapshot recognized as halted run; offered as resume-from-halt-step vs start-fresh | `develop-story-workflow.spec.ts` | `resume-detector-gate-step.ts` (lines 110–113, isPreservedHalt + resumeChoice logic) | partial | Integration-level harness test (IV2) deferred to live runner |
| AC4: Emits deltasSincePause[] — artifacts edited since stage completed — surfaced to operator before any skip; non-empty delta with empty blockers is warning only, not HALT | `resume-gate-decision.spec.ts`; unit coverage implicit in agent integration | `resume-detector-gate-step.ts` (lines 148–154, appendToReport + deltasSincePause surfacing) | partial | Agent reasoning (resumeDetectorAgent line 143) produces deltasSincePause; gate surfaces it — integration responsibility |
| AC5: Failed proof for stage EARLIER than recommended resume stage is blocking HALT, not silent re-run (R3-16) | `resume-gate-decision.spec.ts` (test: earlierStageBlockers: a failed proof for a stage EARLIER than recommendedStage is a blocker) | `resume-gate-decision.ts` (lines 77–79, earlierStageBlockers function); `resume-detector-gate-step.ts` (lines 167, 170–174, earlierBlockers merge) | full | — |
| AC6: Completed-stage analysis-agent outputs restored from persisted snapshot (getStepResult), never re-dispatched (R3-26) | `analysis-outputs.spec.ts` (snapshot store integration); `develop-story-workflow.spec.ts` | `resume-detector-gate-step.ts` (lines 82–88, restoreStepResult function; lines 125–129, restoredOutputs read) | full | — |
| AC7: Commit/push stage idempotent on re-entry (ADR 0001): committed-but-unpushed → pushes existing; committed-and-pushed → no-op; tool throw never surfaces as failure | `commit.spec.ts` (9 re-entry cases: hasUncommittedChanges, hasUnpushedCommits, pushExisting, resolveHead with fake/real runners) | `commit.ts` (lines 132–181, hasUncommittedChanges / hasUnpushedCommits / pushExisting / resolveHead); `commit-step.ts` (re-entry branching) | full | — |

## Summary

**Total ACs**: 7
**Full coverage**: 5 (AC1, AC2, AC5, AC6, AC7)
**Partial coverage**: 2 (AC3, AC4)
- AC3: Core logic in place; harness-level IV2 (halted-then-reinvoked offer) requires live driver
- AC4: Gate surfaces deltas; resumeDetectorAgent produces them (integration responsibility)

**Total spec/test files identified**: 6 unique files
- `resume-gate-decision.spec.ts` — 9 cases (pure decision helper)
- `commit.spec.ts` — 9+ re-entry cases (commit-stage idempotency)
- `develop-story-workflow.spec.ts` — workflow spine + integration
- `analysis-outputs.spec.ts` — snapshot store + agent output schema
- `re-materialize.spec.ts` — pre-gate clone re-materialization
- `resume-readiness.spec.ts` — resume-detector signal readiness

**Source files under test**: 11 files
- `resume-detector-gate-step.ts` (primary gate implementation; Tasks 2/4/5)
- `resume-gate-decision.ts` (pure deterministic decision logic; Task 3)
- `commit.ts` (re-entry idempotency helpers; Task 6)
- `commit-step.ts` (stage re-entry branching; Task 6)
- `artifacts.ts` (verifyArtifacts re-verification signal)
- `story-status.ts` (readStoryStatus canonical status)
- `resume-detector-agent.ts` (pure reasoning node; unchanged)
- `develop-story-workflow.ts` (gate spine insertion)
- `state.ts` (additive fields)
- `cleanup.ts` (halt snapshot preservation)
- `repo-root.ts` (FR21 seam for re-materialized clone reads)

**Key design invariants verified**:
- ADR 0001 §2 (agents stay pure; consequential decisions in step code) ✓
- ADR 0001 §3 (reconstruct from artifact ground truth, never stored counter) ✓
- ADR 0001 §4 (re-entered side-effects idempotent) ✓
- NFR8 (no secrets in state/logs) ✓
- CR2 (additive state only, no schema migration) ✓
- CR6 (QA-cycle count from latestNum, not stored counter) ✓
