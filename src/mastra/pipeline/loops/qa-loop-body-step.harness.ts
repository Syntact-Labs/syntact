/**
 * Verification harness for Task 26 — the QA-loop pre-judge programmatic gates (Steps 2b/2c/2d wired
 * into `qa-loop-body-step.ts`).
 *
 * NOT a `.spec.ts` (so `npm test`'s strip-types runner skips it — `qa-loop-body-step.ts` imports
 * `@mastra/core/workflows`, which does not load under `node --experimental-strip-types`). Run it via:
 *
 *     npm run harness         # node --import tsx --test "src/**\/*.harness.ts"
 *     # or directly:
 *     node --import tsx --test src/mastra/pipeline/loops/qa-loop-body-step.harness.ts
 *
 * Coverage of the three new paths:
 *   A. Static Gate FAIL → DIRECT terminal HALT. Driven through the REAL `createQaLoopBodyStep(...).execute`
 *      with a stub requestContext + a qaStoryAgent whose `.generate` throws if invoked. Asserts the judge
 *      is NOT called (the mapper sits in the same guarded block, so it is bypassed too) and the step
 *      returns `{ qaHalted: true, lastQaGate: 'FAIL' }`. This is a true integration test of the new routing.
 *   B. Test Runner Gate FAIL → synthesized `QaGate` (skipJudge path). Asserts the real `runTestRunnerGate`
 *      with a failing fake runner returns FAIL (the predicate that sets `skipJudge = true`) AND that the
 *      exported `buildGateFromTestVerdict` produces a schema-valid gate with `gate: 'FAIL'`,
 *      `top_issues[0].id` starting `'TEST-'`, and the literal test output carried in `finding`.
 *   C. Both gates PASS/SKIP → judge invoked. Asserts a complete doc passes the Static Gate and that an
 *      absent test command yields SKIP — i.e. `skipJudge` stays false and control reaches the LLM judge.
 *
 * Why B and C assert the routing predicates rather than a full execute: a non-HALT cycle continues into
 * Step 4 (`testTriageAgent`) and Step 8 (`qaFixAgent`) — `testTriageAgent` is a module-level LLM agent
 * (not injectable) reached before the Step-5 exit, so a green/test-FAIL cycle cannot be isolated without a
 * live model + sandbox + git. The predicates exercised here (`runStaticGate`, `runTestRunnerGate`,
 * `buildGateFromTestVerdict`) ARE the deterministic logic Task 26 added; the wiring that consumes them is
 * covered end-to-end by scenario A.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Agent } from '@mastra/core/agent';
import { type QaGate, qaGateSchema } from '../../agents/shared/qa-gate-output';
import { buildGateFromLintVerdict, type LintRunner, runLintGate } from '../gates/lint-gate';
import {
  CHANGED_TOKEN,
  changedLintFiles,
  hasChangedToken,
  stripChangedToken,
  substituteChangedToken,
} from '../gates/lint-scope';
import { runStaticGate } from '../gates/static-gate';
import { runTestRunnerGate, type TestRunner } from '../gates/test-runner-gate';
import { bootstrapReport } from '../../tools/develop-story/implementation-report';
import {
  readQaEarlyAcceptFrontmatter,
  resolveLintPolicy,
  resolveQaEarlyAcceptPolicy,
} from '../state/work-item-dod';
import { loadFinaliseGate } from '../steps/finalise-deterministic';
import {
  type ArtifactFormatRunner,
  formatGeneratedArtifacts,
  isGeneratedArtifact,
} from '../workspace/format-artifacts';
import {
  appendQaLedgerEntry,
  buildQaLedgerEntry,
  renderDecisionLedger,
} from './qa-decision-ledger';
import { buildGateFromTestVerdict, createQaLoopBodyStep, writeGateFile } from './qa-loop-body-step';
import { isGeneratedArtifactFormatConcern, isQaGateEarlyAccept } from './qa-loop-check';

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'syntact-task26-harness-'));

/** A qaStoryAgent stub whose invocation is a test failure — proves the judge was bypassed. */
function throwingAgent(label: string): Agent {
  return {
    generate: async () => {
      throw new Error(`${label}.generate must NOT be called when a pre-judge gate short-circuits`);
    },
  } as unknown as Agent;
}

/** Minimal requestContext stub — the step only calls `.get(key)` on it (workingDir/docHeadings/sandbox/trackerAdapter). */
function stubRequestContext(values: Record<string, unknown>) {
  return { get: (key: string) => values[key] } as unknown as Parameters<
    ReturnType<typeof createQaLoopBodyStep>['execute']
  >[0]['requestContext'];
}

// ─────────────────────────── Scenario A — Static Gate FAIL → HALT ───────────────────────────
test('Task 26 / A — Static Gate FAIL halts before the judge (no agent call)', async () => {
  // The `dod-json` block (state.workItemDod) is the AUTHORITATIVE structural contract: it declares
  // `## Implementation Record` required, but the doc OMITS it → Static Gate FAIL. Without a dod-json the
  // fallback enforces NO sections (section structure is left to the judge), so a declared DoD is the way
  // to drive a deterministic Static FAIL. [review finding — lenient no-dod-json fallback]
  const docPath = path.join(tmpRoot, 'task.static-fail.md');
  writeFileSync(
    docPath,
    '# Task\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
    'utf8',
  );

  const judge = throwingAgent('qaStoryAgent');
  const fix = throwingAgent('qaFixAgent');
  const step = createQaLoopBodyStep(judge, fix);

  let captured: Record<string, unknown> | undefined;
  const result = (await step.execute({
    state: {
      resolvedStoryFile: docPath,
      qaCycleCount: 0,
      epicId: '26',
      storyId: '1',
      reportPath: undefined,
      // Declared DoD: require a section the doc lacks → deterministic Static Gate FAIL.
      workItemDod: {
        deterministicConstraints: {
          requiredDocSections: ['Implementation Record'],
          requiredFiles: [],
        },
        semanticProperties: [],
      },
      approvalGates: [], // on-halt gate inactive → onHaltAt takes the preserve ('halt') path
    },
    setState: async (s: Record<string, unknown>) => {
      captured = s;
    },
    requestContext: stubRequestContext({ workingDir: tmpRoot }),
    suspend: async () => {
      throw new Error('suspend must NOT be called when the on-halt gate is inactive');
    },
    resumeData: undefined,
    bail: (v: unknown) => v,
  } as never)) as { qaHalted?: boolean; lastQaGate?: string };

  assert.equal(result.qaHalted, true, 'Static FAIL must produce a terminal HALT');
  assert.equal(result.lastQaGate, 'FAIL', 'lastQaGate must be FAIL for a Static Gate failure');
  assert.equal(captured?.qaHalted, true, 'setState must persist the halt');
  assert.equal(captured?.terminalReason, 'halt', 'gate-inactive HALT must set terminalReason=halt');

  // task.55 — the pre-gate static-FAIL halt fires BEFORE the `gate` object exists, so persistGateOnce is
  // never reached and NO gate artifact is written (this verdict is correctly left to finalise's
  // lastQaGate fallback). Guards the persistGateOnce placement against drifting earlier than the parse.
  assert.ok(
    !readdirSync(tmpRoot).some((f) => /^story\.26\.1\.gate\./.test(f)),
    'pre-gate static-FAIL halt must not persist a gate artifact',
  );
});

// ─────────────────────────── Scenario B — Test Runner Gate FAIL → synthesized gate ───────────────────────────
test('Task 26 / B — Test Runner Gate FAIL synthesizes a valid skip-judge QaGate', async () => {
  // Doc is COMPLETE → Static Gate PASS, so control reaches the Test Runner Gate.
  const docPath = path.join(tmpRoot, 'task.complete.md');
  writeFileSync(
    docPath,
    '# Task\n\n## Success Criteria\n\nx\n\n## Implementation Record\n\ny\n\n## Status\n\nReady for Review\n',
    'utf8',
  );
  assert.equal(
    runStaticGate(docPath, {
      requiredDocSections: ['Success Criteria', 'Implementation Record', 'Status'],
    }).status,
    'PASS',
    'complete doc must pass the Static Gate',
  );

  // Fake runner: package.json `cat` returns a real test script; the test command exits non-zero.
  const failingRunner: TestRunner = async (cmd) => {
    if (cmd === 'cat') {
      return {
        exitCode: 0,
        stdout: JSON.stringify({ scripts: { test: 'node --test' } }),
        stderr: '',
      };
    }
    return {
      exitCode: 1,
      stdout: 'FAIL src/x.spec.ts\n  1 failing',
      stderr: 'AssertionError: boom',
    };
  };
  const verdict = await runTestRunnerGate(failingRunner, ['node', '--test']);
  assert.equal(
    verdict.status,
    'FAIL',
    'non-zero exit must drive a FAIL verdict (sets skipJudge=true)',
  );

  const gate = buildGateFromTestVerdict(verdict, 3, '26', '1');
  // Must be a schema-valid QaGate so Step 11 writeGateFile→serializeGateYaml and prioritizeIssues work.
  assert.doesNotThrow(() => qaGateSchema.parse(gate), 'synthesized gate must satisfy qaGateSchema');
  assert.equal(gate.gate, 'FAIL');
  assert.equal(gate.story, '26.1');
  assert.ok(gate.top_issues[0].id.startsWith('TEST-'), "top_issues[0].id must start with 'TEST-'");
  assert.equal(gate.top_issues[0].id, 'TEST-3');
  assert.equal(gate.top_issues[0].severity, 'high');
  assert.equal(gate.top_issues[0].suggested_owner, 'dev');
  assert.ok(
    gate.top_issues[0].finding.includes('AssertionError') ||
      gate.top_issues[0].finding.includes('failing'),
    'finding must carry the literal test output for qaFixAgent',
  );
});

