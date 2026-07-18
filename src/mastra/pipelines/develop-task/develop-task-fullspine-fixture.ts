/**
 * Reusable full-spine fixture for the develop-TASK Mastra workflow (extracted from
 * `develop-task-fullspine.harness.ts` in task.64).
 *
 * This module owns the zero-token, CI-safe machinery that lets the REAL assembled spine
 * (`createDevelopPipeline(taskDescriptor)`) run end-to-end against a local `file://` origin with EVERY
 * agent call neutralised — the seed/stub/run seams plus the `mock.module` analysis-helper stubs. Two
 * consumers import it:
 *   • `develop-task-fullspine.harness.ts` — the `node:test` assertion suite (`npm run harness`).
 *   • `scripts/e2e/run-e2e-file.ts` — the zero-token e2e RunReport runner (`npm run e2e:file`, task.64).
 *
 * ⚠️ LOAD-BEARING ORDERING — the `mock.module(...)` registrations MUST execute BEFORE the top-level
 * `await import(...)` of the factory (ESM mock timing; task.37 Risk #2). They live together in this
 * module in that order; do not reorder or split them across files.
 *
 * ⚠️ RUNTIME FLAG — the stubbing is 100% `mock.module` (`node:test`), which REQUIRES Node's
 * `--experimental-test-module-mocks` flag (see task.37 Phase 0). BOTH consumers pass it:
 *   `npm run harness`  → node --import tsx --experimental-test-module-mocks --test …
 *   `npm run e2e:file` → node --import tsx --experimental-test-module-mocks scripts/e2e/run-e2e-file.ts
 * Without the flag, `mock.module` throws `mock.module is not a function`. Importing this module WITHOUT
 * the flag (e.g. bare `node --import tsx`) will fail at load time — that is intentional.
 *
 * NOT a `.spec.ts` and NOT part of the spine: it imports `@mastra/core`, so it does NOT load under
 * `node --experimental-strip-types` — run only via `--import tsx`. The `node:test` `after()` cleanup hook
 * is NOT registered here (this module may be imported outside the test runner); instead {@link runCleanup}
 * is exported and each consumer wires teardown itself (the harness via `after()`, the runner via `finally`).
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
mock.module('../../agents/shared/surface-map-agent', {
  namedExports: {
    surfaceMapAgent: fixedStub('surfaceMap', SURFACE_MAP),
    surfaceMapOutputSchema,
  },
});
mock.module('../../agents/shared/loop-audit-agent', {
  namedExports: {
    loopAuditAgent: fixedStub('loopAudit', LOOP_AUDIT),
    loopAuditOutputSchema,
  },
});
mock.module('../../agents/shared/test-triage-agent', {
  namedExports: {
    testTriageAgent: fixedStub('testTriage', TEST_TRIAGE),
    testTriageOutputSchema,
  },
});
mock.module('../../agents/shared/traceability-mapper-agent', {
  namedExports: {
    traceabilityMapperAgent: fixedStub('traceabilityMapper', TRACE_MAP),
    traceabilityMapOutputSchema,
  },
});
mock.module('../../agents/shared/pr-body-summariser-agent', {
  namedExports: {
    prBodySummariserAgent: fixedStub('prBodySummariser', PR_BODY),
    prBodyOutputSchema,
  },
});
// task.40 — the 6th mock. The diff-level code-review agent fires inside the QA loop (standard mode), so
// without this mock it would make a LIVE call and break the zero-token guarantee. The stub reads the
// mutable `codeReviewObject` so a scenario chooses its verdict; `bump('codeReview')` feeds the spy.
mock.module('../../agents/shared/qa-code-review-agent', {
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
const { taskDescriptor } = await import('./task-descriptor');
const { developTaskInputSchema } = await import('./input-schema');
const { Mastra } = await import('@mastra/core/mastra');
const { LibSQLStore } = await import('@mastra/libsql');

import type { WorkItemDescriptor } from '../../pipeline/descriptor/work-item-descriptor';

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Role-agent stub objects (.parse()d through the real schemas)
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
    story: 'task',
    story_title: 'stub',
    gate: 'PASS',
    status_reason: 'stub PASS',
    reviewer: 'QA Task Agent (stub)',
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

// task.58 — a NON-ACTIONABLE advisory CONCERNS: the judge raised only low-severity, non-dev-owned notes
// (owner po, advisory action text) — nothing qaFixAgent can act on. The loop must escape to the distinct
// `concerns-unfixable` terminal instead of dead-ending at the generic qa-empty-diff "unfixable" HALT.
export const QA_CONCERNS_NONACTIONABLE = qaAgentOutputSchema.parse({
  gate: {
    schema: 1,
    story: 'task',
    story_title: 'stub',
    gate: 'CONCERNS',
    status_reason: 'stub advisory CONCERNS — all low, non-dev-owned',
    reviewer: 'QA Task Agent (stub)',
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

// task.58 regression guard — an ACTIONABLE CONCERNS: one dev-owned, medium-severity issue. The predicate
// must NOT short-circuit; the loop routes to qa-fix exactly as today (and, with the no-op qa-fix stub,
// dead-ends at the generic qa-empty-diff 'halt' terminal — NOT 'concerns-unfixable').
export const QA_CONCERNS_ACTIONABLE = qaAgentOutputSchema.parse({
  gate: {
    schema: 1,
    story: 'task',
    story_title: 'stub',
    gate: 'CONCERNS',
    status_reason: 'stub actionable CONCERNS — a dev-owned medium issue',
    reviewer: 'QA Task Agent (stub)',
    updated: '2026-06-25T00:00:00.000Z',
    top_issues: [
      {
        id: 'MNT-1',
        severity: 'medium',
        finding: 'A helper duplicates logic that should be shared.',
        suggested_action: 'Extract the shared helper and call it from both sites.',
        suggested_owner: 'dev',
      },
    ],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 70,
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

const qaFixBase = {
  issuesAddressed: [],
  testStatus: 'pass' as const,
  fixApproach: { chosen: 'stub', rationale: 'stub' },
  clarifications: [],
  blocker: { halted: false, reason: null },
};
const QA_FIX_OUT = qaFixOutputSchema.parse({ ...qaFixBase, filesModified: [] });

// task.40 REL-1 regression: a qa-fix stub that MODIFIES a TRACKED file (src/feature.js, created by the
// develop stub and committed by create-pr) with unique content per call. It must modify a tracked file
// — NOT create a new untracked one — because the qa-loop's Step 8b no-op guard uses `git diff HEAD`,
// which ignores untracked files; an untracked write would read as "no diff → unfixable HALT" and the
// loop would never reach cycle 2. Modifying a tracked file yields a real diff so the loop advances.
// Module-level counter — the cycle isn't passed to the agent.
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

const dodPass = { overall: 'PASS' as const, summary: 'stub', gaps: [] };
const FINALISE_OUT = finaliseOutputSchema.parse({
  dimensions: { ac: dodPass, security: dodPass, compliance: dodPass, docs: dodPass, nfr: dodPass },
  accepted: true,
  dodBody: null,
  prNumber: null,
  blocker: { halted: false, reason: null },
});

// task.52 (Finding E) — GATE-AUTHORITATIVE acceptance: the finalise agent reports an adverse `ac:FAIL`
// dimension, but the QA gate (produced by the QA loop) is PASS. Acceptance is decided by the gate, so
// the run must still accept + promote + commit. This is the exact 2026-06-28 dogfood scenario (the agent
// failed `ac` on the circular "status In Progress" check); the agent dimensions are now advisory only.
export const FINALISE_ADVERSE_AC = finaliseOutputSchema.parse({
  dimensions: {
    ac: { overall: 'FAIL', summary: 'unchecked tasks remain', gaps: ['1 unchecked task checkbox'] },
    security: dodPass,
    compliance: dodPass,
    docs: dodPass,
    nfr: dodPass,
  },
  accepted: true,
  dodBody: null,
  prNumber: null,
  blocker: { halted: false, reason: null },
});

// task.52 (Finding E) — the finalise agent sets `blocker.halted: true` while every dimension is PASS and
// the QA gate is PASS. The agent halt is ADVISORY under gate-authoritative acceptance, so the run must
// still promote + commit + report success.
export const FINALISE_HALTED_BUT_ACCEPTABLE = finaliseOutputSchema.parse({
  dimensions: { ac: dodPass, security: dodPass, compliance: dodPass, docs: dodPass, nfr: dodPass },
  accepted: false,
  dodBody: null,
  prNumber: null,
  blocker: { halted: true, reason: 'agent flagged a (spurious) blocker' },
});

// task.52 (Finding E) — the worst-case advisory dissent: an `ac:FAIL` dimension AND an agent halt, with
// the QA gate still PASS. Gate-authoritative acceptance ignores BOTH advisory signals and accepts.
export const FINALISE_HALTED_PLUS_ADVERSE_AC = finaliseOutputSchema.parse({
  dimensions: {
    ac: { overall: 'FAIL', summary: 'unchecked tasks remain', gaps: ['1 unchecked task checkbox'] },
    security: dodPass,
    compliance: dodPass,
    docs: dodPass,
    nfr: dodPass,
  },
  accepted: false,
  dodBody: null,
  prNumber: null,
  blocker: { halted: true, reason: 'agent halted (advisory)' },
});

const COMMIT_OUT = commitOutputSchema.parse({
  commitMessage: 'chore(task.37): stub commit',
  type: 'chore',
  scope: 'task.37',
  description: 'stub full-spine harness commit',
  body: null,
});

/**
 * Build a stub descriptor over the REAL `taskDescriptor` — same resolveStep / branchStrategy / kind /
 * state+input schemas (so the assembled spine is REAL), with the six role agents replaced by stubs.
 * `developGenerate` lets a scenario give the develop agent a side-effecting body (e.g. writing a source
 * file into the clone so a real base...HEAD diff exists for the lint-scoping scenarios).
 */
