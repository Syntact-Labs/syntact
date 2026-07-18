import assert from 'node:assert/strict';
import { test } from 'node:test';
// `.ts` extension REQUIRED under the strip-types runner (`node --experimental-strip-types`): the
// native ESM resolver does not add extensions. Matches `develop-loop-check.spec.ts`. The
// "no extensions (moduleResolution: bundler)" rule applies to tsc/bundler-compiled @mastra/core
// files, NOT to strip-types spec imports. [story.10.4 §File Locations / I1]
import {
  MAX_QA_CYCLES,
  shouldExitQaLoop,
  isQaGateExit,
  isQaGateEarlyAccept,
  isDevOwned,
  mapsToCodeEdit,
  isNonActionableConcerns,
  isGeneratedArtifactFormatConcern,
} from './qa-loop-check.ts';
// Real `isGeneratedArtifact` (task.51 seam) — node-builtin-only, so it loads under the strip-types
// runner; using it here exercises the true artifact-glob predicate, not a fixture copy.
import { isGeneratedArtifact } from '../workspace/format-artifacts.ts';

test('Scenario D — MAX_QA_CYCLES exported value equals 5', () => {
  assert.equal(MAX_QA_CYCLES, 5);
});

test('Scenario A — qaHalted: true → shouldExitQaLoop returns true', () => {
  assert.equal(shouldExitQaLoop({ qaHalted: true }), true);
});

test('Scenario B — qaHalted: false → returns false (loop continues)', () => {
  assert.equal(shouldExitQaLoop({ qaHalted: false }), false);
});

test('Scenario C — qaHalted: undefined → returns false (initial state before first cycle)', () => {
  assert.equal(shouldExitQaLoop({}), false);
  assert.equal(shouldExitQaLoop({ qaHalted: undefined }), false);
});

// ── isQaGateExit (R3-19 gate-exit decision) ──

test('isQaGateExit — PASS + empty top_issues → exit', () => {
  assert.equal(isQaGateExit({ gate: 'PASS', top_issues: [], waiver: { active: false } }), true);
});

test('isQaGateExit — PASS with issues → no exit (routes to qa-fix)', () => {
  assert.equal(
    isQaGateExit({ gate: 'PASS', top_issues: [{ id: 'SEC-1' }], waiver: { active: false } }),
    false,
  );
});

test('isQaGateExit — CONCERNS → no exit', () => {
  assert.equal(
    isQaGateExit({ gate: 'CONCERNS', top_issues: [], waiver: { active: false } }),
    false,
  );
});

test('isQaGateExit — FAIL → no exit', () => {
  assert.equal(
    isQaGateExit({ gate: 'FAIL', top_issues: [{ id: 'SEC-1' }], waiver: { active: false } }),
    false,
  );
});

test('isQaGateExit — WAIVED documented (active + reason + approver) → exit', () => {
  assert.equal(
    isQaGateExit({
      gate: 'WAIVED',
      top_issues: [],
      waiver: { active: true, reason: 'accepted risk', approved_by: 'tech-lead' },
    }),
    true,
  );
});

test('isQaGateExit — WAIVED active but missing reason → no exit (R3-19)', () => {
  assert.equal(
    isQaGateExit({
      gate: 'WAIVED',
      top_issues: [],
      waiver: { active: true, reason: null, approved_by: 'tech-lead' },
    }),
    false,
  );
});

test('isQaGateExit — WAIVED active but missing approver → no exit (R3-19)', () => {
  assert.equal(
    isQaGateExit({
      gate: 'WAIVED',
      top_issues: [],
      waiver: { active: true, reason: 'accepted risk', approved_by: null },
    }),
    false,
  );
});

test('isQaGateExit — WAIVED inactive → no exit', () => {
  assert.equal(
    isQaGateExit({
      gate: 'WAIVED',
      top_issues: [],
      waiver: { active: false, reason: 'x', approved_by: 'y' },
    }),
    false,
  );
});

// ── isQaGateEarlyAccept (task.98 — PASS + all-low early-accept hysteresis) ──

test('isQaGateEarlyAccept — PASS + all-low non-empty → true (early-accept)', () => {
  assert.equal(isQaGateEarlyAccept({ gate: 'PASS', top_issues: [{ severity: 'low' }] }), true);
  assert.equal(
    isQaGateEarlyAccept({
      gate: 'PASS',
      top_issues: [{ severity: 'low' }, { severity: 'low' }],
    }),
    true,
  );
});

test('isQaGateEarlyAccept — PASS + empty top_issues → false (that is isQaGateExit, not early-accept)', () => {
  assert.equal(isQaGateEarlyAccept({ gate: 'PASS', top_issues: [] }), false);
});

