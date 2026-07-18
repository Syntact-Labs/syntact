/**
 * Verification harness for Task 28 — workspace skill-discovery tools.
 *
 * NOT a `.spec.ts` (it imports `@mastra/core/workspace`, outside the strip-types-safe set, and drives a
 * REAL Mastra `Workspace` + `WorkspaceSkills` over a real filesystem against a temp clone). Run it via:
 *
 *     npm run harness                                  # node --import tsx --test "src/**\/*.harness.ts"
 *     node --import tsx --test src/mastra/pipeline/tools/skill-tools.harness.ts
 *
 * It exercises the PRODUCTION per-run workspace seam (`createRunWorkspace` with `skills: ['.agents/skills']`)
 * + the PRODUCTION skill resolution the tools use (`resolveRunSkills` → `adaptWorkspaceSkills` → the
 * `skill-ops` helpers), end-to-end and OFFLINE. Like `file-edit-tools.harness.ts`, it drives the
 * resolve+adapter+ops seam directly rather than the thin `createTool` execute wrapper (whose typed
 * signature is owned by the agent runtime):
 *   - IV1: [local] list discovers a `.agents/skills/<name>/SKILL.md` committed in the clone.
 *   - IV2: [local] get loads the skill's full SKILL.md body (Mastra `instructions` → `content`).
 *   - IV3: [local] read pulls a `references/…` text file from the skill.
 *   - IV4: [local] a clone with NO `.agents/skills/` lists nothing and never throws (safe-by-default).
 *   - IV5: [local] get on a missing skill returns null; an unsupported file path is rejected.
 *   - IV6: [remote-stub] the skills interface resolves provider-agnostically; discovery degrades to an
 *          empty list WITHOUT throwing because the offline stub fs has no `readdir` (a real remote fs
 *          provider implements it, at which point remote discovery matches local — no tool change).
 *   - IV7–IV8: [local] Task 29 baseline layering (baseline fallback; repo shadows same-named baseline).
 *   - IV9–IV10: [local] task.77 trust boundary — untrusted run omits the repo provider (baseline-only);
 *          trusted run delimits repo skill bodies + reference files in per-run boundary tokens.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { RequestContext } from '@mastra/core/request-context';
import { createRunSandbox, type SandboxProvider } from '../workspace/sandbox';
import { createRunWorkspace } from '../workspace/workspace';
import { resolveRunSkills } from './skill-tools';
import { getBaselineSkillProvider, resetBaselineSkillProviderForTest } from './skill-baseline';
import { listSkills, getSkill, readSkillFile } from './skill-ops';

/**
 * Task 29 — pin the baseline provider to a controlled dir for the WHOLE harness, so the always-appended
 * baseline (resolveRunSkills now returns `[repo, baseline]`) is deterministic instead of picking up the
 * real `src/mastra/skills/`. The Task 28 vectors (IV1–IV6) use an EMPTY baseline dir so the baseline
 * contributes nothing and their original semantics hold (one repo provider's worth of skills, plus an
 * empty baseline); IV7–IV8 re-point the env at a POPULATED fixture and reset the singleton.
 */
const EMPTY_BASELINE_DIR = mkdtempSync(path.join(os.tmpdir(), 'task29-baseline-empty-'));
process.env.SYNTACT_SKILL_BASELINE_DIR = EMPTY_BASELINE_DIR;
resetBaselineSkillProviderForTest();

/** Seed a baseline skills root with one `<name>/SKILL.md` per entry; returns the dir. */
function seedBaselineRepo(skills: Record<string, string>): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'task29-baseline-'));
  for (const [name, body] of Object.entries(skills)) {
    const skillDir = path.join(dir, name);
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(path.join(skillDir, 'SKILL.md'), body);
  }
  return dir;
}

/** Point the baseline singleton at `dir` (or the shared empty dir) and clear its cache. */
function useBaselineDir(dir: string): void {
  process.env.SYNTACT_SKILL_BASELINE_DIR = dir;
  resetBaselineSkillProviderForTest();
}

const SKILL_MD = `---
name: demo
description: Demo build conventions for the harness clone
---

# Demo Skill

Run \`npm test\` before committing. Use the workspace file-edit tools, never host child_process.
`;

const NOTES_MD = `# Demo notes

Prefer surgical edits over rewrites.
`;

/** Seed a clone with one `.agents/skills/demo` skill (+ a references file). */
function seedSkillRepo(): string {
  const workingDir = mkdtempSync(path.join(os.tmpdir(), 'task28-skills-'));
  const skillDir = path.join(workingDir, '.agents/skills/demo');
  mkdirSync(path.join(skillDir, 'references'), { recursive: true });
  writeFileSync(path.join(skillDir, 'SKILL.md'), SKILL_MD);
  writeFileSync(path.join(skillDir, 'references/notes.md'), NOTES_MD);
  return workingDir;
}

