# Agent Loops — the Convergence Pattern

> Reference context for the design the develop-story / develop-task pipeline is built on: a bounded,
> deterministic multi-agent loop where LLMs do semantic work and **code gates** do structural
> enforcement. The first half is the general pattern; the final section (**How syntact realises this**)
> maps it onto the actual `src/mastra/pipeline/` code.

## How to Build a Multi-Agent System That Converges: Production-Grade Architecture for Reliable Execution

Most multi-agent systems fail in production because they are built on "vibes" instead of rigorous software engineering principles. They start strong, but stall around step three or four: an agent waits for input that never arrives, loops infinitely on a hallucinated correction, or declares a false victory on a broken task.

This is not an AI problem; it is an **architecture and state-management problem**. Finishing a job reliably requires a system built around deterministic constraints, explicit success criteria, role isolation, and automated circuit breakers.

---

## The 5 Failure Modes of Production Multi-Agent Systems

Before designing a system, you must engineer defenses against the five core failure modes that cause multi-agent workflows to drift or hang.

* **Failure Mode 1: Undefined Done (Contract Drift)** — The system lacks an explicit data contract defining "finished." Agents guess when their work is complete, and those independent thresholds never align into a coherent final deliverable.
* **Failure Mode 2: Deterministic Verification via LLM** — Tasking an LLM with checking constraints like word counts, formatting syntax, or code compilation. LLMs are poor token-counters and math engines; using them for static validation wastes money, introduces latency, and drops accuracy.
* **Failure Mode 3: "Blind" Verification & Static Analysis** — Relying on an LLM Judge to look at code or structural outputs and "guess" if they work. Without runtime validation, silent failures, missing imports, and edge-case exceptions escape downstream.
* **Failure Mode 4: Unbounded Loops & Judge Hyper-Criticism** — An LLM Judge gets trapped in an infinite loop with a Builder, rejecting work over pedantic or hallucinated flaws. Without an escalation threshold, the system spins through compute indefinitely.
* **Failure Mode 5: Loose Conversational Handoffs** — Passing loose strings or unstructured chat history between steps. The system breaks at the boundaries between agents when an upstream component changes its output formatting unpredictably.

---

## The Hybrid Architecture: 4 Agents + 2 Deterministic Gates

To achieve absolute convergence, separate semantic work (LLMs) from structural enforcement (Code). This architecture isolates responsibilities into a directed graph so no component can grade its own work, cut corners, or hallucinate a passing metric.

```
                  ┌──────────────────────┐
                  │ 1. Researcher (LLM)  │
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
            ┌────►│   2. Builder (LLM)   │
            │     └──────────┬───────────┘
            │                │
            │                ▼
            │     ┌──────────────────────┐
            │     │ 3. Static Gate (Code)│──[Fail: Bad count/syntax]──┐
            │     └──────────┬───────────┘                            │
            │                │[Pass]                                  │
            │                ▼                                        │
    [Loop Context]┌──────────────────────┐                            │
    [ Cycle <= 4 ]│ 4. Sandbox Gate(Code)│──[Fail: Runtime Error]─────┤
            │     └──────────┬───────────┘                            │
            │                │[Pass]                                  │
            │                ▼                                        │
            │     ┌──────────────────────┐                            │
            │     │   5. Judge (LLM)     │                            │
            │     └──────────┬───────────┘                            │
            │                │                                        │
            │          [Verdict: REJECT]                              │
            └────────────────┴────────────────────────────────────────┘
                             │
                       [Verdict: PASS or Cycle > 4]
                             │
                             ▼
                  ┌──────────────────────┐
                  │   Circuit Breaker    │───► [COMPLETE or ESCALATE]
                  └──────────────────────┘

```

### 1. The Manager (Workflow State Graph)

The global workflow engine. It hosts the graph definition, tracks execution state variables (like `cycleCount`) across steps, and runs the conditional transitions that enforce convergence. **It never generates content.**

### 2. The Researcher (LLM)

