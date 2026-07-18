/**
 * Zero-token file:// e2e runner for the closed-loop eval framework (task.64; story path task.68).
 *
 * Drives the REAL develop-task AND develop-story spines end-to-end against a local `file://` origin
 * with EVERY agent stubbed (via the reusable per-workflow full-spine fixtures), then emits a
 * machine-readable {@link RunReport} per scenario. No model/API traffic, no secrets — deterministic.
 *
 * PER-SCENARIO FIXTURE BINDING (task.68): each {@link Scenario} carries its own `fixture` binding —
 * `seedOrigin` / `runPipeline` / reset seams / `codeReviewEmpty` / `workItemRef` — so the task and story
 * fixtures COEXIST in one process without colliding on their same-named module-level mutable state. The
 * per-scenario reset loop resets the ACTIVE scenario's fixture (not just the task fixture, as before the
 * story fixture was added). Each scenario's `build`/`setup` closures already reference their own fixture's
 * helpers directly, so only the blanket reset + seed/run + `workItemRef` need the binding.
 *
 * NOTE (shared analysis-helper mocks): both fixtures `mock.module` the SAME six `agents/shared/*`
 * modules; whichever fixture loads first wins for the cached factory graph in THIS single process. The
 * `story-happy` scenario is lite mode (no code-review agent) and builds its report from run STATE, so the
 * benign helper stubs are all that matter. A future story code-review scenario (task.69) that needs to
 * drive the mutable code-review verdict from the STORY fixture would need process isolation — out of scope here.
 *
 * Usage (always via the npm script so the required flags are present):
 *   npm run e2e:file                      # run every scenario, write ./.e2e/<scenario>.report.json
 *   npm run e2e:file -- --check           # ALSO diff each report vs its committed baseline; exit 1 on regression
 *   npm run e2e:file -- --update-baselines # (re)write the committed baselines from this run
 *
 * The npm script pins `node --import tsx --experimental-test-module-mocks` — the fixtures' `mock.module`
 * stubbing needs the flag. Reports land in `./.e2e/` (gitignored); baselines live in
 * `src/mastra/evals/e2e/<scenario>.baseline.json` (committed, reviewed in PR).
 */
// biome-ignore-all assist/source/organizeImports: IMPORT ORDER IS LOAD-BEARING. The task fixture MUST be
// imported (evaluated) BEFORE the story fixture — both `mock.module` the SAME six `agents/shared/*`
// modules and `node:test`'s `mock.module` throws ERR_INVALID_STATE on a re-mock. The task fixture (first)
// registers the shared analysis mocks AND owns the mutable code-review stub its scenarios drive; the story
// fixture's identical registrations are swallowed by its own `safeMockModule` guard. Alphabetical import
// sorting would put `develop-story` before `develop-task` and break this, so organizeImports is off here.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  buildRunReport,
  parseRunReport,
  serializeRunReport,
} from '../../src/mastra/evals/run-report.ts';
import { diffRunReport, formatRegressions } from '../../src/mastra/evals/run-report-diff.ts';
import { serializeFindings } from '../../src/mastra/evals/finding.ts';
import type { WorkItemDescriptor } from '../../src/mastra/pipeline/descriptor/work-item-descriptor.ts';
import * as taskFx from '../../src/mastra/pipelines/develop-task/develop-task-fullspine-fixture.ts';
import type { RunResult } from '../../src/mastra/pipelines/develop-task/develop-task-fullspine-fixture.ts';
import * as storyFx from '../../src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts';
import type {
  RunStoryPipelineOpts,
  StoryResumeSpec,
} from '../../src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts';

/** Output dir for freshly-emitted reports (gitignored). */
const REPORT_DIR = '.e2e';
/** Where a regression's findings JSON is persisted — the input the advisory `e2e:findings` generator reads. */
const FINDINGS_DIR = path.join(REPORT_DIR, 'findings');
/** Committed baseline dir (reviewed in PR — same discipline as `sync-registry --check`). */
const BASELINE_DIR = path.join('src', 'mastra', 'evals', 'e2e');

