import { z } from 'zod';
// Story 14.3.1 (D1 — Extended pipeline-owned schema): the story-specific state fields AND the composed
// schema now live in the pipeline-owned single source `pipeline/state/work-item-extension.ts`. This lets
// the relocated develop-story spine step wrappers declare the SAME schema without importing this
// `pipelines/develop-story` module — satisfying AC2 / the Task 7 layering invariant — while persisting
// their `setState` writes (a bare base schema would have them silently stripped under @mastra/core 1.38.0).
//
// `developStoryStateSchema` / `DevelopStoryState` stay exported from here (the 35+ consumers importing
// them are unchanged), and are value byte-identical to the former inline `pipelineStateSchema.extend({...})`
// — the composed schema's field set, order, defaults, optionality, and `.describe()` text are preserved,
// so a pre-reshape LibSQL snapshot deserializes cleanly (CR2). The base, work-item-agnostic fields live in
// `pipeline/state/pipeline-state.ts` (Story 14.1); the work-item extension lives in
// `pipeline/state/work-item-extension.ts` (Story 14.3.1). [Source: epic.14 Stories 14.1 + 14.3.1; ADR 0001]
import { workItemPipelineStateSchema } from '../../pipeline/state/work-item-extension.ts';

/**
 * Develop-story durable state = the base pipeline state extended additively with the story-specific
 * (work-item) fields, composed in `pipeline/state/work-item-extension.ts`. Re-exported here under its
 * historical name so existing consumers are unchanged.
 */
export const developStoryStateSchema = workItemPipelineStateSchema;

export type DevelopStoryState = z.infer<typeof developStoryStateSchema>;
