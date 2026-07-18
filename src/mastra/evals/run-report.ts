/**
 * Machine-readable **per-run** e2e artifact for the closed-loop eval framework (task.64).
 *
 * ⚠️ NOT to be confused with the sibling `report.ts` in this directory — that is the aggregate
 * velocity/quality DASHBOARD (`npm run eval-report`), which imports `@mastra/core` via `../index` and is
 * NOT strip-types-safe. THIS module is the single-run artifact contract: it maps one finished workflow
 * `RunResult` into a diffable JSON document. It MUST stay **`@mastra/core`-free** (zod + the pure
 * `classifyRunOutcome` only) so it and its `.spec.ts` load under `node --experimental-strip-types --test`
 * (`npm test`). [Source: project memory — test-runner-strip-types-constraints]
 *
 * The report splits its fields into two groups by an explicit contract:
 *   • `stable`   — structural signals that MUST be identical across deterministic re-runs. These are the
 *                  ONLY fields `diffRunReport` compares; a change in any of them is a regression.
 *   • `volatile` — run-specific values (ids, timestamps, durations, token spend, commit hash, PR url)
 *                  that legitimately vary run-to-run. Recorded for humans/trend tooling, NEVER diffed.
 *
 * `accepted` / `exitCode` are NOT re-derived here — they come from `classifyRunOutcome`
 * (`pipeline/agents/run-outcome.ts`), the same pure classifier the interactive runner uses, so the
 * artifact's acceptance verdict is byte-identical to the operator-facing one.
 */
import { z } from 'zod';
import { classifyRunOutcome } from '../pipeline/agents/run-outcome.ts';
import { type StageEvent, stageEventSchema } from '../pipeline/state/stage-events.ts';

/**
 * Current on-disk schema version — bump on any breaking change to the stable/volatile shape.
 * v2 (task.69): additive `bugReportsEmitted` on `stable` (a diffable signal for the story bug-report
 * scenario). Additive-only, but every committed baseline is regenerated in the same PR (the schema
 * field is required, so a v1 baseline no longer `parseRunReport`s) — see the task.69 baseline regen.
 * v3 (task.70): additive `prBaseBranch` on `stable` — the PR base/target branch. Story runs target the
 * epic branch (`state.epicBranch`, `feature/epic.{N}.*`); task runs target `state.baseBranch` (develop).
 * Enables structural Invariant 4 (`diffRunReport` structural mode, story kinds) to assert the story PR
 * targets its epic branch. Additive-only, but a required field ⇒ every committed baseline is regenerated
 * in the same PR (`npm run e2e:file -- --update-baselines`), same as the v2 bump.
 * v4 (task.73): pipeline stage telemetry. Additive `stable.stageSequence` (ordered stage labels — a
 * deterministic routing-shape signal the file-variant baseline gate diffs) + `volatile.stageEvents` (the
 * full per-stage event log) + `volatile.tokenUsageDetail` (the full `RunTokenUsage` object — totals +
 * calls + callsWithoutUsage — so archives/trends can flag low-confidence token counts). All three are
 * `.optional().nullable()` so pre-v4 archives still parse (preserving the dashboard's historical
 * accept-rate/anomaly data) and the per-stage analytics skip them per-row; the committed baselines still
 * regenerate because the strict diff flags the new `stageSequence` field. [Source: task.73 §4 items 4/8]
 */
// v5 (task.74): model attribution. Additive `volatile.modelTiers` — the effective per-tier model config
// at run start (code/review/analysis; each `{ tier, primary, fallbacks }`, id strings only, never
// secrets; ≤task.74 archives also carry a legacy `structuredOutput` entry — seam removed in task.75).
// Runner-supplied via `BuildRunReportMeta` (like `tokenUsage`), NOT read off state.
// `.optional().nullable()` so pre-v5 archives still parse; the file variant leaves it null (mocked agents).
// Volatile ⇒ never diffed, so committed baselines regenerate only for the `meta.schema: 5` bump. [task.74 §4]
// v6 (task.86): terminal gate-reason capture. Additive `volatile.gateReason` — the distilled reason for
// the terminal QA gate (verdict + issueCount + ≤3 topFindings + severity roll-up + cosmetic flag), read
// off `state.terminalGateReason`. Volatile ⇒ never diffed (a re-worded finding cannot churn a baseline),
// so run-report-diff.ts needs no change; committed baselines regenerate only for the `meta.schema: 6` bump.
// `.optional().nullable()` so pre-v6 archives still parse (gateReason: null). [task.86 §5]
export const RUN_REPORT_SCHEMA_VERSION = 6;