/**
 * The per-workflow fixture surface a scenario needs from the runner (the blanket reset + seed/run seams).
 * A scenario's `build`/`setup` closures reference their own fixture's helpers directly; this binding is
 * only what the generic runner loop calls without knowing which workflow the scenario targets.
 */
interface FixtureBinding {
  resetCalls: () => void;
  resetQaFixWriteCounter: () => void;
  setCodeReview: (object: unknown) => void;
  setCodeReviewSequence: (sequence: unknown[] | null) => void;
  /** The fixture's canonical empty code-review verdict (used to clear the mutable stub in the reset). */
  codeReviewEmpty: unknown;
  /** Seed the fixture's `file://` origin (task: `seedOrigin`; story: `seedStoryOrigin`). */
  seedOrigin: (opts: { label: string } & ScenarioSeed) => string;
  /**
   * Assemble + run the real spine for this fixture (task: `runPipeline`; story: `runStoryPipeline`).
   * task.69 — the story binding also accepts `opts` (approvalGates + ordered resume payloads) so a
   * scenario can drive the review/qa clarification suspend→resume round-trip. The task binding's 3-arg
   * `runPipeline` ignores the extra optional arg (structurally assignable).
   */
  runPipeline: (
    label: string,
    repoUrl: string,
    descriptor: WorkItemDescriptor,
    opts?: RunStoryPipelineOpts,
  ) => Promise<RunResult>;
  /** Clone-relative work-item doc path for `RunReport.meta.workItemRef` (task: `TASK_REL`; story: `STORY_REL`). */
  workItemRef: string;
  /** Fixture teardown (removes the fixture's tmp root + per-run clones). Both are called in the `finally`. */
  runCleanup: () => void;
}

const taskBinding: FixtureBinding = {
  resetCalls: taskFx.resetCalls,
  resetQaFixWriteCounter: taskFx.resetQaFixWriteCounter,
  setCodeReview: taskFx.setCodeReview,
  setCodeReviewSequence: taskFx.setCodeReviewSequence,
  codeReviewEmpty: taskFx.CODE_REVIEW_EMPTY,
  seedOrigin: (opts) => taskFx.seedOrigin(opts),
  runPipeline: taskFx.runPipeline,
  workItemRef: taskFx.TASK_REL,
  runCleanup: taskFx.runCleanup,
};

const storyBinding: FixtureBinding = {
  resetCalls: storyFx.resetCalls,
  resetQaFixWriteCounter: storyFx.resetQaFixWriteCounter,
  setCodeReview: storyFx.setCodeReview,
  setCodeReviewSequence: storyFx.setCodeReviewSequence,
  codeReviewEmpty: storyFx.CODE_REVIEW_EMPTY,
  seedOrigin: (opts) => storyFx.seedStoryOrigin(opts),
  runPipeline: storyFx.runStoryPipeline,
  workItemRef: storyFx.STORY_REL,
  runCleanup: storyFx.runCleanup,
};

/**
 * `seedOrigin` options minus `label` (the runner supplies `label: name`), broad enough for both fixtures:
 * the task seed carries `successCriteriaExtra`, the story seed `devNotesExtra`; the rest overlap. Omit
 * (or `{}`) for the default minimal-green origin.
 */
type ScenarioSeed = {
  testScript?: string;
  lintScript?: string;
  successCriteriaExtra?: string;
  devNotesExtra?: string;
  seedFiles?: Record<string, string>;
  riskLevel?: string;
  codeReviewBlockingFrontmatter?: boolean;
};