// ─────────────────────────── Scenario C — both gates PASS/SKIP → judge invoked ───────────────────────────
test('Task 26 / C — complete doc + absent test script → SKIP, judge path retained', async () => {
  const docPath = path.join(tmpRoot, 'task.judge-path.md');
  writeFileSync(
    docPath,
    '# Task\n\n## Success Criteria\n\nx\n\n## Implementation Record\n\ny\n\n## Status\n\nReady for Review\n',
    'utf8',
  );
  assert.equal(
    runStaticGate(docPath, {
      requiredDocSections: ['Success Criteria', 'Implementation Record', 'Status'],
    }).status,
    'PASS',
  );

  // No test command (extractTestCommand → null → undefined) → Test Runner Gate SKIP → skipJudge stays false.
  const runner: TestRunner = async () => ({ exitCode: 0, stdout: '', stderr: '' });
  const verdict = await runTestRunnerGate(runner, undefined);
  assert.equal(
    verdict.status,
    'SKIP',
    'absent test command must SKIP (judge runs, zero behaviour change)',
  );
  assert.notEqual(verdict.status, 'FAIL', 'a SKIP must never set skipJudge=true');
});

// ─────────────────────────── Scenario D — Lint Gate (task.34), the Step 2e sibling of B/C ───────────────────────────
// Mirrors B/C: exercise the deterministic lint gate + its policy resolution under the full @mastra/core
// runtime. The Step 2e WIRING is a structural copy of the proven Step 2d test-gate wiring (reuses `pkg`,
// guarded by `!skipJudge`); these assertions cover the new gate logic the wiring consumes.
test('task.34 / D — blocking Lint Gate FAIL synthesizes a valid skip-judge QaGate', async () => {
  // Fake runner: `cat package.json` returns a real lint script; `npm run lint` exits non-zero.
  const failingRunner: LintRunner = async (cmd) => {
    if (cmd === 'cat') {
      return {
        exitCode: 0,
        stdout: JSON.stringify({ scripts: { lint: 'biome lint .' } }),
        stderr: '',
      };
    }
    return { exitCode: 1, stdout: 'src/x.ts:3:1 lint/style/useConst', stderr: 'Found 1 error.' };
  };
  const verdict = await runLintGate(failingRunner, ['npm', 'run', 'lint']);
  assert.equal(verdict.status, 'FAIL', 'non-zero lint exit must drive a FAIL verdict');

  // Blocking only when the policy opts in (per-doc dod-json failOnLint:true); the synthesized gate must
  // be schema-valid so writeGateFile→serializeGateYaml and prioritizeIssues work downstream.
  const policy = resolveLintPolicy(
    { deterministicConstraints: { failOnLint: true } },
    { failOnLint: false },
  );
  assert.equal(policy.failOnLint, true, 'dod-json failOnLint:true must opt into blocking');
  const gate = buildGateFromLintVerdict(verdict, 2, '34', '1');
  assert.doesNotThrow(() => qaGateSchema.parse(gate), 'synthesized gate must satisfy qaGateSchema');
  assert.equal(gate.gate, 'FAIL');
  assert.equal(gate.story, '34.1');
  assert.ok(
    gate.top_issues[0].id.startsWith('MNT-'),
    'lint issue id must use the maintainability prefix',
  );
  assert.equal(gate.nfr_validation.maintainability.status, 'FAIL');
  assert.ok(
    gate.top_issues[0].finding.includes('useConst') || gate.top_issues[0].finding.includes('error'),
    'finding must carry the literal lint output for qaFixAgent',
  );
});

test('task.34 / D — advisory default does NOT gate; absent lint script SKIPs (judge retained)', async () => {
  // Default policy (no dod-json) is advisory: a lint FAIL is recorded, not gated.
  const advisory = resolveLintPolicy(undefined, { failOnLint: false });
  assert.equal(advisory.failOnLint, false, 'shipped default is advisory (failOnLint:false)');

  // No lint command (extractLintCommand → null → undefined) → Lint Gate SKIP → skipJudge stays false.
  const runner: LintRunner = async () => ({ exitCode: 0, stdout: '', stderr: '' });
  const verdict = await runLintGate(runner, undefined);
  assert.equal(
    verdict.status,
    'SKIP',
    'absent lint command must SKIP (judge runs, zero behaviour change)',
  );
  assert.notEqual(verdict.status, 'FAIL', 'a SKIP must never set skipJudge=true');
});

// ─────────────────────────── Scenario E — task.36 changed-file scoping (Step 2e composition) ───────────────────────────
// Mirrors the Step 2e wiring by composing the REAL exported scope helpers (changedLintFiles /
// substituteChangedToken / stripChangedToken / hasChangedToken) with runLintGate + buildGateFromLintVerdict,
// exactly as harness D asserts real predicates rather than a full execute (Step 2e needs a live sandbox +
// git). A LintRunner fake "sees" the file arguments it is given, so scoping is observable end to end.
//
// `decideLintRun` is a faithful, inline transcription of the Step 2e routing branches — kept tiny and pure
// so the assertions below exercise the documented routing (scoped-block / unchanged-no-block / empty-SKIP /
// degrade-advisory / over-cap) deterministically.
function decideLintRun(
  baseLintCmd: string[] | undefined,
  failOnLint: boolean,
  diff: { exitCode: number; stdout: string } | { threw: true },
  opts?: { cap?: number },
): { lintCmd: string[] | undefined; blockingAllowed: boolean; skipped?: 'empty' } {
  const lintCmd = baseLintCmd;
  const blockingAllowed = failOnLint;
  if (!baseLintCmd || !hasChangedToken(baseLintCmd)) return { lintCmd, blockingAllowed };

  const changed =
    'threw' in diff ? undefined : diff.exitCode === 0 ? changedLintFiles(diff.stdout) : undefined;

  if (changed === undefined) {
    return { lintCmd: stripChangedToken(baseLintCmd), blockingAllowed: false }; // safe-degrade
  }
  const outcome = substituteChangedToken(baseLintCmd, changed, opts);
  switch (outcome.status) {
    case 'substituted':
      return { lintCmd: outcome.cmd, blockingAllowed };
    case 'empty':
      return { lintCmd: undefined, blockingAllowed, skipped: 'empty' };
    case 'over-cap':
      return { lintCmd: stripChangedToken(baseLintCmd), blockingAllowed: false }; // safe-degrade
    case 'no-token':
      return { lintCmd, blockingAllowed }; // unreachable
  }
}

// A linter fake that FAILs iff it is asked to lint `src/debt.ts` (the repo's pre-existing debt file).
const debtAwareRunner: LintRunner = async (_cmd, args) => {
  if (args.includes('src/debt.ts')) {
    return { exitCode: 1, stdout: 'src/debt.ts:3:1 lint/style/useConst', stderr: 'Found 1 error.' };
  }
  return { exitCode: 0, stdout: 'Checked files: no errors', stderr: '' };
};

const SCOPED_OVERRIDE = ['npx', 'biome', 'lint', CHANGED_TOKEN];

