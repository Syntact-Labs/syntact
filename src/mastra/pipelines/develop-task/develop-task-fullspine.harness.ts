/**
 * Full-spine deterministic harness for the develop-TASK Mastra workflow (task.37).
 *
 * This is the zero-token, CI-safe integration proof that the REAL assembled spine
 * (`createDevelopPipeline(taskDescriptor)`) composes and routes correctly end-to-end —
 * provision → resolve → branch → develop loop → PR → QA gates → finalise → commit — against a
 * local `file://` origin, with EVERY agent call neutralised so no model/API traffic escapes.
 *
 * The seed/stub/run machinery now lives in the reusable **fixture module**
 * `develop-task-fullspine-fixture.ts` (extracted in task.64 so `scripts/e2e/run-e2e-file.ts` can reuse
 * it to emit a machine-readable RunReport). This file is now purely the `node:test` ASSERTION suite over
 * that fixture — the behaviour is byte-identical to before the extraction.
 *
 * Two injection seams make this feasible (see task.37 §3, now in the fixture):
 *   1. ROLE agents are descriptor-injected — a stub descriptor (`{ ...taskDescriptor, agents }`)
 *      yields the real spine with deterministic role agents (review/develop/qa/qaFix/finalise/commit).
 *   2. The five MODULE-SINGLETON analysis helpers are replaced via Node 22 `node:test` `mock.module(...)`,
 *      registered at the TOP of the fixture BEFORE the factory is dynamically imported (ESM mock timing).
 *
 * Two integration findings worth keeping front-of-file:
 *   • `mock.module` REQUIRES Node's `--experimental-test-module-mocks` flag — `npm run harness` passes it;
 *     running with bare `node --import tsx --test` throws `mock.module is not a function`.
 *   • The `file://` URL has no host, so the run input supplies `repoHost: 'github'`; the tracker then
 *     no-ops via the NULL-TOKEN fallback and `openPR` → `{ url: '' }`.
 *
 * NOT a `.spec.ts` and NOT part of the spine: the fixture imports `@mastra/core`, which does NOT load
 * under `node --experimental-strip-types`, so `npm test` skips it. Run it via the documented harness runner:
 *
 *     npm run harness   # passes --experimental-test-module-mocks; runs the whole *.harness.ts suite
 *     # this file alone:
 *     node --import tsx --experimental-test-module-mocks --test \
 *       src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { after, test } from 'node:test';
import {
  buildStubDescriptor,
  CODE_REVIEW_EMPTY,
  CODE_REVIEW_HIGH_BUG,
  calls,
  developWritingFile,
  FINALISE_ADVERSE_AC,
  FINALISE_HALTED_BUT_ACCEPTABLE,
  FINALISE_HALTED_PLUS_ADVERSE_AC,
  git,
  LOOP_AUDIT,
  QA_CONCERNS_ACTIONABLE,
  QA_CONCERNS_NONACTIONABLE,
  qaFixWritingUniqueFile,
  resetCalls,
  resetQaFixWriteCounter,
  runCleanup,
  runPipeline,
  type StubGenerate,
  seedOrigin,
  setCodeReview,
  setCodeReviewSequence,
  TASK_ID,
  TASK_NAME,
  TASK_REL,
  tmpRoot,
} from './develop-task-fullspine-fixture';

after(() => {
  runCleanup();
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Phase 0 — mock.module feasibility spike (task.37 Phase 0): prove ESM mock timing works under tsx.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Phase 0 spike — mock.module neutralizes a helper agent under tsx (zero live calls)', async () => {
  resetCalls();
  // Import the helper THROUGH the same specifier the consumer uses — must resolve to the mocked module.
  const mod = await import('../../agents/shared/loop-audit-agent');
  // The real co-exported schema must survive (the consumer passes it to generateStructured).
  assert.ok(
    mod.loopAuditOutputSchema,
    'spike: real loopAuditOutputSchema not re-exported by the mock',
  );
  const out = await (mod.loopAuditAgent as unknown as { generate: StubGenerate }).generate(
    'ignored',
  );
  assert.equal(
    calls.loopAudit,
    1,
    'spike: the STUB generate did not run (mock.module not applied)',
  );
  assert.deepEqual(out.object, LOOP_AUDIT, 'spike: stub returned an unexpected object');
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Phase 2 — happy path: the REAL spine runs clone → … → commit and returns { ok:true, commitHash }.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('happy path — real spine drives provision → … → commit at zero model cost', async () => {
  resetCalls();
  const repoUrl = seedOrigin({ label: 'happy' });
  const res = await runPipeline('happy', repoUrl, buildStubDescriptor());

  assert.equal(
    res.status,
    'success',
    `happy: expected success, got ${res.status} (${JSON.stringify(res.result)})`,
  );
  assert.deepEqual(
    res.result,
    { ok: true, commitHash: (res.result as { commitHash?: string })?.commitHash },
    'happy: terminal result is not the { ok:true, commitHash } shape',
  );
  assert.equal((res.result as { ok: boolean }).ok, true, 'happy: terminal ok !== true');
  assert.match(
    String((res.result as { commitHash?: string }).commitHash ?? ''),
    /^[0-9a-f]{7,40}$/,
    'happy: commitHash is not a git SHA',
  );

  const state = res.state ?? {};
  assert.equal(state.taskId, TASK_ID, 'happy: taskId not resolved onto state');
  assert.equal(
    state.storyBranch,
    `feature/task.${TASK_ID}.${TASK_NAME}`,
    'happy: feature branch not created',
  );
  assert.equal(state.prUrl, '', 'happy: PR step did not no-op for the file:// (noTracker) origin');

  // task.53 BUG-2 — review-skip-check genericization: on a TASK run Phase 0 writes only the generic
  // work-item identity (resolvedWorkItemFile/workItemId) — the story-named resolvedStoryFile/epicId/
  // storyId stay unset (tasks have no parent epic). The step must read the GENERIC identity, evaluate
  // the FR5 matrix, and write a boolean `reviewSkip` — NOT false-negative with a "Phase 0 did not
  // resolve" diagnostic and leave reviewSkip unset. The fixture doc is promoted but carries NO review
  // report, so the matrix yields `false` → the run-review arm. `reviewSkip === false` (not undefined)
  // proves the step EVALUATED the matrix instead of bailing `ok:false`; `calls.review >= 1` proves the
  // correct run-review arm was taken. Before the fix this regressed to `reviewSkip === undefined`.
  assert.equal(
    state.reviewSkip,
    false,
    'happy: review-skip-check did not evaluate the FR5 matrix on a task run (reviewSkip unset ⇒ the genericization false-negative regressed)',
  );
  assert.ok(
    (calls.review ?? 0) >= 1,
    'happy: review role stub never fired — review-skip-check did not route to the run-review arm',
  );

  // task.43 — terminal contract: success implies acceptance. The deterministic finalise step promoted
  // status + emitted a DoD artifact, then commit pushed them. Assert all three against the PUSHED branch
  // in the bare origin (the per-run clone is cleaned up after a successful run).
  assert.equal(state.terminalReason, 'completed', 'happy: terminalReason is not completed');
  const originDir = path.join(tmpRoot, 'origin-happy.git');
  const branch = `feature/task.${TASK_ID}.${TASK_NAME}`;
  const pushedDoc = git(['show', `${branch}:${TASK_REL}`], originDir).toString();
  assert.match(
    pushedDoc,
    /^status:\s*accepted\s*$/m,
    'happy: task doc not promoted to status: accepted on the pushed branch',
  );
  const dodRel = `docs/tasks/task.${TASK_ID}.${TASK_NAME}/task.${TASK_ID}.dod.1.${TASK_NAME}.md`;
  const pushedDod = git(['show', `${branch}:${dodRel}`], originDir).toString();
  assert.match(
    pushedDod,
    /<!-- finalise-canonical-summary -->/,
    'happy: DoD artifact (with canonical marker) not written to the pushed branch',
  );
  assert.match(
    pushedDod,
    /Definition of Done/,
    'happy: DoD artifact body missing on the pushed branch',
  );

  // task.73 — stage telemetry: the per-stage event log accumulates in routing order with monotonic
  // timestamps. resolve-task is the first stage to write an event; commit is the terminal one. Loop
  // stages (develop-loop-body / qa-loop-body) each emit at least one event on this happy path.
  const stageEvents = (state.stageEvents ?? []) as Array<{ stage: string; at: string }>;
  assert.ok(stageEvents.length > 0, 'happy: stageEvents did not accumulate on state');
  const stageSeq = stageEvents.map((e) => e.stage);
  assert.equal(
    stageSeq[0],
    'resolve-task',
    `happy: first stage event is not resolve-task (${stageSeq.join(' → ')})`,
  );
  assert.equal(
    stageSeq[stageSeq.length - 1],
    'commit',
    `happy: last stage event is not commit (${stageSeq.join(' → ')})`,
  );
  let lastSeen = -1;
  for (const stage of [
    'resolve-task',
    'develop-loop-body',
    'create-pr',
    'qa-loop-body',
    'finalise',
    'commit',
  ]) {
    const idx = stageSeq.indexOf(stage);
    assert.ok(
      idx > lastSeen,
      `happy: stage '${stage}' missing or out of routing order (${stageSeq.join(' → ')})`,
    );
    lastSeen = idx;
  }
  for (let i = 1; i < stageEvents.length; i++) {
    assert.ok(
      Date.parse(stageEvents[i].at) >= Date.parse(stageEvents[i - 1].at),
      `happy: stageEvents timestamps not monotonic at index ${i} (${stageSeq.join(' → ')})`,
    );
  }

  // Zero-token proof: every agent invocation went through a stub; the analysis helpers fired (mocks applied),
  // and the role agents fired. A missed mock would have made a live `agent.generate` call (and thrown/escaped).
  assert.ok((calls.surfaceMap ?? 0) >= 1, 'happy: surfaceMap helper mock never fired');
  assert.ok((calls.loopAudit ?? 0) >= 1, 'happy: loopAudit helper mock never fired');
  assert.ok((calls.qa ?? 0) >= 1, 'happy: qa role stub never fired');
  assert.ok((calls.finalise ?? 0) >= 1, 'happy: finalise role stub never fired');
  assert.ok((calls.commit ?? 0) >= 1, 'happy: commit role stub never fired');
  // task.40 — the default fixture is risk_level:low ⇒ LITE mode, so the code-review agent must NOT fire
  // (shouldRunCodeReview gates on standard mode). This is the lite-skip determinism proof.
  assert.equal(
    calls.codeReview ?? 0,
    0,
    'happy: code-review agent fired in LITE mode — shouldRunCodeReview should have skipped it',
  );
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.52 (Finding E) — GATE-AUTHORITATIVE acceptance: an adverse finalise-agent dimension (ac:FAIL)
//  must NOT block a run whose QA gate is PASS. The agent dimensions are advisory; the QA gate decides.
//  This is the exact 2026-06-28 dogfood regression (agent failed `ac` on the circular "status In
//  Progress" check while the gate was PASS). The run must accept, promote the doc, and commit.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('gate-authoritative — adverse agent ac:FAIL does NOT block a QA-gate-PASS run (reaches accepted)', async () => {
  resetCalls();
  const repoUrl = seedOrigin({ label: 'adverseac' });
  const res = await runPipeline(
    'adverseac',
    repoUrl,
    buildStubDescriptor({ finaliseOut: FINALISE_ADVERSE_AC }),
  );

  assert.equal(
    res.status,
    'success',
    `adverse-ac: expected success, got ${res.status} (${JSON.stringify(res.result)})`,
  );
  assert.equal(
    res.state?.terminalReason,
    'completed',
    'adverse-ac: terminalReason is not completed',
  );
  const branch = `feature/task.${TASK_ID}.${TASK_NAME}`;
  const pushedDoc = git(
    ['show', `${branch}:${TASK_REL}`],
    path.join(tmpRoot, 'origin-adverseac.git'),
  ).toString();
  assert.match(
    pushedDoc,
    /^status:\s*accepted\s*$/m,
    'adverse-ac: task doc not promoted to accepted despite a PASS QA gate',
  );
  assert.ok((calls.commit ?? 0) >= 1, 'adverse-ac: commit never ran on a gate-accepted run');
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.52 (Finding E) — an advisory agent halt must NOT block a QA-gate-PASS run. With every dimension
//  PASS and the gate PASS, a finalise output carrying blocker.halted:true still promotes + commits.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('gate-authoritative — an agent halt does NOT block a QA-gate-PASS run (reaches accepted)', async () => {
  resetCalls();
  const repoUrl = seedOrigin({ label: 'haltpass' });
  const res = await runPipeline(
    'haltpass',
    repoUrl,
    buildStubDescriptor({ finaliseOut: FINALISE_HALTED_BUT_ACCEPTABLE }),
  );

  assert.equal(
    res.status,
    'success',
    `halt-pass: expected success, got ${res.status} (${JSON.stringify(res.result)})`,
  );
  assert.equal(
    res.state?.terminalReason,
    'completed',
    `halt-pass: terminalReason is not 'completed' (got ${String(res.state?.terminalReason)})`,
  );
  const branch = `feature/task.${TASK_ID}.${TASK_NAME}`;
  const originDir = path.join(tmpRoot, 'origin-haltpass.git');
  const pushedDoc = git(['show', `${branch}:${TASK_REL}`], originDir).toString();
  assert.match(
    pushedDoc,
    /^status:\s*accepted\s*$/m,
    'halt-pass: task doc not promoted to accepted despite a PASS QA gate',
  );
  assert.ok((calls.commit ?? 0) >= 1, 'halt-pass: commit never ran on an acceptable run');
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.52 (Finding E) — worst-case advisory dissent: ac:FAIL AND an agent halt, with the QA gate still
//  PASS. Gate-authoritative acceptance ignores BOTH advisory signals → accept, promote, commit.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('gate-authoritative — ac:FAIL + agent halt together still accept when the QA gate PASSes', async () => {
  resetCalls();
  const repoUrl = seedOrigin({ label: 'haltfail' });
  const res = await runPipeline(
    'haltfail',
    repoUrl,
    buildStubDescriptor({ finaliseOut: FINALISE_HALTED_PLUS_ADVERSE_AC }),
  );

  assert.equal(
    res.status,
    'success',
    `halt-fail: expected success, got ${res.status} (${JSON.stringify(res.result)})`,
  );
  assert.equal(
    res.state?.terminalReason,
    'completed',
    `halt-fail: terminalReason is not 'completed' (got ${String(res.state?.terminalReason)})`,
  );
  const pushedDoc = git(
    [`show`, `feature/task.${TASK_ID}.${TASK_NAME}:${TASK_REL}`],
    path.join(tmpRoot, 'origin-haltfail.git'),
  ).toString();
  assert.match(
    pushedDoc,
    /^status:\s*accepted\s*$/m,
    'halt-fail: doc not promoted despite PASS gate',
  );
  assert.ok(
    (calls.commit ?? 0) >= 1,
    'halt-fail: commit never ran despite a PASS QA gate (advisory signals must not block)',
  );
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Phase 3 — Test Runner Gate route: a failing `test` script → deterministic Test Runner Gate FAIL →
//  synthesized QaGate (skipJudge) → routes to qaFix (mirrors qa-loop-body Scenario B through the real spine).
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Test Runner Gate route — failing tests synthesize a gate and route to qaFix', async () => {
  resetCalls();
  const repoUrl = seedOrigin({ label: 'testgate', testScript: 'node -e "process.exit(1)"' });
  const res = await runPipeline('testgate', repoUrl, buildStubDescriptor());

  // The QA judge (qa role stub) must be SKIPPED — the deterministic Test Runner Gate FAIL routes straight
  // to qaFix BEFORE the LLM judge. The qaFix stub IS invoked (the route), proving the gate synthesis wiring.
  assert.equal(calls.qa ?? 0, 0, 'test-gate: the LLM QA judge ran — gate FAIL did not skipJudge');
  assert.ok(
    (calls.qaFix ?? 0) >= 1,
    'test-gate: qaFix was not invoked — gate FAIL did not route to qa-fix',
  );
  assert.equal(res.state?.lastQaGate, 'FAIL', 'test-gate: recorded gate verdict is not FAIL');
  // task.61 F1 (non-CONCERNS branch) — the no-op qa-fix stub produces an empty diff, hitting the Step-8b
  // empty-diff halt with gate.gate='FAIL'. F1 gates the concerns-unfixable terminal STRICTLY on CONCERNS,
  // so a FAIL empty-diff stays on the generic 'halt' — which finalise then FLATTENS to 'non-acceptance'
  // (only 'concerns-unfixable' is preserved through the flatten). Asserting the post-finalise terminal
  // here proves the FAIL branch does NOT leak the legible CONCERNS terminal — the exact F1 boundary.
  assert.equal(
    res.state?.terminalReason,
    'non-acceptance',
    `test-gate: a FAIL empty-diff must flatten to 'non-acceptance', never concerns-unfixable (got ${String(res.state?.terminalReason)})`,
  );
  assert.notEqual(
    res.state?.terminalReason,
    'concerns-unfixable',
    'test-gate: a FAIL empty-diff must NOT reach the CONCERNS-only legible terminal',
  );
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Phase 3 — Lint Gate scoped block (E1): a `{{changed}}`-scoped override + failOnLint:true, with the
//  develop agent writing a CHANGED source file carrying a violation → scoped lint FAIL → routes to qaFix.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const DOD_SCOPED_BLOCKING = `
\`\`\`dod-json
{ "deterministicConstraints": { "lintCommandOverride": ["node", "lint.js", "{{changed}}"], "failOnLint": true } }
\`\`\`
`;

test('Lint Gate scoped block (E1) — violation in a CHANGED file blocks and routes to qaFix', async () => {
  resetCalls();
  const repoUrl = seedOrigin({ label: 'lint-e1', successCriteriaExtra: DOD_SCOPED_BLOCKING });
  const descriptor = buildStubDescriptor({
    developGenerate: developWritingFile(
      'src/feature.js',
      '// LINT_VIOLATION\nexport const f = () => 1;\n',
    ),
  });
  const res = await runPipeline('lint-e1', repoUrl, descriptor);

  assert.equal(
    calls.qa ?? 0,
    0,
    'lint-E1: the LLM QA judge ran — scoped lint FAIL did not skipJudge',
  );
  assert.ok(
    (calls.qaFix ?? 0) >= 1,
    'lint-E1: qaFix not invoked — scoped lint block did not route to qa-fix',
  );
  assert.equal(res.state?.lastQaGate, 'FAIL', 'lint-E1: recorded gate verdict is not FAIL');
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Phase 3 — Lint Gate scoped INVERSE (E2): the violation lives in an UNCHANGED file; the develop agent
//  writes a CLEAN changed file → scoped lint sees only the clean file → does NOT block → judge runs → exit.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Lint Gate scoped inverse (E2) — violation in an UNCHANGED file does NOT block', async () => {
  resetCalls();
  const repoUrl = seedOrigin({
    label: 'lint-e2',
    successCriteriaExtra: DOD_SCOPED_BLOCKING,
    seedFiles: {
      'src/legacy.js': '// LINT_VIOLATION (pre-existing debt, untouched by this change)\n',
    },
  });
  const descriptor = buildStubDescriptor({
    developGenerate: developWritingFile('src/feature.js', 'export const clean = () => 2;\n'),
  });
  const res = await runPipeline('lint-e2', repoUrl, descriptor);

  // Scoping works: the unchanged file's violation never blocks, so the judge runs and the gate PASSes.
  assert.ok(
    (calls.qa ?? 0) >= 1,
    'lint-E2: the LLM QA judge did NOT run — scoping wrongly blocked on unchanged debt',
  );
  assert.equal(
    res.state?.lastQaGate,
    'PASS',
    'lint-E2: gate is not PASS — scoping blocked on an unchanged file',
  );
  assert.equal(res.status, 'success', `lint-E2: expected success, got ${res.status}`);
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  Phase 3 — Static Gate FAIL: a dod-json requiring a doc section the task doc lacks → runStaticGate FAIL
//  → the QA loop halts (deterministic), BEFORE the LLM judge or any qa-fix route.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const DOD_REQUIRE_MISSING_SECTION = `
\`\`\`dod-json
{ "deterministicConstraints": { "requiredDocSections": ["Nonexistent Section That Forces A Static Gate Fail"] } }
\`\`\`
`;

test('Static Gate FAIL — missing required doc section halts QA before the judge', async () => {
  resetCalls();
  const repoUrl = seedOrigin({
    label: 'static',
    successCriteriaExtra: DOD_REQUIRE_MISSING_SECTION,
  });
  const res = await runPipeline('static', repoUrl, buildStubDescriptor());

  // The Static Gate FAIL is a direct terminal HALT inside the QA loop: neither the LLM judge nor qaFix runs.
  assert.equal(
    calls.qa ?? 0,
    0,
    'static-gate: the LLM QA judge ran — Static Gate FAIL did not short-circuit',
  );
  assert.equal(
    calls.qaFix ?? 0,
    0,
    'static-gate: qaFix ran — a Static Gate FAIL must NOT route to qa-fix',
  );
  assert.equal(res.state?.qaHalted, true, 'static-gate: QA loop did not record qaHalted');
  assert.equal(res.state?.lastQaGate, 'FAIL', 'static-gate: recorded gate verdict is not FAIL');
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.58 — non-actionable advisory CONCERNS escape (Option B). A judge CONCERNS whose top_issues are
//  ALL low-severity + non-dev-owned + non-code-edit carries nothing qa-fix can act on, so the loop
//  short-circuits BEFORE qa-fix to the DISTINCT `concerns-unfixable` terminal (preserved through
//  finalise's non-accept branch), instead of routing to a no-op qa-fix that dead-ends at the generic
//  `qa-empty-diff` 'halt'. The regression guard proves an ACTIONABLE CONCERNS is NOT short-circuited.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('task.58 — non-actionable advisory CONCERNS escapes to the concerns-unfixable terminal', async () => {
  resetCalls();
  setCodeReview(CODE_REVIEW_EMPTY); // defensive: no CR append can flip the CONCERNS gate to FAIL
  setCodeReviewSequence(null);
  const repoUrl = seedOrigin({ label: 'concerns-unfixable' });
  const res = await runPipeline(
    'concerns-unfixable',
    repoUrl,
    buildStubDescriptor({ qaOut: QA_CONCERNS_NONACTIONABLE }),
  );

  // The judge ran and returned CONCERNS; the predicate short-circuited BEFORE qa-fix (no no-op fix cycle).
  assert.ok((calls.qa ?? 0) >= 1, 'concerns-unfixable: the QA judge did not run');
  assert.equal(
    calls.qaFix ?? 0,
    0,
    'concerns-unfixable: qaFix ran — a non-actionable CONCERNS must NOT route to qa-fix',
  );
  assert.equal(res.state?.qaHalted, true, 'concerns-unfixable: QA loop did not record qaHalted');
  assert.equal(
    res.state?.lastQaGate,
    'CONCERNS',
    'concerns-unfixable: recorded gate verdict is not CONCERNS',
  );
  // The distinct terminal survives finalise's non-accept branch (task.58 preservation).
  assert.equal(
    res.state?.terminalReason,
    'concerns-unfixable',
    `concerns-unfixable: terminalReason is not 'concerns-unfixable' (got ${String(res.state?.terminalReason)})`,
  );
});

test('task.58 regression + task.61 F1 — an actionable CONCERNS routes to qa-fix, and a no-op fix terminates as concerns-unfixable', async () => {
  resetCalls();
  setCodeReview(CODE_REVIEW_EMPTY);
  setCodeReviewSequence(null);
  const repoUrl = seedOrigin({ label: 'concerns-actionable' });
  const res = await runPipeline(
    'concerns-actionable',
    repoUrl,
    buildStubDescriptor({ qaOut: QA_CONCERNS_ACTIONABLE }),
  );

  // task.58 half: the escape must NOT short-circuit an actionable CONCERNS — qa-fix IS invoked (distinct
  // from the non-actionable case above, where qaFix stays 0). This proves the two paths remain separate.
  assert.ok((calls.qa ?? 0) >= 1, 'concerns-actionable: the QA judge did not run');
  assert.ok(
    (calls.qaFix ?? 0) >= 1,
    'concerns-actionable: qaFix not invoked — an actionable CONCERNS was wrongly short-circuited',
  );
  // task.61 F1 half: with the no-op qa-fix stub the fix produces an empty diff. The Step-8b empty-diff
  // halt now routes a CONCERNS to the LEGIBLE concerns-unfixable terminal (previously the generic 'halt',
  // which finalise flattened to 'non-acceptance' — the review.5 dead-end this task closes).
  assert.equal(
    res.state?.terminalReason,
    'concerns-unfixable',
    `concerns-actionable: no-op qa-fix on a CONCERNS did not route to concerns-unfixable (got ${String(res.state?.terminalReason)})`,
  );
  assert.equal(
    res.state?.lastQaGate,
    'CONCERNS',
    'concerns-actionable: recorded gate verdict is not CONCERNS',
  );
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.40 — Code-Review Gate (CR1, blocking): STANDARD mode (risk_level:medium) + dod-json
//  `codeReviewBlocking:true`, the develop agent writes a CHANGED source file (so a real base...HEAD diff
//  exists to review), and the code-review stub returns ONE high-confidence bug → the deterministic append
//  pushes a CR-* top_issue → the unchanged isQaGateExit router routes to qaFix (NOT a clean PASS exit).
// ════════════════════════════════════════════════════════════════════════════════════════════════
const DOD_CODE_REVIEW_BLOCKING = `
\`\`\`dod-json
{ "deterministicConstraints": { "codeReviewBlocking": true } }
\`\`\`
`;

test('Code-Review Gate (CR1) — high-confidence bug + opt-in blocking routes to qaFix', async () => {
  resetCalls();
  setCodeReview(CODE_REVIEW_HIGH_BUG);
  const repoUrl = seedOrigin({
    label: 'codereview-block',
    riskLevel: 'medium', // force STANDARD mode so shouldRunCodeReview runs the agent
    successCriteriaExtra: DOD_CODE_REVIEW_BLOCKING,
  });
  const descriptor = buildStubDescriptor({
    developGenerate: developWritingFile('src/feature.js', 'export const f = () => 1;\n'),
  });
  await runPipeline('codereview-block', repoUrl, descriptor);

  // The code-review agent ran (standard mode + a real diff), and its high-confidence bug was appended to
  // top_issues, so the cycle did NOT exit clean — it routed to qaFix. (The judge stub still runs and
  // returns PASS; routing is via the non-empty top_issues, not the gate verdict — task.40 design.)
  assert.ok(
    (calls.codeReview ?? 0) >= 1,
    'cr-block: code-review agent never fired in standard mode (gate/diff wiring broken)',
  );
  assert.ok(
    (calls.qaFix ?? 0) >= 1,
    'cr-block: qaFix not invoked — opt-in blocking did not route the high-confidence bug to qa-fix',
  );
  setCodeReview(CODE_REVIEW_EMPTY); // reset shared stub for any later test
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.50 scenario (a) — DEFAULT-BLOCKING: STANDARD mode, NO per-doc flag at all (no dod-json, no
//  frontmatter). The run-level `codeReviewBlocking` defaults to true, so a high-confidence bug BLOCKS
//  and routes to qaFix WITHOUT any opt-in — the headline behaviour flip from task.40 (advisory-first).
//  The fix-cycle re-review returns CLEAN (sequence [bug, empty]) so the loop converges to a PASS exit.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Code-Review default-blocking (task.50 a) — high-confidence bug blocks with NO per-doc flag', async () => {
  resetCalls();
  resetQaFixWriteCounter();
  setCodeReviewSequence([CODE_REVIEW_HIGH_BUG, CODE_REVIEW_EMPTY]); // cycle 1 bug → re-review clean
  const repoUrl = seedOrigin({
    label: 'codereview-default-block',
    riskLevel: 'medium', // standard mode so shouldRunCodeReview runs the agent
    // NB: no successCriteriaExtra (no dod-json) and no codeReviewBlockingFrontmatter → the ONLY thing
    // making this block is the run-level default (true).
  });
  const descriptor = buildStubDescriptor({
    developGenerate: developWritingFile('src/feature.js', 'export const f = () => 1;\n'),
    qaFixGenerate: qaFixWritingUniqueFile, // real diff each cycle → loop advances + re-review fires
  });
  const res = await runPipeline('codereview-default-block', repoUrl, descriptor);

  assert.ok(
    (calls.codeReview ?? 0) >= 1,
    'cr-default: code-review agent never fired in standard mode',
  );
  assert.ok(
    (calls.qaFix ?? 0) >= 1,
    'cr-default: qaFix not invoked — the run-level default (true) did not block the bug WITHOUT an opt-in',
  );
  assert.equal(
    res.state?.lastQaGate,
    'PASS',
    'cr-default: loop did not converge to a PASS exit after the clean re-review',
  );
  assert.equal(res.status, 'success', `cr-default: expected success, got ${res.status}`);
  setCodeReviewSequence(null); // reset shared stub
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.50 scenario (b) — ESCAPE HATCH: STANDARD mode, the SAME high-confidence bug, but the doc sets
//  `code_review_blocking: false`. The per-doc false ALWAYS wins over the run-level default (true), so the
//  finding stays advisory → gate byte-unaffected → clean PASS exit, no qaFix.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Code-Review escape hatch (task.50 b) — `code_review_blocking: false` keeps the bug advisory', async () => {
  resetCalls();
  setCodeReview(CODE_REVIEW_HIGH_BUG); // same bug — only the escape hatch differs
  const repoUrl = seedOrigin({
    label: 'codereview-escape-hatch',
    riskLevel: 'medium', // standard mode so the agent still runs (advisory)
    codeReviewBlockingFrontmatter: false, // task.50 escape hatch — force advisory despite the default
  });
  const descriptor = buildStubDescriptor({
    developGenerate: developWritingFile('src/feature.js', 'export const f = () => 1;\n'),
  });
  const res = await runPipeline('codereview-escape-hatch', repoUrl, descriptor);

  assert.ok(
    (calls.codeReview ?? 0) >= 1,
    'cr-escape: code-review agent never fired in standard mode',
  );
  assert.ok((calls.qa ?? 0) >= 1, 'cr-escape: the LLM QA judge did not run');
  assert.equal(
    calls.qaFix ?? 0,
    0,
    'cr-escape: qaFix ran — `code_review_blocking: false` must keep the finding advisory',
  );
  assert.equal(
    res.state?.lastQaGate,
    'PASS',
    'cr-escape: gate is not PASS — the escape hatch failed to keep code review advisory',
  );
  assert.equal(res.status, 'success', `cr-escape: expected success, got ${res.status}`);
  setCodeReview(CODE_REVIEW_EMPTY); // reset shared stub
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.50 scenario (c) — RE-REVIEW ON FIX CYCLES: STANDARD mode + codeReviewBlocking, qa-fix writes a
//  UNIQUE diff each cycle so the loop advances. The sequence [bug, bug, empty] proves the reviewer
//  RE-RUNS on the fix cycle (cycle 2, scoped to qa-fix's filesModified) and produces a FRESH CR-2-*
//  finding that drives a SECOND qa-fix cycle; the cycle-3 re-review returns clean so the loop converges.
//  This is the task.50 behaviour change from task.40 CR3 (which asserted code review ran exactly once and
//  the cached finding never re-blocked). REL-1 is still honoured: the cycle-3 EMPTY re-review does NOT
//  gate, and a skipped/empty-scope re-review never sets codeReviewRanThisCycle.
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Code-Review re-review on fix cycles (task.50 c) — cycle-2 re-review yields a fresh CR-2-* block', async () => {
  resetCalls();
  resetQaFixWriteCounter();
  // bug (cycle 1) → bug on the cycle-2 RE-REVIEW (CR-2-*) → clean on cycle 3 so the loop converges.
  setCodeReviewSequence([CODE_REVIEW_HIGH_BUG, CODE_REVIEW_HIGH_BUG, CODE_REVIEW_EMPTY]);
  const repoUrl = seedOrigin({
    label: 'codereview-rereview',
    riskLevel: 'medium', // standard mode
    successCriteriaExtra: DOD_CODE_REVIEW_BLOCKING,
  });
  const descriptor = buildStubDescriptor({
    developGenerate: developWritingFile('src/feature.js', 'export const f = () => 1;\n'),
    qaFixGenerate: qaFixWritingUniqueFile, // real diff each cycle → loop advances + scoped re-review fires
  });
  const res = await runPipeline('codereview-rereview', repoUrl, descriptor);

  // The reviewer must run on MORE than one cycle — the cycle-2 re-review firing (scoped to qa-fix's
  // filesModified) is the whole point. Under task.40 this would have been exactly 1.
  assert.ok(
    (calls.codeReview ?? 0) >= 2,
    `cr-rereview: code review ran ${calls.codeReview ?? 0}× — expected ≥2 (the fix-cycle re-review must fire)`,
  );
  // A second qa-fix cycle can ONLY happen if the cycle-2 re-review produced a fresh blocking CR-2-* finding.
  assert.ok(
    (calls.qaFix ?? 0) >= 2,
    `cr-rereview: qaFix ran ${calls.qaFix ?? 0}× — expected ≥2 (the fresh CR-2-* re-review finding must re-block)`,
  );
  assert.equal(
    res.state?.lastQaGate,
    'PASS',
    'cr-rereview: loop did not converge to a PASS exit after the clean cycle-3 re-review',
  );
  assert.equal(res.status, 'success', `cr-rereview: expected success, got ${res.status}`);
  setCodeReviewSequence(null); // reset shared stub
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  task.40 — Code-Review Gate FRONTMATTER opt-in (CR5, skill parity): STANDARD mode, NO dod-json, but
//  the SKILL's frontmatter switch `code_review_blocking: true` set + a high-confidence bug → the pipeline
//  honours the frontmatter key (parseCodeReviewBlockingFrontmatter) and routes to qaFix, so one key works
//  on BOTH QA surfaces (the gap the post-acceptance review of the updated agent-skills surfaced).
// ════════════════════════════════════════════════════════════════════════════════════════════════
test('Code-Review Gate frontmatter opt-in (CR5) — `code_review_blocking: true` (no dod-json) routes to qaFix', async () => {
  resetCalls();
  setCodeReview(CODE_REVIEW_HIGH_BUG);
  const repoUrl = seedOrigin({
    label: 'codereview-frontmatter',
    riskLevel: 'medium', // standard mode
    codeReviewBlockingFrontmatter: true, // the skill's opt-in switch, NOT a dod-json block
  });
  const descriptor = buildStubDescriptor({
    developGenerate: developWritingFile('src/feature.js', 'export const f = () => 1;\n'),
  });
  await runPipeline('codereview-frontmatter', repoUrl, descriptor);

  assert.ok(
    (calls.codeReview ?? 0) >= 1,
    'cr-frontmatter: code-review agent never fired in standard mode',
  );
  assert.ok(
    (calls.qaFix ?? 0) >= 1,
    'cr-frontmatter: qaFix not invoked — the frontmatter `code_review_blocking: true` opt-in did not gate',
  );
  setCodeReview(CODE_REVIEW_EMPTY); // reset shared stub
});
