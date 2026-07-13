import { z } from 'zod';
import { stageEventSchema } from './stage-events.ts';

// Private to the base module — used only by the base gate fields below. NOT exported: the canonical
// exported enum lives in `pipeline/gates/approval-gates.ts` (what the parity spec imports);
// this base copy mirrors the private-const pattern that develop-story/state.ts used before the
// extraction. Shared with the Run-Input Contract — the four v1 supervised-execution gates.
// Behaviour (suspend/resume, deny→bail, waiver approver+reason) is wired by Epic 13
// (Supervised Execution & Approvals); Story 12.1 only TYPES the approval fields. [prd FR24-FR28]
const approvalGateEnum = z.enum([
  'review-clarifications',
  'qa-clarifications',
  'pre-finalise',
  'on-halt',
]);

/**
 * Base, work-item-agnostic pipeline state. Any `/develop-*` pipeline reuses these fields; a
 * work-item descriptor extends this with its specific fields via `.extend()` (Epic 14 Story 14.1).
 * Zod-only (no `@mastra/core`) so it loads under `node --experimental-strip-types`.
 * Move-only extraction of the work-item-agnostic fields from develop-story/state.ts — every field's
 * zod type, default, optionality, nullability, and `.describe()` text is preserved byte-for-byte.
 * [Source: epic.14 Story 14.1; ADR 0001 — engine owns lifecycle via the typed stateSchema]
 */
