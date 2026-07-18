# Sprint Review Summary — Story 9.3: qaStoryAgent

**Story:** 9.3 — `qaStoryAgent` — gate result conforming to the QA gate-file schema
**Epic:** Epic 9 — Functional Agents
**Status:** ✅ Accepted (conditional)
**Accepted:** 2026-06-09
**PR:** [#96](https://github.com/Gamaroff/syntact/pull/96)
**GitHub Issue:** [#89](https://github.com/Gamaroff/syntact/issues/89)

---

## Summary

Delivered the develop-story pipeline's QA reasoning node — a Mastra `Agent` that performs one QA review pass against an implemented story in the per-run clone, applies a deterministic gate rule, computes a quality score, and persists a schema-valid gate to the canonical co-located `story.{epic}.{story}.gate.{num}.{name}.yml` path. It always emits a `clarity` signal + `clarifications[]` (suspension is the optional Epic 13 gate's concern). Third agent in Epic 9, following the 9.1/9.2 construction pattern.

## Acceptance Criteria Met

- **AC1** ✅ — schema-conforming gate output (`qaGateSchema`) + canonical-path persistence
- **AC2** ⚠️ (by construction + 9.2 reuse) — tools route through the sandbox seam (NFR9), never host process
- **AC3** ✅ — deterministic-clarity signal (`clarity.deterministic`)
- **AC4** ✅ — structured-clarifications output (same shape as Story 9.1)

## Key Features Implemented

- **Pure core** (`qa-gate-output.ts`): `qaGateSchema` / `qaAgentOutputSchema` / `clarificationSchema`, deterministic `decideGate` (FAIL-first order), `calcQualityScore`, hand-rolled `serializeGateYaml` (no YAML dep), `gateFileName`.
- **Gate-file write tool** (`gate-file.ts` + `gate-file-tool.ts`): resolves next gate number via `qaCycleCount.gateLatest + 1`; FR21 `repoRoot` seam; gate-artifact-only write surface (ADR 0001).
- **`qaStoryAgent`** (`qa-story-agent.ts`): six tools wired (incl. 9.2's `runTestsTool` sandbox seam); model `google/gemini-2.5-flash`.
- **Additive registration** in `src/mastra/index.ts`.

## Technical Details / Files

**Created:** `qa-gate-output.ts` (+spec), `qa-story-agent.ts`, `gate-file.ts` (+spec), `gate-file-tool.ts`
**Modified:** `src/mastra/index.ts`, `package.json` (+`tsx` devDependency)

## Testing & QA

- `tsc --noEmit` clean; full strip-types suite green incl. **28 new unit tests**.
- QA gate: **CONCERNS (90/100)** — single non-blocking issue (TEST-001).
- The throwaway harness caught and drove fixes for **two real Gemini-API schema issues** (numeric-enum rejection; tools+JSON one-request conflict → documented two-step `structuredOutput { schema, model }` caller contract for Epic 10).

## Security & Compliance

- Security ✅ — NFR9 sandbox seam, ADR 0001 write boundary, no secrets, FR21 path seam.
- Compliance ✅ — coding-standards strict; GDPR/PCI/WCAG/HIPAA N/A (headless backend).

## Known Limitations / Future Work

- **IV1–IV3 live-harness behavioral confirmation deferred** — blocked by transient Gemini 503 at implementation time; re-run when capacity recovers (TEST-001). Architecture already proven (tool loop + separate structuring pass confirmed).
- (Epic 10) Pass `structuredOutput: { schema, model }` at the call site per the documented agent contract; consolidate the duplicated `clarificationSchema`.

## Impact

The develop-story pipeline gains its QA node. Not yet wired into any workflow (Epic 10 does that), so **zero runtime impact** on the live composition; `weatherAgent` and existing scorers/store are untouched.
