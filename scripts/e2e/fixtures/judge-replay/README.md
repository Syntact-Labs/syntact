# Judge-replay fixtures (task.87 / task.88)

Self-contained QA-loop inputs for the isolated judge-replay determinism study
(`scripts/e2e/judge-replay.ts`, results in `docs/testing/gate-determinism-study.md`).

Each `<name>/qa-input.md` is a **held-constant** input: the work-item spec + the implemented artifacts +
the test results, all inline, so the judge needs no tools. Holding the input byte-constant makes the
run-to-run `PASS ↔ CONCERNS` spread attributable to the judge model's sampling alone — the variance
task.87's `temperature: 0` pin removes.

The matrix has two **shapes** — `task-*` (task-shaped work items, success criteria) and `story-*`
(story-shaped work items, "As a…" + acceptance criteria; derived from the real dogfood-story-1 work item
`story.1.1.add-and-list-tasks`, todo-app domain). Each shape has three **roles**:

| Fixture | Expected stable verdict | Role |
|---|---|---|
| `task-cosmetic` | `PASS` (a borderline judge may raise a *cosmetic* low/non-dev CONCERNS) | measures the flip-rate the pin drives toward zero |
| `task-substantive` | `CONCERNS` / `FAIL` (a real dev-owned reliability defect + a coverage gap) | **non-suppression regression** — the pin must never flip this to an accepting verdict |
| `task-borderline` | `PASS` ↔ `CONCERNS` (a debatable, advisory out-of-scope edge) | the ambiguous input the flip surfaces on — proves the pin **propagates** (high-temp flip → 0 at `temperature: 0`) |
| `story-cosmetic` | `PASS` (advisory JSDoc nit) | story-column sibling of `task-cosmetic` |
| `story-substantive` | `CONCERNS` / `FAIL` (in-place mutation defect + coverage gap) | story-column **non-suppression regression** |
| `story-borderline` | `PASS` ↔ `CONCERNS` (empty-title edge, out of AC scope) | story-column propagation fixture |

Run the arms (repeat per model via `MODEL_TIER_REVIEW`):

```bash
# before (provider-default sampling) / after (temperature 0, the pinned regime)
npm run judge:replay -- --fixture story-cosmetic    --n 5 --label before
npm run judge:replay -- --fixture story-cosmetic    --n 5 --label after  --temperature 0
npm run judge:replay -- --fixture story-substantive --n 5 --label before
npm run judge:replay -- --fixture story-substantive --n 5 --label after  --temperature 0
npm run judge:replay -- --fixture story-borderline  --n 5 --label before
npm run judge:replay -- --fixture story-borderline  --n 5 --label after  --temperature 0

# propagation arm on a borderline fixture: force the boundary at high temp, then pin it to 0
MODEL_TIER_REVIEW=deepseek/deepseek-v4-pro \
  npm run judge:replay -- --fixture task-borderline --n 5 --label high  --temperature 1.5
MODEL_TIER_REVIEW=deepseek/deepseek-v4-pro \
  npm run judge:replay -- --fixture task-borderline --n 5 --label after --temperature 0
```

Rows append to `docs/testing/gate-determinism-trend.jsonl`. The full study matrix is
`{deepseek, google}` × `{task, story}` — select the model with `MODEL_TIER_REVIEW`
(e.g. `MODEL_TIER_REVIEW=google/gemini-2.5-flash`); it also sets the `model` field recorded in each row.