test('isQaGateEarlyAccept — PASS with any medium/high issue → false (routes to qa-fix)', () => {
  assert.equal(
    isQaGateEarlyAccept({
      gate: 'PASS',
      top_issues: [{ severity: 'low' }, { severity: 'medium' }],
    }),
    false,
  );
  assert.equal(isQaGateEarlyAccept({ gate: 'PASS', top_issues: [{ severity: 'high' }] }), false);
});

test('isQaGateEarlyAccept — missing/unknown severity → false (conservative: non-low is never low)', () => {
  assert.equal(isQaGateEarlyAccept({ gate: 'PASS', top_issues: [{ severity: '' }] }), false);
  assert.equal(isQaGateEarlyAccept({ gate: 'PASS', top_issues: [{ severity: 'trivial' }] }), false);
});

test('isQaGateEarlyAccept — non-PASS gates → false (CONCERNS/FAIL/WAIVED)', () => {
  assert.equal(isQaGateEarlyAccept({ gate: 'CONCERNS', top_issues: [{ severity: 'low' }] }), false);
  assert.equal(isQaGateEarlyAccept({ gate: 'FAIL', top_issues: [{ severity: 'low' }] }), false);
  assert.equal(isQaGateEarlyAccept({ gate: 'WAIVED', top_issues: [{ severity: 'low' }] }), false);
});

test('isQaGateEarlyAccept — early-accept and isQaGateExit are mutually exclusive on the same gate', () => {
  // A PASS+all-low gate early-accepts but is NOT an isQaGateExit (non-empty); a PASS+empty gate is an
  // isQaGateExit but NOT an early-accept. The loop body checks isQaGateExit FIRST, then early-accept.
  const allLow = { gate: 'PASS', top_issues: [{ severity: 'low' }] };
  assert.equal(isQaGateEarlyAccept(allLow), true);
  assert.equal(isQaGateExit({ ...allLow, waiver: { active: false } }), false);
  const empty = { gate: 'PASS', top_issues: [] as { severity: string }[] };
  assert.equal(isQaGateEarlyAccept(empty), false);
  assert.equal(isQaGateExit({ ...empty, waiver: { active: false } }), true);
});

// Replays of the four archived trigger-run gates (syntact-dogfood PR #67 per-cycle gate YAMLs).
// gate.1 (2×low, PASS) → early-accept; gate.2 (CONCERNS medium) → false; gate.3 (1×low, PASS) →
// early-accept (WOULD exit at cycle 1 — the point is it never gets reached because gate.1 already
// exits); gate.4 (FAIL, medium CR bug) → false.
test('isQaGateEarlyAccept — trigger-run gate.1 replay (PASS, two LOW advisory findings) → true', () => {
  assert.equal(
    isQaGateEarlyAccept({
      gate: 'PASS',
      top_issues: [
        {
          id: 'TEST-1',
          severity: 'low',
          finding: 'Test coverage for the reducer edge case could be stronger.',
          suggested_owner: 'dev',
          suggested_action: 'Acceptable as-is for now; add an edge-case test when convenient.',
        },
        {
          id: 'TEST-2',
          severity: 'low',
          finding: 'A helper lacks a dedicated unit test.',
          suggested_owner: 'dev',
          suggested_action: 'Consider adding a focused test.',
        },
      ],
    }),
    true,
  );
});

test('isQaGateEarlyAccept — trigger-run gate.2 replay (CONCERNS, medium portability) → false', () => {
  assert.equal(
    isQaGateEarlyAccept({
      gate: 'CONCERNS',
      top_issues: [
        {
          id: 'PORT-1',
          severity: 'medium',
          finding: 'crypto.randomUUID may not be available in all target runtimes.',
          suggested_owner: 'dev',
          suggested_action: 'Add a polyfill or guard.',
        },
      ],
    }),
    false,
  );
});

test('isQaGateEarlyAccept — trigger-run gate.3 replay (PASS, one LOW Dev-Notes deviation) → true (never reached in practice)', () => {
  assert.equal(
    isQaGateEarlyAccept({
      gate: 'PASS',
      top_issues: [
        {
          id: 'DOC-1',
          severity: 'low',
          finding: 'The custom ID generator deviates from the Dev Notes suggestion.',
          suggested_owner: 'dev',
          suggested_action: 'Consider aligning with the documented approach.',
        },
      ],
    }),
    true,
  );
});

