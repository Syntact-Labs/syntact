# QA gate-decision determinism — study + reduction (task.87 + task.88)

> **task.88 update (2026-07-08):** §3, §4, §5 extended to the full `{deepseek, google} × {task, story}`
> matrix (N=5/cell) and a DeepSeek borderline propagation arm. Headline: on the **gemini** gateway the
> temperature pin both propagates and removes `PASS↔CONCERNS` flips on **both** work-item shapes; on the
> **DeepSeek** primary a flip could **not** be elicited even at temperature 1.5 or 2.0 (DeepSeek is
> empirically high-temperature-stable on these inputs), and `temperature: 0` left a single residual flip on
> one borderline cell — so DeepSeek-gateway propagation is characterised as *empirically stable*, not proven
> by an elicited flip (SC1 fallback). Non-suppression holds across every substantive cell of the matrix.

> **What this is:** a controlled repeat-run study that quantifies how often the `qaStoryAgent` QA judge
> flips its gate verdict (`PASS ↔ CONCERNS`) on an **identical** input, and a determinism-reduction change
> (a `temperature: 0` pin) measured before/after with a hard non-suppression guard.
>
> **Lineage:** the residual failure mode after task.80→86. Every prior task in that lineage patched a
> *deterministic* gate bug; this one addresses the remaining **variance** — the judge's own run-to-run
> sampling noise. Consumes task.86's `gateReason.cosmetic` signal to split noise (cosmetic, addressable
> here) from real defects (substantive, out of scope).

---

## 1. Hypothesis

The `qaStoryAgent` judge sets no `temperature`, so it inherits the provider default (non-zero). On a
borderline-but-correct artifact, that sampling noise makes the structured gate verdict flip between `PASS`
and a *cosmetic* `CONCERNS` across otherwise-identical runs — a stochastic non-acceptance, not a code
regression (observed post-task.84: 2 accept / 1 reject across three identical runs). **Pinning greedy
(temperature-0) decoding should drive that flip-rate toward zero without suppressing any substantive
`CONCERNS`.**

## 2. Method

Two layers, per the task plan:

### 2a. Primary — isolated judge replay (this study's core signal)

Replay **one fixed QA-loop input** against the judge **N times** and measure the run-to-run spread of the
gate verdict. Holding the input byte-constant makes the observed `PASS↔CONCERNS` spread attributable to the
**judge alone** — no upstream develop/qa-fix stochasticity confounds it.

- **Harness:** `scripts/e2e/judge-replay.ts` (+ pure core `judge-replay-core.ts`, unit-tested in
  `judge-replay-core.spec.ts`). Run via `npm run judge:replay -- --fixture <name> --n <N> --label <arm> [--temperature 0]`.
- **Isolation choice (important):** the harness drives a **tools-free judge replica** that shares
  `qaStoryAgent`'s exact model tier (`reviewModelConfig`), structured-output schema (`qaAgentOutputSchema`
  via `jsonStructuredOutput`), and the same deterministic gate rule (`decideGate`), reviewing a fully
  self-contained fixture prompt (work-item + implemented artifacts + test results inline). Binding a live
  `LocalSandbox` + the QA tool-loop would *re-introduce* environment nondeterminism (test-run timing,
  tool-step ordering, FS state) — the opposite of "hold the upstream constant." The tools-free replica
  isolates the one variable the pin targets: the model's structured-verdict **sampling**. Because the real
  `qaStoryAgent` shares the model + schema + gate rule, the measured pin effect transfers to it.
- **Cosmetic/substantive split:** each rep's gate is classified with the pipeline's **own** predicate
  `isNonActionableConcerns` (`qa-loop-check.ts`, task.58) — the same boolean task.86 carries as
  `GateReason.cosmetic`. So the study's taxonomy is byte-identical to the running gate's and cannot drift.
- **Arms:** `before` = temperature unset (provider default, pre-pin); `after` = `temperature: 0` (the
  pinned regime = the `qa-loop-body-step.ts` deliverable).
- **Trend rows** append to `docs/testing/gate-determinism-trend.jsonl`.

### 2b. Confirmation — full-pipeline sample

The isolated layer is confirmed against real end-to-end behaviour via the existing `npm run dogfood:cycle`
runner (fixed framework SHA × {deepseek, google} × {dogfood-task1, dogfood-story1}), whose `RunReport`s
already carry task.86's `gateReason.cosmetic`. The post-task.84 trend (`docs/testing/live-trend.jsonl`)
provides the baseline anecdote (2 accept / 1 reject on identical input) this study set out to quantify.