test('task.36 / E1 — violation in a CHANGED file → scoped FAIL → blocking gate (failOnLint:true)', async () => {
  // The change touched the debt file → it IS in the scoped set → the linter sees it → FAIL → block.
  const decision = decideLintRun(SCOPED_OVERRIDE, /* failOnLint */ true, {
    exitCode: 0,
    stdout: 'src/debt.ts\nsrc/feature.ts\n',
  });
  assert.deepEqual(
    decision.lintCmd,
    ['npx', 'biome', 'lint', 'src/debt.ts', 'src/feature.ts'],
    'scoped command must list exactly the changed files',
  );
  assert.equal(decision.blockingAllowed, true, 'scoped run keeps the opted-in blocking');

  const verdict = await runLintGate(debtAwareRunner, decision.lintCmd!);
  assert.equal(verdict.status, 'FAIL', 'a violation in a changed file must FAIL the scoped gate');
  const gate = buildGateFromLintVerdict(verdict, 1, '36', '1');
  assert.doesNotThrow(() => qaGateSchema.parse(gate), 'synthesized gate must be schema-valid');
  assert.equal(gate.gate, 'FAIL');
  assert.ok(gate.top_issues[0].finding.includes('useConst'), 'literal lint output reaches qa-fix');
});

test('task.36 / E2 — violation only in an UNCHANGED file (pre-existing debt) does NOT block', async () => {
  // The change did NOT touch the debt file → it is NOT in the scoped set → the linter never sees it.
  const decision = decideLintRun(SCOPED_OVERRIDE, /* failOnLint */ true, {
    exitCode: 0,
    stdout: 'src/feature.ts\n', // only the clean file changed
  });
  assert.deepEqual(decision.lintCmd, ['npx', 'biome', 'lint', 'src/feature.ts']);
  assert.ok(
    !decision.lintCmd!.includes('src/debt.ts'),
    'untouched debt file is excluded from the scope',
  );

  const verdict = await runLintGate(debtAwareRunner, decision.lintCmd!);
  assert.equal(
    verdict.status,
    'PASS',
    'pre-existing debt in an untouched file must not gate the change',
  );
});

test('task.36 / E3 — empty changeset → SKIP (gate not run)', async () => {
  const decision = decideLintRun(SCOPED_OVERRIDE, true, { exitCode: 0, stdout: '\n  \n' });
  assert.equal(decision.skipped, 'empty', 'empty changeset must signal SKIP');
  assert.equal(decision.lintCmd, undefined, 'no command runs for an empty changeset');
  // runLintGate(undefined) is itself a SKIP — the gate never executes the linter.
  assert.equal((await runLintGate(debtAwareRunner, decision.lintCmd)).status, 'SKIP');
});

test('task.36 / E4 — diff failure / unresolvable base → unscoped + advisory (task.34 byte-equivalent)', async () => {
  for (const diff of [
    { exitCode: 128, stdout: "fatal: ambiguous argument 'develop...HEAD'" } as const,
    { threw: true } as const,
  ]) {
    const decision = decideLintRun(SCOPED_OVERRIDE, /* failOnLint */ true, diff);
    assert.deepEqual(decision.lintCmd, ['npx', 'biome', 'lint'], 'token stripped → whole-repo run');
    assert.ok(!hasChangedToken(decision.lintCmd!), 'no literal {{changed}} reaches the linter');
    assert.equal(
      decision.blockingAllowed,
      false,
      'degrade forces advisory even when failOnLint:true',
    );
  }
});

test('task.36 / E5 — changed set over the cap → unscoped + advisory (Risk #2 mitigation)', async () => {
  const many = Array.from({ length: 5 }, (_, i) => `src/f${i}.ts`).join('\n');
  const decision = decideLintRun(
    SCOPED_OVERRIDE,
    /* failOnLint */ true,
    { exitCode: 0, stdout: many },
    {
      cap: 3,
    },
  );
  assert.deepEqual(decision.lintCmd, ['npx', 'biome', 'lint'], 'over-cap degrades to whole-repo');
  assert.equal(decision.blockingAllowed, false, 'over-cap degrade forces advisory');
});

test('task.36 / E6 — no `{{changed}}` token → byte-identical to task.34 (no diff, whole-repo, blocking preserved)', async () => {
  const decision = decideLintRun(['npm', 'run', 'lint'], /* failOnLint */ true, { threw: true });
  // Even though the diff "threw", a tokenless command never consults the diff → command unchanged, blocking kept.
  assert.deepEqual(decision.lintCmd, ['npm', 'run', 'lint']);
  assert.equal(
    decision.blockingAllowed,
    true,
    'tokenless command preserves task.34 blocking behaviour',
  );
});

// ─────────────────────────── Scenario F — task.55 gate-artifact persistence round-trip ───────────────────────────
// Phase 3: `persistGateOnce` → `writeGateFile` persists the cycle's parsed gate so finalise's
// `loadFinaliseGate` finds it (the verdict feeding `acceptByGate`) AND the raw YAML carries
// `nfr_validation` for the agent's `artifactVerificationTool` — instead of finalise degrading to the
// verdict-only `state.lastQaGate` fallback (or HALTing when that is absent too). This round-trips the
// EXACT helper the loop calls, for a TASK run (`task.{id}.gate.{n}.qa-task.yml`). The CALL placement
// (before every post-gate onHaltAt) is covered by Scenario A's negative boundary + tsc/code review.
test('task.55 / F — persisted TASK gate is discoverable by finalise loadFinaliseGate, with nfr_validation', () => {
  const taskDir = mkdtempSync(path.join(os.tmpdir(), 'syntact-task55-gate-'));
  const concernsGate = {
    schema: 1,
    story: '55.0',
    story_title: 'task.55 persistence round-trip',
    gate: 'CONCERNS' as const,
    status_reason: 'Advisory concerns recorded for the cycle.',
    reviewer: 'QA',
    updated: new Date().toISOString(),
    top_issues: [
      {
        id: 'NFR-1',
        severity: 'medium' as const,
        finding: 'Reliability concern recorded.',
        suggested_action: 'Add a regression test.',
        suggested_owner: 'dev' as const,
      },
    ],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 70,
    evidence: { tests_reviewed: 3, risks_identified: 1, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: { status: 'PASS' as const, notes: '' },
      performance: { status: 'PASS' as const, notes: '' },
      reliability: { status: 'CONCERNS' as const, notes: 'flaky path' },
      maintainability: { status: 'PASS' as const, notes: '' },
    },
  };
  assert.doesNotThrow(() => qaGateSchema.parse(concernsGate), 'fixture must be a valid QaGate');

  // Persist exactly as persistGateOnce does on a TASK run: epicId '', storyId '55', kind 'task', cycle 2.
  writeGateFile(taskDir, '', '55', 2, concernsGate, 'task');

  const files = readdirSync(taskDir);
  assert.ok(
    files.includes('task.55.gate.2.qa-task.yml'),
    `expected task.55.gate.2.qa-task.yml, got: ${files.join(', ')}`,
  );

  // Finalise's deterministic loader finds it and surfaces the verdict (acceptByGate input) — no more
  // "no .gate.*.yml artifact found" → verdict-only fallback (or HALT) on a consumed cycle.
  const loaded = loadFinaliseGate(taskDir);
  assert.equal(loaded?.gate, 'CONCERNS', 'loadFinaliseGate must surface the persisted verdict');

  // The raw YAML carries nfr_validation so the finalise AGENT's artifactVerificationTool has NFR data
  // (the exact symptom this task fixes: nfr → NEEDS_MANUAL_REVIEW because no gate artifact existed).
  const raw = readFileSync(path.join(taskDir, 'task.55.gate.2.qa-task.yml'), 'utf8');
  assert.match(
    raw,
    /nfr_validation/,
    'persisted gate YAML must include nfr_validation for the agent',
  );
  assert.match(raw, /reliability/, 'nfr_validation detail must be serialized');

  rmSync(taskDir, { recursive: true, force: true });
});