export function buildStubDescriptor(opts?: {
  developGenerate?: StubGenerate;
  qaFixGenerate?: StubGenerate;
  /** task.43 — override the finalise agent's structured output (e.g. a non-accepted DoD verdict). */
  finaliseOut?: unknown;
  /** task.58 — override the QA judge's structured output (e.g. a non-actionable CONCERNS gate). */
  qaOut?: unknown;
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
    ...taskDescriptor,
    agents: {
      review: fixedStub('review', REVIEW_OUT),
      develop,
      // cloning stub: the qa-loop's task.40 opt-in blocking appends to gate.top_issues in place, so the
      // judge output must be fresh per call (per scenario AND per cycle) — a shared ref would leak the
      // append across runs (observed: CR1's high-confidence bug polluting the CR2 advisory scenario).
      qa: cloningStub('qa', opts?.qaOut ?? QA_PASS),
      qaFix,
      finalise: fixedStub('finalise', opts?.finaliseOut ?? FINALISE_OUT),
      commit: fixedStub('commit', COMMIT_OUT),
    },
  };
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Fixture: a minimal-green `file://` origin honouring the dogfood-test-repo layout rules (tasks)
// ════════════════════════════════════════════════════════════════════════════════════════════════
export const TASK_ID = '900';
export const TASK_NAME = 'fullspine-fixture';
export const TASK_REL = `docs/tasks/task.${TASK_ID}.${TASK_NAME}/task.${TASK_ID}.${TASK_NAME}.md`;
const CREDENTIALS_REF = 'fullspine-harness';
// resolveSecret reads CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN; for a file:// origin the token is a URL no-op
// (WHATWG URL drops userinfo on file:), but provision still RESOLVES it, so the env var must be present.
process.env.CRED_FULLSPINE_HARNESS_GIT_TOKEN = 'glpat-FULLSPINE-FAKE-do-not-leak-0xDEADBEEF';

// Hermetic git identity for the PIPELINE's own commits (create-pr / commit stages) inside its working
// clones. seedOrigin configures user.name/email on the seed repo, but the pipeline's clones inherit no
// identity — locally that silently falls back to the developer's global ~/.gitconfig, but a bare CI
// runner has NO global identity, so `git commit` fails with "empty ident name" and the whole run reports
// status=failed (caught by the task.64 nightly e2e gate on its first CI run). Setting the GIT_*_NAME/EMAIL
// env vars gives git an identity WITHOUT writing any config file, so the fixture behaves identically on a
// developer machine and a fresh CI runner. Unconditional (not `??=`) for deterministic behaviour.
process.env.GIT_AUTHOR_NAME = 'Fullspine Fixture';
process.env.GIT_AUTHOR_EMAIL = 'fullspine@fixture.local';
process.env.GIT_COMMITTER_NAME = 'Fullspine Fixture';
process.env.GIT_COMMITTER_EMAIL = 'fullspine@fixture.local';

export const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-fullspine-harness-'));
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

export interface SeedOpts {
  /** package.json `test` script (default: green no-op). Set to a failing command for the test-gate scenario. */
  testScript?: string;
  /** package.json `lint` script (default: green no-op). */
  lintScript?: string;
  /** Extra `## Success Criteria` body appended to the task doc (e.g. a dod-json block). */
  successCriteriaExtra?: string;
  /** Extra files committed onto develop BEFORE the run (path → contents), e.g. a pre-existing lint violation. */
  seedFiles?: Record<string, string>;
  /** Frontmatter `risk_level` (default `low` → lite mode). Set `medium`/`high` to force STANDARD mode (task.40 code review). */
  riskLevel?: string;
  /**
   * Frontmatter `code_review_blocking` switch. `true` → opt-in (task.40); `false` → the task.50 escape
   * hatch (force advisory even when the run-level default blocks); `undefined` → absent (omit the key).
   */
  codeReviewBlockingFrontmatter?: boolean;
  /** Unique label so each scenario gets its own origin dir. */
  label: string;
}

/** Body of the seeded task doc. `status: ready-for-development` is non-terminal so the resolver proceeds. */
function taskDoc(
  successCriteriaExtra = '',
  riskLevel = 'low',
  codeReviewBlockingFrontmatter: boolean | undefined = undefined,
): string {
  const crFrontmatterLine =
    codeReviewBlockingFrontmatter === undefined
      ? ''
      : `\ncode_review_blocking: ${codeReviewBlockingFrontmatter}`;
  return `---
id: task.${TASK_ID}
title: "Full-spine fixture task"
type: task
category: tooling
priority: Medium
status: ready-for-development
created: 2026-06-25
updated: 2026-06-25
estimated_effort_hours: 1
risk_level: ${riskLevel}${crFrontmatterLine}
epic: null
assignee: unassigned
---

# Task ${TASK_ID} — Full-spine fixture

## Overview

A minimal task doc the deterministic full-spine harness drives end-to-end.

## Motivation

Exercise the real spine at zero model cost.

## Implementation Approach

Stubbed — the harness replaces every agent.

## Success Criteria

- The pipeline composes and routes correctly.
${successCriteriaExtra}

## Dependencies

None.
`;
}

/**
 * Seed a bare `origin.git` on `develop` carrying a minimal-green repo (package.json with passing
 * test+lint scripts, a source file, a lint checker, and the resolvable task doc). Returns the `file://` URL.
 */
export function seedOrigin(opts: SeedOpts): string {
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
        name: 'fullspine-fixture',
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
    '# Full-spine fixture\n\nDogfood target for the develop-task full-spine harness.\n',
  );
  write(
    TASK_REL,
    taskDoc(opts.successCriteriaExtra, opts.riskLevel, opts.codeReviewBlockingFrontmatter),
  );
  for (const [rel, body] of Object.entries(opts.seedFiles ?? {})) write(rel, body);

  git(['add', '-A'], seedDir);
  git(['commit', '-m', 'chore: scaffold full-spine fixture'], seedDir);
  git(['remote', 'add', 'origin', originDir], seedDir);
  git(['push', 'origin', 'develop'], seedDir);
  return `file://${originDir}`;
}