/**
 * The full per-run token-usage shape mirrored from `pipeline/agents/usage-accounting.ts` (`RunTokenUsage`).
 * Kept as a local zod object (this module stays `@mastra/core`-free and does not import the interface) so a
 * v4 archive can carry the confidence signal (`callsWithoutUsage > 0` ⇒ the total is an undercount) that
 * the plain `volatile.tokenUsage` number cannot express. [task.73 §4 item 8]
 */
export const runTokenUsageReportSchema = z
  .object({
    inputTokens: z.number(),
    outputTokens: z.number(),
    totalTokens: z.number(),
    calls: z.number(),
    callsWithoutUsage: z.number(),
  })
  .describe('Full RunTokenUsage (totals + calls + callsWithoutUsage) — task.73');

/**
 * task.74 — one attributed tier's effective model config at run start. `primary`/`fallbacks` are model
 * id STRINGS only (sourced from `modelTierIds()`, which reads pre-gateway ids) — NEVER a resolved
 * `MastraModelConfig` object, so no `url`/`apiKey`/provider options can land in an archive or trend row.
 * `tier` retains the LEGACY `structuredOutput` enum member so archived ≤task.74 reports still parse;
 * new reports carry only the three chain tiers (the structuredOutput model seam was removed in task.75 —
 * structured output runs on the calling agent's tier model).
 */
export const modelTierEntrySchema = z
  .object({
    tier: z
      .enum(['code', 'review', 'analysis', 'structuredOutput'])
      .describe(
        'Attributed tier: the three fallback tiers ("structuredOutput" is legacy — emitted by ≤task.74 reports only)',
      ),
    primary: z.string().describe('Canonical primary model id, e.g. "google/gemini-2.5-pro"'),
    fallbacks: z
      .array(z.string())
      .describe('Canonical fallback model ids (empty in legacy structuredOutput entries)'),
  })
  .describe('task.74 — one tier’s effective model ids (id strings only, never secrets)');

/** Which runner produced this report. `file` = zero-token file:// runner; `live` = real-token (task.66). */
export const runReportVariantSchema = z
  .enum(['file', 'live'])
  .describe('Runner variant: "file" (zero-token, all agents stubbed) or "live" (real tokens)');

/** Report provenance — identifies the run without affecting the structural comparison. */
export const runReportMetaSchema = z
  .object({
    schema: z.number().int().describe('RunReport schema version'),
    variant: runReportVariantSchema,
    kind: z.string().describe('Scenario or work-item kind, e.g. "happy"'),
    workItemRef: z.string().describe('Repo-relative path / ref of the work item driven by the run'),
    frameworkSha: z.string().describe('git rev-parse HEAD of the framework at run time'),
  })
  .describe('Report provenance metadata (not diffed)');

/**
 * The DIFFABLE structural signals. Every field here must be deterministic across re-runs of the same
 * scenario; `diffRunReport` compares ONLY this object. State does not persist individual
 * static/lint/test/format gate verdicts — QA collapses to `lastQaGate` plus the boolean loop
 * terminators — so this schema records exactly those, inventing no per-gate fields.
 */