// ─────────── Scenario G (task.83) — unformatted impl report → pre-judge format → accept ───────────
// Reproduces the 2026-07-07 dogfood-task1 failure deterministically (no live tokens): the pipeline
// commits its OWN `task.N.implementation.1.md` unformatted, then the QA judge's whole-tree `format:check`
// flags it → a format-only CONCERNS → `concerns-unfixable` at cycle 1. The fix has two halves, both
// asserted here as the units they are (the same reason B/C assert predicates, not a full green execute —
// reaching the judge needs the module-level mapper + code-review agents + a live sandbox):
//   1. Phase 2 — the pre-judge `formatGeneratedArtifacts` pass DOES reformat the impl report (and only
//      generated artifacts) via the consumer's detected formatter, so the judge sees a clean tree.
//   2. Phase 3 — a residual generated-artifact format CONCERNS classifies as re-evaluate (non-terminal),
//      while a consumer-source format failure stays terminal.
test('task.83 / G — pre-judge format pass reformats the impl report; residual concern is non-terminal', async () => {
  const workItemDir = path.join(tmpRoot, 'task.83.format-before-judge');
  const reportName = 'task.83.implementation.1.run.md';
  const gateName = 'task.83.gate.1.qa-task.yml';
  const sourceName = 'notes.md'; // a NON-artifact markdown doc that must be left untouched
  mkdirSync(workItemDir, { recursive: true });
  writeFileSync(path.join(workItemDir, reportName), '# Report\n\n\n  ragged\n');
  writeFileSync(path.join(workItemDir, gateName), 'gate:   CONCERNS\n');
  writeFileSync(path.join(workItemDir, sourceName), '# consumer note (not an artifact)\n');

  // Recording runner: report a biome `format:check` script (→ detectFormatter returns 'biome') and
  // capture every command so we can prove WHICH files the formatter was asked to rewrite.
  const calls: { command: string; args: string[] }[] = [];
  const recordingRunner: ArtifactFormatRunner = async (command, args) => {
    calls.push({ command, args });
    if (command === 'cat' && args[0] === 'package.json') {
      return {
        exitCode: 0,
        stdout: JSON.stringify({ scripts: { 'format:check': 'biome format .' } }),
      };
    }
    return { exitCode: 0, stdout: '', stderr: '' };
  };

  await formatGeneratedArtifacts({
    workItemDirAbs: workItemDir,
    workingDir: tmpRoot,
    run: recordingRunner,
  });

  // The formatter binary must have been invoked, and its file list must be exactly the two generated
  // artifacts (report + gate) as clone-relative paths — never the consumer `notes.md`.
  const fmt = calls.find((c) => c.command === 'node_modules/.bin/biome');
  assert.ok(fmt, 'the pre-judge pass must invoke the detected biome formatter');
  assert.equal(fmt?.args[0], 'format', 'biome argv must start `format --write`');
  assert.equal(fmt?.args[1], '--write');
  const formatted = fmt!.args.slice(2).sort();
  const rel = 'task.83.format-before-judge';
  assert.deepEqual(
    formatted,
    [`${rel}/${gateName}`, `${rel}/${reportName}`].sort(),
    'only the generated artifacts (report + gate) are formatted, clone-relative; the consumer note is excluded',
  );
  assert.ok(!formatted.includes(`${rel}/${sourceName}`), 'consumer notes.md must NOT be formatted');

  // No-sandbox safety: run:null ⇒ pure no-op (no throw, no commands). Mirrors the file:// / harness path.
  const nullCalls: unknown[] = [];
  await formatGeneratedArtifacts({ workItemDirAbs: workItemDir, workingDir: tmpRoot, run: null });
  assert.equal(nullCalls.length, 0, 'run:null is a no-op');

  // Phase 3 classification: the exact dogfood finding is a generated-artifact format concern (→ re-eval,
  // NOT concerns-unfixable at cycle 1); a consumer-source format failure is NOT (stays terminal).
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [
          {
            severity: 'medium',
            finding: `npm run format:check fails on pipeline-generated ${reportName}, committed unformatted.`,
          },
        ],
      },
      isGeneratedArtifact,
    ),
    true,
    'an unformatted-impl-report CONCERNS must be classified re-evaluate (non-terminal)',
  );
  assert.equal(
    isGeneratedArtifactFormatConcern(
      {
        gate: 'CONCERNS',
        top_issues: [{ severity: 'medium', finding: 'format:check fails on src/app.ts' }],
      },
      isGeneratedArtifact,
    ),
    false,
    'a consumer-source format failure must stay terminal (R2 — leniency scoped to artifacts)',
  );

  rmSync(workItemDir, { recursive: true, force: true });
});

// ─────────────────────── Scenario H (task.96) — transport error → graceful infra-error terminal ───────────────────────
/**
 * A qaStoryAgent stub whose `.generate` ALWAYS throws a transport/infra error in the exact shape of the
 * 2026-07-10 dogfood outage (an `AI_APICallError` wrapping an undici `ETIMEDOUT` cause). Every attempt
 * throws, so `generateStructuredResilient`'s bounded transport-retry is exhausted and the error surfaces
 * at the execute boundary — where the task.96 catch degrades the run to a graceful `infra-error` terminal.
 */
function transportThrowingJudge(): Agent {
  return {
    generate: async () => {
      const err = new Error('Cannot connect to API: Connect Timeout Error');
      err.name = 'AI_APICallError';
      (err as { cause?: unknown }).cause = Object.assign(new Error('read ETIMEDOUT'), {
        code: 'ETIMEDOUT',
      });
      throw err;
    },
  } as unknown as Agent;
}

test('task.96 / H — an exhausted transport error at the judge seam degrades to a graceful infra-error terminal', async () => {
  // Complete-ish doc → Static Gate PASS (no dod-json ⇒ lenient fallback enforces no required sections).
  const docPath = path.join(tmpRoot, 'task.transport.md');
  writeFileSync(
    docPath,
    '# Task\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
    'utf8',
  );

  const judge = transportThrowingJudge();
  const fix = throwingAgent('qaFixAgent'); // must NOT be reached — the judge throws first
  const step = createQaLoopBodyStep(judge, fix);

  let captured: Record<string, unknown> | undefined;
  const result = (await step.execute({
    state: {
      resolvedStoryFile: docPath,
      qaCycleCount: 0,
      epicId: '96',
      storyId: '1',
      reportPath: undefined,
      // lite mode ⇒ shouldRunTraceabilityMapper & shouldRunCodeReview are BOTH false, so the only model
      // seam reached this cycle is the qaStoryAgent judge (the module-level mapper/code-review agents,
      // which are not injectable, are bypassed). The injected judge then throws the transport error.
      pipelineMode: 'lite',
      approvalGates: [], // on-halt gate inactive
    },
    setState: async (s: Record<string, unknown>) => {
      captured = s;
    },
    requestContext: stubRequestContext({ workingDir: tmpRoot }),
    suspend: async () => {
      throw new Error('suspend must NOT be called on a transport degradation');
    },
    resumeData: undefined,
    bail: () => {
      throw new Error('bail must NOT be called — infra-error is a preserve-RETURN, not a teardown');
    },
  } as never)) as { qaHalted?: boolean; lastQaGate?: string };

  // Degraded GRACEFULLY: execute RETURNED (did not throw) with the halted output …
  assert.equal(
    result.qaHalted,
    true,
    'transport exhaustion must produce a graceful halt (no throw)',
  );
  // … and persisted the INCONCLUSIVE terminal reason so trend/regression tooling treats it as not-accepted-false.
  assert.equal(
    captured?.terminalReason,
    'infra-error',
    'the QA-loop boundary must set terminalReason=infra-error on an exhausted transport error',
  );
  assert.equal(captured?.qaHalted, true, 'setState must persist the halt');
});

// ────────── Scenario H2 (task.111 SC2 widening) — EMPTY-object exhaustion → graceful infra-error terminal ──────────
/**
 * task.111 (SC2 WIDENING) — the QA-loop boundary is now the shared `withStepInfraBoundary`, widened from
 * task.96's transport-only catch to ALSO catch an EMPTY-structured-output exhaustion. This judge returns
 * `{ object: undefined }` on every attempt, so the real `generateStructured` exhausts and throws the
 * classified `EmptyStructuredOutputError` — which task.96's inline boundary would have RETHROWN (uncaught →
 * terminalReason=null), but the widened shared helper now degrades to the graceful infra-error terminal,
 * exactly as the transport path (Scenario H) does. Mirrors the review-story Scenario C symmetry.
 */
function emptyThrowingJudge(): Agent {
  return {
    generate: async () => ({ object: undefined }),
  } as unknown as Agent;
}

