import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveLogFormat,
  resolveLogLevel,
  resolveLoggerOptions,
  bindRunLogger,
  type MinimalLogger,
} from './logging.ts';

// ─── resolveLogFormat: explicit LOG_FORMAT → NODE_ENV=production → pretty default ─────────────────────

test('resolveLogFormat defaults to pretty when nothing is set (unconfigured dev runtime)', () => {
  assert.equal(resolveLogFormat({}), 'pretty');
});

test('resolveLogFormat returns json when NODE_ENV=production and LOG_FORMAT unset', () => {
  assert.equal(resolveLogFormat({ NODE_ENV: 'production' }), 'json');
});

test('resolveLogFormat honours explicit LOG_FORMAT=json', () => {
  assert.equal(resolveLogFormat({ LOG_FORMAT: 'json' }), 'json');
});

test('resolveLogFormat LOG_FORMAT=pretty forces pretty even under NODE_ENV=production (documented rollback)', () => {
  assert.equal(resolveLogFormat({ LOG_FORMAT: 'pretty', NODE_ENV: 'production' }), 'pretty');
});

test('resolveLogFormat is case/whitespace-insensitive on LOG_FORMAT', () => {
  assert.equal(resolveLogFormat({ LOG_FORMAT: '  JSON ' }), 'json');
  assert.equal(resolveLogFormat({ LOG_FORMAT: 'Pretty' }), 'pretty');
});

test('resolveLogFormat ignores an unrecognised LOG_FORMAT and falls through to NODE_ENV', () => {
  assert.equal(resolveLogFormat({ LOG_FORMAT: 'xml' }), 'pretty');
  assert.equal(resolveLogFormat({ LOG_FORMAT: 'xml', NODE_ENV: 'production' }), 'json');
});

// ─── resolveLogLevel: LOG_LEVEL → info default ───────────────────────────────────────────────────────

test('resolveLogLevel defaults to info when unset', () => {
  assert.equal(resolveLogLevel({}), 'info');
});

test('resolveLogLevel reads LOG_LEVEL when set', () => {
  assert.equal(resolveLogLevel({ LOG_LEVEL: 'debug' }), 'debug');
});

test('resolveLogLevel falls back to info on blank LOG_LEVEL', () => {
  assert.equal(resolveLogLevel({ LOG_LEVEL: '   ' }), 'info');
});

test('resolveLogLevel falls back to info on an INVALID non-empty level (would crash pino at boot)', () => {
  // Regression guard for BUG-3: an unrecognised level must NOT reach pino (it throws `unknown level`).
  assert.equal(resolveLogLevel({ LOG_LEVEL: 'warning' }), 'info');
  assert.equal(resolveLogLevel({ LOG_LEVEL: 'verbose' }), 'info');
});

test('resolveLogLevel accepts all valid levels case-insensitively (incl. silent)', () => {
  assert.equal(resolveLogLevel({ LOG_LEVEL: 'DEBUG' }), 'debug');
  assert.equal(resolveLogLevel({ LOG_LEVEL: 'Warn' }), 'warn');
  assert.equal(resolveLogLevel({ LOG_LEVEL: 'silent' }), 'silent');
});

// ─── resolveLoggerOptions: the {prettyPrint, level} slice index.ts spreads ────────────────────────────

test('resolveLoggerOptions maps pretty→prettyPrint:true and default level', () => {
  assert.deepEqual(resolveLoggerOptions({}), { prettyPrint: true, level: 'info' });
});

test('resolveLoggerOptions maps production→prettyPrint:false (JSON) and honours LOG_LEVEL', () => {
  assert.deepEqual(resolveLoggerOptions({ NODE_ENV: 'production', LOG_LEVEL: 'warn' }), {
    prettyPrint: false,
    level: 'warn',
  });
});

// ─── bindRunLogger: runId child binding ──────────────────────────────────────────────────────────────

/** A fake PinoLogger-shaped logger that records the last child() bindings and every info() call. */
function makeFakeLogger() {
  const calls: { level: string; message: string; args?: Record<string, unknown> }[] = [];
  let lastBindings: Record<string, unknown> | undefined;
  const make = (
    bindings?: Record<string, unknown>,
  ): MinimalLogger & {
    child(b: Record<string, unknown>): MinimalLogger;
  } => ({
    debug: (m, a) => calls.push({ level: 'debug', message: m, args: a }),
    info: (m, a) => calls.push({ level: 'info', message: m, args: { ...bindings, ...a } }),
    warn: (m, a) => calls.push({ level: 'warn', message: m, args: a }),
    error: (m, a) => calls.push({ level: 'error', message: m, args: a }),
    child(b: Record<string, unknown>) {
      lastBindings = b;
      return make({ ...bindings, ...b });
    },
  });
  return { logger: make(), calls, getLastBindings: () => lastBindings };
}

test('bindRunLogger stamps runId via child() when runId is present', () => {
  const { logger, calls, getLastBindings } = makeFakeLogger();
  const bound = bindRunLogger(logger, 'run-abc123');
  bound.info('pipeline finished');
  assert.deepEqual(getLastBindings(), { runId: 'run-abc123' });
  assert.equal(calls[0]?.args?.runId, 'run-abc123');
});

test('bindRunLogger returns the base logger unchanged when runId is null (early-crash run)', () => {
  const { logger, getLastBindings } = makeFakeLogger();
  const bound = bindRunLogger(logger, null);
  assert.equal(bound, logger); // same reference — no child spawned
  assert.equal(getLastBindings(), undefined);
});

test('bindRunLogger returns the base logger unchanged when runId is empty string', () => {
  const { logger } = makeFakeLogger();
  assert.equal(bindRunLogger(logger, ''), logger);
});

test('bindRunLogger degrades to the base logger when the logger has no child() (non-Pino)', () => {
  const calls: string[] = [];
  const childless: MinimalLogger = {
    debug: () => {},
    info: (m) => calls.push(m),
    warn: () => {},
    error: () => {},
  };
  const bound = bindRunLogger(childless, 'run-xyz');
  assert.equal(bound, childless); // no throw, same reference
  bound.info('still logs');
  assert.deepEqual(calls, ['still logs']);
});