export const runReportStableSchema = z
  .object({
    status: z.string().describe('Mastra workflow terminal status (e.g. "success")'),
    terminalReason: z
      .string()
      .nullable()
      .describe('state.terminalReason (e.g. "completed", "non-acceptance")'),
    accepted: z
      .boolean()
      .describe('classifyRunOutcome().accepted — success AND work item accepted'),
    exitCode: z.number().int().describe('classifyRunOutcome().exitCode — 0 only when accepted'),
    pipelineMode: z.string().nullable().describe('state.pipelineMode ("lite" | "standard")'),
    reviewSkip: z
      .boolean()
      .nullable()
      .describe('state.reviewSkip (work-item-extension; may be undefined ⇒ null)'),
    developHalted: z.boolean().nullable().describe('state.developHalted loop terminator'),
    qaHalted: z.boolean().nullable().describe('state.qaHalted loop terminator'),
    lastQaGate: z.string().nullable().describe('state.lastQaGate (PASS/CONCERNS/FAIL/WAIVED/NONE)'),
    developIterCount: z.number().nullable().describe('state.developIterCount'),
    qaCycleCount: z.number().nullable().describe('state.qaCycleCount'),
    lastCompleted: z
      .string()
      .nullable()
      .describe('state.currentStage — the furthest stage the run reached (last completed)'),
    bugReportsEmitted: z
      .number()
      .int()
      .nullable()
      .describe(
        "task.69 — count of story bug-report files (`{stem}.bug.{n}.{slug}.md`) present in the run's " +
          'preserved working clone at run end. Runner-supplied (state carries no artifact list); null ' +
          'when not tracked (e.g. the task variant). Accepted runs clean their clone ⇒ 0; a preserved ' +
          'non-acceptance/halt terminal retains the emitted files ⇒ the real count.',
      ),
    prBaseBranch: z
      .string()
      .nullable()
      .describe(
        'task.70 — the PR base/target branch. Sourced from state as `epicBranch ?? baseBranch`: a story ' +
          'PR targets its epic branch (`state.epicBranch`, `feature/epic.{N}.*`), a task PR targets ' +
          '`state.baseBranch` (default "develop"); null when neither is in state (e.g. an early halt, or ' +
          'the in-memory expected baseline). Structural Invariant 4 (story kinds) asserts it matches ' +
          '`feature/epic.{N}.*`.',
      ),
    stageSequence: z
      .array(z.string())
      .nullable()
      .optional()
      .describe(
        'task.73 — the ordered stage labels the run completed (`state.stageEvents[].stage`), a ' +
          'deterministic routing-shape signal under the stubbed file runner: a skipped stage or an extra ' +
          'loop iteration reorders it and the strict diff flags it (deep array equality). null when the ' +
          'run recorded no stage events. `.optional()` so pre-v4 archives parse; a v3 baseline (no field) ' +
          'still mismatches a v4 run and forces regen.',
      ),
  })
  .describe('Structural, deterministic signals — the ONLY fields diffRunReport compares');

// task.86 — the distilled terminal gate reason, mirrored from `state.terminalGateReason`
// (agents/shared/qa-gate-output.ts `GateReason`). Kept as a local zod object so this module stays
// `@mastra/core`-free; the shape is intentionally identical to the pipeline-state field.
export const gateReasonReportSchema = z.object({
  verdict: z.string().describe('Terminal gate verdict (PASS/CONCERNS/FAIL/WAIVED)'),
  issueCount: z.number().describe('Total top_issues on the terminal gate'),
  topFindings: z.array(z.string()).describe('≤3 finding strings, each truncated to 160 chars'),
  severities: z
    .record(z.string(), z.number())
    .describe('Severity roll-up, e.g. { low: 2, medium: 1 }'),
  cosmetic: z.boolean().describe('true ⇔ isNonActionableConcerns(gate) — cosmetic/non-actionable'),
});

/** Run-specific values recorded for humans/trend tooling but EXCLUDED from the diff. */
export const runReportVolatileSchema = z
  .object({
    runId: z.string().nullable().describe('Mastra run id (varies per run)'),
    startedAt: z.string().nullable().describe('ISO start timestamp (state.startedAt)'),
    finishedAt: z.string().nullable().describe('ISO finish timestamp (runner-computed)'),
    durationMs: z.number().nullable().describe('Wall-clock duration in ms (runner-computed)'),
    tokenUsage: z
      .number()
      .nullable()
      .describe(
        'Total token spend; null for variant "file" (all agents stubbed ⇒ zero real tokens)',
      ),
    lastCommitHash: z.string().nullable().describe('state.lastCommitHash'),
    prUrl: z
      .string()
      .nullable()
      .describe('state.prUrl (empty string for file:// no-tracker origins)'),
    tokenUsageDetail: runTokenUsageReportSchema
      .nullable()
      .optional()
      .describe(
        'task.73 — the full RunTokenUsage object (state.tokenUsage): totals + calls + callsWithoutUsage, ' +
          'so a report/trend can flag a low-confidence total (callsWithoutUsage > 0). null for the ' +
          'zero-token file variant; `.optional()` so pre-v4 archives parse.',
      ),
    stageEvents: z
      .array(stageEventSchema)
      .nullable()
      .optional()
      .describe(
        'task.73 — the full per-stage completion event log (state.stageEvents): { stage, at, ' +
          'tokensTotal?, detail? }. Volatile (timestamps/tokens vary run-to-run) and NEVER diffed — the ' +
          'diffable projection is the stable `stageSequence`. null when the run recorded no events; ' +
          '`.optional()` so pre-v4 archives parse.',
      ),
    modelTiers: z
      .array(modelTierEntrySchema)
      .nullable()
      .optional()
      .describe(
        'task.74 — the effective per-tier model config at run start (code/review/analysis; legacy ' +
          '≤task.74 archives also carry structuredOutput), id strings only. Runner-supplied ' +
          '(env-derived); null for the file variant (mocked agents) and pre-v5 archives. Volatile — ' +
          'recorded for attribution, never diffed.',
      ),
    gateReason: gateReasonReportSchema
      .nullable()
      .optional()
      .describe(
        'task.86 — distilled reason for the terminal QA gate (state.terminalGateReason): verdict + ' +
          'issueCount + ≤3 topFindings + severity roll-up + cosmetic flag. So a committed non-acceptance ' +
          'is diagnosable without a re-run. null when no gate was parsed (pre-gate halt / file variant) ' +
          'and for pre-v6 archives. Volatile — never diffed (a re-worded finding cannot churn a baseline).',
      ),
  })
  .describe('Run-specific values — recorded but NEVER diffed');

