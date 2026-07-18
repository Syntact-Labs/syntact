import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReviewInstructions,
  buildDevelopInstructions,
  buildQaInstructions,
  buildQaFixInstructions,
  buildFinaliseInstructions,
  buildCommitInstructions,
  type AgentInstructionFragments,
} from './instruction-templates.ts';
import { instructionBaselines } from './instruction-baselines.ts';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments.ts';
import { taskAgentFragments } from '../../pipelines/develop-task/task-agent-fragments.ts';

// The one automated byte-equivalence proof for the instruction text (story 14.5). No agent `*.spec.ts`
// exists and the harnesses assert on structured outputs, not prose — so this spec is the guard against
// silent prose drift: each role's assembled string MUST be character-identical to the verbatim
// pre-extraction instruction literal captured in `instruction-baselines.ts`.

const cases = [
  ['review', buildReviewInstructions, instructionBaselines.review],
  ['develop', buildDevelopInstructions, instructionBaselines.develop],
  ['qa', buildQaInstructions, instructionBaselines.qa],
  ['qaFix', buildQaFixInstructions, instructionBaselines.qaFix],
  ['finalise', buildFinaliseInstructions, instructionBaselines.finalise],
  ['commit', buildCommitInstructions, instructionBaselines.commit],
] as const;

for (const [role, build, baseline] of cases) {
  test(`${role} instructions assemble character-identically to the pre-extraction baseline`, () => {
    assert.equal(build(storyAgentFragments), baseline);
  });
}

// The work-item label is a genuine fragment, not a literal: a different descriptor re-flavours every role
// opening (this is what lets a future develop-task descriptor rebuild its agents from the same templates).
test('pipelineLabel re-flavours every role opening', () => {
  const taskish: AgentInstructionFragments = {
    ...storyAgentFragments,
    pipelineLabel: 'develop-task',
  };
  for (const [, build] of cases) {
    assert.ok(
      build(taskish).startsWith("You are the develop-task pipeline's "),
      'expected the role opening to interpolate the work-item label',
    );
  }
});

// ---------------------------------------------------------------------------
// Story 15.4 (FR8) — the SAME builders interpolate the TASK nouns for taskAgentFragments. The story
// baselines above prove byte-equivalence; these prove the generalization re-flavours for a task.
// ---------------------------------------------------------------------------

test('review builder interpolates the task work-item noun + skill name', () => {
  const out = buildReviewInstructions(taskAgentFragments);
  assert.ok(out.startsWith("You are the develop-task pipeline's Review Agent."));
  assert.ok(out.includes('You review a single task document'));
  assert.ok(out.includes('run the review-task VALIDATE-AND-APPLY flow'));
});

test('review builder interpolates the re-labelled task review dimensions (schema keys unchanged)', () => {
  const out = buildReviewInstructions(taskAgentFragments);
  assert.ok(out.includes('PRD / Scope Alignment'));
  assert.ok(out.includes('Dependency Continuity'));
  // Story-shaped dimension labels must NOT leak into the task prose.
  assert.ok(!out.includes('Epic Alignment'));
  assert.ok(!out.includes('Previous Story Continuity'));
});

test('develop builder interpolates the task noun + task write-surface section labels', () => {
  const out = buildDevelopInstructions(taskAgentFragments);
  assert.ok(out.startsWith("You are the develop-task pipeline's Develop Agent."));
  // section() resolves the task labels (would throw if they were missing from writableSections).
  assert.ok(out.includes('Progress Tracking'));
  assert.ok(out.includes('Implementation Record'));
});

test('qa + finalise builders interpolate the task noun + Success Criteria', () => {
  assert.ok(buildQaInstructions(taskAgentFragments).includes('implemented task'));
  assert.ok(
    buildFinaliseInstructions(taskAgentFragments).includes('every Success Criteria item maps'),
  );
});

// ---------------------------------------------------------------------------
// task.55 — finalise Step 2 must direct the agent to read the document BODY via readFileTool
// (id 'read-repo-file'), NOT pull "full document content" from storyStatusTool (which returns the
// status string only). Guards the Phase 2 instruction fix against silent regression on both fragment sets.
// ---------------------------------------------------------------------------

for (const [label, fragments] of [
  ['story', storyAgentFragments],
  ['task', taskAgentFragments],
] as const) {
  test(`finalise Step 2 directs the ${label} agent to read the body via readFileTool (task.55)`, () => {
    const out = buildFinaliseInstructions(fragments);
    // Positive: the read tool is named with its id, and the body is the source of DoD evidence.
    assert.ok(out.includes("readFileTool (id 'read-repo-file')"), 'must name the read tool + id');
    assert.match(out, /read the FULL .+ document BODY/, 'must instruct reading the full body');
    // storyStatusTool is demoted to status-only — the broken "obtain the full ... content" phrasing is gone.
    assert.ok(
      !out.includes('Use storyStatusTool to obtain the full'),
      'must NOT tell the agent to get the full document content from storyStatusTool',
    );
    // The workspace seam is documented so the tool can resolve the clone.
    assert.ok(out.includes('per-run workspace'), 'must note the workspace seam readFileTool needs');
  });
}

test('all six builders re-flavour the role opening with the develop-task label', () => {
  for (const [, build] of cases) {
    assert.ok(build(taskAgentFragments).startsWith("You are the develop-task pipeline's "));
  }
});

// The write-surface LABELS are sourced from the descriptor (not baked into the generic template): a
// fragment set whose writableSections omits a referenced label must fail loudly at assembly time.
test('section() guards against a label missing from the descriptor surface', () => {
  const missingSurface: AgentInstructionFragments = {
    ...storyAgentFragments,
    writableSections: ['Status'], // drops 'Tasks / Subtasks' etc. that the develop template references
  };
  assert.throws(
    () => buildDevelopInstructions(missingSurface),
    /not in descriptor\.writableSections/,
  );
});