interface Scenario {
  /** Stable scenario id — used for the origin label, report filename, and RunReport.meta.kind. */
  name: string;
  /** The per-workflow fixture this scenario runs against (task or story). */
  fixture: FixtureBinding;
  /** Per-scenario seed surface (see {@link ScenarioSeed}). */
  seed?: ScenarioSeed;
  /**
   * Optional module-level mutable-state hook, run AFTER the per-scenario blanket reset and BEFORE
   * `seedOrigin`/`runPipeline` — e.g. `setCodeReviewSequence([...])`. Uses its OWN fixture's helpers.
   */
  setup?: () => void;
  /** Build the stub descriptor for this scenario (its fixture's `buildStubDescriptor` overrides). */
  build: () => WorkItemDescriptor;
  /**
   * task.69 — clarification gates to activate for this scenario (story only). When set, the stubbed
   * review/qa outputs' clarifications drive the real spine to suspend and `resume` supplies the answers.
   */
  approvalGates?: string[];
  /**
   * task.69 — ordered resume payloads, one per suspend the scenario expects (the last is reused if the
   * QA `.dountil` re-suspends every cycle). Threaded into the story fixture's `runStoryPipeline`.
   */
  resume?: StoryResumeSpec[];
}

// ── dod-json blocks mirrored from the fullspine harnesses (harness-local; not exported by the fixtures).
// Byte-identical to the harness so each scenario drives the SAME deterministic gate route. ──
const DOD_SCOPED_BLOCKING = `
\`\`\`dod-json
{ "deterministicConstraints": { "lintCommandOverride": ["node", "lint.js", "{{changed}}"], "failOnLint": true } }
\`\`\`
`;
const DOD_REQUIRE_MISSING_SECTION = `
\`\`\`dod-json
{ "deterministicConstraints": { "requiredDocSections": ["Nonexistent Section That Forces A Static Gate Fail"] } }
\`\`\`
`;

/**
 * The scenario registry — one committed baseline per distinct terminal/gate path (task.65). Each task
 * entry mirrors its `develop-task-fullspine.harness.ts` `test(...)`; the `story-happy` entry mirrors
 * `develop-story-fullspine.harness.ts` (task.68), so the baselines are free regression coverage for the
 * gate routes the harnesses already prove.
 */