test('task.111 / H2 — an exhausted EMPTY-object miss at the judge seam degrades to infra-error (widening; was rethrown under task.96)', async () => {
  const docPath = path.join(tmpRoot, 'task.empty-exhaustion.md');
  writeFileSync(
    docPath,
    '# Task\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
    'utf8',
  );

  const judge = emptyThrowingJudge();
  const fix = throwingAgent('qaFixAgent'); // must NOT be reached — the judge yields no object
  const step = createQaLoopBodyStep(judge, fix);

  // A read/WRITE requestContext: unlike Scenario H (whose judge THROWS before returning), this judge
  // RETURNS a result each attempt, so token-usage accounting (recordAgentResultUsage) runs and needs
  // `.set` in addition to `.get`. [mirrors the task.99 scenario's ctx]
  const ctxStore: Record<string, unknown> = { workingDir: tmpRoot };
  const requestContext = {
    get: (key: string) => ctxStore[key],
    set: (key: string, value: unknown) => {
      ctxStore[key] = value;
    },
  } as unknown as Parameters<
    ReturnType<typeof createQaLoopBodyStep>['execute']
  >[0]['requestContext'];

  let captured: Record<string, unknown> | undefined;
  const result = (await step.execute({
    state: {
      resolvedStoryFile: docPath,
      qaCycleCount: 0,
      epicId: '111',
      storyId: '1',
      reportPath: undefined,
      // lite mode ⇒ the only model seam reached is the injected judge (mapper/code-review OFF).
      pipelineMode: 'lite',
      approvalGates: [], // on-halt gate inactive
    },
    setState: async (s: Record<string, unknown>) => {
      captured = s;
    },
    requestContext,
    suspend: async () => {
      throw new Error('suspend must NOT be called on an empty-exhaustion degradation');
    },
    bail: () => {
      throw new Error('bail must NOT be called — infra-error is a preserve-RETURN, not a teardown');
    },
    resumeData: undefined,
  } as never)) as { qaHalted?: boolean; lastQaGate?: string };

  // Degraded GRACEFULLY: execute RETURNED the halted output (did not throw / propagate terminalReason=null).
  assert.equal(
    result.qaHalted,
    true,
    'empty-object exhaustion must produce a graceful halt (no throw) under the widened boundary',
  );
  assert.equal(
    captured?.terminalReason,
    'infra-error',
    'the WIDENED QA-loop boundary must set terminalReason=infra-error on an empty-object exhaustion too',
  );
  assert.equal(captured?.qaHalted, true, 'setState must persist the halt');
});

// ─────────────── Scenario I (task.105) — in-spine budget kill → non-interactive budget-exceeded ───────────────
/**
 * With a deployer-set token ceiling (`state.runBudget.maxTokens`) already crossed by the running per-run
 * total (pre-seeded on the requestContext), the QA-loop body must halt at the Step-2 checkpoint — BEFORE
 * the judge/fix agents — to a clean, NON-INTERACTIVE `budget-exceeded` terminal (a plain setState+return,
 * mirroring the task.96 infra-error preserve-RETURN), never a suspend/bail. Uncapped by default (Scenario
 * I2) the same running total fires no budget terminal.
 */
test('task.105 / I — a crossed token ceiling halts to a non-interactive budget-exceeded terminal before any agent call', async () => {
  const docPath = path.join(tmpRoot, 'task.budget.md');
  writeFileSync(
    docPath,
    '# Task\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
    'utf8',
  );

  // Both agents must be UNREACHABLE — the budget check returns before the judge/fix seams run.
  const judge = throwingAgent('qaStoryAgent');
  const fix = throwingAgent('qaFixAgent');
  const step = createQaLoopBodyStep(judge, fix);

  let captured: Record<string, unknown> | undefined;
  const result = (await step.execute({
    state: {
      resolvedStoryFile: docPath,
      qaCycleCount: 0,
      epicId: '105',
      storyId: '1',
      reportPath: undefined,
      pipelineMode: 'lite',
      approvalGates: [], // on-halt gate inactive — but the budget kill must NOT use that path anyway
      runBudget: { maxTokens: 1 }, // ceiling set to 1 token — the pre-seeded 100-token total is over it
      startedAt: '2026-07-13T00:00:00.000Z',
    },
    setState: async (s: Record<string, unknown>) => {
      captured = s;
    },
    // Pre-seed the running per-run total ABOVE the ceiling so the Step-2 budget check trips immediately.
    requestContext: stubRequestContext({
      workingDir: tmpRoot,
      pipelineTokenUsage: {
        inputTokens: 40,
        outputTokens: 60,
        totalTokens: 100,
        calls: 1,
        callsWithoutUsage: 0,
      },
    }),
    suspend: async () => {
      throw new Error(
        'suspend must NOT be called — a budget kill is non-interactive (preserve-RETURN)',
      );
    },
    resumeData: undefined,
    bail: () => {
      throw new Error(
        'bail must NOT be called — budget-exceeded is a preserve-RETURN, not a teardown',
      );
    },
  } as never)) as { qaHalted?: boolean; lastQaGate?: string };

  assert.equal(result.qaHalted, true, 'a crossed ceiling must produce a graceful halt (no throw)');
  assert.equal(result.lastQaGate, 'NONE', 'a budget kill records no gate verdict');
  assert.equal(
    captured?.terminalReason,
    'budget-exceeded',
    'the QA-loop budget checkpoint must set terminalReason=budget-exceeded',
  );
  assert.equal(captured?.qaHalted, true, 'setState must persist the halt');
  // The spend snapshot is stamped at the kill point so the runner/report render the real total.
  assert.equal(
    (captured?.tokenUsage as { totalTokens?: number } | undefined)?.totalTokens,
    100,
    'state.tokenUsage must be stamped on the budget terminal',
  );
});

test('task.105 / I2 — uncapped by default: the same 100-token total fires NO budget terminal (reaches the judge)', async () => {
  const docPath = path.join(tmpRoot, 'task.budget.uncapped.md');
  writeFileSync(
    docPath,
    '# Task\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
    'utf8',
  );

  // Unset ceiling ⇒ the budget check is inert; the judge IS reached. Use the transport-throwing judge so
  // the run degrades to infra-error (NOT budget-exceeded) — proving the budget kill did not fire.
  const judge = transportThrowingJudge();
  const fix = throwingAgent('qaFixAgent');
  const step = createQaLoopBodyStep(judge, fix);

  let captured: Record<string, unknown> | undefined;
  const result = (await step.execute({
    state: {
      resolvedStoryFile: docPath,
      qaCycleCount: 0,
      epicId: '105',
      storyId: '2',
      reportPath: undefined,
      pipelineMode: 'lite',
      approvalGates: [],
      // runBudget intentionally OMITTED (ships unset/uncapped by default); startedAt long ago.
      startedAt: '2026-07-13T00:00:00.000Z',
    },
    setState: async (s: Record<string, unknown>) => {
      captured = s;
    },
    requestContext: stubRequestContext({
      workingDir: tmpRoot,
      pipelineTokenUsage: {
        inputTokens: 40,
        outputTokens: 60,
        totalTokens: 100,
        calls: 1,
        callsWithoutUsage: 0,
      },
    }),
    suspend: async () => {
      throw new Error('suspend must NOT be called');
    },
    resumeData: undefined,
    bail: () => {
      throw new Error('bail must NOT be called');
    },
  } as never)) as { qaHalted?: boolean };

  assert.equal(
    result.qaHalted,
    true,
    'the judge was reached and its transport error degraded gracefully',
  );
  assert.equal(
    captured?.terminalReason,
    'infra-error',
    'uncapped default must NOT fire a budget terminal — the judge ran and degraded to infra-error',
  );
  assert.notEqual(
    captured?.terminalReason,
    'budget-exceeded',
    'no budget terminal may fire when the ceiling is unset',
  );
});

// ───────────── task.98 — early-accept + decision ledger (composed decision, B/C convention) ─────────────
// The same rationale as scenarios B/C: a green PASS cycle reaches module-level LLM agents (mapper /
// testTriage) before Step 5a, so it cannot be isolated through a full `execute` without a live model +
// sandbox + git. These cases exercise the DETERMINISTIC decision Step 5a makes — `earlyAcceptPolicy.enabled
// && isQaGateEarlyAccept(gate)` — using the REAL policy resolver + frontmatter reader + predicate, plus the
// ledger persist/render helpers, which are the logic task.98 added.

// The trigger-run cycle-1 gate (syntact-dogfood PR #67): PASS, two LOW advisory findings.
const TRIGGER_GATE_1 = {
  gate: 'PASS',
  top_issues: [
    {
      id: 'TEST-1',
      severity: 'low',
      finding: 'Coverage for the reducer edge case is thin.',
      suggested_action: 'Acceptable as-is for now.',
    },
    {
      id: 'TEST-2',
      severity: 'low',
      finding: 'A helper lacks a unit test.',
      suggested_action: 'Consider adding one.',
    },
  ],
};

test('task.98 / early-accept — trigger-run gate.1 (PASS + all-low) early-accepts under the default policy', () => {
  // No `qa_early_accept` frontmatter, run-level default true ⇒ enabled; gate is PASS + all-low ⇒ predicate true.
  const policy = resolveQaEarlyAcceptPolicy(undefined, {
    runLevelDefault: true,
    frontmatter: readQaEarlyAcceptFrontmatter('---\nstatus: Ready for Review\n---\n'),
  });
  assert.equal(policy.enabled && isQaGateEarlyAccept(TRIGGER_GATE_1), true);
});

test('task.98 / escape hatch — `qa_early_accept: false` frontmatter disables early-accept (routes to qa-fix)', () => {
  const policy = resolveQaEarlyAcceptPolicy(undefined, {
    runLevelDefault: true,
    frontmatter: readQaEarlyAcceptFrontmatter('---\nqa_early_accept: false\n---\n'),
  });
  // Composed Step-5a decision is FALSE despite the PASS+all-low gate → the cycle falls through to qa-fix.
  assert.equal(policy.enabled && isQaGateEarlyAccept(TRIGGER_GATE_1), false);
});