export const runReportSchema = z
  .object({
    meta: runReportMetaSchema,
    stable: runReportStableSchema,
    volatile: runReportVolatileSchema,
  })
  .describe('A single machine-readable e2e run report');

export type RunReportVariant = z.infer<typeof runReportVariantSchema>;
export type RunReportMeta = z.infer<typeof runReportMetaSchema>;
export type RunReportStable = z.infer<typeof runReportStableSchema>;
export type RunReportVolatile = z.infer<typeof runReportVolatileSchema>;
export type RunReport = z.infer<typeof runReportSchema>;

/** The finished-run shape `buildRunReport` consumes — a subset of the harness/runner `RunResult`. */
export interface FinishedRun {
  status: string;
  state?: Record<string, unknown> | undefined;
}

/** Caller-supplied provenance + volatile inputs the state does not carry. */
export interface BuildRunReportMeta {
  variant: RunReportVariant;
  kind: string;
  workItemRef: string;
  frameworkSha: string;
  /** Optional volatile inputs — the runner supplies timing; state has no finishedAt/durationMs/tokenUsage. */
  runId?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  durationMs?: number | null;
  /** null for variant "file" (fully stubbed). */
  tokenUsage?: number | null;
  /**
   * task.69 — count of story bug-report files the run emitted (measured by the runner from the
   * preserved working clone; state carries no emitted-artifact list). Omit / null for scenarios that
   * do not track it (the task variant, or any run whose clone was cleaned on an accepted terminal).
   */
  bugReportsEmitted?: number | null;
  /**
   * task.74 — the effective per-tier model config at run start (from `modelTierIds()`), id strings only.
   * Runner-supplied because it is env-derived (state carries no model config). Omit / null for the file
   * variant (mocked agents ⇒ no real models) and any runner that does not resolve tiers.
   */
  modelTiers?: z.infer<typeof modelTierEntrySchema>[] | null;
}

/** Read `key` off `state` as a boolean, or null when absent/not a boolean (defensive — reviewSkip may be undefined). */
function boolOrNull(state: Record<string, unknown>, key: string): boolean | null {
  const v = state[key];
  return typeof v === 'boolean' ? v : null;
}

/** Read `key` off `state` as a number, or null when absent/not a number. */
function numOrNull(state: Record<string, unknown>, key: string): number | null {
  const v = state[key];
  return typeof v === 'number' ? v : null;
}

/** Read `key` off `state` as a string, or null when absent/not a string. */
function strOrNull(state: Record<string, unknown>, key: string): string | null {
  const v = state[key];
  return typeof v === 'string' ? v : null;
}