test('isQaGateEarlyAccept — trigger-run gate.4 replay (FAIL, genuine polyfill bug) → false', () => {
  assert.equal(
    isQaGateEarlyAccept({
      gate: 'FAIL',
      top_issues: [
        {
          id: 'CR-4-1',
          severity: 'medium',
          finding:
            'Object.defineProperty polyfill throws a TypeError on a non-configurable property.',
          suggested_owner: 'dev',
          suggested_action: 'Guard the defineProperty call.',
        },
      ],
    }),
    false,
  );
});

// ── isDevOwned (task.58 — the code-actionability discriminator) ──

test('isDevOwned — dev → true; sm/po/null/undefined → false', () => {
  assert.equal(isDevOwned('dev'), true);
  assert.equal(isDevOwned('sm'), false);
  assert.equal(isDevOwned('po'), false);
  assert.equal(isDevOwned(null), false);
  assert.equal(isDevOwned(undefined), false);
});

// ── mapsToCodeEdit (task.58 — conservative free-text safety net) ──

test('mapsToCodeEdit — explicit code-edit directives → true', () => {
  assert.equal(mapsToCodeEdit('Add a null-check before deref'), true);
  assert.equal(mapsToCodeEdit('Refactor the helper into a pure function'), true);
  assert.equal(mapsToCodeEdit('Remove the dead branch'), true);
  assert.equal(mapsToCodeEdit('rename the variable for clarity'), true); // case-insensitive
});

test('mapsToCodeEdit — advisory / process language → false', () => {
  assert.equal(mapsToCodeEdit('Consider documenting the rationale in the PR'), false);
  assert.equal(mapsToCodeEdit('Review with the team before the next sprint'), false);
  assert.equal(mapsToCodeEdit('Track this as a follow-up for the PO'), false);
  assert.equal(mapsToCodeEdit(''), false);
  assert.equal(mapsToCodeEdit(null), false);
  assert.equal(mapsToCodeEdit(undefined), false);
});

// ── isNonActionableConcerns (task.58 — the QA-loop escape predicate) ──

const lowAdvisory = {
  id: 'DOC-1',
  severity: 'low',
  suggested_owner: 'po',
  suggested_action: 'Note the trade-off for future readers',
};

test('isNonActionableConcerns — CONCERNS + all low + non-dev + advisory action → true', () => {
  assert.equal(isNonActionableConcerns({ gate: 'CONCERNS', top_issues: [lowAdvisory] }), true);
  assert.equal(
    isNonActionableConcerns({
      gate: 'CONCERNS',
      top_issues: [lowAdvisory, { ...lowAdvisory, id: 'DOC-2', suggested_owner: 'sm' }],
    }),
    true,
  );
});

test('isNonActionableConcerns — empty top_issues is PINNED non-actionable (every() on [] is true)', () => {
  assert.equal(isNonActionableConcerns({ gate: 'CONCERNS', top_issues: [] }), true);
});

test('isNonActionableConcerns — any medium/high issue → false (still routes to qa-fix)', () => {
  assert.equal(
    isNonActionableConcerns({
      gate: 'CONCERNS',
      top_issues: [lowAdvisory, { ...lowAdvisory, id: 'SEC-1', severity: 'high' }],
    }),
    false,
  );
  assert.equal(
    isNonActionableConcerns({
      gate: 'CONCERNS',
      top_issues: [{ ...lowAdvisory, id: 'PERF-1', severity: 'medium' }],
    }),
    false,
  );
});

test('isNonActionableConcerns — any low-but-DEV-owned issue → false (qa-fix can act)', () => {
  assert.equal(
    isNonActionableConcerns({
      gate: 'CONCERNS',
      top_issues: [lowAdvisory, { ...lowAdvisory, id: 'MNT-1', suggested_owner: 'dev' }],
    }),
    false,
  );
});

test('isNonActionableConcerns — low + non-dev but action maps to a code edit → false (safety net)', () => {
  assert.equal(
    isNonActionableConcerns({
      gate: 'CONCERNS',
      top_issues: [{ ...lowAdvisory, suggested_action: 'Add input validation to the handler' }],
    }),
    false,
  );
});

test('isNonActionableConcerns — non-CONCERNS gates → false (PASS/FAIL/WAIVED)', () => {
  assert.equal(isNonActionableConcerns({ gate: 'PASS', top_issues: [] }), false);
  assert.equal(isNonActionableConcerns({ gate: 'FAIL', top_issues: [lowAdvisory] }), false);
  assert.equal(isNonActionableConcerns({ gate: 'WAIVED', top_issues: [] }), false);
});

// ── isGeneratedArtifactFormatConcern (task.83 — the generated-artifact format re-eval predicate) ──