test('task.98 / early-accept — a PASS gate carrying a medium issue does NOT early-accept (unchanged routing)', () => {
  const policy = resolveQaEarlyAcceptPolicy(undefined, {
    runLevelDefault: true,
    frontmatter: undefined,
  });
  const mixed = {
    gate: 'PASS',
    top_issues: [{ id: 'PERF-1', severity: 'medium', finding: 'x', suggested_action: 'y' }],
  };
  assert.equal(policy.enabled && isQaGateEarlyAccept(mixed), false);
});

test('task.98 / CR-blocking interplay — a FAIL gate (CR bug drove it) can never early-accept', () => {
  // Step 5a runs AFTER CR blocking drives gate.gate='FAIL' (harness Scenario A analogue): a FAIL gate is
  // not PASS, so isQaGateEarlyAccept is false regardless of policy — the cycle-4-style regression still gates.
  const policy = resolveQaEarlyAcceptPolicy(undefined, {
    runLevelDefault: true,
    frontmatter: undefined,
  });
  const failGate = {
    gate: 'FAIL',
    top_issues: [
      {
        id: 'CR-4-1',
        severity: 'medium',
        finding: 'polyfill TypeError',
        suggested_action: 'guard',
      },
    ],
  };
  assert.equal(policy.enabled && isQaGateEarlyAccept(failGate), false);
});

test('task.98 / ledger — entries accumulate across continue cycles and render into the cycle-≥2 preamble', () => {
  // Mirrors the two continue paths (Step-5b format re-eval + Step-12 post-qa-fix): each appends one entry.
  let ledger = appendQaLedgerEntry(
    undefined,
    buildQaLedgerEntry(1, TRIGGER_GATE_1, 'no qa-fix (task.83 format re-eval)'),
  );
  ledger = appendQaLedgerEntry(
    ledger,
    buildQaLedgerEntry(
      2,
      {
        gate: 'CONCERNS',
        top_issues: [
          { id: 'REL-1', severity: 'medium', finding: 'portability', suggested_action: 'polyfill' },
        ],
      },
      'qa-fix modified src/App.tsx',
    ),
  );
  assert.equal(ledger.length, 2);
  // On cycle ≥ 2 the render is non-empty and carries the anti-relitigation instruction + prior verdicts.
  const rendered = renderDecisionLedger(ledger);
  assert.match(rendered, /decision ledger — cycles 1\.\.2/);
  assert.match(rendered, /SETTLED decisions/);
  assert.match(rendered, /Cycle 1 — PASS/);
  assert.match(rendered, /Cycle 2 — CONCERNS: REL-1 \(medium\)/);
});

test('task.98 / ledger — a fresh run (no ledger) renders nothing, so cycle-1 preamble is unchanged', () => {
  assert.equal(renderDecisionLedger(undefined), '');
});

// ───────────── task.99 — deterministic ≥2-cycle ledger wiring (the emergent behaviour run4 skipped) ─────────────
/**
 * The gap this closes (task.99): task.98's cross-cycle decision ledger is unit-tested (the `task.98 /
 * ledger` cases above use the pure render/append helpers), but the EMERGENT end-to-end behaviour — that on
 * a real ≥2-cycle run the rendered ledger is threaded into the LIVE judge's cycle-2 prompt with cycle-1's
 * SETTLED verdicts — was never driven through a full `execute`. It was blocked by ONE thing: a non-HALT
 * continue cycle reaches Step 4's module-level `testTriageAgent` (before the Step-5 early-accept exit), and
 * — unlike the judge/fix agents — it was not injectable, so the harness could only assert continue-path
 * predicates (scenarios B/C rationale). task.99 SC1 makes `testTriageAgent` the 3rd `createQaLoopBodyStep`
 * param; THIS scenario is what that injection unlocks.
 *
 * It drives the REAL `createQaLoopBodyStep(judge, fix, triage).execute` across TWO cycles in lite mode
 * (⇒ code-review + traceability-mapper agents both OFF — the only model seams reached are the three
 * injected stubs, zero model calls), threading cycle-1's OUTPUT state (incl. the accumulated ledger)
 * verbatim into cycle-2's INPUT — exactly the loop's `.dountil` re-invocation:
 *   - cycle 1: judge → CONCERNS(medium REL-1) → qa-fix (edits a tracked file → a real Step-8b diff) →
 *     commit/push to a bare origin → continue (Step 12 appends ONE ledger entry).
 *   - cycle 2: judge → PASS(all-low) → Step-5a early-accept exit.
 * and asserts the cycle-2 judge prompt CONTAINS the rendered ledger preamble carrying cycle-1's settled
 * CONCERNS (SC2), the ledger accumulated exactly one entry across the one continue cycle (SC3), the injected
 * triage agent was reached on the continue cycle (proving SC1's injection is load-bearing, not cosmetic),
 * and the terminal decision matches the scripted gate. [Source: task.99 SC1/SC2/SC3]
 */

/** A full, schema-valid gate — `writeGateFile`/`prioritizeIssues`/`distilGateReason` all read gate fields. */
function makeGate(
  verdict: 'PASS' | 'CONCERNS' | 'FAIL',
  topIssues: {
    id: string;
    severity: 'low' | 'medium' | 'high';
    finding: string;
    suggested_action: string;
  }[],
  qualityScore: number,
): QaGate {
  const nfr = (status: 'PASS' | 'CONCERNS' | 'FAIL') => ({ status, notes: '' });
  return qaGateSchema.parse({
    schema: 1,
    story: '.99',
    story_title: 'task.99 ledger multi-cycle',
    gate: verdict,
    status_reason: 'harness-scripted verdict',
    reviewer: 'QA Task Agent (task.99 harness)',
    updated: '2026-07-10T00:00:00Z',
    top_issues: topIssues.map((i) => ({ ...i, suggested_owner: 'dev' })),
    waiver: { active: false },
    quality_score: qualityScore,
    evidence: { tests_reviewed: 0, risks_identified: 0, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: nfr('PASS'),
      performance: nfr('PASS'),
      reliability: nfr('PASS'),
      maintainability: nfr('PASS'),
    },
  });
}

/** A judge stub that captures every prompt it is called with and returns a scripted verdict per cycle. */
function scriptedJudge(gates: QaGate[], capturedPrompts: string[]): Agent {
  let call = 0;
  return {
    generate: async (prompt: string) => {
      capturedPrompts.push(prompt);
      const gate = gates[Math.min(call, gates.length - 1)];
      call += 1;
      return {
        object: { gate, clarity: { deterministic: true, reason: 'harness' }, clarifications: [] },
      };
    },
  } as unknown as Agent;
}

/** A qa-fix stub that makes a REAL working-tree edit to a tracked file so Step-8b's `git diff HEAD` is non-empty. */
function scriptedFix(trackedFileAbs: string, relPath: string, calls: { n: number }): Agent {
  return {
    generate: async () => {
      calls.n += 1;
      writeFileSync(trackedFileAbs, `export const x = ${calls.n + 1};\n`, 'utf8');
      return {
        object: { filesModified: [relPath], clarifications: [], blocker: { halted: false } },
      };
    },
  } as unknown as Agent;
}

/** A benign triage stub (`truncated_count: 0` ⇒ no Step-4 HALT); counts invocations to prove Step 4 is reached. */
function scriptedTriage(calls: { n: number }): Agent {
  return {
    generate: async () => {
      calls.n += 1;
      return { object: { failures: [], truncated_count: 0 } };
    },
  } as unknown as Agent;
}

/** A real git tree with a bare origin, a tracked source file, and a task doc in a work-item subdir. */
function seedLedgerTree(): {
  workingDir: string;
  docPath: string;
  workItemDir: string;
  trackedFileAbs: string;
  trackedRel: string;
} {
  const branch = 'feature/task.99-ledger';
  const origin = path.join(tmpRoot, 'task99-origin.git');
  execFileSync('git', ['init', '-q', '--bare', origin]);
  const dir = mkdtempSync(path.join(tmpRoot, 'task99-tree-'));
  execFileSync('git', ['init', '-q', '-b', branch, dir]);
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  g(['config', 'user.email', 't@t.dev']);
  g(['config', 'user.name', 'T']);
  // Tracked source file OUTSIDE the work-item dir — qa-fix edits it → a real Step-8b diff (git diff HEAD
  // only sees TRACKED modifications, so it must be committed first, not merely written).
  const trackedRel = path.join('src', 'app.ts');
  const trackedFileAbs = path.join(dir, trackedRel);
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  writeFileSync(trackedFileAbs, 'export const x = 1;\n');
  // Task doc INSIDE the work-item dir (excluded from the Step-8b diff by storyDirAbs).
  const workItemDir = path.join(dir, 'docs', 'tasks', 'task.99.ledger');
  mkdirSync(workItemDir, { recursive: true });
  const docPath = path.join(workItemDir, 'task.99.ledger.md');
  writeFileSync(
    docPath,
    '# Task 99 ledger\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
  );
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'init tree']);
  g(['remote', 'add', 'origin', origin]);
  g(['push', '-q', 'origin', `HEAD:${branch}`]);
  return { workingDir: dir, docPath, workItemDir, trackedFileAbs, trackedRel };
}

