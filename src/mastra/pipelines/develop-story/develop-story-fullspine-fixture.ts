/**
 * Reusable full-spine fixture for the develop-STORY Mastra workflow (task.68).
 *
 * Story-path sibling of `develop-task/develop-task-fullspine-fixture.ts` (task.64). It owns the
 * zero-token, CI-safe machinery that lets the REAL assembled spine (`createDevelopPipeline(storyDescriptor)`)
 * run end-to-end against a local `file://` origin with EVERY agent call neutralised — the seed/stub/run
 * seams plus the `mock.module` analysis-helper stubs. Two consumers import it:
 *   • `develop-story-fullspine.harness.ts` — the `node:test` assertion suite (`npm run harness`).
 *   • `scripts/e2e/run-e2e-file.ts` — the zero-token e2e RunReport runner (`npm run e2e:file`, task.64/68).
 *
 * The ONE structural delta vs the task fixture (everything else is byte-parallel):
 *   • The story spine has a PARENT EPIC. `storyDescriptor` omits `hasParentBranch`, so Stage-1
 *     (`create-branch`) cuts `feature/epic.{e}.{name}` from develop, then cuts the story branch FROM the
 *     epic branch, and Stage-4 (`create-pr`) targets the epic branch (`base = state.epicBranch`). The
 *     seeded origin therefore MUST carry a real epic file + a story doc referencing it (`resolve-story`
 *     enforces an `epic:` frontmatter field AND a parent `epic.{e}.*.md` in the grandparent of the story
 *     dir — R3-9 / AC2). `seedStoryOrigin` lays out exactly that.
 *
 * ⚠️ LOAD-BEARING ORDERING — the `mock.module(...)` registrations MUST execute BEFORE the top-level
 * `await import(...)` of the factory (ESM mock timing; task.37 Risk #2). Do not reorder or split them.
 * The mocked specifiers (`../../agents/shared/*`) resolve to the SAME absolute modules as the task
 * fixture's (both fixtures live one directory apart under `pipelines/`), so the two fixtures share the
 * analysis-helper mock target. That is intentional and benign: each fixture is imported ALONE by the
 * harness (its own mocks apply), and in the shared `run-e2e-file.ts` process the whichever-loads-first
 * mock wins for the cached factory graph — the story-happy scenario is lite mode (no code review) and
 * builds its RunReport from run STATE, so the helper stubs' benign outputs are all that matter.
 *
 * ⚠️ RUNTIME FLAG — the stubbing is 100% `mock.module` (`node:test`), which REQUIRES Node's
 * `--experimental-test-module-mocks` flag. BOTH consumers pass it:
 *   `npm run harness`  → node --import tsx --experimental-test-module-mocks --test …
 *   `npm run e2e:file` → node --import tsx --experimental-test-module-mocks scripts/e2e/run-e2e-file.ts
 * Importing this module WITHOUT the flag fails at load time — that is intentional.
 *
 * NOT a `.spec.ts` and NOT part of the spine: it imports `@mastra/core`, so it does NOT load under
 * `node --experimental-strip-types` — run only via `--import tsx`. {@link runCleanup} is exported and
 * each consumer wires teardown itself (the harness via `after()`, the runner via `finally`).
 *
 * Stubs are built by `.parse()`-ing literals through the REAL exported schemas, so a tightened schema
 * fails at author time (task.37 Risk #3).
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mock } from 'node:test';
import type { Agent } from '@mastra/core/agent';
import type { RequestContext } from '@mastra/core/request-context';
import { clarificationSchema } from '../../agents/shared/clarification';
import type { ResumableWorkflow } from '../../pipeline/workspace/resume-run';
import type { WorkItemPipelineState } from '../../pipeline/state/work-item-extension';
import {
  loopAuditOutputSchema,
  prBodyOutputSchema,
  qaCodeReviewOutputSchema,
  surfaceMapOutputSchema,
  testTriageOutputSchema,
  traceabilityMapOutputSchema,
} from '../../agents/shared/analysis-outputs';
import { commitOutputSchema } from '../../agents/shared/commit-output';
// ── REAL schemas (pure zod; NOT mocked) — stubs are .parse()d through these so schema drift fails here ──
import { developOutputSchema } from '../../agents/shared/develop-output';
import { finaliseOutputSchema } from '../../agents/shared/finalise-output';
import { qaFixOutputSchema } from '../../agents/shared/qa-fix-output';
import { qaAgentOutputSchema } from '../../agents/shared/qa-gate-output';
import { reviewOutputSchema } from '../../agents/shared/review-output';

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Stub-agent plumbing + call accounting (the zero-token spy)
// ════════════════════════════════════════════════════════════════════════════════════════════════

/** Per-label invocation counts across ALL stubbed agents — the proof that only stubs ran (NFR: no live calls). */
export const calls: Record<string, number> = {};
const bump = (label: string) => {
  calls[label] = (calls[label] ?? 0) + 1;
};
export const resetCalls = () => {
  for (const k of Object.keys(calls)) delete calls[k];
};

export type StubGenerate = (
  prompt: unknown,
  opts?: { requestContext?: RequestContext },
) => Promise<{ object: unknown; text: string }>;

/** Build a minimal Agent-shaped stub whose `.generate()` returns a fixed schema-valid `{ object }`. */
function fixedStub(label: string, object: unknown): Agent {
  const generate: StubGenerate = async () => {
    bump(label);
    return { object, text: '' };
  };
  return { generate } as unknown as Agent;
}