// The exact failure from the 2026-07-07 dogfood batch: format:check flags the pipeline's own impl report.
const reportFormatIssue = {
  severity: 'medium',
  finding:
    'npm run format:check fails on pipeline-generated task.1.implementation.1.md, which was committed unformatted.',
  suggested_action: 'Run the repo formatter on the implementation report.',
};

test('isGeneratedArtifactFormatConcern — CONCERNS about an unformatted impl report → true (re-evaluate, not terminal)', () => {
  assert.equal(
    isGeneratedArtifactFormatConcern(
      { gate: 'CONCERNS', top_issues: [reportFormatIssue] },
      isGeneratedArtifact,
    ),
    true,
  );
});

test('isGeneratedArtifactFormatConcern — matches other generated-artifact kinds (gate/qa/review/bug/dod)', () => {
  for (const name of [
    'task.1.gate.1.eslint.yml',
    'task.1.qa.1.review.md',
    'story.2.3.review.1.foo.md',
    'task.1.bug.2.crash.md',
    'task.1.dod.1.summary.md',
  ]) {
    assert.equal(
      isGeneratedArtifactFormatConcern(
        {
          gate: 'CONCERNS',
          top_issues: [{ severity: 'low', finding: `format:check failed on ${name}` }],
        },
        isGeneratedArtifact,
      ),
      true,
      `expected ${name} to be recognised as a generated artifact`,
    );
  }
});

test('isGeneratedArtifactFormatConcern — consumer-source format failure → false (stays terminal, R2 scope)', () => {
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [
          { severity: 'medium', finding: 'format:check fails on src/index.ts — run prettier.' },
        ],
      },
      isGeneratedArtifact,
    ),
    false,
  );
});

test('isGeneratedArtifactFormatConcern — mixed artifact + consumer-source file → false (any source file disqualifies)', () => {
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [
          reportFormatIssue,
          { severity: 'low', finding: 'format:check also flags src/util.ts' },
        ],
      },
      isGeneratedArtifact,
    ),
    false,
  );
});

test('isGeneratedArtifactFormatConcern — source file co-named WITH an artifact in ONE finding → false (CR-1-1 scope hole)', () => {
  // The exact hole: format:check output lists all failing files together, so a judge may co-mention a
  // consumer-source file and an artifact in a single finding. FILENAME_TOKEN must SEE `src/index.ts`
  // (any extension) so `files.every(isGeneratedArtifact)` rejects it — otherwise a real source format
  // failure would be masked as a non-terminal artifact-only concern.
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [
          {
            severity: 'medium',
            finding:
              'npm run format:check fails on src/index.ts and task.1.implementation.1.md — both unformatted.',
          },
        ],
      },
      isGeneratedArtifact,
    ),
    false,
  );
});

test('isGeneratedArtifactFormatConcern — prose abbreviations (e.g./i.e.) are not treated as filenames', () => {
  // FILENAME_TOKEN's {2,8} extension length excludes single-letter "extensions" so "e.g." does not read
  // as a file; an artifact-only finding that happens to contain such prose still classifies true.
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [
          {
            severity: 'low',
            finding: 'format:check fails, e.g. on the report task.1.implementation.1.md.',
          },
        ],
      },
      isGeneratedArtifact,
    ),
    true,
  );
});

test('isGeneratedArtifactFormatConcern — format concern naming NO file → false (cannot prove artifact ownership)', () => {
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [
          { severity: 'low', finding: 'Some files are not formatted; run format:check.' },
        ],
      },
      isGeneratedArtifact,
    ),
    false,
  );
});

test('isGeneratedArtifactFormatConcern — non-format concern on an artifact → false (formatting signal required)', () => {
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [
          { severity: 'low', finding: 'task.1.implementation.1.md is missing a Testing section.' },
        ],
      },
      isGeneratedArtifact,
    ),
    false,
  );
});

test('isGeneratedArtifactFormatConcern — empty top_issues → false (distinct from the isNonActionableConcerns case)', () => {
  assert.equal(
    isGeneratedArtifactFormatConcern({ gate: 'CONCERNS', top_issues: [] }, isGeneratedArtifact),
    false,
  );
});

test('isGeneratedArtifactFormatConcern — non-CONCERNS gates → false (PASS/FAIL/WAIVED)', () => {
  assert.equal(
    isGeneratedArtifactFormatConcern(
      { gate: 'PASS', top_issues: [reportFormatIssue] },
      isGeneratedArtifact,
    ),
    false,
  );
  assert.equal(
    isGeneratedArtifactFormatConcern(
      { gate: 'FAIL', top_issues: [reportFormatIssue] },
      isGeneratedArtifact,
    ),
    false,
  );
});
