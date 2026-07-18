import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { weatherTool } from '../tools/weather-tool';
import { analysisModelConfig } from './model-config';

export const weatherAgent = new Agent({
  id: 'weather-agent',
  name: 'Weather Agent',
  instructions:
    'You are a helpful weather assistant. Use the weather tool to answer questions about current conditions for a city.',
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: { weatherTool },
  memory: new Memory(),
});