Gathers and structures foundational information. It does not draft the final deliverable. Its sole responsibility is outputting a structured data payload containing verified material and explicitly flagged data gaps.

### 3. The Builder (LLM)

Consumes the research brief and builds the draft artifact. It does not verify its own output and does not decide when it is finished. It builds, appends self-reported confidence metrics, and immediately hands off.

### 4. The Programmatic Code Gates (Deterministic Execution)

A multi-layered validation engine that acts as a hard filter before an LLM Judge ever spends a single token:

* **The Static Gate (Code):** Validates regex patterns, character limits, word counts, and structural schema shapes.
* **The Runtime Sandbox (Code):** Executes generated code, parses JSON outputs, or runs concrete unit tests inside an isolated environment.

### 5. The Judge (LLM)

Evaluates strictly **semantic properties** (e.g., tone, alignment to brand, nuance, logic clarity). It provides explicit, structured correction parameters if it issues a rejection. It is structurally banned from rewriting the work itself.

---

## Step 1: The Schema-Driven Definition of Done (DoD)

Define the execution parameters as a clear schema entering your state machine. The definition of done must separate deterministic properties from semantic properties.

```json
{
  "taskId": "rag-optimization-001",
  "deterministicConstraints": {
    "minWordCount": 2200,
    "maxWordCount": 3500,
    "requiredFormats": ["markdown", "python"],
    "executableCodeBlocks": true
  },
  "semanticProperties": [
    {"property": "Voice", "condition": "Active voice, zero AI-cliché phrases like 'delve', 'testament', or 'in summary'."},
    {"property": "Technical Backing", "condition": "Every optimization claim must map directly to a verified metric from the research brief."}
  ]
}

```

---

## Step 2: The Explicit Handoff Objects

Eliminate loose text streaming. Every handoff is a strictly typed data contract.

```typescript
interface ResearchBrief {
  verifiedFacts: Array<{ fact: string; source: string }>;
  contextGaps: string[];
  confidenceScore: 'HIGH' | 'MEDIUM' | 'LOW';
}

interface BuilderOutput {
  artifact: string;
  builderNotes: string;
}

interface ValidationVerdict {
  status: 'PASS' | 'REJECT';
  failedStep: 'STATIC_GATE' | 'RUNTIME_GATE' | 'SEMANTIC_JUDGE' | 'NONE';
  actionableFeedback: string;
}

```

---

## Step 3: Graph-Based State & Conditional Routing

Instead of procedural `while` loops, production systems use a state graph. Steps mutate a centralized context object, and conditional transition edges handle looping or escalation based on that state.

```typescript
// Shared context throughout the graph execution lifespan
interface GraphContext {
  taskId: string;
  definitionOfDone: any;
  researchBrief: ResearchBrief | null;
  currentDraft: BuilderOutput | null;
  verdict: ValidationVerdict | null;
  cycleCount: number;
}

/**
 * REPRESENTATIVE GRAPH STEP: Programmatic Static Validation (Zero Token Cost)
 */
async function runStaticGateStep(context: GraphContext): Promise<ValidationVerdict> {
  const artifact = context.currentDraft?.artifact || "";
  const constraints = context.definitionOfDone.deterministicConstraints;
  
  const wordCount = artifact.split(/\s+/).length;
  
  if (wordCount < constraints.minWordCount || wordCount > constraints.maxWordCount) {
    return {
      status: 'REJECT',
      failedStep: 'STATIC_GATE',
      actionableFeedback: `Rejected by Static Gate: Word count is ${wordCount}. Must be between ${constraints.minWordCount} and ${constraints.maxWordCount}.`
    };
  }
  
  return { status: 'PASS', failedStep: 'NONE', actionableFeedback: "" };
}

/**
 * REPRESENTATIVE TRANSITION ROUTING RULES (Graph Edges)
 */
function evaluateNextStep(context: GraphContext) {
  // Edge Rule 1: Instant success check
  if (context.verdict?.status === 'PASS') {
    return 'deliverArtifactStep';
  }

  // Edge Rule 2: Circuit breaker check
  if (context.cycleCount >= 4) {
    return 'escalateToHumanStep';
  }

  // Edge Rule 3: Iterative loop fallback
  if (context.verdict?.status === 'REJECT') {
    // If we hit cycle 3, trigger system logging to warn of structural stagnation
    if (context.cycleCount === 3) {
      console.warn(`Anti-Loop Indicator Triggered: Stagnant failure pattern at step: ${context.verdict.failedStep}`);
    }
    return 'builderAgentStep';
  }

  return 'escalateToHumanStep'; 
}

```

