# Sprint Review Summary — Story 9.5: `finaliseAgent`

**Story:** story.9.5.finalise-agent
**Status:** ✅ Accepted
**Accepted:** 2026-06-09
**PR:** [#99](https://github.com/Gamaroff/syntact/pull/99) → `feature/epic.9.functional-agents`
**GitHub Issue:** [#91](https://github.com/Gamaroff/syntact/issues/91)

---

## Summary

Implemented `finaliseAgent`, the develop-story pipeline's acceptance gate — the only agent that writes `status: accepted` to the story document and produces the DoD body the deterministic stage uses for the PR comment. It reads the latest QA gate, fans out the **five dimensions of FR10** (AC-traceability, security, compliance, docs, and a new NFR-validation check), evaluates the acceptance matrix, and either accepts (writing the story doc acceptance fields + producing `dodBody`) or halts with gaps listed. It holds **no tracker tools** (ADR 0001): all consequential tracker side-effects stay deterministic (Epic 10 wiring).

## Acceptance Criteria Met

- **AC1** — Five-dimension `structuredOutput` with `dodDimensionResult` per dim (4 ported + 1 new NFR check) ✅
- **AC2** — Acceptance matrix: `accepted: true` only when all 5 dims PASS **and** gate is PASS or WAIVED (`waiver.active === true`); else `accepted: false` + `halted: true` ✅
- **AC3** — `dodBody` production on acceptance with `<!-- finalise-canonical-summary -->` marker ✅
- **AC4** — `prNumber` resolved from frontmatter and carried in structured output ✅
- **IV1–IV4** — Verified live via throwaway harness 2026-06-09 (complete-DoD+PASS-gate, DoD-gap, FAIL-gate, re-finalise idempotency); **IV5** via 394-test regression gate + `tsc --noEmit` clean ✅

## Key Features Implemented

- `finalise-output.ts` — pure output core: `dodDimensionResultSchema`, `finaliseOutputSchema`, `evaluateAcceptance` (5-dim + gate matrix), `buildDodBody` (marker-keyed DoD markdown), and the five dimension helpers (`checkAcTraceability`, `checkSecurity`, `checkCompliance`, `checkDocs`, `checkNfrValidation`)
- `finalise-agent.ts` — the `finaliseAgent` (id `finalise-agent`, `agentModelConfig`, FR10 acceptance surface + ADR 0001 constraints encoded; tools `alwaysLoadContextTool`, `storyStatusTool`, `storyEditTool`, `artifactVerificationTool`, `qaCycleTool`)
- `story-edit.ts` / `story-edit-tool.ts` — extended with `frontmatterFields` for acceptance-path writes (`completed_date`, `updated`, `pr_number`)
- Additive registration in `src/mastra/index.ts`

## Files Modified

**Created:** `finalise-output.ts`, `finalise-output.spec.ts`, `finalise-agent.ts`
**Modified:** `story-edit.ts`, `story-edit-tool.ts`, `story-edit.spec.ts`, `src/mastra/index.ts`

## Testing & QA

- 33 new unit tests in `finalise-output.spec.ts`, 15 in `story-edit.spec.ts`; full suite 394/394 passing; `tsc --noEmit` clean
- QA gate: **PASS** (97/100); all four NFRs PASS (prior gate.1 was CONCERNS 90/100; single MEDIUM concern — Task 5 unchecked — fixed in commit `f0029f3`)
- IV1–IV4 verified live via throwaway harness; IV5 via regression gate

## Security & Compliance

- ADR 0001 compliance: zero tracker/commit tools (no `TrackerAdapter`, `postPRComment`, `transitionStatus`); no auth/API surface; no hardcoded secrets; TypeScript strict; zod-validated inputs/outputs; writes confined to FR10 acceptance surface
- Compliance frameworks (GDPR/WCAG/OpenAPI) N/A — internal headless backend agent; story change log current, conventional commits, ADR 0001 documented

## Known Limitations / Follow-ups (Epic 10 / wiring)

- The agent is not yet wired into any workflow — global Epic 10 does the deterministic finalise stage: posts `dodBody` as a marker-keyed idempotent PR comment, re-points the tracker issue's Document link to the durable branch, and closes/transitions the tracker issue (via the Epic 8 adapter)
- `pr_number` absent: agent falls back to the story body `PR #NNN` link; if still absent, `prNumber: null` and the operator must supply it before the deterministic stage can re-point the Document link
- The five DoD dimension checks are inlined as typed helpers (not parallel sub-agents); parallel dispatch is left to Epic 10 if needed

## Impact

Zero runtime impact on the live composition (additive registration only; `weatherAgent`/scorers/storage untouched). Adds the acceptance gate that Epic 10 will wire as the deterministic finalise stage.
