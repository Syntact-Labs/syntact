// Side-effecting bootstrap — imported FIRST in `src/mastra/index.ts`, before any agent module is
// evaluated, so Mastra's Anthropic provider is pointed at the OpenModel gateway (when OPENMODEL_API_KEY
// is set) before any `anthropic/<id>` model string is resolved. No-op when the key is unset.
// See `configureOpenModelEnv` in ./model-config.ts for the routing rationale and the global-env caveat.
import { configureOpenModelEnv } from './model-config';

configureOpenModelEnv();