---

## Step 4: Testing Your Automated Safeguards

Before running real tasks, verify that your workflow engine enforces its boundaries by running these four assertion tests:

| Test Case | Method | Expected System Behavior |
| --- | --- | --- |
| **Verify Static Gate** | Provide a draft that explicitly violates the length or formatting limits. | The graph edge must intercept the failure at the `STATIC_GATE` step and instantly route back to the Builder, bypassing the semantic LLM Judge entirely. |
| **Verify Sandbox Isolation** | Inject a breaking syntax or runtime error into a generated code block. | The system must catch the compilation/execution failure at the `RUNTIME_GATE` and return the literal execution stack trace back to the Builder step. |
| **Verify Circuit Breaker** | Set up an impossible-to-satisfy semantic property (e.g., competing instructions). | The state graph must exit the loop path immediately when the context variable `cycleCount` increments to 4, routing straight to human escalation. |
| **Verify Contract Enforcement** | Pass a corrupted, non-JSON payload or empty schema context between any step. | The framework's internal validation layer must reject the transition instantly, preventing unstructured text drift from corrupting downstream context. |

---

## Summary of Optimization Changes

> * **Shifted from Procedural to Graph Architecture:** Rewrote orchestration logic to explicitly demonstrate graph nodes, shared context schemas, and conditional transition edge paths.
> * **Moved from Visual Tracing to Sandbox Runtime Execution:** Generated code is verified using an actual runtime environment rather than an LLM guess.
> * **Introduced Tiered Gates:** Isolated deterministic evaluations into native code checks to maximize validation accuracy while dropping token overhead and latency.

---

## How syntact realises this

The develop-story / develop-task pipeline is a concrete instance of the pattern above. The generic
`pipeline/` framework composes it; a `WorkItemDescriptor` supplies the per-work-item specifics.

| Pattern element | syntact realisation |
| --- | --- |
| **Manager (state graph)** | The Mastra workflow graph assembled by `createDevelopPipeline` (`pipeline/factory/`), composed with `.then()`/`.branch()`/`.dountil()`. Engine-owned typed `stateSchema` (`pipeline/state/`) replaces the legacy self-advancing lock file (ADR 0001/0002). |
| **Researcher / Builder (LLMs)** | The pure reasoning agents — `reviewAgent` (pre-code doc review), `developAgent` (writes code via workspace file-edit tools), `qaFixAgent` (remediates). Analysis agents (`surfaceMapAgent`, `testTriageAgent`, `traceabilityMapperAgent`, …) supply structured briefs. Agents are **never** given the deterministic tracker/commit tools (ADR 0001 inv. 2). |
| **Static Gate (code)** | `pipeline/gates/static-gate.ts` — deterministic constraint checks (DoD-driven), zero token cost. |
| **Runtime / Sandbox Gate (code)** | `test-runner-gate.ts` (runs the target repo's own tests) + `lint-gate.ts` / `format-gate.ts` (runs the repo's own linter/formatter — ADR 0003/0004). A blocking failure synthesizes a `QaGate`, sets `skipJudge=true`, and routes to `qaFixAgent` for in-loop remediation before any PR opens. |
| **Judge (LLM)** | `qaStoryAgent` / `qaCodeReviewAgent` evaluate semantic properties **after** the code gates pass — never before code exists. Judgment-only standards (`nestjs-patterns`, error-handling) are injected into the QA-judge rubric (ADR 0003 §B.3). |
| **Circuit Breaker** | The QA loop is bounded (`qa-loop-check.ts`; the orchestrating skills cap at `MAX_ITER=5`). Exhausting the bound halts with a snapshot / escalates rather than spinning; `loopAuditAgent` observes for stagnation. |
| **Typed handoffs** | Every agent call goes through `jsonStructuredOutput` + `generateStructured` against a pure zod schema in `agents/shared/*-output.ts` — no loose conversational strings between steps (Failure Mode 5). |
| **Suspend before irreversible** | Approval / on-halt / clarification gates (`pipeline/gates/`) suspend via the engine's native `ctx.suspend` **before** side-effects, and resume is first-class and idempotent (ADR 0001 inv. 4). |

