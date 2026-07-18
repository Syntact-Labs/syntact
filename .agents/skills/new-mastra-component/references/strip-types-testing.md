# Why specs test a pure helper, not the Mastra-wired export

`npm test` runs:

```
node --experimental-strip-types --test "src/**/*.spec.ts"
```

`--experimental-strip-types` strips TypeScript types and runs the `.ts` files directly — there is
**no compile/bundle step**. That imposes two hard constraints on anything a spec imports:

1. **No heavy ESM that fails to load under strip-types.** `@mastra/core` (and the tracker clients
   `octokit` / `jira.js`) do **not** load cleanly this way. A spec that imports a module which
   imports `@mastra/core` will crash on load — so the `createTool(...)` / `new Agent(...)` /
   `createScorer(...)` exports are effectively untestable here.
2. **Sibling resolution is fragile.** Keep the tested module **relative-import-free**: inject
   collaborators and define the error class locally, so the file runs without resolving siblings.

## The pattern

Split each component into a **pure helper** (tested) and a thin **Mastra wrapper** (not tested):

```
tools/develop-story/branch.ts        ← pure logic: injectable GitRunner, local BranchToolError,
                                        no @mastra/core import  → strip-types-safe, has branch.spec.ts
tools/develop-story/branch-tool.ts   ← createTool({...}) wrapper that calls ensureBranches(...)
                                        → imports @mastra/core, NO spec
```

The spec imports the helper **with the `.ts` extension** and exercises it with injected fakes:

```ts
import { ensureBranches } from './branch.ts';   // .ts is required under --experimental-strip-types
```

So: **put logic in `<name>.ts`, keep `<name>-tool.ts` a delegating shell, and write
`<name>.spec.ts` against `<name>.ts`.** Agents and scorers are mostly declarative config; if one
grows real logic, extract that logic into a sibling helper and test the helper the same way.

(Recorded in project memory: `test-runner-strip-types-constraints`.)