/**
 * A minimal requestContext that surfaces the per-run workspace under the 'workspace' key, plus the
 * task.77 trust signals (`skillTrust`, `skillNonce`) bind-sandbox-step seeds in production. Defaults to
 * the TRUSTED tier so the pre-task.77 vectors (IV1–IV8), which expect the repo provider present, keep
 * their original semantics; IV9/IV10 pass explicit opts.
 */
function fakeRequestContext(
  workspace: unknown,
  opts: { skillTrust?: string; skillNonce?: string } = {},
): RequestContext {
  return {
    get: (k: string) =>
      k === 'workspace'
        ? workspace
        : k === 'skillTrust'
          ? opts.skillTrust
          : k === 'skillNonce'
            ? opts.skillNonce
            : undefined,
    set: () => {},
  } as unknown as RequestContext;
}

async function withWorkspace(
  workingDir: string,
  provider: SandboxProvider,
  fn: (requestContext: RequestContext) => Promise<void>,
  // task.77 — default trusted (no nonce) so IV1–IV8 keep the repo provider present with verbatim bodies.
  trust: { skillTrust?: string; skillNonce?: string } = { skillTrust: 'trusted' },
): Promise<void> {
  const sandbox = createRunSandbox({ workingDir, provider });
  await sandbox.start?.();
  const workspace = createRunWorkspace({ workingDir, sandbox });
  await workspace.init();
  try {
    await fn(fakeRequestContext(workspace, trust));
  } finally {
    await workspace.destroy?.();
    await sandbox.stop?.();
  }
}

// ── local provider — full discovery, load, and read (the trusted-local default path) ──
test('[local] IV1–IV3: discover, load, and read a repo skill', async () => {
  const workingDir = seedSkillRepo();
  try {
    await withWorkspace(workingDir, 'local', async (requestContext) => {
      const providers = await resolveRunSkills(requestContext);
      assert.equal(
        providers.length,
        2,
        'repo provider + always-appended baseline provider (Task 29)',
      );

      // IV1 — list discovers the committed skill (baseline is empty here, contributes nothing)
      const skills = await listSkills(providers);
      assert.equal(skills.length, 1, 'IV1: only the repo skill (empty baseline adds none)');
      const demo = skills.find((s) => s.name === 'demo');
      assert.ok(demo, 'IV1: demo skill discovered via list');
      assert.match(demo!.description ?? '', /Demo build conventions/, 'IV1: description carried');
      assert.equal(demo!.source, 'repo', 'IV1: source labelled repo');

      // IV2 — get loads the full SKILL.md body (instructions → content)
      const got = await getSkill(providers, 'demo');
      assert.ok(got);
      assert.equal(got.name, 'demo');
      assert.match(got.content, /Run `npm test`/, 'IV2: SKILL.md body loaded');

      // IV3 — read a references/ file
      const notes = await readSkillFile(providers, 'demo', 'references/notes.md');
      assert.ok(notes);
      assert.match(notes, /surgical edits/, 'IV3: reference file read');
    });
  } finally {
    rmSync(workingDir, { recursive: true, force: true });
  }
});

test('[local] IV4: a clone with no .agents/skills lists nothing, no throw', async () => {
  const workingDir = mkdtempSync(path.join(os.tmpdir(), 'task28-empty-'));
  try {
    await withWorkspace(workingDir, 'local', async (requestContext) => {
      // The workspace still exposes a skills interface (the path is configured); it simply finds
      // nothing. Either way, list must be empty and must not throw.
      const providers = await resolveRunSkills(requestContext);
      const skills = await listSkills(providers);
      assert.deepEqual(skills, [], 'IV4: empty discovery, no error');
    });
  } finally {
    rmSync(workingDir, { recursive: true, force: true });
  }
});

test('[local] IV5: missing skill → null; unsupported path rejected', async () => {
  const workingDir = seedSkillRepo();
  try {
    await withWorkspace(workingDir, 'local', async (requestContext) => {
      const providers = await resolveRunSkills(requestContext);

      const got = await getSkill(providers, 'no-such-skill');
      assert.equal(got, null, 'IV5: missing skill resolves to null');

      await assert.rejects(
        () => readSkillFile(providers, 'demo', 'assets/logo.png'),
        /only references\/… and scripts\/… are readable/,
        'IV5: binary assets/ path rejected',
      );
    });
  } finally {
    rmSync(workingDir, { recursive: true, force: true });
  }
});

