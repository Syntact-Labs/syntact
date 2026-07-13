import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

export const weatherTool = createTool({
  id: 'get-weather',
  description: 'Get current weather for a location',
  inputSchema: z.object({
    location: z.string().describe('City name'),
  }),
  outputSchema: z.object({
    location: z.string(),
    temperatureC: z.number().describe('Temperature in Celsius'),
    conditions: z.string().describe('Human-readable conditions'),
  }),
  // execute receives the validated input as its first argument
  // (@mastra/core@1.38.0: `(inputData, context) => ...`). The result is
  // stubbed — this tool exists to prove the runtime, not fetch real weather.
  execute: async ({ location }) => {
    return { location, temperatureC: 21, conditions: 'Clear' };
  },
});