/**
 * Like {@link fixedStub} but returns a FRESH structuredClone of `object` per call — mirrors production,
 * where each `agent.generate()` returns a newly-parsed `result.object`. Required for the QA judge stub
 * because the qa-loop's task.40 opt-in blocking appends to `gate.top_issues` in place; a shared object
 * would let one scenario's append leak into the next (the gate is the only mutated agent output).
 */
function cloningStub(label: string, object: unknown): Agent {
  const generate: StubGenerate = async () => {
    bump(label);
    return { object: structuredClone(object), text: '' };
  };
  return { generate } as unknown as Agent;
}

// ── Canonical schema-valid objects for the five analysis helpers (benign no-op verdicts) ──
const SURFACE_MAP = surfaceMapOutputSchema.parse({ files: [], planFile: null, truncated: false });
export const LOOP_AUDIT = loopAuditOutputSchema.parse({
  status: 'complete',
  completed: 1,
  total: 1,
  lastCommitHash: null,
});
const TEST_TRIAGE = testTriageOutputSchema.parse({
  counts: { real: 0, flaky: 0, unrelated: 0 },
  failures: [],
  truncated_count: 0,
  next_file: null,
});
const TRACE_MAP = traceabilityMapOutputSchema.parse({ mappings: [], uncoveredCount: 0 });
// task.40 — the code-review stub is MUTABLE per-scenario (unlike the five fixed analysis stubs): a
// scenario sets `codeReviewObject` (via setCodeReview) to an empty review (advisory no-op) or a
// high-confidence bug (the blocking route). Both `.parse()`d through the REAL schema so schema drift fails.
export const CODE_REVIEW_EMPTY = qaCodeReviewOutputSchema.parse({
  reviewed: 'stub: 0 files',
  findings: [],
  truncated_count: 0,
});
export const CODE_REVIEW_HIGH_BUG = qaCodeReviewOutputSchema.parse({
  reviewed: 'stub: 1 file',
  findings: [
    {
      id: 'CR-1',
      category: 'bug',
      severity: 'high',
      confidence: 'high',
      file_line: 'src/feature.js:1',
      finding: 'Stub high-confidence correctness bug (blocking-route scenario).',
      suggested_action: 'Fix the stubbed bug.',
      suggested_owner: 'dev',
    },
  ],
  truncated_count: 0,
});
let codeReviewObject: unknown = CODE_REVIEW_EMPTY;
// task.50 — optional per-CALL sequence. When non-null it takes precedence over `codeReviewObject` and
// lets a scenario return a bug on cycle 1 and a CLEAN review on the fix-cycle re-review, so the
// review→fix→re-review loop converges instead of churning to the 5-cycle cap. Index = 0-based code-review
// call number within the scenario; the last element is reused for any further calls. Reset to null per test.
let codeReviewSequence: unknown[] | null = null;

/**
 * Set the mutable code-review stub output a scenario returns. Exported because ESM imported bindings are
 * read-only — the harness/runner cannot assign the module-local `codeReviewObject` directly.
 */
export function setCodeReview(object: unknown): void {
  codeReviewObject = object;
}
/** Set (or clear with `null`) the per-call code-review sequence — see {@link setCodeReview} for the why. */
export function setCodeReviewSequence(sequence: unknown[] | null): void {
  codeReviewSequence = sequence;
}

