import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decideLiteMode, type LiteModeInputs } from './detect-lite-mode.ts';
import {
  moduleRoot,
  parseLiteModeInputs,
  parseModuleCount,
  parseRiskLevel,
  parseSuccessCriteria,
  parseTaskCount,
} from './lite-mode-inputs.ts';

// ── decideLiteMode truth table (AC1, AC2, AC4) ───────────────────────────────
describe('decideLiteMode — FR3 three-condition rule', () => {
  const cases: ReadonlyArray<{
    inputs: LiteModeInputs;
    expected: 'lite' | 'standard';
    why: string;
  }> = [
    // all three pass → lite
    {
      inputs: { riskLevel: undefined, taskCount: 2, moduleCount: 1 },
      expected: 'lite',
      why: 'absent risk + 2 tasks + 1 module',
    },
    {
      inputs: { riskLevel: 'low', taskCount: 0, moduleCount: 1 },
      expected: 'lite',
      why: 'low + 0 tasks + 1 module',
    },
    {
      inputs: { riskLevel: 'Low', taskCount: 2, moduleCount: 1 },
      expected: 'lite',
      why: 'cased Low passes',
    },
    {
      inputs: { riskLevel: 'low', taskCount: 1, moduleCount: 1 },
      expected: 'lite',
      why: 'low + 1 task + 1 module',
    },
    // single condition fails → standard
    {
      inputs: { riskLevel: 'medium', taskCount: 2, moduleCount: 1 },
      expected: 'standard',
      why: 'risk fails',
    },
    {
      inputs: { riskLevel: 'high', taskCount: 1, moduleCount: 1 },
      expected: 'standard',
      why: 'risk fails',
    },
    {
      inputs: { riskLevel: undefined, taskCount: 3, moduleCount: 1 },
      expected: 'standard',
      why: 'taskCount boundary (3 not < 3)',
    },
    {
      inputs: { riskLevel: undefined, taskCount: 5, moduleCount: 1 },
      expected: 'standard',
      why: 'too many tasks',
    },
    {
      inputs: { riskLevel: 'low', taskCount: 2, moduleCount: 2 },
      expected: 'standard',
      why: 'module fails',
    },
    {
      inputs: { riskLevel: 'medium', taskCount: 3, moduleCount: 1 },
      expected: 'standard',
      why: 'two conditions fail',
    },
  ];

  for (const { inputs, expected, why } of cases) {
    it(`${expected} — ${why}`, () => {
      assert.strictEqual(decideLiteMode(inputs), expected);
    });
  }

  // Every two-of-three pair → standard (the headline epic-IV trap). lite needs ALL three.
  describe('two-of-three boundary → standard (AC2)', () => {
    it('risk+tasks pass, module fails', () => {
      assert.strictEqual(
        decideLiteMode({ riskLevel: 'low', taskCount: 2, moduleCount: 2 }),
        'standard',
      );
    });
    it('risk+module pass, tasks fail', () => {
      assert.strictEqual(
        decideLiteMode({ riskLevel: 'low', taskCount: 3, moduleCount: 1 }),
        'standard',
      );
    });
    it('tasks+module pass, risk fails', () => {
      assert.strictEqual(
        decideLiteMode({ riskLevel: 'high', taskCount: 2, moduleCount: 1 }),
        'standard',
      );
    });
  });

  // AC4 — the rule no longer references approval gates: supplying them has no typed effect.
  it('decision depends only on the typed inputs (no approvalGates path)', () => {
    assert.strictEqual(decideLiteMode({ taskCount: 2, moduleCount: 1 }), 'lite');
  });
});

// ── parseRiskLevel (AC3) ─────────────────────────────────────────────────────
describe('parseRiskLevel', () => {
  it('reads a quoted frontmatter value, lowercased', () => {
    assert.strictEqual(parseRiskLevel('---\nrisk_level: "Low"\n---\n'), 'low');
  });
  it('reads an unquoted frontmatter value', () => {
    assert.strictEqual(parseRiskLevel('risk_level: medium\n'), 'medium');
  });
  it('reads a single-quoted value', () => {
    assert.strictEqual(parseRiskLevel("risk_level: 'HIGH'\n"), 'high');
  });
  it('returns undefined when absent', () => {
    assert.strictEqual(parseRiskLevel('title: something\n'), undefined);
  });
});

