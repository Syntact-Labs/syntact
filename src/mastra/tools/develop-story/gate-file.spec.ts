import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeGateFile, type FileWriter } from './gate-file.ts';
import type { QaGate } from '../../agents/shared/qa-gate-output.ts';
import { serializeGateYaml } from '../../agents/shared/qa-gate-output.ts';

const gate: QaGate = {
  schema: 1,
  story: '9.3',
  story_title: 'qaStoryAgent',
  gate: 'PASS',
  status_reason: 'ok',
  reviewer: 'QA Story Agent',
  updated: '2026-06-09T00:00:00Z',
  top_issues: [],
  waiver: { active: false, reason: null, approved_by: null },
  quality_score: 100,
  evidence: { tests_reviewed: 1, risks_identified: 0, trace: { ac_covered: [1], ac_gaps: [] } },
  nfr_validation: {
    security: { status: 'PASS', notes: '' },
    performance: { status: 'PASS', notes: '' },
    reliability: { status: 'PASS', notes: '' },
    maintainability: { status: 'PASS', notes: '' },
  },
};

/** Capture the file path + contents the writer was called with, without touching disk. */
function captureWriter() {
  const calls: { file: string; contents: string }[] = [];
  const writer: FileWriter = (file, contents) => calls.push({ file, contents });
  return { calls, writer };
}

test('writeGateFile: no existing gates → num 1, canonical name', () => {
  const { calls, writer } = captureWriter();
  const r = writeGateFile({
    storyDirAbs: '/clone/stories/story.9.3',
    epic: '9',
    story: '3',
    name: 'qa-story-agent',
    gate,
    dirReader: () => [], // empty dir → no prior gates
    writer,
  });
  assert.equal(r.num, 1);
  assert.equal(r.gateFile, 'story.9.3.gate.1.qa-story-agent.yml');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].file, '/clone/stories/story.9.3/story.9.3.gate.1.qa-story-agent.yml');
});

test('writeGateFile: existing gate.2 → next num is 3', () => {
  const { calls, writer } = captureWriter();
  const r = writeGateFile({
    storyDirAbs: '/clone/stories/story.9.3',
    epic: '9',
    story: '3',
    name: 'rerun',
    gate,
    dirReader: () => [
      'story.9.3.gate.1.first.yml',
      'story.9.3.gate.2.second.yml',
      'story.9.3.qa.1.first.md',
    ],
    writer,
  });
  assert.equal(r.num, 3);
  assert.equal(r.gateFile, 'story.9.3.gate.3.rerun.yml');
  assert.equal(calls[0].file.endsWith('story.9.3.gate.3.rerun.yml'), true);
});

test('writeGateFile: written contents equal serializeGateYaml(gate)', () => {
  const { calls, writer } = captureWriter();
  writeGateFile({
    storyDirAbs: '/clone/d',
    epic: '9',
    story: '3',
    name: 'x',
    gate,
    dirReader: () => [],
    writer,
  });
  assert.equal(calls[0].contents, serializeGateYaml(gate));
});

test("writeGateFile: ignores other stories' gates when resolving num", () => {
  const { calls, writer } = captureWriter();
  const r = writeGateFile({
    storyDirAbs: '/clone/d',
    epic: '9',
    story: '3',
    name: 'x',
    gate,
    dirReader: () => ['story.9.2.gate.5.other.yml', 'story.10.1.gate.9.other.yml'],
    writer,
  });
  assert.equal(r.num, 1); // none match epic 9 story 3
  assert.equal(calls[0].file.endsWith('story.9.3.gate.1.x.yml'), true);
});
