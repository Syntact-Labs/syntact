# Sprint Review Summary — Story 3.1: Observability exporters + SensitiveDataFilter

**Story:** story.3.1 — Observability exporters + SensitiveDataFilter
**Epic:** 3 — Observability and Logging
**Accepted:** 2026-06-03
**PR:** [#18 — feat(story.3.1): wire Observability exporters + SensitiveDataFilter](https://github.com/Gamaroff/syntact/pull/18)
**Branch:** feature/story.3.1.observability-exporters-filter → feature/epic.3.observability-and-logging

---

## Summary

Story 3.1 installed `@mastra/observability@1.14.0` and wired an `Observability` instance into the Mastra
composition root with a `MastraStorageExporter` (always-on) and a `MastraPlatformExporter` (gated on
`MASTRA_PLATFORM_ACCESS_TOKEN`). Invoking the example agent now emits step/agent traces that persist to the
Epic 2 DuckDB observability store, and the auto-applied `SensitiveDataFilter` keeps secrets out of every span.

## Acceptance Criteria Met

- ✅ **AC1**: `@mastra/observability@1.14.0` installed; `Observability` configured with a
  `MastraStorageExporter`, a token-gated `MastraPlatformExporter`, and the auto-applied `SensitiveDataFilter`,
  registered additively on the existing `Mastra({...})` instance. (FR13)
- ✅ **AC2**: Invoking the `weatherAgent` emitted a persisted 12-span trace tree (`agent_run`, `model_step`,
  `model_inference`, `model_generation`, `tool_call`, `processor_run`, …) surfaced via
  `/api/observability/traces` — verified at runtime 2026-06-03. (NFR7)
- ✅ **AC3**: No secret appears in any span — 22 spans across 2 traces scanned for real `.env` secret values
  → zero occurrences; the installed `SensitiveDataFilter` redacted `apiKey`/`authorization`/`password`/`token`
  to `[REDACTED]` while preserving safe fields. (NFR6)
- ✅ **AC4**: `MASTRA_PLATFORM_ACCESS_TOKEN` documented as an optional/commented entry in `.env.example`;
  runtime boots and the agent runs with the token unset (graceful degradation). (FR8/NFR6)
- ✅ **IV1**: Registration is purely additive — `agents` and `storage` keys untouched (CR2-compliant); the
  `weatherAgent` and both LibSQL/DuckDB stores keep working unchanged. (NFR5/CR2)

## Key Features Implemented

- **Observability on the Mastra instance**: `observability: new Observability({ configs: { default: {
  serviceName: 'syntact', exporters: [...] } } })` added to `src/mastra/index.ts` — the single composition
  root. The `MastraStorageExporter` writes spans to the instance's configured `storage`, which already routes
  the `observability` domain to the Epic 2 DuckDB store — no exporter-side path config needed.
- **Token-gated platform exporter**: `MastraPlatformExporter` is included only when
  `process.env.MASTRA_PLATFORM_ACCESS_TOKEN` is set, via a conditional spread, so its absence never breaks the
  local runtime.
- **Auto-applied SensitiveDataFilter**: `Observability` auto-applies a `SensitiveDataFilter` span output
  processor by default (`sensitiveDataFilter: true`) — no manual filter add needed to satisfy AC3.

## Technical Details

| Item | Detail |
|---|---|
| Package installed | `@mastra/observability@1.14.0` |
| Import | `import { Observability, MastraStorageExporter, MastraPlatformExporter } from '@mastra/observability'` |
| Config | `new Observability({ configs: { default: { serviceName: 'syntact', exporters: [...] } } })` |
| `sensitiveDataFilter` | `true` (default) — auto-applied, runs last |
| Platform exporter gating | conditional spread on `process.env.MASTRA_PLATFORM_ACCESS_TOKEN` |
| Type-check | `npx tsc --noEmit`: 0 errors |
| Registration style | Additive `observability:` key alongside `agents`, `storage` |
| CR2 compliance | ✅ No existing keys mutated |

## Files Modified

| File | Change |
|---|---|
| `src/mastra/index.ts` | Added `@mastra/observability` import and additive `observability:` key |
| `.env.example` | Added `MASTRA_PLATFORM_ACCESS_TOKEN` optional/commented entry |
| `tsconfig.json` | Added `"types": ["node"]` to `compilerOptions` (required for `process.env`) |
| `package.json` | Added `@mastra/observability: "^1.14.0"` to `dependencies` |
| `package-lock.json` | Updated lock file to record the new dependency |

## Testing & QA

- **Type-check gate**: `npx tsc --noEmit` — 0 errors ✅
- **Runtime boot / IV1**: `mastra dev` ready in 8s; `GET /api/agents` → `weather-agent → Weather Agent`; zero boot errors ✅
- **Trace emission (AC2)**: `POST /api/agents/weather-agent/generate` returned the expected synthetic response; a 12-span trace tree persisted to the DuckDB observability store and surfaced via `/api/observability/traces` ✅
- **Redaction (AC3)**: 22 spans across 2 traces scanned → zero secret-value occurrences; active `SensitiveDataFilter` redaction proof ✅
- **QA Gate**: PASS (quality score 95/100); runtime verification 2026-06-03 closed the original 2026-06-02 CONCERNS
- **NFR Status**: Security PASS, Performance PASS, Reliability PASS, Maintainability CONCERNS (no automated test runner — documented project-level limitation, not a story defect)

## Security & Compliance

- No hardcoded secrets or committed env values added
- `MastraPlatformExporter` token-gated on `MASTRA_PLATFORM_ACCESS_TOKEN`; absent token prevents construction (verified booting with token unset)
- `SensitiveDataFilter` auto-applied by default and confirmed redacting at runtime
- `.env.example` token entry commented/optional; `.env` stays git-ignored
- ESM named imports, extension-less, no `any` types, no `@ts-ignore`, no `console.log`

## Known Limitations

- No automated test runner is configured for this project (`npm test` is a stub); no `.spec.ts` files were added — all verification is `npx tsc --noEmit` plus manual/headless runtime checks.
- Manual/headless AC2/AC3/IV1 verification requires `GOOGLE_API_KEY` to invoke the `weatherAgent` and generate traces.
- `@mastra/observability@1.14.0` was installed vs tech-stack `^1.13.0` — a minor bump within range; deferred to Epic 5 (FR16) for `tech-stack.md` reconciliation.

## Next Steps

1. Review and merge PR #18 into `feature/epic.3.observability-and-logging`
2. Epic 5 (FR16): reconcile `tech-stack.md` `@mastra/observability` `^1.13.0` → `^1.14.0`
3. When all Epic 3 stories complete, merge the epic branch to `develop`