// ── parseTaskCount (AC3) ─────────────────────────────────────────────────────
describe('parseTaskCount', () => {
  const twoTasksFourSubtasks = [
    '## Tasks / Subtasks',
    '',
    '- [ ] **Task 1: do the first thing**',
    '  - [ ] subtask a',
    '  - [ ] subtask b',
    '  - [x] subtask c',
    '  - [ ] subtask d',
    '- [x] **Task 2: do the second thing**',
    '  - [ ] subtask a',
    '  - [ ] subtask b',
    '  - [ ] subtask c',
    '  - [ ] subtask d',
    '',
    '## Dev Notes',
    'unrelated',
  ].join('\n');

  it('counts top-level Tasks only, excluding indented subtasks (2, not 10)', () => {
    assert.strictEqual(parseTaskCount(twoTasksFourSubtasks), 2);
  });

  it('matches the bold **Task N:** form and the checked form', () => {
    const content =
      '## Tasks / Subtasks\n- [x] **Task 1: a**\n- [ ] Task 2: b\n- [ ] **Task 3: c**\n';
    assert.strictEqual(parseTaskCount(content), 3);
  });

  it('returns 0 when there is no Tasks / Subtasks section', () => {
    assert.strictEqual(
      parseTaskCount('## Dev Notes\n- [ ] Task that is not in a Tasks section\n'),
      0,
    );
  });

  it('stops counting at the next level-2 heading', () => {
    const content = '## Tasks / Subtasks\n- [ ] Task 1: a\n\n## Other\n- [ ] Task 2: b\n';
    assert.strictEqual(parseTaskCount(content), 1);
  });

  // Task 14 — story branch must stay byte-equivalent: a non-`Task` top-level checkbox is NOT counted.
  it('story branch excludes a non-`Task` top-level checkbox (regression guard)', () => {
    const content = [
      '## Tasks / Subtasks',
      '- [ ] **Task 1: real task**',
      '- [ ] Set up the environment', // top-level checkbox without the `Task` keyword → excluded
      '- [x] **Task 2: another real task**',
      '## Dev Notes',
    ].join('\n');
    assert.strictEqual(parseTaskCount(content), 2);
  });

  // Task 14 — task vocabulary: `## Progress Tracking` counts bare top-level `- [ ]` phase rows.
  it('counts task Progress Tracking phases (bare checkboxes, no `Task` keyword)', () => {
    const content = [
      '## Progress Tracking',
      '- [ ] Phase 1 — Heading-aware lite-mode inputs',
      '  - [ ] sub-item excluded',
      '- [ ] Phase 2 — Heading-aware AC/SC gate signals',
      '- [x] Phase 3 — Specs & fixtures',
      '## Implementation Record',
    ].join('\n');
    assert.strictEqual(parseTaskCount(content), 3);
  });

  it('tolerates a numeric heading prefix on the task Progress Tracking section', () => {
    const content = '## 12. Progress Tracking\n- [ ] Phase 1\n- [ ] Phase 2\n## Next\n';
    assert.strictEqual(parseTaskCount(content), 2);
  });

  // task.16 / M3 — regression: an earlier INLINE-PROSE mention of the heading text must not
  // mis-anchor the section slice. Before the `m.index` fix, `sliceSection` used `indexOf(m[0])`,
  // which found the backticked prose mention first and counted 0 phases (observed on the task.14 doc).
  it('ignores an earlier inline-prose mention of the heading (anchors on the real heading)', () => {
    const content = [
      '## Motivation',
      'Task docs use `## Progress Tracking` and `## Files Summary` — note the backticked mention.',
      '## Progress Tracking',
      '- [ ] Phase 1',
      '- [ ] Phase 2',
      '- [ ] Phase 3',
      '## Implementation Record',
    ].join('\n');
    assert.strictEqual(parseTaskCount(content), 3);
  });

  it('prefers the story section when both vocabularies are present', () => {
    // A story doc that also happens to contain a Progress Tracking section must still use the story
    // matcher (story tried first) — so the bare phase checkboxes do not inflate the count.
    const content = [
      '## Tasks / Subtasks',
      '- [ ] **Task 1: a**',
      '## Progress Tracking',
      '- [ ] Phase 1',
      '- [ ] Phase 2',
      '## End',
    ].join('\n');
    assert.strictEqual(parseTaskCount(content), 1);
  });
});