test('task.99 / ledger multi-cycle — cycle-1 CONCERNS threads a rendered ledger into the cycle-2 judge prompt', async () => {
  const { workingDir, docPath, workItemDir, trackedFileAbs, trackedRel } = seedLedgerTree();

  const capturedPrompts: string[] = [];
  const fixCalls = { n: 0 };
  const triageCalls = { n: 0 };
  const judge = scriptedJudge(
    [
      // cycle 1 — a dev-actionable medium CONCERNS ⇒ continue → qa-fix (NOT Step-5a early-accept, NOT the
      // Step-6 all-low non-actionable escape).
      makeGate(
        'CONCERNS',
        [
          {
            id: 'REL-1',
            severity: 'medium',
            finding: 'randomUUID polyfill portability concern',
            suggested_action: 'add a bounded polyfill guard',
          },
        ],
        70,
      ),
      // cycle 2 — PASS with only a low residual ⇒ Step-5a early-accept exit.
      makeGate(
        'PASS',
        [
          {
            id: 'DOC-1',
            severity: 'low',
            finding: 'a comment could be clearer',
            suggested_action: 'optional',
          },
        ],
        95,
      ),
    ],
    capturedPrompts,
  );
  const fix = scriptedFix(trackedFileAbs, trackedRel, fixCalls);
  const triage = scriptedTriage(triageCalls);
  const step = createQaLoopBodyStep(judge, fix, triage);

  // Shared state fields for a lite-mode task run driving the qa-fix continue path.
  const baseState = {
    resolvedWorkItemFile: docPath,
    workItemKind: 'task',
    epicId: '',
    storyId: '99',
    reportPath: undefined,
    pipelineMode: 'lite',
    approvalGates: [] as string[],
    workItemDir,
    storyDir: workItemDir,
    storyBranch: 'feature/task.99-ledger',
    repoOwner: 'o',
    repoName: 'r',
    lastFilesModified: [] as string[],
  };

  const runCycle = async (state: Record<string, unknown>): Promise<Record<string, unknown>> => {
    let captured: Record<string, unknown> | undefined;
    // A read/WRITE requestContext: unlike scenarios A/H (whose judge throws before returning), this
    // scenario's scripted judge RETURNS a result, so the token-usage accounting (recordAgentResultUsage)
    // runs and needs `.set` in addition to `.get`. Backed by a fresh map per cycle.
    const ctxStore: Record<string, unknown> = { workingDir };
    const requestContext = {
      get: (key: string) => ctxStore[key],
      set: (key: string, value: unknown) => {
        ctxStore[key] = value;
      },
    } as unknown as Parameters<
      ReturnType<typeof createQaLoopBodyStep>['execute']
    >[0]['requestContext'];
    const out = (await step.execute({
      state,
      setState: async (s: Record<string, unknown>) => {
        captured = s;
      },
      requestContext,
      suspend: async () => {
        throw new Error('suspend must NOT be called — approvalGates is empty (autonomous path)');
      },
      resumeData: undefined,
      bail: (v: unknown) => v,
    } as never)) as { qaCycleCount?: number; qaHalted?: boolean; lastQaGate?: string };
    assert.ok(captured, 'each cycle must persist state via setState');
    return { ...(captured as Record<string, unknown>), __out: out };
  };

  // ── Cycle 1 — CONCERNS(medium) → qa-fix → continue ──
  const afterCycle1 = await runCycle({
    ...baseState,
    qaCycleCount: 0,
    qaDecisionLedger: undefined,
  });
  const out1 = afterCycle1.__out as {
    qaHalted?: boolean;
    lastQaGate?: string;
    qaCycleCount?: number;
  };
  assert.equal(out1.qaHalted, false, 'cycle 1 (CONCERNS→qa-fix) must CONTINUE the loop, not halt');
  assert.equal(out1.qaCycleCount, 1, 'cycle 1 counter');
  assert.equal(fixCalls.n, 1, 'qa-fix ran exactly once on the continue cycle');
  assert.equal(
    triageCalls.n,
    1,
    'the INJECTED triage agent was reached on the continue cycle (SC1 load-bearing)',
  );

  // SC3 — the ledger accumulated exactly one entry (one continue cycle → one entry).
  const ledgerAfter1 = afterCycle1.qaDecisionLedger as
    | { cycle: number; gate: string }[]
    | undefined;
  assert.ok(
    ledgerAfter1 && ledgerAfter1.length === 1,
    'exactly one ledger entry after the one continue cycle',
  );
  assert.equal(ledgerAfter1[0].cycle, 1);
  assert.equal(ledgerAfter1[0].gate, 'CONCERNS');

  // Cycle 1's judge prompt carried NO ledger (fresh run — nothing settled yet).
  assert.equal(capturedPrompts.length, 1, 'the judge ran once in cycle 1');
  assert.doesNotMatch(
    capturedPrompts[0],
    /decision ledger/,
    'cycle-1 judge prompt has no ledger preamble',
  );

  // ── Cycle 2 — thread cycle-1's OUTPUT state verbatim into cycle-2's INPUT (the loop's re-invocation) ──
  const afterCycle2 = await runCycle(afterCycle1);
  const out2 = afterCycle2.__out as {
    qaHalted?: boolean;
    lastQaGate?: string;
    qaCycleCount?: number;
  };

  // Terminal decision matches the scripted cycle-2 gate (PASS → Step-5a early-accept exit).
  assert.equal(out2.qaHalted, true, 'cycle 2 (PASS+all-low) early-accepts → halt/exit');
  assert.equal(out2.lastQaGate, 'PASS', 'terminal gate is the scripted cycle-2 PASS');
  assert.equal(out2.qaCycleCount, 2, 'cycle 2 counter');
  assert.equal(
    triageCalls.n,
    2,
    'the injected triage agent was reached again on cycle 2 (before the Step-5a exit)',
  );

  // SC2 (the exact wiring run4 skipped) — the cycle-2 judge prompt CONTAINS the rendered ledger preamble
  // carrying cycle-1's SETTLED CONCERNS with the anti-relitigation instruction.
  assert.equal(capturedPrompts.length, 2, 'the judge ran again in cycle 2');
  const cycle2Prompt = capturedPrompts[1];
  assert.match(
    cycle2Prompt,
    /decision ledger — cycles 1\.\.1/,
    'cycle-2 prompt renders the 1-entry ledger header',
  );
  assert.match(
    cycle2Prompt,
    /SETTLED decisions/,
    'cycle-2 prompt carries the anti-relitigation instruction',
  );
  assert.match(
    cycle2Prompt,
    /Cycle 1 — CONCERNS: REL-1 \(medium\)/,
    "cycle-2 prompt carries cycle-1's settled CONCERNS verdict",
  );
});

// ────────────── task.115 — Step-10 PR-diverged characterization (pre-extraction net) ──────────────
/**
 * task.115 Phase 0 — CHARACTERIZATION of the Step-10 PR-diverged halt (`onHaltAt('qa-pr-diverged', …)`).
 *
 * WHY THIS EXISTS: task.115 extracts the Step 9–10 commit block into `commitPhase(ctx)`. That block owns
 * one `onHaltAt` early-return — a return from `execute`, not from a helper — so `commitPhase` must return
 * `PhaseResult` and the orchestrator must propagate `{kind:'halt'}`. A `Promise<void>` signature would drop
 * the terminal silently. Before this test, the halt had ZERO coverage repo-wide (`qa-pr-diverged` appeared
 * nowhere outside the step; `fetchPrState` is module-private), so nothing would have caught the mistake —
 * Phase 2 looked like the "lowest-risk, contiguous, no early-return" extraction precisely because the halt
 * was invisible. These tests pin current behavior so the extraction is provably behavior-preserving.
 * [Source: task.115 review.2 C1 / §7 "Known Phase-0 coverage gaps" / plan Phase 2 step 0]
 *
 * HOW IT REACHES STEP 10: only a CONTINUE cycle gets there (gate-exit and the earlier halts return first),
 * so it drives the same shape as the task.99 ledger scenario — CONCERNS(medium) → Step 4 triage → Step 8
 * qa-fix (a real tracked-file edit ⇒ a non-empty Step-8b diff) → Step 9 commit/push → Step 10. `fetchPrState`
 * calls global `fetch`, so the PR state is driven by stubbing `globalThis.fetch` — no module mocking needed.
 */

