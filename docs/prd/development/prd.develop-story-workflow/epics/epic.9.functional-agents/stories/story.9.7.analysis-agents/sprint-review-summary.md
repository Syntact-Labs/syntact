# Sprint Review Summary: Story 9.7 — Analysis agents (structured output) ×7

**Story:** story.9.7.analysis-agents
**Status:** ✅ ACCEPTED
**Accepted:** 2026-06-09
**PR:** [#101](https://github.com/Gamaroff/syntact/pull/101)
**GitHub Issue:** [#93](https://github.com/Gamaroff/syntact/issues/93)
**Epic:** Epic 9 — Functional Agents

---

## Summary

Delivered the seven structured-output **analysis agents** that replace the develop-story pipeline's
Explore subagents, so loops, resume, tracker-verification, and PR-body generation read zod-validated
objects instead of free text. All seven are pure reasoning nodes (ADR 0001 §Invariant 2 — no tools);
deterministic callers (global Epic 10) inject context as message content and read `result.object`.

## Acceptance Criteria Met

| AC | Description | Status |
|----|-------------|--------|
| AC1 | Seven structured-output schemas + additive agent registration | ✅ |
| AC2 | `loopAuditAgent` contract + R3-12 caller-failure semantics | ✅ |
| AC3 | `testTriageAgent` bias-to-real, ≤10 cap, next_file (FR7/R3-18) | ✅ |
| AC4 | `resumeDetectorAgent` blockingIssues halt (FR13) | ✅ |
| AC5 | `prBodySummariserAgent` PR template with Closes #N (FR8) | ✅ |
| IV1–IV8 | Integration verifications (live harness + regression) | ✅ |

## Key Features Implemented

- **`analysis-outputs.ts`** — seven pure zod schemas (`@mastra/core`-free; loads under strip-types).
- **Seven agents** — `surfaceMapAgent`, `loopAuditAgent`, `testTriageAgent`, `traceabilityMapperAgent`,
  `trackerPollAgent`, `resumeDetectorAgent`, `prBodySummariserAgent`. Each `tools: {}`,
  `model: agentModelConfig`, schema re-export, `.generate()` call-site `structuredOutput` with
  `jsonPromptInjection: true`.
- **Additive registration** in `src/mastra/index.ts` (existing agents untouched).

## Technical Details

- **Files:** 9 added (schema module + spec + 7 agents), 1 modified (`index.ts`).
- **Pattern:** mirrors sibling `commit-agent.ts` (NOTE 1/NOTE 2 — structuredOutput is a call-site option, not a constructor field, in `@mastra/core` 1.38.0).

## Testing & QA

- **QA Gate:** PASS (100/100).
- **Tests:** 24 schema accept/reject cases (node:test) + full 431/431 suite green; `tsc --noEmit` clean.
- **Live verification:** IV1–IV7 confirmed via throwaway `tsx` harness against Gemini (two consecutive
  23/23 green runs; harness deleted post-verification). The seven Agent files carry no committed spec by
  documented strip-types constraint.

## Security & Compliance

- **Security:** PASS — no secrets, no tools, no side-effects; agents are pure reasoning nodes.
- **Compliance:** N/A — no PII/UI/payment/health surface.

## Known Limitations / Future Work

- Optional polish (non-blocking): add prd R3-15 source ref inline in AC4; add an Epic 10 wiring
  sequence diagram once that epic is defined.
- The agents are registered but not yet wired into a running workflow — that wiring is global Epic 10.

## Impact

Completes Epic 9's analysis-agent surface. Combined with the functional agents (9.1–9.6), the
develop-story pipeline's reasoning nodes are now schema-validated, ready for deterministic orchestration
in global Epic 10.