The upshot: the five failure modes are defended structurally — the engine owns "done", deterministic
checks run before the LLM judge spends a token, and the loop is always bounded.

### QA-loop terminal exits (`qa-loop-body-step.ts` + `qa-loop-check.ts`)

Each QA cycle, after the deterministic gates PASS/SKIP and the judge produces a `QaGate`, the loop body
decides — in order — whether to exit (accepted) or continue (route to `qaFixAgent`). The exit predicates
are pure and unit-tested (`qa-loop-check.ts`, zero-import / strip-types-safe):

| Order | Rule | Predicate | Outcome |
| --- | --- | --- | --- |
| CR blocking (before exits) | High-confidence code-review correctness bug drives `gate='FAIL'` | `resolveCodeReviewPolicy` (task.40/50) | routes to qa-fix (a genuine regression can never be swallowed by an exit below) |
| Step 5 | `PASS` + **zero** `top_issues`, **or** an attributed `WAIVED` | `isQaGateExit` | **accepted** exit |
| **Step 5a (task.98)** | `PASS` + **non-empty** + **every** issue `severity: low` | `isQaGateEarlyAccept` | **accepted** exit — residual lows recorded as advisory (the judge accepted the tree and left only low-severity polish; routing that to qa-fix caused the trigger-run churn — dogfood 2026-07-10 run3) |
| Step 5b (task.83) | `CONCERNS` exclusively about the *formatting* of the pipeline's own generated artifacts | `isGeneratedArtifactFormatConcern` | continue (re-evaluate the freshly-formatted tree next cycle) |
| Step 6 (task.58) | `CONCERNS` whose issues are all low + non-dev-owned + non-code-edit (or empty) | `isNonActionableConcerns` | `concerns-unfixable` terminal (nothing qa-fix can act on) |
| otherwise | any other gate | — | route to `qaFixAgent`, then continue |

**Escape hatches (per-doc, both default-on):**

- `code_review_blocking: false` (frontmatter, or `codeReviewBlocking: false` in the `dod-json` block) —
  makes the code-review gate advisory for that doc (task.40/50).
- `qa_early_accept: false` (frontmatter, or `qaEarlyAccept: false` in `dod-json`) — disables Step 5a for
  that doc, restoring strict `PASS`+zero-issue exit semantics (an all-low `PASS` then routes to qa-fix as
  before). Same precedence as `code_review_blocking`: dod-json → frontmatter → run-level default `true`.

**Cross-cycle decision ledger (task.98).** On every continue path the loop appends a bounded per-cycle
entry (`{cycle, gate, issues, fixDisposition}`) to `state.qaDecisionLedger` (`qa-decision-ledger.ts`), and
on cycle ≥ 2 renders it into the judge preamble with an anti-relitigation instruction: previously
adjudicated aspects untouched by the latest diff are settled; a directive that reverses a prior cycle is
reported as an advisory `conflict` finding, not actioned; the latest diff itself is always fully in scope.
This changes the judge's **input contract** (pinned `temperature: 0` alone cannot help — each cycle's input
differs), preventing the relitigation ping-pong that let a cycle contradict its own prior verdict. The
loop body is shared, so early-accept, the ledger, and the escape hatch reach both the develop-story and
develop-task pipelines.