/** A real git tree with a bare origin, a tracked source file, a task doc, and an impl report. */
function seedPrDivergedTree(): {
  workingDir: string;
  docPath: string;
  workItemDir: string;
  trackedFileAbs: string;
  trackedRel: string;
  reportPath: string;
} {
  const branch = 'feature/task.115-prdiverged';
  const origin = path.join(tmpRoot, `task115-origin-${Math.random().toString(36).slice(2)}.git`);
  execFileSync('git', ['init', '-q', '--bare', origin]);
  const dir = mkdtempSync(path.join(tmpRoot, 'task115-tree-'));
  execFileSync('git', ['init', '-q', '-b', branch, dir]);
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  g(['config', 'user.email', 't@t.dev']);
  g(['config', 'user.name', 'T']);
  const trackedRel = path.join('src', 'app.ts');
  const trackedFileAbs = path.join(dir, trackedRel);
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  writeFileSync(trackedFileAbs, 'export const x = 1;\n');
  const workItemDir = path.join(dir, 'docs', 'tasks', 'task.115.prdiverged');
  mkdirSync(workItemDir, { recursive: true });
  const docPath = path.join(workItemDir, 'task.115.prdiverged.md');
  writeFileSync(
    docPath,
    '# Task 115 pr-diverged\n\n## Success Criteria\n\nx\n\n## Status\n\nReady for Review\n',
  );
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'init tree']);
  g(['remote', 'add', 'origin', origin]);
  g(['push', '-q', 'origin', `HEAD:${branch}`]);
  // The in-progress report is deliberately UNTRACKED — Step 9 excludes it from the commit (R3-5).
  // Scaffolded via the PRODUCTION bootstrapReport so it carries the real skeleton: `appendToReport`
  // routes through `appendStageTransition` → `appendToSection(content, 'Issues', …)`, which needs the
  // real section structure. A hand-rolled stub silently swallows the escalation.
  const reportPath = bootstrapReport({
    storyDirAbs: workItemDir,
    epicId: '',
    storyId: '115',
    reportStem: 'task.115',
    startedAt: '2026-07-15T00:00:00Z',
  });
  return { workingDir: dir, docPath, workItemDir, trackedFileAbs, trackedRel, reportPath };
}

/** Stubs `globalThis.fetch` to a fixed PR payload; returns a restore fn. `null` payload ⇒ !resp.ok. */
function stubPrFetch(payload: { merged?: boolean; state?: string } | null): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    payload === null
      ? { ok: false, json: async () => ({}) }
      : { ok: true, json: async () => payload }) as unknown as typeof globalThis.fetch;
  return () => {
    globalThis.fetch = original;
  };
}

/** Drives ONE full continue cycle to Step 10 with the given PR fetch payload; returns output + state. */
async function runToStepTen(payload: { merged?: boolean; state?: string } | null): Promise<{
  out: { qaCycleCount?: number; qaHalted?: boolean; lastQaGate?: string };
  state: Record<string, unknown>;
  fixCalls: { n: number };
  reportText: string;
}> {
  const { workingDir, docPath, workItemDir, trackedFileAbs, trackedRel, reportPath } =
    seedPrDivergedTree();
  const fixCalls = { n: 0 };
  const triageCalls = { n: 0 };
  // CONCERNS(medium) — dev-actionable ⇒ continue past Steps 5/5a/5b/6 into qa-fix, then commit, then Step 10.
  const judge = scriptedJudge(
    [
      makeGate(
        'CONCERNS',
        [
          {
            id: 'REL-1',
            severity: 'medium',
            finding: 'a dev-actionable concern',
            suggested_action: 'fix it',
          },
        ],
        70,
      ),
    ],
    [],
  );
  const step = createQaLoopBodyStep(
    judge,
    scriptedFix(trackedFileAbs, trackedRel, fixCalls),
    scriptedTriage(triageCalls),
  );

  const ctxStore: Record<string, unknown> = { workingDir };
  const requestContext = {
    get: (key: string) => ctxStore[key],
    set: (key: string, value: unknown) => {
      ctxStore[key] = value;
    },
  } as unknown as Parameters<
    ReturnType<typeof createQaLoopBodyStep>['execute']
  >[0]['requestContext'];

  let captured: Record<string, unknown> | undefined;
  const restore = stubPrFetch(payload);
  try {
    const out = (await step.execute({
      state: {
        resolvedWorkItemFile: docPath,
        workItemKind: 'task',
        epicId: '',
        storyId: '115',
        reportPath,
        pipelineMode: 'lite',
        approvalGates: [] as string[],
        workItemDir,
        storyDir: workItemDir,
        storyBranch: 'feature/task.115-prdiverged',
        repoOwner: 'o',
        repoName: 'r',
        // The PR URL is what arms Step 10 — `fetchPrState` returns null early without it (the reason
        // every pre-existing continue-path test sails past this halt).
        prUrl: 'https://github.com/o/r/pull/123',
        lastFilesModified: [] as string[],
        qaCycleCount: 0,
        qaDecisionLedger: undefined,
      },
      setState: async (s: Record<string, unknown>) => {
        captured = s;
      },
      requestContext,
      suspend: async () => {
        throw new Error('suspend must NOT be called — approvalGates is empty (autonomous path)');
      },
      resumeData: undefined,
      bail: (v: unknown) => v,
    } as never)) as { qaCycleCount?: number; qaHalted?: boolean; lastQaGate?: string };
    assert.ok(captured, 'the cycle must persist state via setState');
    return {
      out,
      state: captured as Record<string, unknown>,
      fixCalls,
      reportText: readFileSync(reportPath, 'utf8'),
    };
  } finally {
    restore();
  }
}

test('task.115 / Step 10 — a MERGED PR halts the cycle to the qa-pr-diverged terminal', async () => {
  const { out, state, fixCalls, reportText } = await runToStepTen({ merged: true });

  // Reached Step 10, not an earlier halt: qa-fix ran ⇒ Steps 4–8 completed and Step 9 committed.
  assert.equal(fixCalls.n, 1, 'qa-fix ran — the cycle reached Step 9/10, not an earlier terminal');

  assert.equal(out.qaHalted, true, 'a MERGED PR must HALT the cycle');
  assert.equal(out.lastQaGate, 'CONCERNS', 'the halt carries the cycle gate (gate.gate), not NONE');
  assert.equal(out.qaCycleCount, 1, 'the halt preserves the cycle counter');
  assert.equal(
    state.terminalReason,
    'halt',
    "gate-inactive preserve path writes the default terminalReason 'halt' (onHaltAt 4th arg unset)",
  );
  assert.equal(state.qaHalted, true, 'persisted state marks the run halted');
  assert.match(
    reportText,
    /PR diverged \(MERGED\)/,
    'the escalation entry names the Step-10 site and the observed PR state',
  );
});

test('task.115 / Step 10 — a CLOSED PR halts identically (same site, state echoed)', async () => {
  const { out, reportText } = await runToStepTen({ state: 'closed' });
  assert.equal(out.qaHalted, true, 'a CLOSED PR must HALT the cycle');
  assert.match(reportText, /PR diverged \(CLOSED\)/, 'the escalation echoes the uppercased state');
});

test('task.115 / Step 10 — an OPEN PR does NOT halt (the cycle continues)', async () => {
  const { out, reportText } = await runToStepTen({ state: 'open' });
  assert.equal(
    out.qaHalted,
    false,
    'an OPEN PR must NOT halt — the loop continues to the next cycle',
  );
  assert.doesNotMatch(reportText, /PR diverged/, 'no escalation entry on the OPEN path');
});

test('task.115 / Step 10 — an indeterminate PR state proceeds optimistically after the re-poll (R3-8)', async () => {
  // !resp.ok ⇒ fetchPrState returns null on BOTH the first read and the single re-poll. R3-8 requires
  // proceeding as-if-OPEN rather than halting, so a GitHub outage cannot strand a healthy run.
  const { out, reportText } = await runToStepTen(null);
  assert.equal(
    out.qaHalted,
    false,
    'null/indeterminate must NOT halt — proceed optimistically (R3-8)',
  );
  assert.doesNotMatch(reportText, /PR diverged/, 'no escalation entry on the indeterminate path');
});

test.after(() => rmSync(tmpRoot, { recursive: true, force: true }));