// ── moduleRoot (AC3) ─────────────────────────────────────────────────────────
describe('moduleRoot', () => {
  it('maps src/<area>/<sub> to a 3-segment root', () => {
    assert.strictEqual(
      moduleRoot('src/mastra/pipelines/develop-story/x.ts'),
      'src/mastra/pipelines',
    );
  });
  it('treats src/mastra/tools as distinct from src/mastra/workflows', () => {
    assert.notStrictEqual(
      moduleRoot('src/mastra/tools/foo.ts'),
      moduleRoot('src/mastra/workflows/bar.ts'),
    );
  });
  it('maps apps/<name> to a 2-segment root', () => {
    assert.strictEqual(moduleRoot('apps/my-web-api/src/x.ts'), 'apps/my-web-api');
  });
  it('maps packages/<name> and libs/<name>', () => {
    assert.strictEqual(moduleRoot('packages/ui/src/x.ts'), 'packages/ui');
    assert.strictEqual(moduleRoot('libs/auth/src/x.ts'), 'libs/auth');
  });
  it('strips a leading ./', () => {
    assert.strictEqual(moduleRoot('./src/mastra/agents/x.ts'), 'src/mastra/agents');
  });
  it('falls back to a 2-segment src/<area> for short paths', () => {
    assert.strictEqual(moduleRoot('src/index.ts'), 'src/index.ts');
  });
});

// ── parseModuleCount (AC3) ───────────────────────────────────────────────────
describe('parseModuleCount', () => {
  const fileLocations = (body: string) =>
    `## Dev Notes\n\n### File Locations\n\n${body}\n\n### Testing\n\`other/path/x.ts\`\n`;

  it('returns 1 when all paths share one module root', () => {
    const body = [
      '- **Modify:** `src/mastra/pipelines/develop-story/detect-lite-mode.ts`',
      '- **Add:** `src/mastra/pipelines/develop-story/lite-mode-inputs.ts`',
    ].join('\n');
    assert.strictEqual(parseModuleCount(fileLocations(body)), 1);
  });

  it('returns 2 when paths span two src/mastra areas', () => {
    const body = [
      '- **Modify:** `src/mastra/agents/foo-agent.ts`',
      '- **Modify:** `src/mastra/tools/bar-tool.ts`',
    ].join('\n');
    assert.strictEqual(parseModuleCount(fileLocations(body)), 2);
  });

  it('returns 2 across monorepo roots apps/ + libs/', () => {
    const body = ['- `apps/a/src/x.ts`', '- `libs/b/src/y.ts`'].join('\n');
    assert.strictEqual(parseModuleCount(fileLocations(body)), 2);
  });

  it('does not bleed into sibling Dev-Notes subsections (slices at next ###)', () => {
    // The ### Testing subsection below carries a path in a SECOND module root; it must be excluded.
    const body = '- `src/mastra/pipelines/develop-story/x.ts`';
    assert.strictEqual(parseModuleCount(fileLocations(body)), 1);
  });

  it('returns 1 when there is no File Locations subsection', () => {
    assert.strictEqual(parseModuleCount('## Dev Notes\n\nno file locations here\n'), 1);
  });

  it('returns 1 when the File Locations subsection has no code-spanned paths', () => {
    assert.strictEqual(parseModuleCount('### File Locations\n\nTBD — see plan.\n\n## Next\n'), 1);
  });

  // Task 14 — task vocabulary: fall back to the `## [N.] Files Summary` section.
  const filesSummary = (body: string) =>
    `## 7. Files Summary\n\n### Modified\n${body}\n\n## Next Section\n\`other/path/x.ts\`\n`;

  it('returns 1 when a task Files Summary shares one module root', () => {
    const body = [
      '1. `src/mastra/pipeline/steps/lite-mode-inputs.ts` — parsers',
      '2. `src/mastra/pipeline/steps/detect-lite-mode-step.ts` — delegate',
    ].join('\n');
    assert.strictEqual(parseModuleCount(filesSummary(body)), 1);
  });

  it('returns 2 when a task Files Summary spans two src/mastra areas', () => {
    const body = [
      '1. `src/mastra/pipeline/steps/lite-mode-inputs.ts`',
      '2. `src/mastra/agents/foo-agent.ts`',
    ].join('\n');
    assert.strictEqual(parseModuleCount(filesSummary(body)), 2);
  });

  it('prefers the story File Locations subsection over Files Summary when both exist', () => {
    const content = [
      '## Dev Notes',
      '### File Locations',
      '- `src/mastra/agents/a-agent.ts`',
      '## 7. Files Summary',
      '1. `src/mastra/tools/b-tool.ts`',
      '## End',
    ].join('\n');
    // File Locations (single agents root) wins → 1, not 2.
    assert.strictEqual(parseModuleCount(content), 1);
  });
});