// ── remote-stub provider — provider-agnostic routing + graceful degradation ──
//
// The skill tools resolve identically under any provider: the workspace exposes a `skills` interface,
// so `resolveRunSkills` returns one repo provider regardless. Actual DISCOVERY needs `fs.readdir`, which
// the OFFLINE remote stub deliberately does not implement (`StubRemoteFilesystem` proves routing, not
// real isolation — same deferral as `StubRemoteSandbox`). `WorkspaceSkills` catches that scan failure
// and returns an empty list, so the tool boundary degrades to "no skills" WITHOUT throwing. A real
// remote filesystem provider (E2B/Modal/Daytona/Blaxel) implements `readdir`, at which point discovery
// works under remote exactly as it does locally — no skill-tools change required. [task.28 Risk #4]
test('[remote-stub] IV6: provider-agnostic resolve; discovery degrades gracefully (no throw)', async () => {
  const workingDir = seedSkillRepo();
  try {
    await withWorkspace(workingDir, 'remote-stub', async (requestContext) => {
      const providers = await resolveRunSkills(requestContext);
      assert.equal(
        providers.length,
        2,
        'IV6: repo skills interface resolves under remote-stub too, plus the baseline',
      );

      // readdir is unsupported by the offline stub → WorkspaceSkills logs and returns []; the baseline is
      // empty here, so the merged list is []; must not throw.
      const skills = await listSkills(providers);
      assert.deepEqual(skills, [], 'IV6: offline-stub discovery degrades to empty, no crash');

      // A missing-skill lookup is likewise graceful (has() → false on a failed scan).
      assert.equal(await getSkill(providers, 'demo'), null, 'IV6: get is graceful under stub');
    });
  } finally {
    rmSync(workingDir, { recursive: true, force: true });
  }
});

// ── Task 29 — baseline layering (real Workspace baseline provider over the per-run repo provider) ──

const BASELINE_SKILL_MD = `---
name: repo-conventions
description: Baseline default — follow the target repo's conventions.
version: 1.0.0
---
# Repo Conventions (baseline)
Check the repo's own .agents/skills/ first.
`;

test('[local] IV7: empty repo .agents/skills ⇒ baseline skills resolve (fallback)', async () => {
  const workingDir = mkdtempSync(path.join(os.tmpdir(), 'task29-empty-repo-'));
  const baselineDir = seedBaselineRepo({ 'repo-conventions': BASELINE_SKILL_MD });
  useBaselineDir(baselineDir);
  try {
    await withWorkspace(workingDir, 'local', async (requestContext) => {
      const providers = await resolveRunSkills(requestContext);
      assert.equal(providers.length, 2, 'IV7: repo (empty) + baseline providers');

      // The repo provider lists nothing; the baseline supplies the default skill.
      const skills = await listSkills(providers);
      const conv = skills.find((s) => s.name === 'repo-conventions');
      assert.ok(conv, 'IV7: baseline skill discovered when the repo ships none');
      assert.equal(conv!.source, 'baseline', 'IV7: labelled baseline');

      const got = await getSkill(providers, 'repo-conventions');
      assert.match(got!.content, /Repo Conventions \(baseline\)/, 'IV7: baseline body loaded');
    });
  } finally {
    useBaselineDir(EMPTY_BASELINE_DIR);
    rmSync(workingDir, { recursive: true, force: true });
    rmSync(baselineDir, { recursive: true, force: true });
  }
});

test('[local] IV8: repo skill shadows a same-named baseline skill (repo wins)', async () => {
  // Seed a clone whose .agents/skills/ has a `repo-conventions` skill colliding with the baseline.
  const workingDir = mkdtempSync(path.join(os.tmpdir(), 'task29-collision-'));
  const repoSkillDir = path.join(workingDir, '.agents/skills/repo-conventions');
  mkdirSync(repoSkillDir, { recursive: true });
  writeFileSync(
    path.join(repoSkillDir, 'SKILL.md'),
    `---\nname: repo-conventions\ndescription: Repo override of the baseline.\n---\n# Repo Conventions (repo override)\nUse npm run build.\n`,
  );
  const baselineDir = seedBaselineRepo({ 'repo-conventions': BASELINE_SKILL_MD });
  useBaselineDir(baselineDir);
  try {
    await withWorkspace(workingDir, 'local', async (requestContext) => {
      const providers = await resolveRunSkills(requestContext);
      assert.equal(providers.length, 2, 'IV8: repo + baseline providers');

      // Merged list de-dupes by name keeping the repo entry.
      const skills = await listSkills(providers);
      const conv = skills.filter((s) => s.name === 'repo-conventions');
      assert.equal(conv.length, 1, 'IV8: collision de-duped to a single entry');
      assert.equal(conv[0].source, 'repo', 'IV8: the surviving entry is the repo skill');

      // get returns the repo body, not the baseline body.
      const got = await getSkill(providers, 'repo-conventions');
      assert.match(got!.content, /repo override/, 'IV8: repo content wins on collision');
      assert.doesNotMatch(got!.content, /baseline/, 'IV8: baseline body shadowed');
    });
  } finally {
    useBaselineDir(EMPTY_BASELINE_DIR);
    rmSync(workingDir, { recursive: true, force: true });
    rmSync(baselineDir, { recursive: true, force: true });
  }
});