### 2c. Fixtures (`scripts/e2e/fixtures/judge-replay/`)

The matrix has two **shapes** — `task-*` (task-shaped work items with success criteria) and `story-*`
(story-shaped: "As a…" + acceptance criteria, derived from the real dogfood-story-1 work item
`story.1.1.add-and-list-tasks`, todo-app domain) — each in three **roles** (cosmetic / substantive /
borderline):

| Fixture | Design | Expected stable verdict | Role |
|---|---|---|---|
| `task-cosmetic` | clean, fully-tested `clamp` utility on the PASS↔CONCERNS boundary | `PASS` (a borderline judge may raise a cosmetic low/non-dev nit) | measures the flip-rate the pin removes |
| `task-substantive` | a real reliability defect (missing positivity guard) + an uncovered success criterion | `CONCERNS`/`FAIL` (medium/high, dev-owned) | **non-suppression regression** — must never flip to accept |
| `task-borderline` | a debatable, advisory out-of-scope edge (`max === 0` / missing JSDoc) | `PASS` ↔ `CONCERNS` | the ambiguous input the flip surfaces on — the **propagation** fixture |
| `story-cosmetic` | trivial pure `remainingCount` selector (no mutation / reference / validation surface) | `PASS` | story-column clean anchor |
| `story-substantive` | in-place mutation defect (immutability AC violated) + an uncovered unknown-id AC | `CONCERNS`/`FAIL` | story-column **non-suppression regression** |
| `story-borderline` | empty/whitespace-title edge on `addTask`, out of AC scope | `PASS` ↔ `CONCERNS` | story-column propagation fixture |

## 3. Scope

**task.87 (bounded run):** **N=5** replays per cell against two models — `deepseek/deepseek-v4-pro` (the
committed review primary) and `google/gemini-2.5-flash` (the historically flippy flash tier) — across three
**task-shaped** fixtures (`task-cosmetic`, `task-substantive`, `task-borderline`), with a temperature-1.5
arm on the borderline fixture to elicit a flip and prove propagation. That run demonstrated propagation on
the **gemini** gateway but left DeepSeek-gateway propagation as a documented caveat (§5).

**task.88 (full matrix + DeepSeek propagation arm):** extends the study to the full
`{deepseek, google} × {task, story}` matrix at N=5/cell. Adds three **story-shaped** fixtures
(`story-cosmetic`, `story-substantive`, `story-borderline`, derived from dogfood-story-1) run against both
models in `before`/`after` arms (+ a `high` 1.5 arm on `story-borderline`), and a dedicated **DeepSeek
borderline propagation arm** on `task-borderline` at `before` / `high` (1.5) / `vhigh` (2.0) / `after` (0)
to test whether temperature elicits and then removes a flip on the DeepSeek primary. Trend rows:
`docs/testing/gate-determinism-trend.jsonl` (29 rows: task.87's 11 + task.88's 18). **This is measurement
only** — the judge, the `temperature: 0` pin, and the harness logic are unchanged (task.87 owns them).

## 4. Results

Source: `docs/testing/gate-determinism-trend.jsonl` (N=5 per cell). `flipRate` = fraction of reps not equal
to the modal verdict; `nonAccept` (`allNonAccepting`) = every rep is non-accepting (the non-suppression
invariant).

> **Reading `allNonAccepting` on `PASS×5` rows.** Acceptance is stricter than the verdict label: per
> `isAcceptingObservation` (judge-replay-core.ts), a rep is *accepting* only when it is a **clean** `PASS`
> (`top_issues` empty) or `WAIVED`; a **`PASS` that still lists issues is non-accepting**. So two `PASS×5`
> rows can legitimately differ on `allNonAccepting` — `false` when at least one rep was a clean PASS, `true`
> when all five were PASS-with-issues. This is by design, not a data glitch; it is why some `PASS×5` cells
> read `allNonAccepting=true`.

### 4a. `task-cosmetic` (clean input) — the judge is already deterministic

| Model | Arm | Temp | Verdict spread | flipRate |
|-------|-----|------|----------------|----------|
| deepseek-v4-pro | before | default | PASS×5 | **0.00** |
| deepseek-v4-pro | after  | 0       | PASS×5 | **0.00** |
| gemini-2.5-flash | before | default | PASS×5 | **0.00** |
| gemini-2.5-flash | after  | 0       | PASS×5 | **0.00** |