export interface RunResult {
  status: string;
  result?: unknown;
  state?: Record<string, unknown>;
}

/** Assemble the REAL factory output, register it in a throwaway Mastra+LibSQL, and run it to completion. */
export async function runPipeline(
  label: string,
  repoUrl: string,
  descriptor: WorkItemDescriptor,
): Promise<RunResult> {
  const wf = createDevelopPipeline(descriptor);
  const mastra = new Mastra({
    workflows: { fullspine: wf },
    storage: new LibSQLStore({
      id: `fullspine-${label}`,
      url: `file:${path.join(tmpRoot, `${label}.db`)}`,
    }),
  });
  const input = developTaskInputSchema.parse({
    repoUrl,
    taskRef: TASK_REL,
    credentialsRef: CREDENTIALS_REF,
    baseBranch: 'develop',
    // A file:// URL has no host, so the spine's `parse-repo-url` step cannot classify it as
    // github/bitbucket and HALTs unless an explicit `repoHost` override is supplied (repo-url.ts
    // resolveHost → override). FINDING: this then makes `detectProvider` return 'github' (it honours
    // `repoHost` for empty-host URLs), so the tracker no-ops via the NULL-TOKEN fallback in
    // `resolveTracker` (no CRED_*_TRACKER_TOKEN env is set) rather than the provider==='none' path the
    // task assumed. Either way every tracker call is a no-op and `openPR` returns `{ url: '' }`.
    repoHost: 'github',
  });
  const run = await mastra.getWorkflow('fullspine').createRun();
  const res = (await run.start({
    inputData: input,
    outputOptions: { includeState: true },
  })) as RunResult;
  return res;
}
