import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Finding } from '../../src/mastra/evals/finding.ts';
import { contextLineFor, parseStubArgs, renderTaskStub } from './findings-to-task-stub.ts';

const HIGH: Finding = {
  scenario: 'happy',
  variant: 'file',
  field: 'terminalReason',
  stage: 'commit',
  expected: 'completed',
  actual: 'non-acceptance',
  severity: 'high',
  frameworkSha: 'abc1234',
};
const MEDIUM: Finding = {
  scenario: 'happy',
  variant: 'file',
  field: 'lastQaGate',
  expected: 'PASS',
  actual: 'FAIL',
  severity: 'medium',
  frameworkSha: 'abc1234',
};

describe('renderTaskStub', () => {
  it('produces a well-formed task-doc stub with pre-filled frontmatter', () => {
    const md = renderTaskStub('happy', [HIGH, MEDIUM], {
      generatedFrom: 'happy.json',
      date: '2026-07-02',
    });
    // Frontmatter block present with advisory-safe defaults.
    assert.match(md, /^---\n/);
    assert.match(md, /status: planned/);
    assert.match(md, /github_issue: null/);
    assert.match(md, /created: 2026-07-02/);
    assert.match(md, /risk_level: low/);
    // Required task sections.
    assert.match(md, /## 1\. Overview/);
    assert.match(md, /## 2\. Motivation/);
    assert.match(md, /## 3\. Regressed fields/);
    assert.match(md, /## 9\. Success Criteria/);
  });

  it('escalates priority to the top severity in the group (high ⇒ High)', () => {
    assert.match(renderTaskStub('happy', [HIGH, MEDIUM]), /priority: High/);
    assert.match(renderTaskStub('m', [MEDIUM]), /priority: Medium/);
  });

  it('renders each finding as a bullet, showing stage only when present', () => {
    const md = renderTaskStub('happy', [HIGH, MEDIUM]);
    assert.match(
      md,
      /`terminalReason` \(stage: commit\) — expected "completed", got "non-acceptance" _\[high\]_/,
    );
    // lastQaGate has no stage ⇒ no "(stage: …)" segment on its line.
    assert.match(md, /`lastQaGate` — expected "PASS", got "FAIL" _\[medium\]_/);
    assert.doesNotMatch(md, /`lastQaGate` \(stage:/);
  });

  it('names the framework SHA and scenario/variant in the body', () => {
    const md = renderTaskStub('happy', [HIGH]);
    assert.match(md, /abc1234/);
    assert.match(md, /scenario \*\*happy\*\*/);
    assert.match(md, /variant \*\*file\*\*/);
  });

  it('embeds an advisory warning that nothing was registered', () => {
    const md = renderTaskStub('happy', [HIGH]);
    assert.match(md, /Advisory draft/);
    assert.match(md, /NOT registered/);
    assert.match(md, /task-registry\.md/);
  });

  it('handles non-string expected/actual (boolean) without throwing', () => {
    const boolFinding: Finding = {
      scenario: 'x',
      variant: 'live',
      field: 'accepted',
      expected: true,
      actual: false,
      severity: 'high',
      frameworkSha: 'deadbee',
    };
    const md = renderTaskStub('x', [boolFinding]);
    assert.match(md, /`accepted` — expected true, got false _\[high\]_/);
  });

  it('embeds live-run trend context in Motivation when contextLine is supplied (task.72)', () => {
    const line = 'scenario "happy": 4 live run(s), accept-rate 75%, duration trend up';
    const md = renderTaskStub('happy', [HIGH], { contextLine: line });
    assert.match(md, /## 2\. Motivation/);
    assert.match(
      md,
      /> \*\*Live-run trend context:\*\* scenario "happy": 4 live run\(s\), accept-rate 75%/,
    );
  });

  it('omits the trend-context blockquote when no contextLine is given', () => {
    assert.doesNotMatch(renderTaskStub('happy', [HIGH]), /Live-run trend context/);
  });

  it('task.86 — renders the terminal gate reason section when findings carry a gateReason', () => {
    const withReason: Finding = {
      ...HIGH,
      gateReason: {
        verdict: 'CONCERNS',
        issueCount: 2,
        topFindings: ['missing edge-case test', 'rename ambiguous var'],
        severities: { low: 1, medium: 1 },
        cosmetic: false,
      },
    };
    const md = renderTaskStub('happy', [withReason]);
    assert.match(md, /## Terminal gate reason/);
    assert.match(md, /returned \*\*CONCERNS\*\* \(substantive\) with \*\*2 issue\(s\)\*\*/);
    assert.match(md, /severities: low: 1, medium: 1/);
    assert.match(md, /- missing edge-case test/);
  });

  it('task.86 — omits the gate-reason section when no finding carries a gateReason', () => {
    assert.doesNotMatch(renderTaskStub('happy', [HIGH]), /## Terminal gate reason/);
  });

  it('task.96 — de-dups repeated topFindings (a finding listed twice appears once)', () => {
    const withDupes: Finding = {
      ...HIGH,
      gateReason: {
        verdict: 'FAIL',
        issueCount: 3,
        // `handleSubmit` appears twice — the observed QA topFindings de-dup nit.
        topFindings: ['handleSubmit null-check', 'handleSubmit null-check', 'rename var'],
        severities: { high: 1 },
        cosmetic: false,
      },
    };
    const md = renderTaskStub('happy', [withDupes]);
    // The duplicated bullet is rendered exactly once.
    const occurrences = md.split('- handleSubmit null-check').length - 1;
    assert.equal(occurrences, 1);
    assert.match(md, /- rename var/);
  });

  it('task.96 — an infra-terminated run is labelled INCONCLUSIVE, NOT a substantive gate verdict', () => {
    // The stale (cycle-2) substantive gateReason is present but must NOT be rendered as the terminal cause.
    const infra: Finding = {
      ...HIGH,
      field: 'terminalReason',
      expected: 'completed',
      actual: 'infra-error',
      gateReason: {
        verdict: 'FAIL',
        issueCount: 1,
        topFindings: ['handleSubmit code finding'],
        severities: { high: 1 },
        cosmetic: false,
      },
    };
    const md = renderTaskStub('happy', [infra]);
    // Relabelled as infra-error / inconclusive.
    assert.match(md, /## Terminal reason — infra-error \(INCONCLUSIVE\)/);
    assert.match(md, /Re-run when connectivity is restored/);
    // The stale substantive verdict + its code finding are NOT surfaced as the terminal reason.
    assert.doesNotMatch(md, /The QA gate returned \*\*FAIL\*\*/);
    assert.doesNotMatch(md, /handleSubmit code finding/);
  });

  it('task.96 — infra detection tolerates a dotted field path (stable.terminalReason)', () => {
    const infraDotted: Finding = {
      ...HIGH,
      field: 'stable.terminalReason',
      expected: 'completed',
      actual: 'infra-error',
    };
    assert.match(
      renderTaskStub('happy', [infraDotted]),
      /## Terminal reason — infra-error \(INCONCLUSIVE\)/,
    );
  });
});

describe('parseStubArgs', () => {
  it('parses --context <path> (space and = forms)', () => {
    assert.equal(parseStubArgs(['node', 'x', '--context', 'r.json']).contextPath, 'r.json');
    assert.equal(parseStubArgs(['node', 'x', '--context=r.json']).contextPath, 'r.json');
    assert.equal(parseStubArgs(['node', 'x']).contextPath, null);
  });

  it('throws on unknown flags and on a missing --context value', () => {
    assert.throws(() => parseStubArgs(['node', 'x', '--nope']), /Unknown flag/);
    assert.throws(() => parseStubArgs(['node', 'x', '--context']), /requires a path/);
  });
});

describe('contextLineFor', () => {
  const report = {
    scenarios: [
      {
        scenario: 'happy',
        runCount: 4,
        acceptRate: 0.75,
        duration: { trend: 'up' },
        tokens: { trend: 'flat' },
      },
    ],
  };

  it('formats the accept-rate + trend line for a matching scenario', () => {
    const line = contextLineFor('happy', report);
    assert.match(
      line ?? '',
      /4 live run\(s\), accept-rate 75%, duration trend up, tokens trend flat/,
    );
  });

  it('returns undefined when the scenario is absent', () => {
    assert.equal(contextLineFor('missing', report), undefined);
  });
});
