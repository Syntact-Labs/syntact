// Pure decision helper for the resume-detector gate (Story 11.3, Task 3). `@mastra/core`-free —
// imports only a TYPE (erased at compile), so it loads under `node --experimental-strip-types --test`
// with no runtime relative-import resolution. All consequential gate decisions live here as pure
// functions (ADR 0001 §3 — reconstruct from artifact ground truth, never a stored counter); the
// gate step wires them to setState / bail. [Source: story.11.3 plan §Task 3; artifacts.ts ArtifactReport]
import type { ArtifactReport } from '../../tools/develop-story/artifacts';

/** Per-stage proof-of-completion verdict against the Resume Artifact Contract. `stage` uses the
 *  contract's 1-based stage numbers (1=create-branch … 8=commit), matching the story prose
 *  ("stage 2 = Ready for Development", "stage 7 = accepted", "Stage 8 = commit"). */
export type StageVerdict = { stage: number; verified: boolean };

/**
 * Canonical story-status lifecycle ordering (Story 10.2 canonicalStatus values). Used to answer
 * "is the status at least X?" for the status-promotion proofs (stages 2/3/7) without re-implementing
 * the synonym map (that lives in story-status.ts; callers pass an already-canonicalized status).
 * Unknown / null status ⇒ ordinal -1 (treated as "before draft", never satisfies a proof).
 */
const STATUS_ORDER: Record<string, number> = {
  draft: 0,
  'ready-for-development': 1,
  'in-progress': 2,
  'ready-for-review': 3,
  accepted: 4,
};

function statusOrdinal(canonicalStatus: string | null): number {
  if (!canonicalStatus) return -1;
  return STATUS_ORDER[canonicalStatus] ?? -1;
}

/** True when `canonicalStatus` is at or beyond `target` in the lifecycle ordering. */
export function statusAtLeast(
  canonicalStatus: string | null,
  target: keyof typeof STATUS_ORDER,
): boolean {
  return statusOrdinal(canonicalStatus) >= STATUS_ORDER[target];
}

/**
 * Map artifact + status + git signals → per-stage `{ verified }` flags against the Resume Artifact
 * Contract (PRD §Integration Approach). A stage is `verified: true` (safe to skip) ONLY when its
 * proof-of-completion artifact is present in the re-materialized clone:
 *
 *   1. create-branch → the story branch exists (+ epic branch).
 *   2. review-story  → status ≥ ready-for-development AND a review report exists.
 *   3. develop       → status ≥ ready-for-review.
 *   4. create-pr     → the PR is open or merged.
 *   5. qa loop       → BOTH a qa report AND a gate file exist (QA PR comment folded in by caller).
 *   7. finalise      → a dod report exists AND status === accepted.
 *   8. commit        → the final commit exists and is pushed.
 *
 * Pure — no I/O. The gate step supplies the signals (verifyArtifacts + readStoryStatus + git reads).
 */
export function verifyStages(input: {
  canonicalStatus: string | null;
  artifacts: ArtifactReport;
  branchExists: boolean;
  prOpenOrMerged: boolean;
  committedAndPushed: boolean;
}): StageVerdict[] {
  const { canonicalStatus, artifacts, branchExists, prOpenOrMerged, committedAndPushed } = input;
  return [
    { stage: 1, verified: branchExists },
    {
      stage: 2,
      verified: artifacts.review.exists && statusAtLeast(canonicalStatus, 'ready-for-development'),
    },
    { stage: 3, verified: statusAtLeast(canonicalStatus, 'ready-for-review') },
    { stage: 4, verified: prOpenOrMerged },
    { stage: 5, verified: artifacts.qa.exists && artifacts.gate.exists },
    { stage: 7, verified: artifacts.dod.exists && canonicalStatus === 'accepted' },
    { stage: 8, verified: committedAndPushed },
  ];
}

/**
 * R3-16: a FAILED proof for a stage EARLIER than the recommended resume stage is a blocking HALT,
 * not a silent re-run. Returns the stage numbers (earlier than `recommendedStage`) whose proof
 * failed — a non-empty result is merged into the gate's blockingIssues. A missing proof for a stage
 * AT OR AFTER `recommendedStage` is NOT a blocker (that stage re-runs via its own idempotency).
 */
export function earlierStageBlockers(verdicts: StageVerdict[], recommendedStage: number): number[] {
  return verdicts.filter((v) => v.stage < recommendedStage && !v.verified).map((v) => v.stage);
}

/**
 * Reconstruct the resumed QA-cycle number from artifact `{num}` ground truth — the highest `{num}`
 * across `.qa.{num}` / `.gate.{num}` names (CR6 / ADR 0001 §3). Never read from a stored counter, so
 * an origin-recovered run resumes the QA loop at the correct cycle. 0 when no QA artifacts exist.
 */