export const pipelineStateSchema = z.object({
  // ── Repo & Workspace (Phase -1) ──
  repoUrl: z
    .string()
    .url()
    .optional()
    .describe(
      'Echoed target repo clone URL — written by parseRepoUrlStep; absent until Phase -1 completes.',
    ),
  repoHost: z
    .enum(['github', 'bitbucket'])
    .optional()
    .describe('Parsed host type — written by parseRepoUrlStep; absent until Phase -1 completes.'),
  repoOwner: z
    .string()
    .optional()
    .describe(
      'Parsed owner/org segment — written by parseRepoUrlStep; absent until Phase -1 completes.',
    ),
  repoName: z
    .string()
    .optional()
    .describe(
      'Parsed repo name (trailing .git stripped) — written by parseRepoUrlStep; absent until Phase -1 completes.',
    ),
  baseBranch: z.string().default('develop').describe('Integration branch.'),
  credentialsRef: z
    .string()
    .optional()
    .describe(
      'Opaque secret reference (NFR8) — written by resolveCredentialsStep; only the ' +
        'reference is persisted, NEVER the resolved secret.',
    ),
  workingDir: z
    .string()
    .optional()
    .describe('Absolute per-run clone root (workspaceRoot/{runId}) — re-rooting anchor.'),
  provisioned: z
    .boolean()
    .default(false)
    .describe('Phase -1 completed; drives re-materialization (FR12a).'),
  sandboxId: z
    .string()
    .optional()
    .describe('Per-run sandbox instance id; drives reattach (6.5) / teardown (6.6).'),
  terminalReason: z
    .enum([
      'completed',
      'deny',
      'abort',
      'halt',
      'non-acceptance',
      'concerns-unfixable',
      'infra-error',
      'budget-exceeded',
    ])
    .optional()
    .describe(
      'Why the run reached a terminal/paused state; drives the FR23/D2 cleanup-vs-preserve decision. ' +
        'Written by the deny/abort path (Epic 13.6) and the HALT/escalation path; first read here by the ' +
        'cleanup hooks. Absent ⇒ preserve (conservative — never destroy a possibly-recoverable run). ' +
        'task.43: `non-acceptance` is the distinct finalise terminal reason — the DoD verdict came back ' +
        'un-accepted (deterministic `evaluateAcceptance` gate), so `success`/`completed` is NOT reported. ' +
        'task.58: `concerns-unfixable` is the distinct QA-loop terminal — the judge raised only advisory ' +
        'CONCERNS with nothing `qaFixAgent` can act on, so the loop stopped legibly instead of dead-ending ' +
        'at the generic `qa-empty-diff` "unfixable" HALT. ' +
        'task.96: `infra-error` is a THIRD, INCONCLUSIVE class — a transport/infra blackout exhausted the ' +
        'bounded transport-retry (see `withTransportRetry`), so the run degraded gracefully instead of ' +
        'throwing. It is deliberately NOT in `NON_ACCEPT_TERMINAL_REASONS` (an environmental blip is ' +
        'neither an acceptance nor a substantive non-acceptance) and, like an absent reason, ⇒ preserve. ' +
        'task.105: `budget-exceeded` is a FOURTH, INCONCLUSIVE class — a deployer-set token/duration ceiling ' +
        '(`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`) was crossed at a loop checkpoint, so the run ' +
        'halted cleanly before the next agent call (a plain setState+return, NOT the interactive suspendOnHalt ' +
        'path the loop caps use). Like `infra-error` it is deliberately NOT in `NON_ACCEPT_TERMINAL_REASONS` ' +
        '(a cost-guard stop is environmental, not a quality verdict) and ⇒ preserve. Ships inert: no ceiling ' +
        'set (the default) ⇒ this reason never fires. ' +
        'The `completed` + `NON_ACCEPT_TERMINAL_REASONS` members must stay in sync with ' +
        '`agents/run-outcome.ts`; `infra-error` / `budget-exceeded` are enum-only there too (asserted by run-outcome.spec.ts).',
    ),
  // ── Pipeline-progress fields ──
  // Additive-only. Written by the Phase-0 resolve / lite-mode steps and the stage spine; read by
  // downstream stages for re-rooting and resume/audit tracing.
  pipelineMode: z
    .enum(['lite', 'standard'])
    .default('standard')
    .describe('Routing mode set by Phase-0 lite-mode detection (detect-lite-mode step).'),
  // Supersedes the lock's `current_step` (number 1..8): the as-built realizes step position as this
  // string stage label + `recommendedStage` (resume ordinal). Per ADR 0001 the ENGINE owns step
  // position and state reconstructs from artifacts, so NO numeric `currentStep` counter is added. [adr.0001]
  currentStage: z
    .string()
    .optional()
    .describe('Monotonic stage label for audit/resume tracing (written by each stage step).'),
  // Additive-only observability log (task.73). Appended via `withStageEvent` at every `currentStage`
  // write site (plus one new site per QA cycle), so per-stage timing/token progress lives in durable
  // state instead of only the ephemeral `[pipeline:stage-N]` stdout banners. NEVER read for control flow
  // (ADR 0001 — resume/routing keys on artifacts + `currentStage`, not this log). Bounded ≤ ~30 entries
  // by the loop caps (MAX_ITER=5 / MAX_QA_CYCLES=5). A pre-change suspended run resumes with `[]`.
  stageEvents: z
    .array(stageEventSchema)
    .default([])
    .describe(
      'Append-only per-stage completion events (task.73): { stage, at, tokensTotal?, detail? }. ' +
        'Observability only — never read by gates/resume/routing. Bounded ≤ ~30 by the loop caps.',
    ),
  // ── Bounded develop-loop progress tracking ──
  // Additive-only. Written by develop-loop-body-step each iteration; read by the .dountil exit
  // condition (shouldExitDevelopLoop) and the next iteration's stall-detection comparison (R3-13).
  developIterCount: z
    .number()
    .int()
    .default(0)
    .describe(
      'Outer develop-loop iteration counter; incremented at the start of each loop body execution. ' +
        '0 = not yet started.',
    ),
  lastCompleted: z
    .number()
    .int()
    .optional()
    .describe(
      'Checkbox completed count after the previous develop iteration (R3-13 stall-detection snapshot).',
    ),
  lastCommitHash: z
    .string()
    .nullable()
    .optional()
    .describe(
      'Most recent story-branch commit SHA after the previous develop iteration ' +
        '(R3-13 stall-detection snapshot; null = no commits yet).',
    ),
  developStatus: z
    .string()
    .optional()
    .describe(
      'Verbatim story status written by developAgent after each iteration; read by the .dountil exit condition.',
    ),
  developHalted: z
    .boolean()
    .optional()
    .describe(
      'Set to true by develop-loop-body-step when the loop is terminated by cap / stall / ' +
        'three-strikes blocker / unexpected status. The .dountil exit condition exits when this is true.',
    ),
  reportPath: z
    .string()
    .optional()
    .describe(
      'Absolute clone-rooted path to the implementation report (story.{epic}.{story}.implementation.1.md). ' +
        'Initialized by the loop body on first iteration; Epic 11 will replace with the full audit-trail tool.',
    ),
  // ── Deterministic filesModified record ──
  // Additive-only. Written by develop-loop-body-step after each iteration: the develop agent's
  // self-reported filesModified[] reconciled against the workspace write-log (file-edit tools).
  // Prefers the recorded set (ADR 0001 — the tools cannot mis-report). Read by the harness/audit
  // to verify story 9.2 AC1 (filesModified.length ≥ 1) against ACTUAL writes, not self-report.
  lastFilesModified: z
    .array(z.string())
    .optional()
    .describe(
      'Clone-relative paths the develop agent modified in the latest iteration, reconciled against ' +
        'the deterministic workspace write-log (Task 2). Prefers recorded writes over self-report.',
    ),
  // ── Bounded QA-loop progress tracking ──
  // Additive-only. Written by qa-loop-body-step each cycle; read by the .dountil exit predicate
  // (shouldExitQaLoop) and finalise. Mirrors the develop-loop additive pattern.
  qaCycleCount: z
    .number()
    .int()
    .default(0)
    .describe(
      'QA loop cycle counter; incremented at the start of each loop body execution. 0 = not yet started.',
    ),
  qaHalted: z
    .boolean()
    .optional()
    .describe(
      'Set to true by qa-loop-body-step when the QA loop terminates for any reason ' +
        '(successful PASS/WAIVED exit, cap breach, truncated findings, unfixable diff, PR-diverged). ' +
        'The .dountil exit condition exits when this is true.',
    ),
  lastQaGate: z
    .string()
    .optional()
    .describe(
      'Gate verdict from the most recent QA cycle (PASS/CONCERNS/FAIL/WAIVED/NONE). ' +
        'Written by qa-loop-body-step; read by finalise to confirm the terminal gate state.',
    ),
  // task.86 — additive-only. Written by qa-loop-body-step in the SAME setState object as lastQaGate
  // (so the two can never diverge); read ONLY by RunReport (volatile.gateReason) / live-trend / findings.
  // Observability only — NEVER read by gates/routing/finalise. Null when no gate object was parsed this
  // cycle (pre-gate halts: qa-cap, static/test-gate FAIL, story-unresolved). Bounded: ≤3 findings, ≤160 chars.
  terminalGateReason: z
    .object({
      verdict: z.string(),
      issueCount: z.number(),
      topFindings: z.array(z.string()),
      severities: z.record(z.string(), z.number()),
      cosmetic: z.boolean(),
    })
    .nullable()
    .optional()
    .describe(
      'Distilled reason for the terminal QA gate (top_issues roll-up). Written by qa-loop-body-step ' +
        'alongside lastQaGate; read only by RunReport/live-trend/findings. Observability only.',
    ),
  prUrl: z
    .string()
    .optional()
    .describe(
      'PR URL produced by create-pr-step (Stage 4). Persisted to state so the QA loop can run the ' +
        'R3-8 PR-diverged check. Previously only a create-pr-step OUTPUT — Story 10.4 adds this field ' +
        'and the create-pr-step setState write.',
    ),
  // ── Resume-detector + re-verification gate fields ──
  // Additive-only. Written by resume-detector-gate-step (Phase 0, after detect-lite-mode, before
  // create-branch); read by the audit report and the preserved-halt offer. Never removes/alters
  // existing fields. [Source: story.11.3 Task 7; state.ts additive-only convention]
  recommendedStage: z
    .number()
    .int()
    .optional()
    .describe(
      'Stage ordinal the resume-detector recommends re-entering from on resume (Story 11.3). ' +
        'Set by resume-detector-gate-step from resumeDetectorAgent output (or 0 on a fresh run).',
    ),
  deltasSincePause: z
    .array(z.string())
    .optional()
    .describe(
      'Artifact paths edited since their owning stage completed (R3-15). Surfaced to the report as a ' +
        'WARNING before any completed stage is skipped — a non-empty list with empty blockingIssues is ' +
        'NOT a HALT. Written by resume-detector-gate-step.',
    ),
  resumeChoice: z
    .enum(['from-halt', 'fresh'])
    .optional()
    .describe(
      'Preserved-halt offer (D2/FR26): re-enter at the halted stage (from-halt, default) vs start fresh. ' +
        'Recognized by resume-detector-gate-step when terminalReason === "halt" and the on-halt gate is ' +
        'unset; the full supervised on-halt UX belongs to Epic 13.',
    ),
  // ── Identity / timing (work-item-agnostic) ──
  startedAt: z
    .string()
    .optional()
    .describe(
      'ISO run-start timestamp (lock started_at); written once at run start, read by the audit report (NFR7).',
    ),

  // Tracker (lock tracker / tracker_issue). Typed here for State-Model completeness; populated by the
  // tracker-resolve / finalise stages (Epic 8 / FR10). resolveTrackerStep routes the live ADAPTER to
  // requestContext (not setState) — these fields carry the resolved TYPE + issue id for audit/resume.
  tracker: z
    .enum(['github', 'jira', 'bitbucket'])
    .optional()
    .describe(
      'Resolved tracker type (lock tracker). Written by the tracker-resolve / finalise stages (Epic 8 / FR10).',
    ),
  trackerIssue: z
    .string()
    .optional()
    .describe(
      'Tracker issue id/key (lock tracker_issue). Written when the issue is created/linked (Epic 8 / FR4 / FR10).',
    ),

  // Approvals (supervised execution). TYPED here so Epic 13 attaches suspend/resume gate behaviour
  // without re-shaping state. [prd §State Model 537-540; FR24-FR28; NFR10]
  approvalGates: z
    .array(approvalGateEnum)
    .default([])
    .describe(
      'Config echo of the input contract. Empty ⇒ fully autonomous (FR19) — no stage suspends. Behaviour wired by Epic 13.',
    ),
  codeReviewBlocking: z
    .boolean()
    .default(true)
    .describe(
      'Run-level default for the diff code-review gate (task.50). true ⇒ high-confidence correctness bugs block by default; per-doc `code_review_blocking: false` always overrides. Seeded from input in parse-repo-url-step.',
    ),
  priorQaFixFilesModified: z
    .array(z.string())
    .default([])
    .describe(
      'Clone-relative files the prior QA cycle’s qa-fix changed (task.50). Drives re-review on fix cycles (cycle ≥2 re-reviews this scoped change set). Reset to [] on a cycle where qa-fix changed nothing.',
    ),
  // task.105 — resolved in-spine run budget (roadmap A9 / risk R4). Additive-only + OPTIONAL, so older
  // persisted snapshots without it parse unchanged (resume-safe migration SC). Seeded ONCE at run start
  // (parse-repo-url-step) from env (`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`) via
  // `resolveRunBudget`, so the ceiling is captured durably and survives suspend/resume; the loop bodies
  // read it (falling back to a fresh env resolve for pre-task.105 snapshots) and, when a bound is set and
  // crossed, halt to the non-interactive `budget-exceeded` INCONCLUSIVE terminal. Both bounds absent (the
  // default) ⇒ inert (uncapped) — behaviour is exactly today's loop-cap-only behaviour.
  runBudget: z
    .object({
      maxTokens: z.number().int().positive().optional(),
      maxDurationMs: z.number().int().positive().optional(),
    })
    .optional()
    .describe(
      'Resolved run-level cost/duration ceiling (task.105). Seeded from PIPELINE_MAX_TOKENS / ' +
        'PIPELINE_MAX_DURATION_MS at run start; either bound undefined ⇒ uncapped on that axis. Absent / ' +
        'both-undefined ⇒ the budget mechanism is inert (ships uncapped by default). Optional — resume-safe.',
    ),
  // task.98 — QA-loop early-accept run-level default (full code_review_blocking mirror). Additive-only.
  qaEarlyAccept: z
    .boolean()
    .default(true)
    .describe(
      'Run-level default for QA-loop early-accept (task.98). true ⇒ a PASS gate whose residual top_issues are all severity:low exits the loop as accepted (residuals recorded as advisory); per-doc `qa_early_accept: false` (or dod-json) always overrides to restore strict PASS+zero-issue exit. Seeded from input in parse-repo-url-step.',
    ),
  // task.98 — cross-cycle QA decision ledger. Additive-only + OPTIONAL (older persisted snapshots
  // without the field parse unchanged — resume-compatible). Written by qa-loop-body-step on every
  // continue path; rendered into the cycle-≥2 judge preamble with an anti-relitigation instruction.
  // Bounded at write time: ≤8 issues/entry, finding/suggested_action truncated (O(cycles), ≤~2KB).
  qaDecisionLedger: z
    .array(
      z.object({
        cycle: z.number(),
        gate: z.string(),
        issues: z
          .array(
            z.object({
              id: z.string(),
              severity: z.string(),
              finding: z.string(),
              suggested_action: z.string(),
            }),
          )
          .max(8),
        fixDisposition: z.string(),
      }),
    )
    .optional()
    .describe(
      'Per-cycle QA adjudication history (task.98): verdict + issues + fix disposition, appended on every continue path and rendered into the cycle-≥2 judge preamble to stop relitigation ping-pong. Optional/additive — resume-compatible.',
    ),
  suspendedFor: z
    .enum(['durability', 'approval'])
    .optional()
    .describe(
      'Why the run is suspended — drives transport + resume-detector messaging. Both reasons SKIP working-dir cleanup (FR23/NFR10). Set by Epic 13 / durability suspends.',
    ),
  pendingApproval: z
    .object({
      gate: approvalGateEnum,
      payload: z.unknown(),
      requestedAt: z.string(),
    })
    .optional()
    .describe(
      'The in-flight approval request (gate + suspend payload + ISO requestedAt). Set/cleared by Epic 13 gate steps.',
    ),
  approvalLog: z
    .array(
      z.object({
        gate: approvalGateEnum,
        decision: z.string(),
        at: z.string(),
        by: z.string().optional(),
      }),
    )
    .default([])
    .describe(
      'Decision audit trail (gate, decision, ISO at, optional approver by). Mirrored into the audit report (NFR7/NFR10); a WAIVED decision requires by+reason. Appended by Epic 13.',
    ),
});

export type PipelineState = z.infer<typeof pipelineStateSchema>;
