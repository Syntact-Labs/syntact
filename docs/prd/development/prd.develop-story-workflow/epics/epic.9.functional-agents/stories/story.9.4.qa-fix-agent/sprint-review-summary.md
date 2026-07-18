# Sprint Review Summary — Story 9.4: `qaFixAgent`

**Story:** story.9.4.qa-fix-agent
**Status:** ✅ Accepted
**Accepted:** 2026-06-09
**PR:** [#97](https://github.com/Gamaroff/syntact/pull/97) → `feature/epic.9.functional-agents`
**GitHub Issue:** [#90](https://github.com/Gamaroff/syntact/issues/90)

---

## Summary

Implemented `qaFixAgent`, the develop-story pipeline's QA-fix reasoning node — the action sibling of `qaStoryAgent` (9.3). It consumes a QA gate object, prioritises dev-owned issues, applies targeted code fixes inside the per-run sandbox (NFR9), verifies with a post-fix test run, and returns a structured report. Fully autonomous (FR19): it records its fix-approach decision (D1) and never halts on ambiguity.

## Acceptance Criteria Met

- **AC1** — Gate ingestion, deterministic priority order, targeted fixes, structured output ✅
- **AC2** — Sandbox-bound execution (NFR9); host never execs repo code ✅
- **AC3** — Structured clarifications output (Step-2a ambiguity), same shape as 9.1/9.3 ✅
- **AC4** — Autonomous default (D1): picks + records approach, never halts ✅
- **IV1–IV4** — Verified live (throwaway harness + tsc + 346-test regression gate) ✅

## Key Features Implemented

- `qa-fix-output.ts` — pure output core: `qaFixOutputSchema`, `prioritizeIssues` (5-band stable sort + dev-owner filter), `issueNfrDomain`, local `clarificationSchema` + batch guard
- `qa-fix-agent.ts` — the `qaFixAgent` (shared `agentModelConfig`, D1 + clarifications + FR6/ADR-0001 constraints encoded)
- `run-command-tool.ts` — sandbox-bound arbitrary-command seam (NFR9)
- Additive registration in `src/mastra/index.ts`

## Files Modified

**Created:** `qa-fix-output.ts`, `qa-fix-output.spec.ts`, `qa-fix-agent.ts`, `run-command-tool.ts`
**Modified:** `src/mastra/index.ts`

## Testing & QA

- 17 new unit tests in `qa-fix-output.spec.ts`; full suite 346/346 passing; `tsc --noEmit` clean
- QA gate: **PASS** (100/100); all four NFRs PASS
- IV1–IV3 verified live against `gemini-2.5-flash`; IV4 via regression gate

## Security & Compliance

- NFR9 sandbox isolation enforced (no host `child_process`); no secrets; zod-validated tool inputs
- Compliance frameworks (GDPR/PCI/WCAG/HIPAA) N/A — internal headless agent

## Known Limitations / Follow-ups (Epic 10 / wiring)

- Callers must pass `structuredOutput.jsonPromptInjection=true` **and** sufficient `maxSteps` (default 5 truncates the tool loop)
- Consolidate the three identical `clarificationSchema` copies (`review-output`, `qa-gate-output`, `qa-fix-output`) into one shared module
- The agent is not yet wired into any workflow — global Epic 10 does the deterministic loop/commit/push wiring

## Impact

Zero runtime impact on the live composition (additive registration only; `weatherAgent`/scorers/storage untouched). Adds the QA-fix node that Epic 10 will wire into the bounded QA loop.