const SCENARIOS: Scenario[] = [
  // Happy path → accept + promote + commit (lite mode). [harness: 'happy']
  { name: 'happy', fixture: taskBinding, build: () => taskFx.buildStubDescriptor() },
  // Gate-authoritative: an adverse finalise-agent ac:FAIL still accepts because the QA gate is PASS.
  // [harness: 'adverseac']
  {
    name: 'gate-authoritative',
    fixture: taskBinding,
    build: () => taskFx.buildStubDescriptor({ finaliseOut: taskFx.FINALISE_ADVERSE_AC }),
  },
  // Test Runner Gate: a failing `test` script → deterministic gate FAIL → routes to qaFix. [harness: 'testgate']
  {
    name: 'test-runner-gate',
    fixture: taskBinding,
    seed: { testScript: 'node -e "process.exit(1)"' },
    build: () => taskFx.buildStubDescriptor(),
  },
  // Lint E1: a violation in a CHANGED file (scoped `{{changed}}` override) blocks → qaFix. [harness: 'lint-e1']
  {
    name: 'lint-e1',
    fixture: taskBinding,
    seed: { successCriteriaExtra: DOD_SCOPED_BLOCKING },
    build: () =>
      taskFx.buildStubDescriptor({
        developGenerate: taskFx.developWritingFile(
          'src/feature.js',
          '// LINT_VIOLATION\nexport const f = () => 1;\n',
        ),
      }),
  },
  // Lint E2 (inverse): the violation lives in an UNCHANGED file; the changed file is clean → does NOT
  // block → judge runs → PASS. [harness: 'lint-e2']
  {
    name: 'lint-e2',
    fixture: taskBinding,
    seed: {
      successCriteriaExtra: DOD_SCOPED_BLOCKING,
      seedFiles: {
        'src/legacy.js': '// LINT_VIOLATION (pre-existing debt, untouched by this change)\n',
      },
    },
    build: () =>
      taskFx.buildStubDescriptor({
        developGenerate: taskFx.developWritingFile(
          'src/feature.js',
          'export const clean = () => 2;\n',
        ),
      }),
  },
  // Static Gate FAIL: a dod-json requiring a missing doc section halts QA before the judge. [harness: 'static']
  {
    name: 'static-gate-fail',
    fixture: taskBinding,
    seed: { successCriteriaExtra: DOD_REQUIRE_MISSING_SECTION },
    build: () => taskFx.buildStubDescriptor(),
  },
  // Non-actionable advisory CONCERNS → escapes to the distinct `concerns-unfixable` terminal (task.58).
  // [harness: 'concerns-unfixable']
  {
    name: 'concerns-unfixable',
    fixture: taskBinding,
    setup: () => {
      // Defensive: no code-review append can flip the CONCERNS gate to FAIL (already the blanket reset).
      taskFx.setCodeReview(taskFx.CODE_REVIEW_EMPTY);
      taskFx.setCodeReviewSequence(null);
    },
    build: () => taskFx.buildStubDescriptor({ qaOut: taskFx.QA_CONCERNS_NONACTIONABLE }),
  },
  // Code-review default-blocking (task.50a): STANDARD mode, a high-confidence bug blocks with NO per-doc
  // flag; the fix-cycle re-review returns clean so the loop converges to PASS. [harness: 'codereview-default-block']
  {
    name: 'code-review-blocking',
    fixture: taskBinding,
    seed: { riskLevel: 'medium' },
    setup: () =>
      taskFx.setCodeReviewSequence([taskFx.CODE_REVIEW_HIGH_BUG, taskFx.CODE_REVIEW_EMPTY]),
    build: () =>
      taskFx.buildStubDescriptor({
        developGenerate: taskFx.developWritingFile('src/feature.js', 'export const f = () => 1;\n'),
        qaFixGenerate: taskFx.qaFixWritingUniqueFile,
      }),
  },
  // Code-review escape hatch (task.50b): the SAME bug, but `code_review_blocking: false` keeps it advisory
  // → clean PASS exit, no qaFix. [harness: 'codereview-escape-hatch']
  {
    name: 'code-review-escape',
    fixture: taskBinding,
    seed: { riskLevel: 'medium', codeReviewBlockingFrontmatter: false },
    setup: () => taskFx.setCodeReview(taskFx.CODE_REVIEW_HIGH_BUG),
    build: () =>
      taskFx.buildStubDescriptor({
        developGenerate: taskFx.developWritingFile('src/feature.js', 'export const f = () => 1;\n'),
      }),
  },
  // ── develop-STORY scenarios (task.68) ────────────────────────────────────────────────────────────
  // Story happy path → real story spine: provision → epic→story branch → PR(→epic) → QA PASS → finalise
  // accept → commit (lite mode). meta.kind='story-happy'. [harness: develop-story-fullspine 'story-happy']
  {
    name: 'story-happy',
    fixture: storyBinding,
    build: () => storyFx.buildStoryStubDescriptor(),
  },
  // ── task.69 story-specific terminal/gate baselines ──────────────────────────────────────────────
  // Epic-branch derivation: the story spine cuts `feature/epic.910.*` from develop, then the story
  // branch FROM it, and the PR targets the epic branch. Same accepted terminal as story-happy, but a
  // distinct named regression lock — a break in Stage-1 branch derivation changes the terminal.
  {
    name: 'story-epic-branch',
    fixture: storyBinding,
    build: () => storyFx.buildStoryStubDescriptor(),
  },
  // Review-clarifications suspend/resume: the stubbed review output carries ONE clarification and the
  // gate is active ⇒ reviewStoryStep suspends; a resume with the operator answer round-trips to accept.
  {
    name: 'story-review-clarifications',
    fixture: storyBinding,
    approvalGates: ['review-clarifications'],
    resume: [
      {
        atSuspend: 'review-clarifications',
        payload: {
          decision: 'approve',
          answers: [{ question: storyFx.REVIEW_CLARIFY_Q.question, answer: 'read' }],
        },
      },
    ],
    build: () => storyFx.buildStoryStubDescriptor({ reviewOut: storyFx.REVIEW_CLARIFY }),
  },
  // QA-clarifications WAIVER: a FAIL gate + a qa-gate clarification suspends at 'qa-gate'; an
  // attributable-waiver resume flips the gate WAIVED → the loop exits → finalise accepts.
  {
    name: 'story-qa-clarifications-waiver',
    fixture: storyBinding,
    approvalGates: ['qa-clarifications'],
    resume: [
      {
        atSuspend: 'qa-gate',
        payload: {
          decision: 'approve',
          answers: [{ question: storyFx.QA_GATE_CLARIFY_Q.question, answer: 'waive' }],
          waiver: {
            approver: 'Jane QA',
            reason: 'low real-world impact — accepted for this cycle',
          },
        },
      },
    ],
    build: () => storyFx.buildStoryStubDescriptor({ qaOut: storyFx.QA_FAIL_GATE_CLARIFY }),
  },
  // QA-clarifications FIX approach: a FAIL gate (no gate clarification) + a qa-fix output carrying a
  // clarification suspends at 'qa-fix' EVERY cycle; each resume records the approach and commits the
  // unique fix, churning to the MAX_QA_CYCLES cap → non-acceptance (the last resume entry is reused).
  {
    name: 'story-qa-clarifications-fix',
    fixture: storyBinding,
    approvalGates: ['qa-clarifications'],
    resume: [
      {
        atSuspend: 'qa-fix',
        payload: {
          decision: 'approve',
          answers: [{ question: storyFx.QA_FIX_CLARIFY_Q.question, answer: 'mock' }],
        },
      },
    ],
    build: () =>
      storyFx.buildStoryStubDescriptor({
        qaOut: storyFx.QA_FAIL_NO_GATE_CLARIFY,
        qaFixGenerate: storyFx.qaFixWithClarifications,
      }),
  },
  // Bug-report emission: a FAIL gate with HIGH+MEDIUM top_issues drives the shared bug-report writer to
  // emit two `story.910.1.bug.*.md` files. A file-writing qa-fix keeps each cycle producing a real diff so
  // the loop reaches Step 9 commit/push (the bug files land on the origin's story branch) before churning to
  // the MAX_QA_CYCLES cap → non-acceptance. The runner counts the two pushed files → `bugReportsEmitted: 2`
  // in the baseline (a forced non-emission / wrong count fails --check).
  {
    name: 'story-bug-report',
    fixture: storyBinding,
    build: () =>
      storyFx.buildStoryStubDescriptor({
        qaOut: storyFx.QA_FAIL_WITH_BUGS,
        qaFixGenerate: storyFx.qaFixWritingUniqueFile,
      }),
  },
  // Non-acceptance terminal: a FAIL gate with no actionable issues → the loop cannot converge →
  // non-acceptance (no waiver, no fixable diff); zero bug files emitted.
  {
    name: 'story-non-acceptance',
    fixture: storyBinding,
    build: () => storyFx.buildStoryStubDescriptor({ qaOut: storyFx.QA_FAIL_PLAIN }),
  },
  // Concerns-unfixable: a non-actionable advisory CONCERNS gate (reused fixture constant) escapes to the
  // distinct `concerns-unfixable` terminal on the story spine (mirrors the task.58 terminal).
  {
    name: 'story-concerns-unfixable',
    fixture: storyBinding,
    build: () => storyFx.buildStoryStubDescriptor({ qaOut: storyFx.QA_CONCERNS_NONACTIONABLE }),
  },
];

