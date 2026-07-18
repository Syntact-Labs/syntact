import { createScorer } from '@mastra/core/evals';

export const weatherScorer = createScorer({
  id: 'weather-scorer',
  description: 'Scores weather agent responses for content completeness and domain relevance',
}).generateScore(({ run }) => {
  const text = typeof run.output === 'string' ? run.output : JSON.stringify(run.output ?? '');

  const hasContent = text.length > 20;
  const hasWeather = /weather|temperature|forecast|degrees|rain|sun|cloud|humid|wind/i.test(text);

  if (hasContent && hasWeather) return 1;
  if (hasContent) return 0.5;
  return 0;
});