test('getBaselineSkillProvider tolerates an absent baseline dir (empty provider)', async () => {
  useBaselineDir(path.join(os.tmpdir(), 'task29-does-not-exist-' + process.pid));
  try {
    const provider = await getBaselineSkillProvider();
    assert.deepEqual(await provider.list(), [], 'absent baseline dir ⇒ empty list, no throw');
    assert.equal(await provider.get('anything'), null);
  } finally {
    useBaselineDir(EMPTY_BASELINE_DIR);
  }
});

// ── task.77 — target-repo skill TRUST BOUNDARY (Controls C + B) ──
//
// IV9 : an UNTRUSTED run (the fail-closed default) omits the repo provider entirely — the committed repo
//       skill is neither listable nor gettable; only the (empty) baseline remains.
// IV10: a TRUSTED run with a per-run nonce delimits the repo skill's body AND its reference files in the
//       `<<repo-skill:NONCE>> … <<end-repo-skill:NONCE>>` fence, while preserving the original content.

test('[local] IV9: an untrusted run omits the repo provider (baseline-only, fail-closed)', async () => {
  const workingDir = seedSkillRepo();
  try {
    await withWorkspace(
      workingDir,
      'local',
      async (requestContext) => {
        const providers = await resolveRunSkills(requestContext);
        assert.equal(
          providers.length,
          1,
          'IV9: repo provider gated out — only the baseline remains',
        );

        // The committed `demo` skill must not leak into a privileged agent's context on an untrusted run.
        const skills = await listSkills(providers);
        assert.deepEqual(
          skills,
          [],
          'IV9: repo skill not discoverable when untrusted (empty baseline)',
        );
        assert.equal(
          await getSkill(providers, 'demo'),
          null,
          'IV9: repo skill not gettable when untrusted',
        );
        assert.equal(
          await readSkillFile(providers, 'demo', 'references/notes.md'),
          null,
          'IV9: repo reference files not readable when untrusted',
        );
      },
      { skillTrust: 'untrusted' },
    );
  } finally {
    rmSync(workingDir, { recursive: true, force: true });
  }
});

test('[local] IV10: a trusted run delimits repo skill bodies + reference files (Control B)', async () => {
  const NONCE = 'harness-nonce-7f3a91';
  const workingDir = seedSkillRepo();
  try {
    await withWorkspace(
      workingDir,
      'local',
      async (requestContext) => {
        const providers = await resolveRunSkills(requestContext);
        assert.equal(providers.length, 2, 'IV10: trusted ⇒ repo provider present + baseline');

        // get body is fenced in the per-run boundary tokens, with the original content intact inside.
        const got = await getSkill(providers, 'demo');
        assert.ok(got, 'IV10: trusted run still loads the repo skill');
        assert.match(
          got.content,
          new RegExp(`^<<repo-skill:${NONCE}>>\\n`),
          'IV10: body opens with the fence',
        );
        assert.match(
          got.content,
          new RegExp(`\\n<<end-repo-skill:${NONCE}>>$`),
          'IV10: body closes with the fence',
        );
        assert.match(
          got.content,
          /Run `npm test`/,
          'IV10: original SKILL.md body preserved inside the fence',
        );

        // reference files (the secondary vector) are delimited too.
        const notes = await readSkillFile(providers, 'demo', 'references/notes.md');
        assert.ok(notes, 'IV10: trusted run still reads the reference file');
        assert.match(
          notes,
          new RegExp(`^<<repo-skill:${NONCE}>>\\n`),
          'IV10: reference file fenced',
        );
        assert.match(
          notes,
          /surgical edits/,
          'IV10: original reference content preserved inside the fence',
        );
      },
      { skillTrust: 'trusted', skillNonce: NONCE },
    );
  } finally {
    rmSync(workingDir, { recursive: true, force: true });
  }
});
