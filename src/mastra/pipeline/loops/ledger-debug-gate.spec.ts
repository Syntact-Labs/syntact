import { test } from 'node:test';
import assert from 'node:assert/strict';
// `.ts` extension required under the strip-types runner (resolver does not add extensions).
import { isLedgerDebugBuild, resolveLedgerDebugCaptureDir } from './ledger-debug-gate.ts';

// isLedgerDebugBuild — the flag defaults ON outside production, OFF only for production builds.
test('isLedgerDebugBuild: production → false', () => {
  assert.equal(isLedgerDebugBuild('production'), false);
});

test('isLedgerDebugBuild: development → true', () => {
  assert.equal(isLedgerDebugBuild('development'), true);
});

test('isLedgerDebugBuild: test → true', () => {
  assert.equal(isLedgerDebugBuild('test'), true);
});

test('isLedgerDebugBuild: unset (undefined) → true (default on)', () => {
  assert.equal(isLedgerDebugBuild(undefined), true);
});

// resolveLedgerDebugCaptureDir — capture runs only when a dir is set AND the flag is on.

// Flag OFF (production) even though QA_LEDGER_DEBUG_DIR is set → capture skipped. This is the
// production foot-gun the task closes: the seam is inert by default in a production build.
test('resolveLedgerDebugCaptureDir: dir set + production → undefined (inert in production)', () => {
  assert.equal(resolveLedgerDebugCaptureDir('/tmp/ledger-debug', 'production'), undefined);
});

// Flag ON (development) + dir set → capture runs, returns the dir (task.99 workflow preserved).
test('resolveLedgerDebugCaptureDir: dir set + development → the dir', () => {
  assert.equal(
    resolveLedgerDebugCaptureDir('/tmp/ledger-debug', 'development'),
    '/tmp/ledger-debug',
  );
});

// Flag ON by default (NODE_ENV unset) + dir set → capture runs — the task.99 harness case.
test('resolveLedgerDebugCaptureDir: dir set + NODE_ENV unset → the dir (default on)', () => {
  assert.equal(resolveLedgerDebugCaptureDir('/tmp/ledger-debug', undefined), '/tmp/ledger-debug');
});

// No dir configured → capture skipped regardless of build (unchanged from task.99 default).
test('resolveLedgerDebugCaptureDir: no dir + development → undefined', () => {
  assert.equal(resolveLedgerDebugCaptureDir(undefined, 'development'), undefined);
});

test('resolveLedgerDebugCaptureDir: empty-string dir → undefined', () => {
  assert.equal(resolveLedgerDebugCaptureDir('', 'development'), undefined);
});