// ── parseLiteModeInputs (AC3 — integration of the three parsers) ──────────────
describe('parseLiteModeInputs', () => {
  it('derives all three inputs from a single content string', () => {
    const content = [
      '---',
      'risk_level: "low"',
      '---',
      '## Tasks / Subtasks',
      '- [ ] **Task 1: a**',
      '  - [ ] subtask',
      '- [ ] **Task 2: b**',
      '## Dev Notes',
      '### File Locations',
      '- `src/mastra/pipelines/develop-story/x.ts`',
      '## Change Log',
    ].join('\n');
    assert.deepStrictEqual(parseLiteModeInputs(content), {
      riskLevel: 'low',
      taskCount: 2,
      moduleCount: 1,
    });
  });

  it('honours an injected FileReader when storyFileAbs + readFile are supplied', () => {
    const synthetic = '---\nrisk_level: high\n---\n## Tasks / Subtasks\n- [ ] Task 1: a\n';
    const inputs = parseLiteModeInputs('IGNORED', {
      storyFileAbs: '/abs/story.md',
      readFile: (f) => {
        assert.strictEqual(f, '/abs/story.md');
        return synthetic;
      },
    });
    assert.deepStrictEqual(inputs, { riskLevel: 'high', taskCount: 1, moduleCount: 1 });
  });
});

// ── End-to-end fixture vectors (IV1) ─────────────────────────────────────────
describe('FR3 fixtures resolve as specified (IV1)', () => {
  const lite = [
    '---',
    'risk_level: low',
    '---',
    '## Tasks / Subtasks',
    '- [ ] **Task 1: a**',
    '- [ ] **Task 2: b**',
    '## Dev Notes',
    '### File Locations',
    '- `src/mastra/pipelines/develop-story/a.ts`',
    '- `src/mastra/pipelines/develop-story/b.ts`',
    '## End',
  ].join('\n');

  const standardManyTasks = [
    '---',
    'risk_level: low',
    '---',
    '## Tasks / Subtasks',
    '- [ ] **Task 1: a**',
    '- [ ] **Task 2: b**',
    '- [ ] **Task 3: c**',
    '## Dev Notes',
    '### File Locations',
    '- `src/mastra/pipelines/develop-story/a.ts`',
    '## End',
  ].join('\n');

  const twoOfThree = [
    '---',
    'risk_level: low',
    '---',
    '## Tasks / Subtasks',
    '- [ ] **Task 1: a**',
    '- [ ] **Task 2: b**',
    '## Dev Notes',
    '### File Locations',
    '- `src/mastra/agents/a-agent.ts`',
    '- `src/mastra/tools/b-tool.ts`',
    '## End',
  ].join('\n');

  it('lite fixture → lite', () => {
    assert.strictEqual(decideLiteMode(parseLiteModeInputs(lite)), 'lite');
  });
  it('standard fixture (3 tasks) → standard', () => {
    assert.strictEqual(decideLiteMode(parseLiteModeInputs(standardManyTasks)), 'standard');
  });
  it('two-of-three fixture (low + 2 tasks, two modules) → standard', () => {
    assert.strictEqual(decideLiteMode(parseLiteModeInputs(twoOfThree)), 'standard');
  });
});