export function resumedQaCycle(artifacts: ArtifactReport): number {
  return Math.max(artifacts.qa.latestNum ?? 0, artifacts.gate.latestNum ?? 0);
}

/**
 * Fresh-run detector for the gate's short-circuit (Story 11.3 Task 2). The gate is a linear step, so
 * it also executes on a brand-new run where there is nothing to resume — it MUST detect "fresh, not a
 * resume" and continue at stage 0 WITHOUT calling the (model-backed) agent, avoiding a wasted call and
 * any spurious skip/HALT.
 *
 * Fresh ⇔ no develop/QA/finalise progress has landed yet: status has NOT advanced past
 * ready-for-development, AND no qa / gate / dod artifacts exist, AND no PR is open. The review report
 * is deliberately EXCLUDED from this test — it may pre-exist on a fresh run (review runs at Phase 0 /
 * the report is co-located ahead of development), so its presence does not imply prior pipeline work.
 * On a fresh-true result every early stage (create-branch, review-skip) self-skips via its own
 * idempotency, so recommending stage 0 is the correct, side-effect-free default.
 */
export function isFreshRun(input: {
  canonicalStatus: string | null;
  artifacts: ArtifactReport;
  prOpenOrMerged: boolean;
}): boolean {
  const { canonicalStatus, artifacts, prOpenOrMerged } = input;
  const advancedPastDevStart = statusAtLeast(canonicalStatus, 'ready-for-review');
  const hasWorkArtifacts = artifacts.qa.exists || artifacts.gate.exists || artifacts.dod.exists;
  return !advancedPastDevStart && !hasWorkArtifacts && !prOpenOrMerged;
}

/**
 * Preserved-halt offer (Story 11.3 Task 4, D2/FR26). When the snapshot was preserved with
 * `terminalReason === 'halt'` (the on-halt gate unset), the run is recognized as a halted run and
 * offered as resume-from-halt-step (`'from-halt'`, the default) vs start-fresh (`'fresh'`); an
 * operator-supplied `existing` choice on the resume is honoured. For any non-halt terminalReason the
 * choice passes through unchanged (no offer). Pure — the gate step calls this to set `resumeChoice`.
 */
export function resolveResumeChoice(
  terminalReason: string | undefined,
  existing: 'from-halt' | 'fresh' | undefined,
): 'from-halt' | 'fresh' | undefined {
  if (terminalReason === 'halt') return existing ?? 'from-halt';
  return existing;
}

/**
 * Resume-suspend discriminator (Story 13.6 Task 1, AC2). A suspended-for-approval run is *suspended*,
 * not terminated — it carries no `terminalReason` while paused, so the preserved-halt recognition
 * above (`resolveResumeChoice`) never sees it. The correct discriminator is `state.suspendedFor`:
 *
 *   'approval'  → 're-present'  the pending approval (a denied/aborted request the operator must
 *                 still answer must NOT be silently advanced past on resume).
 *   'durability' → 'continue'   silently (the Epic-11 durability suspend — resume is transparent).
 *   undefined / anything else → 'continue' (no approval pause in flight; autonomous baseline, FR19).
 *
 * Pure, side-effect-free; mirrors `resolveResumeChoice`. Gate-agnostic by design — it keys on the
 * marker VALUE, not which gate wrote it, so it re-presents BOTH the approval gate (Story 13.2,
 * `approval-gate-step.ts`) and the on-halt gate (Story 13.4, `on-halt-gate-step.ts`), which both set
 * `suspendedFor='approval'`. [Source: story.13.6 Task 1; state.ts suspendedFor enum; ADR 0001 §3]
 */
export function classifyResumeSuspend(suspendedFor: string | undefined): 're-present' | 'continue' {
  return suspendedFor === 'approval' ? 're-present' : 'continue';
}

/**
 * The precise condition the resume-detector gate re-presents on (Story 13.6 Task 1, AC2/AC3): an
 * `'approval'` suspend marker AND a live `pendingApproval` payload still in state. Both must be
 * present — a bare `suspendedFor==='approval'` with no `pendingApproval` is not a request the gate
 * can re-surface, so it is not treated as a re-present. Type-only on `state` (no runtime `state.ts`
 * import — the strip-types boundary). [Source: story.13.6 Task 1; state.ts pendingApproval]
 */
export function isApprovalSuspend(state: {
  suspendedFor?: string;
  pendingApproval?: unknown;
}): boolean {
  return (
    classifyResumeSuspend(state.suspendedFor) === 're-present' && state.pendingApproval != null
  );
}
