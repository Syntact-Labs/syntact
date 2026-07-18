import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cloneRepo, assertDocsTree, ProvisionError } from './provision.ts';
import { toAuthenticatedUrl, type GitCredential } from '../tracker/auth/git-auth.ts';

const tmp = mkdtempSync(path.join(os.tmpdir(), 'syntact-fixt-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

function seedRepo(name: string, withDocs: boolean): string {
  const dir = path.join(tmp, name);
  mkdirSync(dir, { recursive: true });
  const git = (args: string[]) => execFileSync('git', args, { cwd: dir });
  git(['init', '-b', 'develop']);
  git(['config', 'user.email', 't@t.dev']);
  git(['config', 'user.name', 'T']);
  if (withDocs) {
    mkdirSync(path.join(dir, 'docs'));
    writeFileSync(path.join(dir, 'docs', 'README.md'), '# docs');
  }
  writeFileSync(path.join(dir, 'file.txt'), 'x');
  git(['add', '-A']);
  git(['commit', '-m', 'seed']);
  return `file://${dir}`;
}

test('clone with docs/ resolves workingDir and passes assertDocsTree', async () => {
  const url = seedRepo('src-docs', true);
  const workingDir = path.join(tmp, 'clone-docs', 'run-1');
  await cloneRepo({ repoUrl: url, baseBranch: 'develop', workingDir });
  assert.ok(existsSync(workingDir));
  await assertDocsTree(workingDir);
});

test('clone without docs/ → assertDocsTree throws ProvisionError', async () => {
  const url = seedRepo('src-nodocs', false);
  const workingDir = path.join(tmp, 'clone-nodocs', 'run-1');
  await cloneRepo({ repoUrl: url, baseBranch: 'develop', workingDir });
  await assert.rejects(() => assertDocsTree(workingDir), ProvisionError);
});

test('bad clone path → cloneRepo throws ProvisionError', async () => {
  await assert.rejects(
    () =>
      cloneRepo({
        repoUrl: 'file:///no/such/repo',
        baseBranch: 'develop',
        workingDir: path.join(tmp, 'x', 'run'),
      }),
    ProvisionError,
  );
});

test('assertDocsTree rejects when docs exists as a file, not a directory', async () => {
  const dir = path.join(tmp, 'docs-as-file');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'docs'), 'not a dir');
  await assert.rejects(() => assertDocsTree(dir), ProvisionError);
});

// ── Story 6.4: credentialed clone consumption (IV1) — spy git runner, no network ──────────
const FIXTURE_CRED: GitCredential = {
  scheme: 'https',
  username: 'x-access-token',
  token: 'tkn-123',
};

test('IV1: a credentialed clone passes the authenticated URL (toAuthenticatedUrl) to git', async () => {
  const repoUrl = 'https://github.com/o/r.git';
  let received: string[] | undefined;
  const spy = async (args: string[]) => {
    received = args;
  };
  await cloneRepo({
    repoUrl,
    baseBranch: 'develop',
    workingDir: path.join(tmp, 'authed', 'run-1'),
    credential: FIXTURE_CRED,
    runGit: spy,
  });
  assert.ok(received, 'spy git runner was invoked');
  // The clone URL given to git MUST equal the canonical shaper's output — proves provision's
  // inline builder cannot drift from tools/.../git-auth.toAuthenticatedUrl.
  assert.ok(received.includes(toAuthenticatedUrl(repoUrl, FIXTURE_CRED)));
  // And it must carry the token (authenticated), not the bare URL.
  assert.ok(received.some((a) => a.includes('tkn-123')));
  assert.ok(!received.includes(repoUrl));
});

test('IV1: without a credential the clone uses the bare repoUrl (6.2 backward-compatible)', async () => {
  const repoUrl = 'https://github.com/o/r.git';
  let received: string[] | undefined;
  const spy = async (args: string[]) => {
    received = args;
  };
  await cloneRepo({
    repoUrl,
    baseBranch: 'develop',
    workingDir: path.join(tmp, 'unauthed', 'run-1'),
    runGit: spy,
  });
  assert.ok(received, 'spy git runner was invoked');
  assert.ok(received.includes(repoUrl), 'bare repoUrl used when no credential supplied');
  assert.ok(!received.some((a) => a.includes('@github.com')), 'no credential embedded');
});

test('IV1: a failed credentialed clone redacts the token from the ProvisionError', async () => {
  const repoUrl = 'https://github.com/o/r.git';
  const failingRunner = async () => {
    // Simulate git echoing the secret-bearing remote URL in its error output.
    throw new Error(`fatal: could not read ${toAuthenticatedUrl(repoUrl, FIXTURE_CRED)}`);
  };
  await assert.rejects(
    () =>
      cloneRepo({
        repoUrl,
        baseBranch: 'develop',
        workingDir: path.join(tmp, 'authed-fail', 'run-1'),
        credential: FIXTURE_CRED,
        runGit: failingRunner,
      }),
    (err: unknown) => {
      assert.ok(err instanceof ProvisionError);
      assert.ok(!err.message.includes('tkn-123'), 'token must be scrubbed from the error');
      assert.match(err.message, /\*\*\*/);
      return true;
    },
  );
});
