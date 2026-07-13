// Classify a work-item doc (story or task) with the PRODUCTION FR3/FR17 rule and print the result as
// compact JSON. This is the single source of truth the `/develop-task` & `/develop-story` Phase-0
// lite-mode detector (Agent 3) shells out to, instead of re-deriving the three-condition rule in prose
// — a prose copy can disagree with the real code (observed live on task.14: `pipeline_mode: lite`
// returned while `phase_count: 3`, which the FR3 `< 3` rule makes `standard`). (task.16 / M3)
//
// Run:  node --experimental-strip-types scripts/lite-mode.ts <doc-path>
//   or: npm run lite-mode -- <doc-path>
//
// Strip-types safe: imports ONLY Node built-ins + the import-free pipeline parsers (no `@mastra/core`
// in the load path), mirroring `scripts/show-models.ts`'s `../src/...` import convention.
import { readFileSync } from 'node:fs';
import {
  parseLiteModeInputs,
  parseSuccessCriteria,
} from '../src/mastra/pipeline/steps/lite-mode-inputs.ts';
import { decideLiteMode } from '../src/mastra/pipeline/steps/detect-lite-mode.ts';

/** Pure classifier — exported so the smoke spec can assert on it without spawning a subprocess. */
export function classify(content: string): {
  risk_level: string;
  phase_count: number;
  single_module: boolean;
  pipeline_mode: 'lite' | 'standard';
  has_success_criteria_table: boolean;
  ac_count: number;
} {
  const inputs = parseLiteModeInputs(content); // { riskLevel?, taskCount, moduleCount }
  const sc = parseSuccessCriteria(content); // { hasSuccessCriteriaTable, acCount }
  return {
    risk_level: inputs.riskLevel ?? 'absent',
    phase_count: inputs.taskCount,
    single_module: inputs.moduleCount === 1,
    pipeline_mode: decideLiteMode(inputs),
    has_success_criteria_table: sc.hasSuccessCriteriaTable,
    ac_count: sc.acCount,
  };
}

// CLI entry — skipped when imported by the spec (process.argv[2] is the doc path only on direct run).
function main(): void {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: lite-mode <doc-path>');
    process.exit(2);
  }
  console.log(JSON.stringify(classify(readFileSync(file, 'utf8'))));
}

// `import.meta.url`-vs-argv guard: run main() only when invoked as a script, not when imported.
if (process.argv[1]?.endsWith('lite-mode.ts')) {
  main();
}
