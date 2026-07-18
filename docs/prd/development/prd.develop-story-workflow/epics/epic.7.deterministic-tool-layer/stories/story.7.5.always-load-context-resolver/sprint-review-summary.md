# Sprint Review Summary — Story 7.5: Always-load context resolver (FR20)

**Status:** ✅ Accepted
**Accepted Date:** 2026-06-08
**Epic:** Epic 7 — Deterministic tool layer
**PR:** [#74](https://github.com/Gamaroff/syntact/pull/74) → `feature/epic.7.deterministic-tool-layer`
**GitHub Issue:** [#67](https://github.com/Gamaroff/syntact/issues/67)
**QA Gate:** PASS (100/100)

---

## Summary

Delivered the deterministic, read-only **always-load context resolver** (FR20) — the fifth and final
story of Epic 7. The tool resolves the develop agent's standing-convention files from the per-run clone's
`skills-config.yaml` (`devLoadAlwaysFiles`), falling back to the three `docs/architecture/concepts/*`
defaults, and returns existing file contents for prepending to the develop agent's first iteration. Missing
files are skipped and logged (non-blocking); the resolver never throws.

## Acceptance Criteria Met

All 6 ACs and IV1–IV3 verified:
1. ✅ AC1 — config-list resolution (`source:'config'`, files in order, skipped array)
2. ✅ AC2 — defaults fallback when no usable list (`source:'defaults'`)
3. ✅ AC3 — missing files skipped + logged, non-blocking (never throws)
4. ✅ AC4 — line-based block-sequence parser, no YAML dependency; inline-flow out-of-scope → defaults
5. ✅ AC5 — deterministic, read-only, no agent involvement, no new dependency
6. ✅ AC6 — rooted at `repoRoot(requestContext)` (FR21); injectable `FileReader`; type-stripping holds

## Key Features Implemented

- `resolveAlwaysLoad` — config-or-defaults resolution with graceful skip of missing files.
- `parseDevLoadAlwaysFiles` — dependency-free line-based YAML block-sequence extractor.
- `alwaysLoadContextTool` — `createTool` wrapper wiring the FR21 re-rooting seam + best-effort skip logging.

## Technical Details / Files

**Created:**
- `src/mastra/tools/develop-story/always-load-context.ts`
- `src/mastra/tools/develop-story/always-load-context-tool.ts`
- `src/mastra/tools/develop-story/always-load-context.spec.ts`

**Unchanged:** `src/mastra/index.ts` (IV3 — wiring deferred to global Epic 10); `package.json` (no new dependency).

## Testing & QA

- 6 co-located `node:test` cases (injected reader, hermetic) — all pass.
- `tsc --noEmit` exit 0; full `npm test` suite green.
- QA gate PASS (100/100), 0 fix cycles.

## Security & Compliance

- Security: PASS — pure read-only filesystem reads; no git, network, credentials, or mutation.
- Compliance: N/A — backend deterministic tool, no UI/PII/payment surface.

## Known Limitations / Future Work

- Inline flow-sequence YAML (`devLoadAlwaysFiles: [a, b]`) is intentionally unsupported (block style only).
- The tool is importable-only and un-wired; consumption by the develop stage (FR6) and any `index.ts`
  wiring are deferred to global Epic 10.
