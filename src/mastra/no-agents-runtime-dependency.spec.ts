import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Architectural invariant: `.agents/` is LOCAL DEVELOPMENT TOOLING (the Claude Code skill surface used
 * to *build* this system), NOT a runtime dependency. The Mastra workflows/agents must never `import`,
 * `require`, or `readFile` anything out of `.agents/`. If skill functionality is needed at runtime it is
 * reimplemented in TypeScript under `src/mastra/`.
 *
 * Documentation citations are intentionally allowed — comments such as `// [Source: .agents/skills/…]`
 * or `@see .agents/skills/develop-task/SKILL.md` point at the spec the runtime ports, and create no
 * dependency. This guard only fails on *runtime* references (a module specifier or a file read that
 * resolves into `.agents/`). See task.18 / the develop-pipeline "Execution Surfaces" note.
 */

const MASTRA_ROOT = path.dirname(fileURLToPath(import.meta.url));
const SELF = fileURLToPath(import.meta.url);

// Runtime constructs that would resolve into the `.agents/` tree. Each requires a quoted module
// specifier / path argument, so prose citations (no quotes around `.agents`) never match.
const RUNTIME_REFERENCES: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: 'static import', re: /\bfrom\s*['"][^'"]*\.agents[/'"]/ },
  { label: 'dynamic import', re: /\bimport\s*\(\s*['"][^'"]*\.agents[/'"]/ },
  { label: 'require', re: /\brequire\s*\(\s*['"][^'"]*\.agents[/'"]/ },
  { label: 'file read', re: /\breadFile(?:Sync)?\s*\([^)]*\.agents[/'"]/ },
];

/** Cheaply skip whole-line comments (incl. JSDoc) so an example inside a comment can't trip the guard. */
function isCommentLine(line: string): boolean {
  const t = line.trimStart();
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
}

function listTypeScriptFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'public') continue; // vendored / build output
      out.push(...listTypeScriptFiles(full));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

test('no src/mastra/** file has a runtime import/readFile resolving into .agents/ (dev tooling is not a runtime dependency)', () => {
  const offenders: string[] = [];

  for (const file of listTypeScriptFiles(MASTRA_ROOT)) {
    if (file === SELF) continue; // this guard names `.agents/` in its own patterns + message
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (isCommentLine(line)) return;
      const hit = RUNTIME_REFERENCES.find(({ re }) => re.test(line));
      if (hit) {
        offenders.push(
          `${path.relative(MASTRA_ROOT, file)}:${i + 1} (${hit.label}): ${line.trim()}`,
        );
      }
    });
  }

  assert.deepEqual(
    offenders,
    [],
    `.agents/ is local development tooling and must NOT be a runtime dependency of the Mastra system.\n` +
      `Reimplement the needed logic in TypeScript under src/mastra/ instead of reaching into .agents/.\n` +
      `Offending runtime references:\n  ${offenders.join('\n  ')}`,
  );
});
