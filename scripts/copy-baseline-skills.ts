/**
 * Ship the syntact baseline skills (`src/mastra/skills/`) into the `mastra build` output.
 *
 * `mastra build` emits flattened `.mjs` bundles under `.mastra/output/` and does NOT copy non-TS data
 * dirs, so the baseline `SKILL.md` tree would be absent in a deployed run — `getBaselineSkillProvider()`
 * resolves its dir via `import.meta.url`-relative offsets (`./skills`, `../skills`), which only exist if
 * this step has placed the dir there. Runs as the npm `postbuild` lifecycle step (after `mastra build`).
 *
 * Idempotent: removes any prior copy, then recursively copies the source tree. A missing source dir is a
 * hard error (the baseline is expected to exist in this repo); a build that legitimately ships no baseline
 * should remove the `postbuild` wiring rather than ship an empty dir.
 *
 *   node --experimental-strip-types scripts/copy-baseline-skills.ts
 */
import { cpSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const src = fileURLToPath(new URL('../src/mastra/skills', import.meta.url));
const outRoot = fileURLToPath(new URL('../.mastra/output', import.meta.url));
const dest = fileURLToPath(new URL('../.mastra/output/skills', import.meta.url));

if (!existsSync(src)) {
  throw new Error(`copy-baseline-skills: source dir not found: ${src}`);
}
if (!existsSync(outRoot)) {
  throw new Error(
    `copy-baseline-skills: build output dir not found: ${outRoot} — run \`mastra build\` first`,
  );
}

rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true });

const skillCount = readdirSync(dest, { withFileTypes: true }).filter((e) => e.isDirectory()).length;
console.log(
  `copy-baseline-skills: copied ${skillCount} baseline skill(s) → ${dest.replace(repoRoot, '')}`,
);