/** task.73 — read `state.stageEvents` as a validated StageEvent[], or null when absent/invalid. */
function stageEventsOrNull(state: Record<string, unknown>): StageEvent[] | null {
  const raw = state.stageEvents;
  if (!Array.isArray(raw)) return null;
  const parsed = z.array(stageEventSchema).safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** task.73 — read `state.tokenUsage` as the full RunTokenUsage shape, or null when absent/invalid. */
function tokenUsageDetailOrNull(
  state: Record<string, unknown>,
): z.infer<typeof runTokenUsageReportSchema> | null {
  const parsed = runTokenUsageReportSchema.safeParse(state.tokenUsage);
  return parsed.success ? parsed.data : null;
}

/** task.86 — read `state.terminalGateReason` as a validated GateReason, or null when absent/invalid. */
function gateReasonOrNull(
  state: Record<string, unknown>,
): z.infer<typeof gateReasonReportSchema> | null {
  const parsed = gateReasonReportSchema.safeParse(state.terminalGateReason);
  return parsed.success ? parsed.data : null;
}

/**
 * Map a finished `RunResult` (`{ status, state }`) into a validated {@link RunReport}.
 *
 * `accepted`/`exitCode` are derived by `classifyRunOutcome(status, state.terminalReason)` — never
 * re-implemented here. Every state read is defensive: a missing field becomes `null` rather than
 * throwing, so an early-halted run (partial state) still produces a well-formed report.
 */
export function buildRunReport(run: FinishedRun, meta: BuildRunReportMeta): RunReport {
  const state = run.state ?? {};
  const terminalReason = strOrNull(state, 'terminalReason');
  const outcome = classifyRunOutcome(run.status, terminalReason ?? undefined);
  // task.73 — the per-stage event log flows straight off final state (no runner plumbing needed): the
  // stable `stageSequence` is its ordered-label projection, the volatile `stageEvents` is the full log.
  const stageEvents = stageEventsOrNull(state);

  return runReportSchema.parse({
    meta: {
      schema: RUN_REPORT_SCHEMA_VERSION,
      variant: meta.variant,
      kind: meta.kind,
      workItemRef: meta.workItemRef,
      frameworkSha: meta.frameworkSha,
    },
    stable: {
      status: run.status,
      terminalReason,
      accepted: outcome.accepted,
      exitCode: outcome.exitCode,
      pipelineMode: strOrNull(state, 'pipelineMode'),
      reviewSkip: boolOrNull(state, 'reviewSkip'),
      developHalted: boolOrNull(state, 'developHalted'),
      qaHalted: boolOrNull(state, 'qaHalted'),
      lastQaGate: strOrNull(state, 'lastQaGate'),
      developIterCount: numOrNull(state, 'developIterCount'),
      qaCycleCount: numOrNull(state, 'qaCycleCount'),
      lastCompleted: strOrNull(state, 'currentStage'),
      bugReportsEmitted: meta.bugReportsEmitted ?? null,
      // task.70 — story PRs target the epic branch (`state.epicBranch`); task PRs target `state.baseBranch`.
      // Prefer epicBranch so the story invariant can assert `feature/epic.{N}.*`; fall back to baseBranch.
      prBaseBranch: strOrNull(state, 'epicBranch') ?? strOrNull(state, 'baseBranch'),
      // task.73 — ordered stage labels (deterministic under the file runner); null when no events recorded.
      stageSequence: stageEvents ? stageEvents.map((e) => e.stage) : null,
    },
    volatile: {
      runId: meta.runId ?? null,
      startedAt: meta.startedAt ?? strOrNull(state, 'startedAt'),
      finishedAt: meta.finishedAt ?? null,
      durationMs: meta.durationMs ?? null,
      tokenUsage: meta.tokenUsage ?? null,
      lastCommitHash: strOrNull(state, 'lastCommitHash'),
      prUrl: strOrNull(state, 'prUrl'),
      // task.73 — the full event log + full RunTokenUsage object, read straight off final state.
      stageEvents,
      tokenUsageDetail: tokenUsageDetailOrNull(state),
      // task.74 — runner-supplied effective model config (env-derived; state has none); null when absent.
      modelTiers: meta.modelTiers ?? null,
      // task.86 — distilled terminal gate reason read straight off final state; null when no gate parsed.
      gateReason: gateReasonOrNull(state),
    },
  });
}

/**
 * Serialize a report to canonical pretty JSON (2-space, trailing newline) for committing/diffing.
 * The input is already a validated `RunReport` (produced by `buildRunReport`/`parseRunReport`), so it is
 * not re-parsed here.
 */
export function serializeRunReport(report: RunReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

/** Parse + validate a report from its JSON text. Throws on schema mismatch. */
export function parseRunReport(json: string): RunReport {
  return parseRunReportObject(JSON.parse(json));
}

/**
 * Validate an already-decoded report object. Lets callers that must first inspect the raw object (e.g.
 * peeking `meta.schema` for forward-compatibility) validate without a second `JSON.parse` of the same
 * text. Same schema, same throw-on-mismatch contract as {@link parseRunReport}.
 */
export function parseRunReportObject(obj: unknown): RunReport {
  return runReportSchema.parse(obj);
}