const PR_BODY = prBodyOutputSchema.parse({
  prBody:
    '## Summary\nstub\n\n## Changes\n- stub\n\n## Testing\n- [ ] Unit tests\n\n## Breaking Changes\nNone.\n\n## Related Issues\nCloses #0',
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  mock.module — register BEFORE importing the factory (ESM mock timing; Phase 0 / task.37 Risk #2)
//  Each mock replaces the WHOLE helper module, so it MUST re-export the real co-exported schema
//  (importers do `import { agent, schema }` and pass the schema to generateStructured).
// ════════════════════════════════════════════════════════════════════════════════════════════════

/**
 * `mock.module` that tolerates an ALREADY-MOCKED target. The task fullspine fixture mocks the SAME six
 * `../../agents/shared/*` modules (they resolve identically — both fixtures sit one dir apart under
 * `pipelines/`), and `node:test`'s `mock.module` throws `ERR_INVALID_STATE` on a re-mock rather than
 * overriding. In the shared `run-e2e-file.ts` process the task fixture is imported FIRST, so these
 * registrations collide — that is benign: the already-registered (task) stubs are byte-equivalent benign
 * analysis no-ops, the `story-happy` scenario is lite mode (no code review), and the runner builds its
 * RunReport from run STATE, not from this fixture's `calls`. When THIS fixture is imported ALONE (the
 * harness), nothing is pre-mocked and every call succeeds, so `calls.*` and the mutable code-review stub
 * work exactly as on the task path. Any error that is NOT the already-mocked collision re-throws.
 *
 * (A future STANDARD-mode story scenario that must drive the code-review verdict from THIS fixture would
 * need process isolation in the runner — out of scope for task.68's lite-mode happy baseline; task.69.)
 */
function safeMockModule(specifier: string, options: Parameters<typeof mock.module>[1]): void {
  try {
    mock.module(specifier, options);
  } catch (err) {
    if ((err as { code?: string })?.code !== 'ERR_INVALID_STATE') throw err;
  }
}

safeMockModule('../../agents/shared/surface-map-agent', {
  namedExports: {
    surfaceMapAgent: fixedStub('surfaceMap', SURFACE_MAP),
    surfaceMapOutputSchema,
  },
});
safeMockModule('../../agents/shared/loop-audit-agent', {
  namedExports: {
    loopAuditAgent: fixedStub('loopAudit', LOOP_AUDIT),
    loopAuditOutputSchema,
  },
});
safeMockModule('../../agents/shared/test-triage-agent', {
  namedExports: {
    testTriageAgent: fixedStub('testTriage', TEST_TRIAGE),
    testTriageOutputSchema,
  },
});
safeMockModule('../../agents/shared/traceability-mapper-agent', {
  namedExports: {
    traceabilityMapperAgent: fixedStub('traceabilityMapper', TRACE_MAP),
    traceabilityMapOutputSchema,
  },
});
safeMockModule('../../agents/shared/pr-body-summariser-agent', {
  namedExports: {
    prBodySummariserAgent: fixedStub('prBodySummariser', PR_BODY),
    prBodyOutputSchema,
  },
});
// task.40 — the 6th mock. The diff-level code-review agent fires inside the QA loop (standard mode), so
// without this mock it would make a LIVE call and break the zero-token guarantee. The stub reads the
// mutable `codeReviewObject` so a scenario chooses its verdict; `bump('codeReview')` feeds the spy.
safeMockModule('../../agents/shared/qa-code-review-agent', {
  namedExports: {
    qaCodeReviewAgent: {
      generate: async () => {
        const idx = calls.codeReview ?? 0; // 0-based index of THIS call, BEFORE bump (task.50 sequence)
        bump('codeReview');
        if (codeReviewSequence) {
          return {
            object: codeReviewSequence[Math.min(idx, codeReviewSequence.length - 1)],
            text: '',
          };
        }
        return { object: codeReviewObject, text: '' };
      },
    } as unknown as Agent,
    qaCodeReviewOutputSchema,
  },
});

// ── Dynamic imports AFTER the mocks so the factory + its transitive helper imports see the stubs ──
const { createDevelopPipeline } = await import('../../pipeline/factory/create-develop-pipeline');
const { storyDescriptor } = await import('./story-descriptor');
const { developStoryInputSchema } = await import('./input-schema');
const { Mastra } = await import('@mastra/core/mastra');
const { LibSQLStore } = await import('@mastra/libsql');
// task.69 — the production resume entrypoint drives the suspend→resume round-trip for the
// review/qa clarification scenarios. Dynamically imported AFTER the mocks (ESM mock-timing discipline),
// though it does not transitively import any mocked `agents/shared/*` module.
const { resumeDevelopStoryRun } = await import('../../pipeline/workspace/resume-run');

import type { WorkItemDescriptor } from '../../pipeline/descriptor/work-item-descriptor';

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Role-agent stub objects (.parse()d through the real schemas — same shared schemas as the task path)
// ════════════════════════════════════════════════════════════════════════════════════════════════
const REVIEW_OUT = reviewOutputSchema.parse({
  verdict: 'GO',
  score: 9,
  criticalCount: 0,
  importantCount: 0,
  categories: {
    templateCompliance: 9,
    epicAlignment: 9,
    technicalAccuracy: 9,
    completeness: 9,
    consistency: 9,
    qualityClarity: 9,
    previousStoryContinuity: null,
  },
  summary: 'stub review — GO',
  appliedCorrections: [],
  promotion: {
    promote: false,
    fromStatus: 'ready-for-development',
    toStatus: 'ready-for-development',
  },
  clarifications: [],
  halt: { shouldHalt: false, reason: null },
});

// ── task.69 — clarification fixtures (2–4 options each, per clarificationSchema.min(2)) ──
/** A single review clarifying question — drives the review-clarifications suspend when the gate is active. */
export const REVIEW_CLARIFY_Q = clarificationSchema.parse({
  question: 'Which auth scope should the story request?',
  header: 'Auth',
  options: [
    { label: 'read', description: 'read-only access' },
    { label: 'write', description: 'read + write access' },
  ],
});
/** A single qa-gate clarifying question — drives the qa-gate suspend (waiver/fix decision). */
export const QA_GATE_CLARIFY_Q = clarificationSchema.parse({
  question: 'Waive the high-severity finding or fix it?',
  header: 'Waiver',
  options: [
    { label: 'waive', description: 'accept the risk with an attributable waiver' },
    { label: 'fix', description: 'address it in this cycle' },
  ],
});
/** A single qa-fix clarifying question — drives the qa-fix suspend (fix approach). */
export const QA_FIX_CLARIFY_Q = clarificationSchema.parse({
  question: 'Which fix approach for the failing check?',
  header: 'Approach',
  options: [
    { label: 'mock', description: 'mock the dependency' },
    { label: 'integration', description: 'wire a real integration fixture' },
  ],
});

/**
 * REVIEW output that carries ONE clarification — with `approvalGates: ['review-clarifications']` active,
 * the real `reviewStoryStep` suspends; a clean doc (`REVIEW_OUT`, empty clarifications) does not (task.69).
 */
export const REVIEW_CLARIFY = reviewOutputSchema.parse({
  ...REVIEW_OUT,
  clarifications: [REVIEW_CLARIFY_Q],
});

/** develop output: status Ready for Review, no tests run by the agent (the QA gate runs `npm test`). */
const developOut = (filesModified: string[] = []) =>
  developOutputSchema.parse({
    storyStatusWritten: 'Ready for Review',
    tasks: { completed: 1, total: 1 },
    testStatus: 'none',
    coverage: { source: 'none', threshold: null, met: null },
    filesModified,
    devAgentRecord: { completionNotes: 'stub', fileList: filesModified, debugLogRefs: [] },
    blocker: { halted: false, reason: null },
  });

/**
 * A develop stub that WRITES a source file into the clone (via the FR21 `workingDir` seam) so a real
 * working-tree diff exists. Required even on the happy path: the stubbed agent makes no edits otherwise,
 * and `create-pr` excludes the implementation report from the PR commit (FR8), so with no source edit it
 * throws "No staged changes to commit". The default writes a CLEAN file; the lint scenarios pass a
 * violation-bearing body. Self-reports `filesModified` so the file enters create-pr's task.18 staging scope.
 */
export const developWritingFile =
  (rel: string, contents: string): StubGenerate =>
  async (_prompt, genOpts) => {
    const workingDir = genOpts?.requestContext?.get('workingDir') as string | undefined;
    if (workingDir) {
      const abs = path.join(workingDir, rel);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, contents);
    }
    return { object: developOut([rel]), text: '' };
  };

/** The default develop body — writes one clean source file so create-pr always has a real diff to ship. */
const DEFAULT_DEVELOP = developWritingFile('src/feature.js', 'export const feature = () => 1;\n');

const nfrPass = { status: 'PASS' as const, notes: '' };
const QA_PASS = qaAgentOutputSchema.parse({
  gate: {
    schema: 1,
    story: 'story',
    story_title: 'stub',
    gate: 'PASS',
    status_reason: 'stub PASS',
    reviewer: 'QA Story Agent (stub)',
    updated: '2026-06-25T00:00:00.000Z',
    top_issues: [],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 100,
    evidence: { tests_reviewed: 0, risks_identified: 0, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: nfrPass,
      performance: nfrPass,
      reliability: nfrPass,
      maintainability: nfrPass,
    },
  },
  clarity: { deterministic: true, reason: 'stub' },
  clarifications: [],
});

// A NON-ACTIONABLE advisory CONCERNS (task.58 parity): the judge raised only low-severity, non-dev-owned
// notes — nothing qaFixAgent can act on. The loop must escape to the `concerns-unfixable` terminal.
// Exported for task.69's story scenario matrix.
export const QA_CONCERNS_NONACTIONABLE = qaAgentOutputSchema.parse({
  gate: {
    schema: 1,
    story: 'story',
    story_title: 'stub',
    gate: 'CONCERNS',
    status_reason: 'stub advisory CONCERNS — all low, non-dev-owned',
    reviewer: 'QA Story Agent (stub)',
    updated: '2026-06-25T00:00:00.000Z',
    top_issues: [
      {
        id: 'DOC-1',
        severity: 'low',
        finding: 'The rationale for the config choice could be clearer for future readers.',
        suggested_action: 'Consider noting the trade-off in the PR description.',
        suggested_owner: 'po',
      },
    ],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 80,
    evidence: { tests_reviewed: 0, risks_identified: 0, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: nfrPass,
      performance: nfrPass,
      reliability: nfrPass,
      maintainability: nfrPass,
    },
  },
  clarity: { deterministic: true, reason: 'stub' },
  clarifications: [],
});

// ── task.69 — FAIL-gate qa outputs for the story clarification / bug-report / terminal scenarios ──
type QaIssue = {
  id: string;
  severity: 'high' | 'medium' | 'low';
  finding: string;
  suggested_action: string;
  suggested_owner: string;
};
const HIGH_ISSUE: QaIssue = {
  id: 'SEC-1',
  severity: 'high',
  finding: 'unsafe token handling in the stubbed change',
  suggested_action: 'sanitize the token before logging',
  suggested_owner: 'dev',
};
const MEDIUM_ISSUE: QaIssue = {
  id: 'PERF-1',
  severity: 'medium',
  finding: 'redundant recompute in the stubbed change',
  suggested_action: 'memoize the derived value',
  suggested_owner: 'dev',
};

/** Build a schema-valid qa judge output for a given verdict / issues / clarifications (task.69). */
function makeQaOut(opts: {
  verdict: 'PASS' | 'FAIL' | 'CONCERNS';
  topIssues?: QaIssue[];
  clarifications?: unknown[];
}): unknown {
  const topIssues = opts.topIssues ?? [];
  return qaAgentOutputSchema.parse({
    gate: {
      schema: 1,
      story: 'story',
      story_title: 'stub',
      gate: opts.verdict,
      status_reason: `stub ${opts.verdict}`,
      reviewer: 'QA Story Agent (stub)',
      updated: '2026-06-25T00:00:00.000Z',
      top_issues: topIssues,
      waiver: { active: false, reason: null, approved_by: null },
      quality_score: opts.verdict === 'PASS' ? 100 : 60,
      evidence: {
        tests_reviewed: 0,
        risks_identified: topIssues.length,
        trace: { ac_covered: [], ac_gaps: [] },
      },
      nfr_validation: {
        security: opts.verdict === 'FAIL' ? { status: 'FAIL', notes: 'stub' } : nfrPass,
        performance: nfrPass,
        reliability: nfrPass,
        maintainability: nfrPass,
      },
    },
    clarity: { deterministic: true, reason: 'stub' },
    clarifications: opts.clarifications ?? [],
  });
}

/** FAIL gate + ONE qa-gate clarification + a HIGH issue → qa-gate suspend (waiver decision) + a bug file. */
export const QA_FAIL_GATE_CLARIFY = makeQaOut({
  verdict: 'FAIL',
  topIssues: [HIGH_ISSUE],
  clarifications: [QA_GATE_CLARIFY_Q],
});
/** FAIL gate, NO gate clarification (the qa-fix stub carries the clarification) — the qa-fix suspend scenario. */
export const QA_FAIL_NO_GATE_CLARIFY = makeQaOut({ verdict: 'FAIL', topIssues: [HIGH_ISSUE] });
/** FAIL gate + HIGH & MEDIUM issues → the shared bug-report writer emits TWO `story.{e}.{s}.bug.*.md` files. */
export const QA_FAIL_WITH_BUGS = makeQaOut({
  verdict: 'FAIL',
  topIssues: [HIGH_ISSUE, MEDIUM_ISSUE],
});
/** FAIL gate with NO actionable issues → the non-acceptance terminal, zero bug files. */
export const QA_FAIL_PLAIN = makeQaOut({ verdict: 'FAIL', topIssues: [] });

const qaFixBase = {
  issuesAddressed: [],
  testStatus: 'pass' as const,
  fixApproach: { chosen: 'stub', rationale: 'stub' },
  clarifications: [],
  blocker: { halted: false, reason: null },
};
const QA_FIX_OUT = qaFixOutputSchema.parse({ ...qaFixBase, filesModified: [] });

// A qa-fix stub that MODIFIES a TRACKED file (src/feature.js, created by the develop stub and committed
// by create-pr) with unique content per call — so `git diff HEAD` sees a real diff and the loop advances
// (an untracked write would read as "no diff → unfixable HALT"). Module-level counter (the cycle isn't
// passed to the agent). Exported for task.69's re-review story scenario.
const QAFIX_TARGET = 'src/feature.js';
let qaFixWriteCounter = 0;
/** Reset the qa-fix unique-write counter — exported because the module-local `let` cannot be assigned across ESM. */
export function resetQaFixWriteCounter(): void {
  qaFixWriteCounter = 0;
}
export const qaFixWritingUniqueFile: StubGenerate = async (_prompt, genOpts) => {
  bump('qaFix');
  qaFixWriteCounter += 1;
  const workingDir = genOpts?.requestContext?.get('workingDir') as string | undefined;
  if (workingDir) {
    const abs = path.join(workingDir, QAFIX_TARGET);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(
      abs,
      `export const f = () => ${qaFixWriteCounter}; // qa-fix ${qaFixWriteCounter}\n`,
    );
  }
  return {
    object: qaFixOutputSchema.parse({ ...qaFixBase, filesModified: [QAFIX_TARGET] }),
    text: '',
  };
};

/**
 * task.69 — a qa-fix stub that writes a unique tracked-file change (so each cycle has a real diff to
 * commit) AND carries ONE clarification, so with `approvalGates: ['qa-clarifications']` active the real
 * `qaLoopBodyStep` suspends at the qa-fix point every cycle until the MAX_QA_CYCLES cap → non-acceptance.
 */
export const qaFixWithClarifications: StubGenerate = async (_prompt, genOpts) => {
  bump('qaFix');
  qaFixWriteCounter += 1;
  const workingDir = genOpts?.requestContext?.get('workingDir') as string | undefined;
  if (workingDir) {
    const abs = path.join(workingDir, QAFIX_TARGET);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(
      abs,
      `export const f = () => ${qaFixWriteCounter}; // qa-fix clar ${qaFixWriteCounter}\n`,
    );
  }
  return {
    object: qaFixOutputSchema.parse({
      ...qaFixBase,
      filesModified: [QAFIX_TARGET],
      clarifications: [QA_FIX_CLARIFY_Q],
    }),
    text: '',
  };
};

const dodPass = { overall: 'PASS' as const, summary: 'stub', gaps: [] };
const FINALISE_OUT = finaliseOutputSchema.parse({
  dimensions: { ac: dodPass, security: dodPass, compliance: dodPass, docs: dodPass, nfr: dodPass },
  accepted: true,
  dodBody: null,
  prNumber: null,
  blocker: { halted: false, reason: null },
});

const COMMIT_OUT = commitOutputSchema.parse({
  commitMessage: 'chore(story.910.1): stub commit',
  type: 'chore',
  scope: 'story.910.1',
  description: 'stub full-spine harness commit',
  body: null,
});

/**
 * Build a stub descriptor over the REAL `storyDescriptor` — same resolveStep / branchStrategy / kind /
 * state+input schemas (so the assembled spine is REAL), with the six role agents replaced by stubs.
 * `developGenerate` lets a scenario give the develop agent a side-effecting body (e.g. writing a source
 * file into the clone so a real base...HEAD diff exists for the lint-scoping scenarios).
 */
export function buildStoryStubDescriptor(opts?: {
  developGenerate?: StubGenerate;
  qaFixGenerate?: StubGenerate;
  /** Override the finalise agent's structured output (e.g. a non-accepted DoD verdict). */
  finaliseOut?: unknown;
  /** Override the QA judge's structured output (e.g. a non-actionable CONCERNS gate). */
  qaOut?: unknown;
  /** task.69 — override the review agent's structured output (e.g. a clarification-bearing GO). */
  reviewOut?: unknown;
}): WorkItemDescriptor {
  const body = opts?.developGenerate ?? DEFAULT_DEVELOP;
  const develop: Agent = {
    generate: async (prompt: unknown, genOpts?: { requestContext?: RequestContext }) => {
      bump('develop');
      return body(prompt, genOpts);
    },
  } as unknown as Agent;

  // qaFixGenerate (when supplied) already bumps 'qaFix' itself — pass it through directly.
  const qaFix: Agent = opts?.qaFixGenerate
    ? ({ generate: opts.qaFixGenerate } as unknown as Agent)
    : fixedStub('qaFix', QA_FIX_OUT);

  return {
    ...storyDescriptor,
    agents: {
      review: fixedStub('review', opts?.reviewOut ?? REVIEW_OUT),
      develop,
      // cloning stub: the qa-loop's task.40 opt-in blocking appends to gate.top_issues in place, so the
      // judge output must be fresh per call (per scenario AND per cycle) — a shared ref would leak.
      qa: cloningStub('qa', opts?.qaOut ?? QA_PASS),
      qaFix,
      finalise: fixedStub('finalise', opts?.finaliseOut ?? FINALISE_OUT),
      commit: fixedStub('commit', COMMIT_OUT),
    },
  };
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Fixture: a minimal-green `file://` origin honouring the story layout (epic file + story doc)
// ════════════════════════════════════════════════════════════════════════════════════════════════
export const STORY_EPIC_ID = '910';
export const STORY_ID = '1';
export const STORY_NAME = 'fullspine-fixture';
export const EPIC_NAME = 'fullspine-epic';
/** `feature/epic.910.fullspine-epic` — the Stage-1 epic branch (also the story PR's base). */
export const STORY_EPIC_BRANCH = `feature/epic.${STORY_EPIC_ID}.${EPIC_NAME}`;
/** `feature/story.910.1.fullspine-fixture` — the Stage-1 story branch (also the story PR's head). */
export const STORY_BRANCH = `feature/story.${STORY_EPIC_ID}.${STORY_ID}.${STORY_NAME}`;
const EPIC_DIR_REL = `docs/epic.${STORY_EPIC_ID}.${EPIC_NAME}`;
const EPIC_REL = `${EPIC_DIR_REL}/epic.${STORY_EPIC_ID}.${EPIC_NAME}.md`;
const STORY_DIR_REL = `${EPIC_DIR_REL}/stories/story.${STORY_EPIC_ID}.${STORY_ID}.${STORY_NAME}`;
/** Clone-relative story doc path — grandparent-of-story-dir holds the epic file (resolve-story AC2). */
export const STORY_REL = `${STORY_DIR_REL}/story.${STORY_EPIC_ID}.${STORY_ID}.${STORY_NAME}.md`;
const CREDENTIALS_REF = 'fullspine-harness';
// resolveSecret reads CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN; for a file:// origin the token is a URL no-op
// (WHATWG URL drops userinfo on file:), but provision still RESOLVES it, so the env var must be present.
process.env.CRED_FULLSPINE_HARNESS_GIT_TOKEN = 'glpat-FULLSPINE-FAKE-do-not-leak-0xDEADBEEF';

// Hermetic git identity for the PIPELINE's own commits (create-pr / commit stages) inside its working
// clones — see the task fixture header for the full CI-empty-ident rationale. Unconditional for determinism.
process.env.GIT_AUTHOR_NAME = 'Fullspine Fixture';
process.env.GIT_AUTHOR_EMAIL = 'fullspine@fixture.local';
process.env.GIT_COMMITTER_NAME = 'Fullspine Fixture';
process.env.GIT_COMMITTER_EMAIL = 'fullspine@fixture.local';

export const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-story-fullspine-harness-'));
// Per-run clones land under workingDirFor(runId) = SYNTACT_WORKSPACE_ROOT/<runId>; root it in tmp for cleanup.
process.env.SYNTACT_WORKSPACE_ROOT = path.join(tmpRoot, 'workspaces');
const cleanup: Array<() => void> = [() => rmSync(tmpRoot, { recursive: true, force: true })];

/**
 * Run all registered teardown (removes the tmp root and per-run clones). Best-effort — each cleanup fn
 * is guarded. The harness calls this from `node:test`'s `after()`; the runner calls it from a `finally`.
 * Not registered as an `after()` hook here because this module may be imported outside the test runner.
 */
export function runCleanup(): void {
  for (const fn of cleanup) {
    try {
      fn();
    } catch {
      /* best-effort */
    }
  }
}

export const git = (args: string[], cwd: string) => execFileSync('git', args, { cwd });

export interface SeedStoryOpts {
  /** package.json `test` script (default: green no-op). Set to a failing command for the test-gate scenario. */
  testScript?: string;
  /** package.json `lint` script (default: green no-op). */
  lintScript?: string;
  /** Extra body appended to the story doc's `## Dev Notes` (e.g. a dod-json block). */
  devNotesExtra?: string;
  /** Extra files committed onto develop BEFORE the run (path → contents), e.g. a pre-existing lint violation. */
  seedFiles?: Record<string, string>;
  /** Frontmatter `risk_level` (default `low` → lite mode). Set `medium`/`high` to force STANDARD mode. */
  riskLevel?: string;
  /**
   * Frontmatter `code_review_blocking` switch. `true` → opt-in (task.40); `false` → the task.50 escape
   * hatch; `undefined` → absent (omit the key).
   */
  codeReviewBlockingFrontmatter?: boolean;
  /** Unique label so each scenario gets its own origin dir. */
  label: string;
}

/** Minimal parent epic doc — its mere existence (grandparent of the story dir) satisfies resolve-story AC2. */
function epicDoc(): string {
  return `---
id: epic.${STORY_EPIC_ID}
title: "Full-spine fixture epic"
type: epic
status: in-progress
created: 2026-06-25
updated: 2026-06-25
---

# Epic ${STORY_EPIC_ID} — Full-spine fixture epic

Parent epic for the develop-story full-spine fixture. The harness drives its single story
end-to-end at zero model cost.
`;
}

/** Body of the seeded story doc. `status: ready-for-development` is non-terminal so the resolver proceeds. */
function storyDoc(
  devNotesExtra = '',
  riskLevel = 'low',
  codeReviewBlockingFrontmatter: boolean | undefined = undefined,
): string {
  const crFrontmatterLine =
    codeReviewBlockingFrontmatter === undefined
      ? ''
      : `\ncode_review_blocking: ${codeReviewBlockingFrontmatter}`;
  return `---
id: story.${STORY_EPIC_ID}.${STORY_ID}
epic: epic.${STORY_EPIC_ID}.${EPIC_NAME}
title: "Full-spine story fixture"
type: story
status: ready-for-development
created: 2026-06-25
updated: 2026-06-25
risk_level: ${riskLevel}${crFrontmatterLine}
---

# Story ${STORY_EPIC_ID}.${STORY_ID} — Full-spine story fixture

## Story

A minimal story doc the deterministic full-spine harness drives end-to-end.

## Acceptance Criteria

- AC1: The story pipeline composes and routes provision → … → commit correctly.

## Tasks

- [ ] Task 1: exercise the real story spine at zero model cost.

## Dev Notes

Stubbed — the harness replaces every agent.
${devNotesExtra}
`;
}

/**
 * Seed a bare `origin.git` on `develop` carrying a minimal-green repo (package.json with passing
 * test+lint scripts, a source file, a lint checker, the parent epic file, and the resolvable story doc).
 * Returns the `file://` URL.
 */
export function seedStoryOrigin(opts: SeedStoryOpts): string {
  const originDir = path.join(tmpRoot, `origin-${opts.label}.git`);
  const seedDir = path.join(tmpRoot, `seed-${opts.label}`);
  execFileSync('git', ['init', '--bare', '-b', 'develop', originDir]);
  execFileSync('git', ['init', '-b', 'develop', seedDir]);
  git(['config', 'user.email', 't@t.dev'], seedDir);
  git(['config', 'user.name', 'T'], seedDir);

  const write = (rel: string, body: string) => {
    const abs = path.join(seedDir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  };

  write(
    'package.json',
    JSON.stringify(
      {
        name: 'story-fullspine-fixture',
        version: '0.0.0',
        private: true,
        scripts: {
          test: opts.testScript ?? 'node -e "process.exit(0)"',
          lint: opts.lintScript ?? 'node -e "process.exit(0)"',
        },
      },
      null,
      2,
    ),
  );
  write('src/index.js', "export const hello = () => 'world';\n");
  // A trivial lint checker: exit 1 if any file argument contains the LINT_VIOLATION marker.
  write(
    'lint.js',
    `import { readFileSync } from 'node:fs';
const files = process.argv.slice(2);
let bad = false;
for (const f of files) {
  try { if (readFileSync(f, 'utf8').includes('LINT_VIOLATION')) { console.error('lint violation in ' + f); bad = true; } } catch {}
}
process.exit(bad ? 1 : 0);
`,
  );
  write(
    'README.md',
    '# Story full-spine fixture\n\nDogfood target for the develop-story full-spine harness.\n',
  );
  // The parent epic file (grandparent of the story dir) + the story doc referencing it via `epic:`.
  write(EPIC_REL, epicDoc());
  write(
    STORY_REL,
    storyDoc(opts.devNotesExtra, opts.riskLevel, opts.codeReviewBlockingFrontmatter),
  );
  for (const [rel, body] of Object.entries(opts.seedFiles ?? {})) write(rel, body);

  git(['add', '-A'], seedDir);
  git(['commit', '-m', 'chore: scaffold story full-spine fixture'], seedDir);
  git(['remote', 'add', 'origin', originDir], seedDir);
  git(['push', 'origin', 'develop'], seedDir);
  return `file://${originDir}`;
}

export interface RunResult {
  status: string;
  result?: unknown;
  state?: Record<string, unknown>;
  /**
   * task.69 — count of `story.{epic}.{story}.bug.*.md` files present in the run's working clone at run
   * end. Populated by {@link runStoryPipeline} (state carries no emitted-artifact list). Preserved
   * non-acceptance/halt terminals retain the emitted files ⇒ the real count; accepted terminals clean
   * the clone ⇒ 0. The runner threads this into `buildRunReport`'s `bugReportsEmitted`.
   */
  bugReportsEmitted?: number;
}

/**
 * task.69 — one ordered resume for a suspend the run hits. `atSuspend` is asserted against the actual
 * suspend point (`review-clarifications` | `qa-gate` | `qa-fix`) before each resume, so a route change
 * fails loudly. When the run suspends MORE times than there are entries, the LAST entry is reused (its
 * `atSuspend` must still match) — this models the QA `.dountil` re-suspending every cycle to the cap.
 */
export interface StoryResumeSpec {
  atSuspend: 'review-clarifications' | 'qa-gate' | 'qa-fix';
  payload: unknown;
}

export interface RunStoryPipelineOpts {
  /** Gates to activate (default none) — e.g. `['review-clarifications','qa-clarifications']`. */
  approvalGates?: string[];
  /** Ordered resume payloads for the suspends this scenario expects (default none ⇒ any suspend throws). */
  resumes?: StoryResumeSpec[];
}

/** Classify the live suspend point from the persisted state (qa points take precedence over the gate). */
function detectSuspendPoint(state: Record<string, unknown>): string {
  const qaPoint = state.qaResumePoint;
  if (qaPoint === 'qa-gate' || qaPoint === 'qa-fix') return qaPoint;
  const gate = (state.pendingApproval as { gate?: string } | undefined)?.gate;
  return gate ?? 'unknown';
}

/**
 * Count `story.{epic}.{story}.bug.{n}.{slug}.md` files the run PUSHED to the origin's story branch.
 *
 * Every story terminal completes as `status: 'success'` (a non-acceptance is still a clean workflow
 * completion), so `classifyCleanup` REMOVES the working clone before `run.start` resolves — the runner
 * can never inspect the clone post-run. The bare origin, however, persists until `runCleanup`, and the
 * qa-loop commits+pushes the story dir (bug files included) each cycle it reaches Step 9. So the origin's
 * story branch is the durable, cleanup-independent source of the emitted-artifact count.
 *
 * `repoUrl` is the `file://<originDir>` returned by `seedStoryOrigin`. `git ls-tree` a missing branch
 * (the run halted before any push) throws → caught → 0.
 */
function countBugReports(repoUrl: string): number {
  const originDir = repoUrl.replace(/^file:\/\//, '');
  // A missing story branch (run halted before any push) is the ONE expected "0" case — probe it
  // explicitly and swallow only THAT, so a genuine git failure (bad origin, corrupt repo) surfaces
  // loudly rather than masquerading as "0 bug files" and matching a baseline that expects 0.
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${STORY_BRANCH}`], {
      cwd: originDir,
      stdio: 'ignore',
    });
  } catch {
    return 0; // story branch never pushed (run halted pre-push) → no emitted bug files recorded
  }
  const re = new RegExp(`(^|/)story\\.${STORY_EPIC_ID}\\.${STORY_ID}\\.bug\\.\\d+\\..+\\.md$`);
  const out = execFileSync('git', ['ls-tree', '-r', '--name-only', STORY_BRANCH], {
    cwd: originDir,
  }).toString();
  return out.split('\n').filter((line) => re.test(line.trim())).length;
}

/** Hard cap on resume iterations — guards against a non-terminating suspend loop (MAX_QA_CYCLES=5 + slack). */
const RESUME_ITER_CAP = 10;

/**
 * Assemble the REAL factory output, register it in a throwaway Mastra+LibSQL, and run it to completion.
 *
 * task.69 — when `opts.approvalGates` activate a clarification gate and the stubbed review/qa outputs
 * carry clarifications, the real spine SUSPENDS; this seam then drives the production
 * `resumeDevelopStoryRun` round-trip (looping the QA `.dountil`'s two suspend points) until the run
 * reaches a terminal status, asserting the expected suspend point before each resume.
 */
export async function runStoryPipeline(
  label: string,
  repoUrl: string,
  descriptor: WorkItemDescriptor,
  opts?: RunStoryPipelineOpts,
): Promise<RunResult> {
  const wf = createDevelopPipeline(descriptor);
  const mastra = new Mastra({
    workflows: { fullspine: wf },
    storage: new LibSQLStore({
      id: `story-fullspine-${label}`,
      url: `file:${path.join(tmpRoot, `${label}.db`)}`,
    }),
  });
  const input = developStoryInputSchema.parse({
    repoUrl,
    storyRef: STORY_REL,
    credentialsRef: CREDENTIALS_REF,
    baseBranch: 'develop',
    // A file:// URL has no host, so the spine's `parse-repo-url` step cannot classify it as
    // github/bitbucket and HALTs unless an explicit `repoHost` override is supplied. `detectProvider`
    // then returns 'github' (it honours `repoHost` for empty-host URLs), so the tracker no-ops via the
    // NULL-TOKEN fallback (no CRED_*_TRACKER_TOKEN env is set) and `openPR` returns `{ url: '' }`.
    repoHost: 'github',
    // task.69 — activate the requested clarification gate(s); default [] keeps the autonomous happy path.
    approvalGates: opts?.approvalGates ?? [],
  });
  const wfHandle = mastra.getWorkflow('fullspine');
  const run = await wfHandle.createRun();
  let res = (await run.start({
    inputData: input,
    outputOptions: { includeState: true },
  })) as RunResult;

  // ── task.69 — resume loop: drive every suspend through the production resume entrypoint. ──
  const resumes = opts?.resumes ?? [];
  let idx = 0;
  let iters = 0;
  while (res.status === 'suspended') {
    if (++iters > RESUME_ITER_CAP) {
      throw new Error(
        `runStoryPipeline[${label}]: exceeded ${RESUME_ITER_CAP} resumes — non-terminating suspend loop?`,
      );
    }
    const state = (res.state ?? {}) as Record<string, unknown>;
    const point = detectSuspendPoint(state);
    if (resumes.length === 0) {
      throw new Error(
        `runStoryPipeline[${label}]: run suspended at '${point}' but the scenario supplied no resume payloads`,
      );
    }
    const spec = resumes[Math.min(idx, resumes.length - 1)];
    if (spec.atSuspend !== point) {
      throw new Error(
        `runStoryPipeline[${label}]: expected suspend point '${spec.atSuspend}' but run suspended at '${point}'`,
      );
    }
    idx += 1;
    res = (await resumeDevelopStoryRun({
      workflow: wfHandle as unknown as ResumableWorkflow<RunResult>,
      runId: run.runId,
      snapshotState: state as unknown as WorkItemPipelineState,
      resumeData: spec.payload,
      outputOptions: { includeState: true },
    })) as RunResult;
  }

  // ── task.69 — capture the emitted bug-report count from the origin (durable across clone cleanup). ──
  res.bugReportsEmitted = countBugReports(repoUrl);
  return res;
}
