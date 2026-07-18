import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CLARIFICATION_REQUEST_MARKER } from './clarification-surface.ts';
import { makeClarificationOnSuspend } from './clarification-transport.ts';
import type { PendingApproval } from './approval-decision';
import type { TrackerAdapter } from '../tracker/tracker-adapter';
import type { postIssueCommentHook, postPRCommentHook } from '../tracker/tracker-hooks';

/**
 * Task 31 — strip-types-safe unit spec for the shared clarification `onSuspend` factory. Verifies the
 * PR-vs-issue branch, the marker, and that the body is rendered via task.30's renderer (questions present).
 * Runs under `node --experimental-strip-types --test` — only value imports are the pure transport +
 * surface modules; the adapter and the two posting hooks are stubbed.
 */

const adapter = {} as TrackerAdapter; // opaque to the factory — it only forwards it to the hooks

const pending = (gate: string): PendingApproval => ({
  gate,
  requestedAt: '2026-06-24T00:00:00.000Z',
  payload: {
    gate,
    questionCount: 1,
    batches: [
      {
        question: 'Is the FOO severity HIGH or MEDIUM?',
        header: 'Severity',
        options: [
          { label: 'HIGH', description: 'Block the gate' },
          { label: 'MEDIUM', description: 'Allow with note' },
        ],
      },
    ],
  },
});

describe('makeClarificationOnSuspend', () => {
  it('posts a PR comment with the marker + rendered questions when a PR URL is present', async () => {
    const prCalls: Array<{ pr: { url: string }; marker: string; body: string }> = [];
    const issueCalls: Array<{ issueRef: string; marker: string; body: string }> = [];
    const postPRComment = ((_a, _l, args) => {
      prCalls.push(args);
      return Promise.resolve();
    }) as typeof postPRCommentHook;
    const postIssueComment = ((_a, _l, args) => {
      issueCalls.push(args);
      return Promise.resolve();
    }) as typeof postIssueCommentHook;

    const onSuspend = makeClarificationOnSuspend(
      { prUrl: 'https://example.test/pr/7', issueRef: 'ORG/repo#7' },
      { adapter, postPRComment, postIssueComment, resumeLabel: 'Answer before proceeding' },
    );
    await onSuspend(pending('qa-clarifications'));

    assert.equal(prCalls.length, 1, 'exactly one PR comment posted');
    assert.equal(issueCalls.length, 0, 'no issue comment posted when a PR exists');
    assert.equal(prCalls[0].pr.url, 'https://example.test/pr/7');
    assert.equal(prCalls[0].marker, CLARIFICATION_REQUEST_MARKER);
    assert.ok(
      prCalls[0].body.startsWith(CLARIFICATION_REQUEST_MARKER),
      'body leads with the marker',
    );
    assert.match(
      prCalls[0].body,
      /Is the FOO severity HIGH or MEDIUM\?/,
      'body carries the question',
    );
    assert.match(prCalls[0].body, /Answer before proceeding/, 'body carries the resume label');
  });

  it('falls back to an issue comment against the linked issue ref when no PR URL is present', async () => {
    const prCalls: unknown[] = [];
    const issueCalls: Array<{ issueRef: string; marker: string; body: string }> = [];
    const postPRComment = ((_a, _l, args) => {
      prCalls.push(args);
      return Promise.resolve();
    }) as typeof postPRCommentHook;
    const postIssueComment = ((_a, _l, args) => {
      issueCalls.push(args);
      return Promise.resolve();
    }) as typeof postIssueCommentHook;

    const onSuspend = makeClarificationOnSuspend(
      { prUrl: undefined, issueRef: 'ORG/repo#42' },
      { adapter, postPRComment, postIssueComment },
    );
    await onSuspend(pending('review-clarifications'));

    assert.equal(prCalls.length, 0, 'no PR comment posted without a PR URL');
    assert.equal(issueCalls.length, 1, 'exactly one issue comment posted');
    assert.equal(issueCalls[0].issueRef, 'ORG/repo#42');
    assert.equal(issueCalls[0].marker, CLARIFICATION_REQUEST_MARKER);
    assert.match(issueCalls[0].body, /Is the FOO severity HIGH or MEDIUM\?/);
  });

  it('coerces a missing issue ref to an empty string (never fabricates an issue number)', async () => {
    const issueCalls: Array<{ issueRef: string; marker: string; body: string }> = [];
    const postPRComment = (() => Promise.resolve()) as typeof postPRCommentHook;
    const postIssueComment = ((_a, _l, args) => {
      issueCalls.push(args);
      return Promise.resolve();
    }) as typeof postIssueCommentHook;

    const onSuspend = makeClarificationOnSuspend(
      { prUrl: null, issueRef: null },
      { adapter, postPRComment, postIssueComment },
    );
    await onSuspend(pending('review-clarifications'));

    assert.equal(issueCalls.length, 1);
    assert.equal(issueCalls[0].issueRef, '', 'null issue ref becomes "" — no bogus number');
  });
});