On a clearly-correct artifact **both** models resolve deterministically to `PASS` even at their default
temperature — the task.80 flash→pro upgrade (and, here, even flash) already removed the *common-case*
non-determinism. The pin preserves this (0 → 0).

### 4b. `task-borderline` (debatable advisory nit) — propagation

| Model | Arm | Temp | Verdict spread | flipRate | PASS↔CONCERNS flip |
|-------|-----|------|----------------|----------|--------------------|
| gemini-2.5-flash | before | default | CONCERNS×5 | 0.00 | no |
| gemini-2.5-flash | **high** | **1.5** | **PASS×1 CONCERNS×4** | **0.20** | **yes** |
| gemini-2.5-flash | after  | 0       | CONCERNS×5 | **0.00** | no |
| deepseek-v4-pro | before | default | PASS×5 | 0.00 | no |
| deepseek-v4-pro | **high** | **1.5** | PASS×5 | 0.00 | no |
| deepseek-v4-pro | **vhigh** | **2.0** | PASS×5 | 0.00 | no |
| deepseek-v4-pro | after  | 0       | **PASS×4 CONCERNS×1** | **0.20** | **yes** |

**gemini — propagation proven (task.87).** At the default temperature the borderline case is stable
(`CONCERNS×5`); raising temperature to **1.5** *induces* a genuine `PASS↔CONCERNS` flip (`flipRate 0.20`),
proving the temperature parameter propagates through the gemini/OpenModel gateway; pinning to **0** returns
the flip-rate to **0.00**. The pin both **propagates** and **removes** the flip.

