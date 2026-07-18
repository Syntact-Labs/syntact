import { Agent } from '@mastra/core/agent';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { qaCycleTool } from '../../tools/develop-story/qa-cycle-tool';
import { runTestsTool } from '../../pipeline/tools/run-tests-tool';
import {
  skillTool,
  skillReadTool,
  workspaceSkillInstructionFragment,
} from '../../pipeline/tools/skill-tools';
import { reviewModelConfig } from '../model-config';
import { buildQaInstructions } from '../../pipeline/agents/instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';
import { gateConsistencyScorer } from '../../scorers/gate-consistency-scorer';
import { answerRelevancyScorer } from '../../scorers/answer-relevancy-scorer';

// Re-export schema + type so callers can pass it to .generate(...)
export { qaAgentOutputSchema, type QaAgentOutput } from '../shared/qa-gate-output';

/**
 * `qaStoryAgent` — the develop-story pipeline's QA reasoning node.
 *
 * Performs ONE QA review pass against an implemented story inside the per-run clone: assesses test
 * architecture + coverage (via the sandbox seam), validates the four NFRs, maps ACs to test evidence,
 * applies the deterministic gate rule, computes a quality score, and RETURNS a schema-valid gate object.
 * It always emits a `clarity` signal + `clarifications[]`; whether the pipeline suspends on them is the
 * optional gate's concern (Epic 13), not this agent.
 *
 * PERSISTENCE IS CALLER-SIDE (ADR 0001). The agent is a pure reasoning node: it produces the gate object
 * but does NOT write files. The caller (Epic 10 deterministic step / the verification harness) persists
 * it to the canonical `story.{epic}.{story}.gate.{num}.{name}.yml` path via `writeGateFile(out.gate)`.
 * This keeps the side-effect deterministic and removes any dependence on the model reliably invoking a
 * write tool (flash models proved unreliable at that). The agent holds NO tracker/commit tools either.
 *
 * Structured output is read via:
 * ```ts
 * import path from 'node:path';
 * import { repoRoot } from '../../pipeline/tools/repo-root';
 * import { writeGateFile } from '../../tools/develop-story/gate-file';
 *
 * const result = await qaStoryAgent.generate(prompt, {
 *   requestContext,                               // MUST carry workingDir (FR21) + sandbox (NFR9)
 *   structuredOutput: { schema: qaAgentOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object;                      // typed as QaAgentOutput (gate, clarity, clarifications)
 *
 * // Deterministic caller-side persistence (ADR 0001):
 * const storyDirAbs = path.join(repoRoot(requestContext), storyDir);
 * const { gateFile, num } = writeGateFile({ storyDirAbs, epic, story, name, gate: out.gate });
 * ```
 * NOTE 1: against `@mastra/core` 1.45.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field — same pattern as
 * `reviewAgent` (9.1) / `developAgent` (9.2).
 * NOTE 2: callers MUST pass `jsonPromptInjection: true`. Plain `structuredOutput: { schema }` fails:
 * Mastra would send tools + a JSON response mime type in one request, which Gemini rejects ("Function
 * calling with a response mime type: 'application/json' is unsupported"). `jsonPromptInjection` injects
 * the schema into the main tool-loop model's prompt (emit JSON as text — no separate structuring pass).
 * The separate-`model` structuring pass was evaluated and REJECTED (task.75): setting
 * `structuredOutput.model` flips Mastra into "processor" mode — a second LLM call per generate, a changed
 * main-agent prompt, no failover chain (single model) — and it dropped nested fields in the throwaway
 * harness, while `jsonPromptInjection` proved markedly more reliable on flash. [Source: throwaway-harness
 * IV finding; Story 9.1 DoD (Epic-10 mitigation: jsonPromptInjection + retry); task.75]
 * NOTE 3: the `clarity.deterministic === false` signal (AC3) on a genuinely-unresolved gate decision is a
 * nuanced judgement that flash models produce unreliably; a reasoning model (e.g. google/gemini-2.5-pro)
 * is recommended for the QA reasoning tier when capacity allows. The decision LOGIC is unit-tested in
 * qa-gate-output.spec.ts (decideGate). [Source: throwaway-harness IV3 finding]
 * NOTE 4 (task.87): the judge is pinned to `modelSettings: { temperature: 0 }` to reduce its run-to-run
 * PASS↔CONCERNS sampling variance — the acceptance-gate reliability ceiling this agent sets (task.80→86
 * lineage). Greedy (temperature-0) decoding makes the structured gate verdict near-deterministic on a
 * held-constant QA-loop input; the isolated judge-replay study (`docs/testing/gate-determinism-study.md`,
 * `scripts/e2e/judge-replay.ts`) measures the before/after flip-rate delta and confirms the pin propagates
 * through the gemini/OpenModel/DeepSeek gateways (a silently-dropped temperature would leave flips > 0).
 * The pin lives at the SINGLE judge call site in `qa-loop-body-step.ts` (`modelSettings` is a per-call
 * `.generate()` option / `ModelWithRetries` field in `@mastra/core` 1.45 — NOT an `Agent` constructor
 * field), applied uniformly across the review tier's model-fallback chain but ONLY to this QA-judge gate
 * call, so reviewAgent/finaliseAgent/qaTaskAgent (the rest of the shared `review` tier) are unaffected.
 */
export const qaStoryAgent = new Agent({
  id: 'qa-story-agent',
  name: 'QA Story Agent',
  // task.57 — append the workspace-skill steering fragment (parity with develop-story developAgent/qaFixAgent)
  // so the QA agent consults cloned skills via `workspace-skill` / `workspace-skill-read`, not `bash grep`.
  instructions: buildQaInstructions(storyAgentFragments) + workspaceSkillInstructionFragment,
  // review tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_REVIEW (primary only; committed fallback retained, FR7).
  // task.87 — the temperature-0 pin is applied at the judge call site (qa-loop-body-step.ts Step 3), not
  // here: `modelSettings` is a per-call generate option, not an Agent constructor field (see NOTE 4).
  model: reviewModelConfig,
  tools: {
    alwaysLoadContextTool,
    storyStatusTool,
    artifactVerificationTool,
    qaCycleTool,
    runTestsTool,
    // task.57 — per-run target-repo skill discovery (parity with develop-story developAgent, task.28/29).
    skillTool,
    skillReadTool,
  },
  // Task 9 — construction-time, ratio-sampled observer scorers (ADR 0001: observe only, never mutate
  // pipeline state; non-blocking). gateConsistency is heuristic (no LLM cost); answerRelevancy is
  // LLM-judged, so the low sample rate keeps token cost and store volume bounded.
  scorers: {
    gateConsistency: { scorer: gateConsistencyScorer, sampling: { type: 'ratio', rate: 0.2 } },
    relevancy: { scorer: answerRelevancyScorer, sampling: { type: 'ratio', rate: 0.2 } },
  },
});
