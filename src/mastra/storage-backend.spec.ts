import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MastraCompositeStore } from '@mastra/core/storage';
import {
  resolveStorageBackend,
  createCompositeStorage,
  type StorageBackend,
} from './storage-backend.ts';

// resolveStorageBackend mirrors resolveProvider (sandbox.ts): explicit arg → env → 'local' default.
// The default is the contract this task pins — an unconfigured runtime must resolve to 'local'.

test('resolveStorageBackend defaults to local when SYNTACT_STORAGE_BACKEND is unset', () => {
  const prev = process.env.SYNTACT_STORAGE_BACKEND;
  delete process.env.SYNTACT_STORAGE_BACKEND;
  try {
    assert.equal(resolveStorageBackend(), 'local');
  } finally {
    if (prev === undefined) delete process.env.SYNTACT_STORAGE_BACKEND;
    else process.env.SYNTACT_STORAGE_BACKEND = prev;
  }
});

test('resolveStorageBackend reads SYNTACT_STORAGE_BACKEND when set', () => {
  const prev = process.env.SYNTACT_STORAGE_BACKEND;
  process.env.SYNTACT_STORAGE_BACKEND = 'postgres';
  try {
    assert.equal(resolveStorageBackend(), 'postgres');
  } finally {
    if (prev === undefined) delete process.env.SYNTACT_STORAGE_BACKEND;
    else process.env.SYNTACT_STORAGE_BACKEND = prev;
  }
});

test('resolveStorageBackend — explicit arg overrides both env and default', () => {
  const prev = process.env.SYNTACT_STORAGE_BACKEND;
  process.env.SYNTACT_STORAGE_BACKEND = 'postgres';
  try {
    assert.equal(resolveStorageBackend('local'), 'local');
    assert.equal(resolveStorageBackend('redis' as StorageBackend), 'redis');
  } finally {
    if (prev === undefined) delete process.env.SYNTACT_STORAGE_BACKEND;
    else process.env.SYNTACT_STORAGE_BACKEND = prev;
  }
});

test('createCompositeStorage — local branch builds the current MastraCompositeStore unchanged', () => {
  const prev = process.env.SYNTACT_STORAGE_BACKEND;
  delete process.env.SYNTACT_STORAGE_BACKEND;
  try {
    const store = createCompositeStorage();
    assert.ok(store instanceof MastraCompositeStore);
    // Pin the load-bearing construction invariant (not just the type): the composite id, and that the
    // `default` domain is LibSQL-backed while the `observability` domain is DuckDB-backed. The store's
    // url/path (`file:./mastra.db` / `./observability.duckdb`) are not publicly readable, so we assert
    // the composite id + the per-domain backend engine — which is what a regression (wrong engine, or a
    // dropped observability domain) would break.
    const s = store as unknown as { id: string; stores: Record<string, { constructor: { name: string } }> };
    assert.equal(s.id, 'composite-storage');
    // A default-backed domain (memory/workflows/scores/agents all bind to the LibSQL `default`).
    assert.match(s.stores.memory.constructor.name, /LibSQL/);
    // The observability domain binds to the DuckDB store.
    assert.match(s.stores.observability.constructor.name, /DuckDB/);
  } finally {
    if (prev === undefined) delete process.env.SYNTACT_STORAGE_BACKEND;
    else process.env.SYNTACT_STORAGE_BACKEND = prev;
  }
});

test('createCompositeStorage — a non-local durable backend throws an actionable error (not a silent local fallback)', () => {
  assert.throws(
    () => createCompositeStorage({ backend: 'postgres' }),
    /not wired in this build/,
  );
});