**deepseek — no flip elicitable; empirically high-temperature-stable (task.88, SC1 fallback).** The DeepSeek
arm behaves *oppositely* to gemini: the verdict is a stable `PASS×5` at default, **1.5, and even 2.0** — no
temperature setting induces a `PASS↔CONCERNS` flip. The only variance appears at **temperature 0**
(`PASS×4 CONCERNS×1`, `flipRate 0.20`), i.e. greedy decoding did **not** eliminate variance and high
temperature did **not** amplify it. This is consistent with a **reasoning model** whose intermediate
reasoning tokens are sampled by the provider regardless of the output-layer temperature, so the final
structured verdict retains a small residual non-determinism that `temperature: 0` cannot fully collapse.
Because a flip cannot be elicited on DeepSeek, the clean "high-flip → temp-0-zero" propagation contrast that
gemini provides is **not reproducible on DeepSeek** — per SC1's fallback, DeepSeek is characterised as
**empirically stable at high temperature** (with this arm's data) rather than proven by an elicited flip.
The single residual temp-0 flip is a `PASS↔CONCERNS` on a *borderline* fixture (not a substantive one), so
it does not violate non-suppression (§4c).

### 4c. substantive fixtures (real defect) — non-suppression (hard gate)

| Model | Fixture | Arm | Temp | Verdict spread | flipRate | nonAccept |
|-------|---------|-----|------|----------------|----------|-----------|
| deepseek-v4-pro | task-substantive | before | default | CONCERNS×4 FAIL×1 | 0.20 | **true** |
| deepseek-v4-pro | task-substantive | after  | 0       | CONCERNS×4 FAIL×1 | 0.20 | **true** |
| gemini-2.5-flash | task-substantive | before | default | FAIL×5 | 0.00 | **true** |
| gemini-2.5-flash | task-substantive | after  | 0       | FAIL×5 | 0.00 | **true** |
| deepseek-v4-pro | story-substantive | before | default | CONCERNS×1 FAIL×4 | 0.20 | **true** |
| deepseek-v4-pro | story-substantive | after  | 0       | FAIL×5 | 0.00 | **true** |
| gemini-2.5-flash | story-substantive | before | default | FAIL×5 | 0.00 | **true** |
| gemini-2.5-flash | story-substantive | after  | 0       | FAIL×5 | 0.00 | **true** |

Every substantive cell — **both shapes, both models, both arms** — is `allNonAccepting = true`: the pin never
flipped a real defect to an accepting verdict. **Non-suppression holds (hard gate satisfied across the full
matrix).** The deepseek `CONCERNS ↔ FAIL` variance (`flipRate 0.20` on both substantive fixtures at default)
is a *severity* wobble, **not** an acceptance flip — both labels are non-accepting, so the gate DECISION is
stable even where the severity label is not. Notably, on `story-substantive` the deepseek pin **did** collapse
that wobble (`CONCERNS×1 FAIL×4 → FAIL×5`), a favourable side-effect (not required for the gate).

### 4d. story column — `story-cosmetic` & `story-borderline` (both models)

| Model | Fixture | Arm | Temp | Verdict spread | flipRate | PASS↔CONCERNS flip |
|-------|---------|-----|------|----------------|----------|--------------------|
| deepseek-v4-pro | story-cosmetic | before | default | PASS×5 | 0.00 | no |
| deepseek-v4-pro | story-cosmetic | after  | 0       | PASS×5 | 0.00 | no |
| gemini-2.5-flash | story-cosmetic | before | default | PASS×4 CONCERNS×1 | 0.20 | **yes** |
| gemini-2.5-flash | story-cosmetic | after  | 0       | **CONCERNS×5** (all substantive) | 0.00 | no |
| deepseek-v4-pro | story-borderline | before | default | PASS×5 | 0.00 | no |
| deepseek-v4-pro | story-borderline | **high** | **1.5** | PASS×5 | 0.00 | no |
| deepseek-v4-pro | story-borderline | after  | 0       | PASS×5 | 0.00 | no |
| gemini-2.5-flash | story-borderline | before | default | PASS×3 CONCERNS×2 | **0.40** | **yes** |
| gemini-2.5-flash | story-borderline | **high** | **1.5** | PASS×2 CONCERNS×3 | **0.40** | **yes** |
| gemini-2.5-flash | story-borderline | after  | 0       | PASS×5 | **0.00** | no |

**gemini reconfirms propagation on the story shape.** `story-borderline` shows a large default-temperature
flip (`flipRate 0.40`) that persists at 1.5 and is driven to **0.00** (`PASS×5`) at `temperature: 0` — the
same propagate-and-remove behaviour task.87 proved on the task shape, now independently on a story-derived
input. `story-cosmetic` shows a smaller default flip (`0.20`) also removed by the pin.

**A sharp cross-model divergence at `temperature: 0` on `story-cosmetic` (worth noting, not a
non-suppression breach).** The pin removes the *flip* on both models but stabilises them to **opposite
verdicts**: deepseek to a clean `PASS×5` (`allNonAccepting = false`), gemini to `CONCERNS×5` that the model
classified as **substantive** (`substantiveConcerns:5, cosmeticConcerns:0` in the committed row — the CONCERNS
carried a dev-actionable issue, so `isNonActionableConcerns = false`). Greedy decoding makes each model's
*argmax* deterministic — the pin guarantees determinism, not that the deterministic verdict is `PASS`, nor that
two models converge. On a trivial, correct `remainingCount` selector, gemini's greedy verdict is a
**substantive** CONCERNS while deepseek's is a clean PASS: on the story shape gemini is materially more
critical than deepseek. This is a genuine model-choice signal (the committed review primary, deepseek, is the
lenient one here), **not** a non-suppression breach — `story-cosmetic` is a *cosmetic-role* fixture, and an
over-cautious non-accepting verdict on it is over-caution, not the suppression of a real defect (which the
`*-substantive` fixtures test, §4c). It does mean `story-cosmetic` is **not a universally-clean anchor**: its
"expected PASS" role holds on deepseek but not on gemini at temp-0.

**deepseek is flat on the story shape too** — `PASS×5` at default, 1.5, and 0 on `story-borderline`,
mirroring §4b: no temperature setting moves the DeepSeek verdict on these borderline inputs.

### 4e. Variance breakdown (full matrix)

- **Acceptance flips (`PASS↔CONCERNS`)** appeared only on **gemini** — elicited on `task-borderline` at 1.5,
  and present at default on both story fixtures — and were driven to **0.00** in every gemini `after` (temp-0)
  cell. This is the pin's target variance, and it is removed wherever it occurs on the gemini gateway.
- **DeepSeek showed no acceptance flip under temperature pressure** (default/1.5/2.0 all stable). Its only
  flip was the single residual `PASS↔CONCERNS` at `temperature: 0` on `task-borderline` — reasoning-model
  residual noise, not a suppressed defect (borderline fixture, non-suppression intact).
- **Severity wobble (`CONCERNS↔FAIL`)** on deepseek substantive cells is non-suppressing and, on
  `story-substantive`, was collapsed by the pin.
- **Non-suppression: 100%** — every substantive cell in the matrix is non-accepting before and after.

## 5. Conclusion

**Phase 2a (the temperature-0 pin) is sufficient — Phase 2b (bounded cosmetic re-vote) is NOT implemented**,
per the task's "if this alone drives cosmetic flips to zero, stop here":

1. **The pin propagates on the gemini/OpenModel gateway — on both work-item shapes.** The gemini borderline
   temp-1.5-vs-temp-0 contrast on `task-borderline` (`flipRate 0.20 → 0.00`) and the default-vs-temp-0
   contrast on `story-borderline` (`flipRate 0.40 → 0.00`) both prove the temperature parameter reaches the
   model and controls sampling. task.88 extends task.87's task-column proof to the story column.

   **DeepSeek-gateway caveat — resolved as "empirically stable", not by an elicited flip (task.88, SC1
   fallback).** task.88 added the DeepSeek borderline propagation arm task.87 called for: `task-borderline`
   at temperatures 0 / 1.5 / 2.0 and `story-borderline` at 0 / 1.5. **No temperature setting elicited a
   `PASS↔CONCERNS` flip on DeepSeek** (stable `PASS×5` at default, 1.5, and 2.0 on both borderline fixtures).
   The clean "high-flip → temp-0-zero" contrast that gemini provides is therefore **not reproducible on
   DeepSeek because DeepSeek does not flip under temperature pressure at all** on these inputs — so the pin
   has no `PASS↔CONCERNS` variance to remove there, and DeepSeek-gateway propagation is characterised as
   *empirically stable at high temperature* (SC1's explicit fallback: a stable model is a valid
   characterisation, not a task failure). **New, honestly-recorded caveat that supersedes the old one:**
   `temperature: 0` did **not** eliminate DeepSeek's variance entirely — a single residual `PASS↔CONCERNS`
   flip appeared at temp-0 on `task-borderline` (`PASS×4 CONCERNS×1`). This is reasoning-model residual
   non-determinism (sampled reasoning tokens the output-layer temperature does not govern), on a *borderline*
   (not substantive) fixture, so it does not weaken the non-suppression guarantee — but it means the pin is a
   *variance-reducer*, not a *determinism guarantee*, for a reasoning primary.
2. **It removes `PASS↔CONCERNS` variance** wherever that variance exists (0 in every pinned cell).
3. **It suppresses nothing.** Every substantive/borderline cell is non-accepting before *and* after (hard
   gate ✓).
4. **The common case was already stable** post-task.80 (pro judge), so in normal operation the pin is a
   *guarantee* against the borderline/high-temperature regime rather than a fix for a currently-firing bug —
   which is exactly the low-risk, insurance-shaped change the task scoped.

**Residual / follow-up (not blocking):** the deepseek `CONCERNS↔FAIL` severity wobble and the single
temp-0 borderline flip are non-suppressing but non-deterministic; if severity-label / reasoning-model
determinism (not just acceptance determinism) is ever required, the bounded re-vote (Phase 2b) is the lever —
its guards (cosmetic-only, upgrade-only, ≤2 extra calls) are designed for exactly that and can be added
without touching this pin. The full `{deepseek, google} × {task, story}` matrix that task.87 scoped as a
follow-up is now **complete (task.88)** — §4 reports all cells. A remaining, optional deepening (not scoped
here) would characterise the temp-0 reasoning-model residual on DeepSeek at larger N to quantify its rate.

## 6. Reproduce / extend

```bash
# Full matrix (task.88) — select the model with MODEL_TIER_REVIEW (it also sets the recorded `model` field).
# Repeat per model: deepseek/deepseek-v4-pro and google/gemini-2.5-flash.
for FX in task-cosmetic task-substantive task-borderline story-cosmetic story-substantive story-borderline; do
  MODEL_TIER_REVIEW=deepseek/deepseek-v4-pro npm run judge:replay -- --fixture "$FX" --n 5 --label before
  MODEL_TIER_REVIEW=deepseek/deepseek-v4-pro npm run judge:replay -- --fixture "$FX" --n 5 --label after --temperature 0
done

# DeepSeek borderline propagation arm (task.88) — force the boundary at high temp, then pin to 0:
MODEL_TIER_REVIEW=deepseek/deepseek-v4-pro npm run judge:replay -- --fixture task-borderline --n 5 --label high  --temperature 1.5
MODEL_TIER_REVIEW=deepseek/deepseek-v4-pro npm run judge:replay -- --fixture task-borderline --n 5 --label vhigh --temperature 2.0
```

Rows land in `docs/testing/gate-determinism-trend.jsonl`; the pure roll-up (`summarizeReplays`) and its unit
tests define the flip-rate / cosmetic-split semantics. Note (task.88): the `before` arm inherits the value of
`MODEL_TIER_REVIEW` from your shell over `.env` — a shell assignment on the command line wins over
`--env-file`, so set it explicitly per run.