function gitHeadSha(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD']).toString().trim();
  } catch {
    return 'unknown';
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const check = args.has('--check');
  const updateBaselines = args.has('--update-baselines');

  const frameworkSha = gitHeadSha();
  mkdirSync(REPORT_DIR, { recursive: true });
  // Clear stale findings from a prior run so a now-green run does not leave a stale <scenario>.json that
  // `npm run e2e:findings` would draft from. Recreated lazily by the persistence step on regression.
  rmSync(FINDINGS_DIR, { recursive: true, force: true });
  if (updateBaselines) mkdirSync(BASELINE_DIR, { recursive: true });

  let anyRegression = false;

  try {
    for (const scenario of SCENARIOS) {
      const fx = scenario.fixture;
      // Reset the ACTIVE scenario's fixture module-level mutable state so scenarios cannot cross-
      // contaminate when more than one runs in the same process (and so the task/story fixtures do not
      // collide on their same-named state — task.68 per-scenario fixture binding).
      fx.resetCalls();
      fx.resetQaFixWriteCounter();
      fx.setCodeReview(fx.codeReviewEmpty);
      fx.setCodeReviewSequence(null);
      // Per-scenario module-state setup runs AFTER the blanket reset (e.g. setCodeReviewSequence).
      scenario.setup?.();

      const repoUrl = fx.seedOrigin({ label: scenario.name, ...scenario.seed });
      const startedAt = new Date().toISOString();
      const start = Date.now();
      // task.69 — pass clarification gates + ordered resume payloads (story scenarios); task scenarios
      // leave both unset and the task binding's 3-arg runPipeline ignores the extra optional arg.
      const res: RunResult = await fx.runPipeline(scenario.name, repoUrl, scenario.build(), {
        approvalGates: scenario.approvalGates,
        resumes: scenario.resume,
      });
      const durationMs = Date.now() - start;

      const report = buildRunReport(res, {
        variant: 'file',
        kind: scenario.name,
        workItemRef: fx.workItemRef,
        frameworkSha,
        startedAt,
        finishedAt: new Date().toISOString(),
        durationMs,
        // Fully-stubbed file variant ⇒ zero real tokens. The `live` variant (task.66) will populate this.
        tokenUsage: null,
        // task.69 — the story fixture measures this from the preserved clone; task runs leave it null.
        bugReportsEmitted: (res as { bugReportsEmitted?: number | null }).bugReportsEmitted ?? null,
      });

      const reportPath = path.join(REPORT_DIR, `${scenario.name}.report.json`);
      const serialized = serializeRunReport(report);
      writeFileSync(reportPath, serialized);
      console.log(
        `✓ ${scenario.name}: status=${report.stable.status} terminalReason=${report.stable.terminalReason} accepted=${report.stable.accepted} → ${reportPath} (${durationMs}ms)`,
      );

      const baselinePath = path.join(BASELINE_DIR, `${scenario.name}.baseline.json`);

      if (updateBaselines) {
        writeFileSync(baselinePath, serialized);
        console.log(`  ↳ baseline updated: ${baselinePath}`);
      }

      if (check) {
        let baseline: ReturnType<typeof parseRunReport>;
        try {
          baseline = parseRunReport(readFileSync(baselinePath, 'utf8'));
        } catch {
          console.error(
            `✖ ${scenario.name}: no readable baseline at ${baselinePath} — run \`npm run e2e:file -- --update-baselines\` to create it.`,
          );
          anyRegression = true;
          continue;
        }
        const result = diffRunReport(baseline, report);
        console.log(formatRegressions(result));
        if (!result.ok) {
          anyRegression = true;
          // Persist the findings so the advisory generator has a real input (task.67). Today this is the
          // only writer of ./.e2e/findings/*.json for the file variant — previously we only console.log'd.
          mkdirSync(FINDINGS_DIR, { recursive: true });
          const findingsPath = path.join(FINDINGS_DIR, `${scenario.name}.json`);
          writeFileSync(findingsPath, serializeFindings(result.regressions));
          console.log(
            `  ↳ findings written: ${findingsPath} — run \`npm run e2e:findings\` to draft a fix task`,
          );
        }
      }
    }
  } finally {
    // Both fixtures allocate their own tmp root + per-run clones — tear down BOTH (task.68). Each is
    // best-effort/guarded internally, so calling an unused fixture's cleanup is a harmless no-op.
    taskFx.runCleanup();
    storyFx.runCleanup();
  }

  if (check && anyRegression) {
    console.error('✖ e2e --check FAILED — structural regression(s) vs baseline.');
    process.exitCode = 1;
  } else if (check) {
    console.log('✔ e2e --check PASSED — all scenarios match their baselines.');
  }
}

// Force exit once main resolves: each scenario opens a Mastra + LibSQLStore that is never closed, so
// open runtime/DB handles would otherwise keep the event loop alive and hang the process (and the
// nightly CI job) until timeout. Mirrors the interactive runner (scripts/pipeline.ts).
main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