// ── parseSuccessCriteria — FR17 gate signals, dual vocabulary (Task 14) ───────
describe('parseSuccessCriteria', () => {
  it('story `## Acceptance Criteria` with numbered items → acCount = N (byte-equivalent)', () => {
    const content = [
      '## Acceptance Criteria',
      '1. The thing works',
      '2. The other thing works',
      '3. Nothing regresses',
      '## Dev Notes',
    ].join('\n');
    assert.deepStrictEqual(parseSuccessCriteria(content), {
      hasSuccessCriteriaTable: true,
      acCount: 3,
    });
  });

  it('task `## N. Success Criteria` with checkbox items → counts the checkboxes', () => {
    const content = [
      '## 9. Success Criteria',
      '',
      '### Functional',
      '- [ ] A multi-phase task classifies as standard',
      '- [ ] A small task classifies as lite',
      '### Code Quality',
      '- [x] npm test green',
      '- [ ] Biome lint passes',
      '## 10. Risk Assessment',
    ].join('\n');
    assert.deepStrictEqual(parseSuccessCriteria(content), {
      hasSuccessCriteriaTable: true,
      acCount: 4,
    });
  });

  it('matches `## Success Criteria Verification` (trailing words after the heading)', () => {
    const content = '## Success Criteria Verification\n- [ ] one\n- [ ] two\n## Next\n';
    assert.deepStrictEqual(parseSuccessCriteria(content), {
      hasSuccessCriteriaTable: true,
      acCount: 2,
    });
  });

  it('counts both numbered and checkbox items in the same section', () => {
    const content =
      '## Success Criteria\n1. numbered one\n- [ ] checkbox one\n- [x] checkbox two\n';
    assert.deepStrictEqual(parseSuccessCriteria(content), {
      hasSuccessCriteriaTable: true,
      acCount: 3,
    });
  });

  it('returns false/0 when there is no criteria section', () => {
    assert.deepStrictEqual(parseSuccessCriteria('## Overview\nsome prose\n'), {
      hasSuccessCriteriaTable: false,
      acCount: 0,
    });
  });

  it('stops at the next level-2 heading (does not count following sections)', () => {
    const content = '## Success Criteria\n- [ ] one\n## Other\n- [ ] not counted\n1. not counted\n';
    assert.deepStrictEqual(parseSuccessCriteria(content), {
      hasSuccessCriteriaTable: true,
      acCount: 1,
    });
  });
});

// ── End-to-end task fixtures (Task 14) ───────────────────────────────────────
describe('task-document fixtures classify on all three FR3 conditions (Task 14)', () => {
  // Small, single-module, low-risk task → lite (2 phases, one module root).
  const liteTask = [
    '---',
    'risk_level: low',
    '---',
    '## Progress Tracking',
    '- [ ] Phase 1 — tweak the parser',
    '- [ ] Phase 2 — add a spec',
    '## 7. Files Summary',
    '### Modified',
    '1. `src/mastra/pipeline/steps/lite-mode-inputs.ts`',
    '## 9. Success Criteria',
    '- [ ] it works',
    '## End',
  ].join('\n');

  // Multi-phase task (3 phases) → standard on the phase-count condition alone.
  const standardManyPhases = [
    '---',
    'risk_level: low',
    '---',
    '## Progress Tracking',
    '- [ ] Phase 1 — inputs',
    '- [ ] Phase 2 — gate signals',
    '- [ ] Phase 3 — specs',
    '## 7. Files Summary',
    '### Modified',
    '1. `src/mastra/pipeline/steps/lite-mode-inputs.ts`',
    '## End',
  ].join('\n');

  // Multi-module task (2 phases but two distinct module roots) → standard on the module condition.
  const standardMultiModule = [
    '---',
    'risk_level: low',
    '---',
    '## Progress Tracking',
    '- [ ] Phase 1 — inputs',
    '- [ ] Phase 2 — agent',
    '## 7. Files Summary',
    '### Modified',
    '1. `src/mastra/pipeline/steps/lite-mode-inputs.ts`',
    '2. `src/mastra/agents/foo-agent.ts`',
    '## End',
  ].join('\n');

  it('lite task → lite (all three conditions pass)', () => {
    assert.deepStrictEqual(parseLiteModeInputs(liteTask), {
      riskLevel: 'low',
      taskCount: 2,
      moduleCount: 1,
    });
    assert.strictEqual(decideLiteMode(parseLiteModeInputs(liteTask)), 'lite');
  });

  it('multi-phase task (3 phases) → standard', () => {
    assert.strictEqual(parseTaskCount(standardManyPhases), 3);
    assert.strictEqual(decideLiteMode(parseLiteModeInputs(standardManyPhases)), 'standard');
  });

  it('multi-module task (two module roots) → standard', () => {
    assert.strictEqual(parseModuleCount(standardMultiModule), 2);
    assert.strictEqual(decideLiteMode(parseLiteModeInputs(standardMultiModule)), 'standard');
  });
});
