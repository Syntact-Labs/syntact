---
title: Develop-Story Mastra Workflow — Visual Walkthrough
domain: development
feature: develop-story-workflow
type: diagram
status: Draft
version: 3.2
created: 2026-05-30
updated: 2026-06-05
author: gamaroff@gmail.com
source: prd.develop-story-workflow.md
---

# Develop-Story Mastra Workflow — Visual Walkthrough

Companion diagrams for [`prd.develop-story-workflow.md`](./prd.develop-story-workflow.md) (PRD v1.24).

**The one idea behind the whole PRD.** This is a *generic development-agent service*. You point it at
**any** remote GitHub/Bitbucket repository by passing the repo's URL as run input. It clones that repo
into a private, throwaway working directory and runs an 8-step "develop one story" pipeline against the
clone. The Mastra app (`syntact`) is only where the code runs — **every file read, edit, test,
branch, commit, push, and PR happens inside the cloned target repo, never in the app's own folder.**

It runs **fully autonomously by default**. An optional, opt-in set of **approval gates** can pause the
run for a human decision at four points (review questions, QA questions, before finalise, and on any
HALT); with no gates configured the happy path never blocks for input.

## How to read these diagrams

Each diagram keeps the boxes short and puts the detail — including the exact PRD requirement IDs — in a
table right below it. Read the picture for the shape; read the table when you want the specifics.

**Shapes and colours**

| Element | Meaning |
| --- | --- |
| Rounded ends (stadium) | A start, an entry point, or a terminal state |
| Rectangle | An action the pipeline performs |
| Diamond | A decision / guard (a yes-or-no check) |
| 🟥 Red node | **HALT** — the run stops here on purpose |
| 🟩 Green node | A success entry/exit |
| 🟨 Yellow node | A bounded loop, or a phase boundary / teardown |
| 🟦 Blue node | An **opt-in approval gate** — a `suspend()` for a human decision (only when configured) |
| Dashed arrow | A failure path leading to teardown |

**Requirement IDs** (e.g. `FR9`, `NFR1`, `CR2`) live only in the tables. They point back to the
matching requirement in the PRD so you can trace any box to its source.

**The diagrams, in reading order**

1. [The pipeline at a glance](#1-the-pipeline-at-a-glance) — the whole flow in ten boxes
2. [Phase -1 · Provision the clone](#2-phase-1--provision-the-clone)
3. [Phase 0 · Resolve the story](#3-phase-0--resolve-the-story)
4. [Stages 1–2 · Branch & review](#4-stages-12--branch--review)
5. [Stage 3 · The develop loop](#5-stage-3--the-develop-loop)
6. [Stages 5–6 · The QA loop](#6-stages-56--the-qa-loop)
7. [Stages 7–8 · Finalise, commit & teardown](#7-stages-78--finalise-commit--teardown)
8. [The building blocks (architecture)](#8-the-building-blocks-architecture)
9. [Pause & resume (durability)](#9-pause--resume-durability)
10. [Supervised execution (opt-in approval gates)](#10-supervised-execution-opt-in-approval-gates)
11. [The data the workflow remembers (state)](#11-the-data-the-workflow-remembers-state)
12. [How the work is broken into epics](#12-how-the-work-is-broken-into-epics)

---

## 1. The pipeline at a glance

The happy path runs left-to-right through ten steps. Two of them — **Develop** and **QA** — are loops
that repeat until they succeed or hit a hard cap. Any guard along the way can stop the run early
("HALT"); every ending, success or HALT, flows into teardown. When approval gates are configured, the
marked stages can additionally pause for a human (see [§10](#10-supervised-execution-opt-in-approval-gates)).

```mermaid
flowchart TD
    A(["Start · pointed at a target repo"]) --> P["Phase -1 · Provision clone"]
    P --> R["Phase 0 · Resolve story"]
    R --> B["Stage 1 · Create branches"]
    B --> V["Stage 2 · Review story"]
    V --> D["Stage 3 · Develop (loop)"]
    D --> PR["Stage 4 · Open PR"]
    PR --> Q["Stages 5-6 · QA (loop)"]
    Q --> F["Stage 7 · Finalise"]
    F --> C["Stage 8 · Commit"]
    C --> Z(["Done"])
    Z --> T["Teardown · remove clone + sandbox"]
    D -.->|any guard fails| T
    Q -.->|any guard fails| T

    classDef loop fill:#fff3cd,stroke:#b7950b;
    classDef term fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    classDef gate fill:#d6eaf8,stroke:#2471a3,color:#1a5276;
    class D,Q loop;
    class A,Z term;
    class V,Q,F gate;
```

| Step | What happens | Requirement |
| --- | --- | --- |
| Phase -1 · Provision | Clone the named target repo into a private per-run folder; bind a sandbox | FR0 |
| Phase 0 · Resolve | Find the story file inside the clone; work out epic/story IDs and mode | FR2, FR3 |
| Stage 1 · Branches | Create the epic + story branches; tell the tracker work has started | FR4 |
| Stage 2 · Review | Review the story (or skip if already reviewed); 🟦 `review-clarifications` gate | FR5, FR27 |
| Stage 3 · Develop | Write the code — repeats up to 5 times until ready | FR6, FR7 |
| Stage 4 · Open PR | Open a pull request against the epic branch | FR8 |
| Stages 5-6 · QA | Review quality, fix, re-review — repeats up to 5 cycles; 🟦 `qa-clarifications` gate | FR9, FR17, FR28 |
| Stage 7 · Finalise | Check Definition of Done, mark the story accepted; 🟦 `pre-finalise` gate | FR10, FR25 |
| Stage 8 · Commit | Commit and push the final changes and the report | FR11 |
| Teardown | Delete the working folder and sandbox on **clean completion or a deny/abort** | FR23 |

> Every numbered stage can HALT on a failed guard; the dashed arrows show only the two most common
> (the develop and QA loops). On a default HALT the snapshot and working dir are **preserved** (the run
> stays resumable from its halt step, D2); only a clean finish or a gate deny/abort tears the clone down.
> The 🟦-marked stages each own an **opt-in** approval gate (`on-halt` additionally fires at any HALT) —
> inert unless named in `approvalGates`.

---

## 2. Phase -1 · Provision the clone

Before any work, the service turns the run input into a private working copy of the target repo. If the
repo doesn't follow the expected `docs/` convention, it stops immediately — before touching any branch
or tracker.

```mermaid
flowchart TD
    A(["Run input · repoUrl, baseBranch, storyRef,<br/>credentialsRef, jiraBaseUrl?, trackerOverride?, approvalGates[]"]) --> P1["Parse repo URL into owner / name / host"]
    P1 --> P2["Resolve credentials into a scoped token"]
    P2 --> P3["Clone the repo into a per-run working dir"]
    P3 --> P4["Bind an isolated sandbox to it"]
    P4 --> P5["Record working dir + approvalGates echo in state"]
    P5 --> P6{"Does the clone have a docs/ tree?"}
    P6 -->|no| H(["HALT · not a conforming repo"])
    P6 -->|yes| OK(["Ready → Phase 0"])

    classDef halt fill:#ffd5d5,stroke:#c0392b,color:#7b241c;
    classDef ok fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    class H halt;
    class A,OK ok;
```

| Box | What it does | Requirement |
| --- | --- | --- |
| Parse repo URL | Derive `repoHost` / `repoOwner` / `repoName` from `repoUrl` | FR0, FR15 |
| Resolve credentials | Turn the opaque `credentialsRef` into a short-lived, repo-scoped git token | NFR8 |
| Clone into per-run dir | `git clone @ baseBranch` into a folder keyed by `runId` (the "working dir") | FR0, FR22 |
| Bind a sandbox | Bind an isolated sandbox so target-repo code never runs in the host process | NFR9 |
| Record working dir | Store `workingDir` (+ the `approvalGates` config echo) so every later step reads/writes inside the clone | FR21, FR24 |
| docs/ tree check | If the clone has no conforming `docs/` tree (CR6), stop before any side-effect | FR0 |

> Run input is now the full **9-field** contract: `repoUrl` (+ derived `repoHost`/`repoOwner`/`repoName`),
> `baseBranch` (default `develop`), `storyRef`, `credentialsRef`, optional `jiraBaseUrl` /
> `trackerOverride`, and the opt-in `approvalGates[]` (default `[]` ⇒ fully autonomous, FR19).

---

## 3. Phase 0 · Resolve the story

With the clone in place, figure out *which* story to build, enforce the structural preconditions, refuse
to redo finished work, and set the mode (lite vs standard) that shapes the rest of the run.

```mermaid
flowchart TD
    A(["From Phase -1"]) --> R1["Resolve the story reference into a story file"]
    R1 --> R2["Derive epic + story IDs and the epic branch"]
    R2 --> EP{"Has an epic: frontmatter field?"}
    EP -->|no| H1(["HALT · missing epic reference"])
    EP -->|yes| NORM["Normalize deprecated status synonyms"]
    NORM --> Q{"What is the story status?"}
    Q -->|"Ready for Review / accepted / cancelled"| H2(["HALT · terminal — nothing to do"])
    Q -->|"not in the lifecycle enum"| H3(["HALT · unexpected status"])
    Q -->|"Draft / Planned / Ready for Development / In Progress"| M["Detect lite vs standard mode<br/>+ store hasSuccessCriteriaTable"]
    M --> L["Load the always-load context files"]
    L --> OK(["Ready → Stage 1"])

    classDef halt fill:#ffd5d5,stroke:#c0392b,color:#7b241c;
    classDef ok fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    class H1,H2,H3 halt;
    class A,OK ok;
```

| Box | What it does | Requirement |
| --- | --- | --- |
| Resolve the story reference | Accept a path / dir / filename / GitHub issue / Jira key and find the story file inside the clone | FR2, FR21 |
| Derive IDs | Work out `storyId`, `storyDir`, and the parent `epicBranch` (`feature/epic.{n}.{name}`, CR5) | FR2 |
| `epic:` precondition | If the story carries no `epic:` frontmatter field, stop before any side-effect (distinct from, and prior to, epic-file-not-found) | FR2 (R3-9) |
| Normalize synonyms | Map deprecated status synonyms (`Ready for QA → Ready for Review`, `Completed → Accepted`, …) before gating | FR2, CR6 (R3-20) |
| Terminal status? | `Ready for Review` / `accepted` / `cancelled` halt before any branch/tracker side-effect (`cancelled` is read-only — never written) | FR2 (R3-21) |
| Unexpected status? | Any status outside the recognized enum halts as "unexpected" rather than proceeding silently | FR2 (R3-2) |
| Detect mode | Set lite vs standard from risk level (<3 tasks, single module); also emit `hasSuccessCriteriaTable` for the FR17 gate | FR3 (R3-24) |
| Load context files | Read the project's "always load" files to feed the develop agent later | FR20 |

> **`Planned` routes exactly like `Draft`** — it is a valid pre-development status (review runs, FR5),
> neither terminal nor "unexpected" (CR6 #2). These resolve/prepare checks are independent, so the
> workflow runs them concurrently (a parallel fan-out) before Stage 1.

---

## 4. Stages 1–2 · Branch & review

Cut the branches, announce that work has started, then review the story — unless it was already
reviewed. The review stage runs in **validate-and-apply** mode: it edits the story doc and promotes it.

```mermaid
flowchart TD
    A(["From Phase 0"]) --> B1["Ensure the epic branch exists"]
    B1 --> B2["Create the story branch from it"]
    B2 --> B3["Commit the initial state"]
    B3 --> B4["Tracker · start comment, In Progress,<br/>default P2 (GitHub board only) · verify+retry"]
    B4 --> Q{"Skip review? (status × report matrix)"}
    Q -->|"promoted + report exists"| SK["Skip the review"]
    Q -->|"Draft / promoted-without-report"| RV["Review agent · validate-and-apply:<br/>edits the doc, scores readiness"]
    RV --> GATE{{"🟦 review-clarifications gate?"}}
    GATE -->|"configured + questions"| SUS["suspend() · ask the human QP1–QP3"]
    GATE -->|"unset / no questions"| P
    SUS --> P{"Promoted? (≥8/10, 0 critical → Ready for Development)"}
    P -->|"no · NEEDS REVISION / un-promoted"| H(["HALT · review failed"])
    P -->|yes| OK(["Ready → Develop"])
    SK --> OK

    classDef halt fill:#ffd5d5,stroke:#c0392b,color:#7b241c;
    classDef ok fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    classDef gate fill:#d6eaf8,stroke:#2471a3,color:#1a5276;
    class H halt;
    class A,OK ok;
    class GATE,SUS gate;
```

| Box | What it does | Requirement |
| --- | --- | --- |
| Ensure the epic branch | Create the parent epic branch from `baseBranch` if missing (idempotent) | FR4, CR5 |
| Create the story branch | Branch `feature/story.{epic}.{story}.{name}` off the epic branch | FR4, CR5 |
| Tell the tracker | Post a start comment, move status to "In Progress", set default Priority **P2 on the GitHub board only** (Jira MUST NOT) — *after* branching, **post-condition verified** with one retry | FR4, FR14 (R3-3/R3-6) |
| Skip matrix | Skip only when the story is promoted **and** a co-located review report exists; a status set *without* a report still runs the review | FR5 (G7) |
| Review agent | Validate-and-apply mode: apply critical+important fixes to the doc, promote `Draft → Ready for Development` on a GO; write `…review.{n}.{name}.md` | FR5, FR19 |
| 🟦 review-clarifications | When configured, the agent emits structured QP1–QP3 questions and the stage `suspend()`s for the human; answers feed the review + develop context | FR27 |
| Promoted? | Promotion bar is **≥ 8/10 with 0 critical**; a NO-GO / un-promoted outcome halts | FR5 (R2-10) |

---

## 5. Stage 3 · The develop loop

The develop agent writes code and runs tests, over and over, until the story is ready — capped at **5
passes**. The first pass gets rich context (a map of the code, any plan file, the always-load files);
later passes get lighter resume context. Failing tests are triaged, then a bounded **three-strikes**
escalation reacts before the loop re-audits the story status.

```mermaid
flowchart TD
    A(["Enter develop loop · max 5 passes"]) --> F{"First pass?"}
    F -->|yes| C1["Give the agent: code map + plan + always-load context"]
    F -->|"no / resume"| C2["Give the agent: resume context only"]
    C1 --> DEV["Develop agent edits code + runs tests in the sandbox"]
    C2 --> DEV
    DEV --> T{"Are tests failing?"}
    T -->|yes| TR["Triage failures · real / flaky / unrelated"]
    TR --> S3{"Three-strikes on the same fix?"}
    S3 -->|"1st → fix · 2nd → alt approach"| DEV
    S3 -->|"3rd → blocker"| H1(["HALT · document the blocker"])
    T -->|no| CHK{"Audit the story status"}
    CHK -->|"Ready for Review / accepted"| OK(["Develop complete → Open PR"])
    CHK -->|"In Progress · passes left + progress made"| F
    CHK -->|"In Progress · hit 5 passes or stalled"| H2(["HALT · cannot complete"])
    CHK -->|"any other status"| H3(["HALT · log the actual status"])

    classDef halt fill:#ffd5d5,stroke:#c0392b,color:#7b241c;
    classDef ok fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    class H1,H2,H3 halt;
    class A,OK ok;
```

| Box | What it does | Requirement |
| --- | --- | --- |
| First-pass context | On pass 1, provide a ~20-file surface map, any `…plan…md`, and the always-load files (a stale plan triggers one surface-map re-run) | FR6, FR20 |
| Resume context | On later passes (or after resume), provide only lightweight resume context | FR6 |
| Develop agent | Edit code toward the AC (story-doc writes confined to Tasks / Dev Agent Record / Status); all edits/tests run in the sandbox | FR6, NFR9 |
| Triage failures | A separate agent classifies failures as real / flaky / unrelated so the loop reacts on the summary, not raw logs | FR7 |
| Three-strikes | Same-fix repeats escalate: 1st → fix, 2nd → reconsider approach (`next_file` hint), 3rd → HALT with a documented blocker (orthogonal to the 5-pass cap) | FR7 |
| Status audit | 4 outcomes: `Ready for Review`/`accepted` → exit; `In Progress` → stall/cap; **any other status → HALT and log it**. Stall = no checkbox-count increase **and** no new commit | FR6, NFR1 (R3-1/R3-13) |

---

## 6. Stages 5–6 · The QA loop

QA reviews quality and produces a gate. It exits **only** on a clean `PASS` (empty `top_issues`) or a
`WAIVED` gate. Otherwise a fix agent patches, commits, and pushes, and the loop re-reviews — capped at
**5 cycles**. **Four** non-cap halts can stop it early.

```mermaid
flowchart TD
    A(["Enter QA loop · max 5 cycles"]) --> MODE{"Lite mode?"}
    MODE -->|standard| MAP["Run the traceability mapper (if >2 ACs)"]
    MODE -->|lite| SKIP["Skip mapper · direct tools only"]
    MAP --> QR["QA agent produces a gate result"]
    SKIP --> QR
    QR --> CLAR{{"🟦 qa-clarifications gate?"}}
    CLAR -->|"configured + ambiguous"| SUS["suspend() · risk / severity / waiver decisions"]
    CLAR -->|"unset / clear"| TRUNC
    SUS --> TRUNC{"Findings overflow? (truncated_count > 0)"}
    TRUNC -->|yes| H0(["HALT · issues exceed one-pass capacity"])
    TRUNC -->|no| G{"Exit? PASS+empty top_issues, or WAIVED+active"}
    G -->|yes| OK(["QA passed → Finalise"])
    G -->|no| FIX["QA-fix agent · Ready for Review → In Progress,<br/>fixes, commits, pushes"]
    FIX --> E{"Did the fix change any code?"}
    E -->|"no · empty diff"| H1(["HALT · unfixable"])
    E -->|yes| PRD{"Is the PR still open? (null → re-poll once → OPEN)"}
    PRD -->|"confirmed merged/closed"| H2(["HALT · PR diverged"])
    PRD -->|yes| CAP{"Reached 5 cycles?"}
    CAP -->|no| MODE
    CAP -->|yes| H3(["HALT · escalate"])

    classDef halt fill:#ffd5d5,stroke:#c0392b,color:#7b241c;
    classDef ok fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    classDef gate fill:#d6eaf8,stroke:#2471a3,color:#1a5276;
    class H0,H1,H2,H3 halt;
    class A,OK ok;
    class CLAR,SUS gate;
```

| Box | What it does | Requirement |
| --- | --- | --- |
| Lite mode? | In lite mode, skip the traceability mapper and tell QA to use direct tools only; in standard, the mapper also needs an AC section with **>2** ACs | FR17 |
| QA agent | Produce a quality gate result (`.gate.{num}.yml`: gate / top_issues / nfr_validation / waiver) | FR9 |
| 🟦 qa-clarifications | When configured, surface risk-context / severity / **waiver** / fix-approach questions via `suspend()`; a waiver needs an approver + reason | FR28, NFR10 |
| Findings overflow | `truncated_count > 0` halts **unconditionally** (even fully autonomous) — issues exceed one-pass capacity | FR9 (G3) |
| Exit predicate | Exit only on `gate==PASS` **with empty `top_issues`**, or `gate==WAIVED` **with `waiver.active`** — the enum value alone never exits | FR9 (R3-19) |
| QA-fix agent | Apply targeted fixes (story `Ready for Review → In Progress`), commit (excluding the report), push | FR9, NFR9 (R3-5) |
| Empty diff? | If a fix changed nothing, the issues are unfixable — stop | FR9 |
| PR still open? | A null/indeterminate poll re-polls once then proceeds as OPEN; only a confirmed `MERGED`/`CLOSED` is the diverged halt | FR9 (R3-8) |
| 5-cycle cap | After 5 cycles without a pass, stop and write an escalation artifact | FR9, NFR1 |

---

## 7. Stages 7–8 · Finalise, commit & teardown

Finalise checks the Definition of Done across **five dimensions**, accepts the story only when every
dimension passes *and* the latest QA gate is `PASS`/`WAIVED`, then commits the final changes and report;
teardown cleans up on a clean finish.

```mermaid
flowchart TD
    A(["From QA pass"]) --> F1["Finalise agent · 5 DoD dimensions:<br/>AC · security · compliance · docs · NFR"]
    F1 --> Q{"Every dimension PASS AND latest QA gate PASS/WAIVED?"}
    Q -->|"no · gaps / FAIL / NEEDS_MANUAL_REVIEW"| H(["HALT · not done"])
    Q -->|yes| GATE{{"🟦 pre-finalise gate?"}}
    GATE -->|"configured"| SUS["suspend() · DoD summary + PR URL for approver"]
    GATE -->|unset| F2
    SUS -->|approve| F2["Mark accepted · write completed_date / updated / pr_number"]
    SUS -.->|deny| H
    F2 --> F3["Post the DoD as a PR comment (idempotent upsert)"]
    F3 --> F4["Re-point tracker Document link to the durable branch"]
    F4 --> F5["Tracker · close / Done (verify + retry once)"]
    F5 --> C1["Commit + push final changes and the report"]
    C1 --> C2["Clear transient state"]
    C2 --> Z(["Clean completion"])
    Z --> T["Teardown · remove clone + sandbox, finalise the report"]
    H -.->|snapshot + clone preserved| T

    classDef halt fill:#ffd5d5,stroke:#c0392b,color:#7b241c;
    classDef ok fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    classDef phase fill:#fef9e7,stroke:#b7950b;
    classDef gate fill:#d6eaf8,stroke:#2471a3,color:#1a5276;
    class H halt;
    class A,Z ok;
    class T phase;
    class GATE,SUS gate;
```

| Box | What it does | Requirement |
| --- | --- | --- |
| Finalise agent | Verify the DoD across **5 dimensions** — AC-traceability, security, compliance, docs/changelog (4 ported) **+ NFR validation (1 added)** — each `PASS/FAIL/PARTIAL/NEEDS_MANUAL_REVIEW` | FR10 |
| Accept decision | Accept **only** when every DoD dimension passes **AND** the latest QA gate is `PASS`/`WAIVED`; a `FAIL` gate or any gap halts | FR10 |
| 🟦 pre-finalise | When configured, `suspend()` before accepting/commenting/closing; approve proceeds, deny HALTs with no tracker side-effect | FR25 |
| Post DoD comment | Post the full DoD body as a PR comment — **marker-keyed idempotent upsert** (edit in place on re-finalise) | FR10 |
| Re-point Document link | **Before** close, re-point the tracker issue's Document link to the durable branch (the feature branch is deleted after merge) | FR10, FR14 (R3-4) |
| Tracker close | Transition to Done / closed — **post-condition verified** (poller read-back, board column `Done`, retry once) | FR14 (R3-4) |
| Commit + push | Commit and push the remaining changes, including the final implementation report (the commit stage is its **sole** committer) | FR8, FR11 |
| Teardown | On clean completion (or a gate deny/abort) remove the working dir and sandbox; a default HALT **preserves** both for resume (D2) | FR23 |

> The implementation report is written incrementally throughout the run, but it is deliberately left out
> of the create-PR commit (Stage 4) — the commit stage (Stage 8) is its only committer, so the finished
> report lands in the PR with the final push. **Jira note:** the Document-link re-point *is* the
> `accepted → Done` transition (sync-driven); the candidate-list MCP transition is only a fallback (R3-10).

---

## 8. The building blocks (architecture)

Two boundaries matter most. **Left:** mechanical work (git, checks, counters, cleanup) is plain
deterministic code; thinking work (review, develop, QA, finalise, commit) is done by agents. **Right vs
left:** the host process holds only framework code and secrets; **all of the target repo's own code runs
in an isolated sandbox**, never in the host.

```mermaid
flowchart LR
    subgraph HOST["Mastra host process — framework code only"]
        direction TB
        WF["develop-story workflow"]
        DET["Deterministic tools<br/>git, checks, counters, cleanup"]
        FA["Functional agents<br/>review, develop, QA, finalise, commit"]
        AN["Analysis agents · seven<br/>structured output"]
        TRK["Tracker adapter<br/>GitHub / Jira / Bitbucket"]
        WS["Workspace<br/>per-run filesystem resolver"]
        AUTH["Credentials resolver"]
        GATE["Gate registry<br/>opt-in approvals (suspend)"]
        STORE["LibSQL store<br/>snapshots + traces"]
        WF --> DET
        WF --> FA
        WF --> AN
        WF --> TRK
        WF --> WS
        WF --> GATE
        WF --> STORE
        WS --> AUTH
        TRK --> AUTH
        DET --> AUTH
        GATE -.->|optional surface| TRK
    end

    subgraph SBX["Per-run sandbox — isolated, one per run"]
        direction TB
        CLONE["Clone of target repo"]
        EXEC["Runs target-repo code<br/>tests / build / install"]
        CLONE --- EXEC
    end

    REPO[("Remote target repo<br/>GitHub / Bitbucket")]

    WS -->|clone / re-clone| CLONE
    FA -->|edit + run tests| EXEC
    AUTH -->|scoped short-lived token| REPO
    TRK -->|comments, status, PRs| REPO

    classDef sand fill:#fdebd0,stroke:#ca6f1e;
    classDef store fill:#e8daef,stroke:#6c3483;
    classDef gate fill:#d6eaf8,stroke:#2471a3,color:#1a5276;
    class CLONE,EXEC sand;
    class STORE store;
    class GATE gate;
```

| Building block | What it is | Requirement |
| --- | --- | --- |
| Deterministic tools | Plain TypeScript for git, status checks, artifact checks, counters, cleanup — called directly, never by an agent | FR21, FR22 |
| Functional agents | The six LLM nodes that reason and edit: review, develop, QA, QA-fix, finalise, commit | (Epic 9) |
| Analysis agents | **Seven** read-only agents returning structured data: surface-map, loop-audit, test-triage, traceability-mapper, tracker-poll, resume-detector, **PR-body summariser** | (Epic 9) |
| Tracker adapter | One interface, three backends; picked from the input `repoUrl` host / `jiraBaseUrl`; every call retries and is non-blocking | FR14, FR15, FR16, NFR2, CR4 |
| Workspace | Routes each run to its own working dir (the clone) | FR0, FR21 |
| Credentials resolver | Turns `credentialsRef` into scoped, short-lived tokens; secrets are redacted from state/traces | NFR8 |
| Gate registry | Maps each opt-in gate name → the stage that owns it; the stage `suspend()`s only when the gate is configured | FR24, Epic 13 |
| LibSQL store | Holds workflow snapshots and traces; reused additively, no destructive migration | NFR6, NFR7, CR2 |
| Sandbox | Isolated per-run environment where the target repo's tests/build/install actually run | NFR9 |

> Registration is purely additive — the existing `weatherAgent` and scorers keep working unchanged
> (CR1, NFR5). The gate registry is inert unless `approvalGates` names a gate (Epic 13 is opt-in).

---

## 9. Pause & resume (durability)

The workflow can be suspended and resumed later, even in a brand-new process. The catch: the saved
snapshot remembers **state, not files**, so a cold resume finds the clone gone. A re-materialize gate
runs first and rebuilds the clone from `origin`. This is safe only because **every stage pushes its
commits before moving on**, so at most uncommitted work is lost.

```mermaid
sequenceDiagram
    autonumber
    participant Op as Operator
    participant WF as Workflow
    participant Gate as Re-materialize gate
    participant RD as Resume-detector
    participant Origin as Target repo (origin)
    participant Disk as Working dir + sandbox

    Note over WF,Disk: Every stage pushes its commits to origin before moving on
    WF->>WF: suspend (saves state, NOT the files)
    Op->>WF: resume — often in a brand-new process
    WF->>Gate: run this first, before choosing a stage
    Gate->>Disk: is the clone still on disk?
    alt clone is gone (cold resume)
        Gate->>Origin: re-clone + checkout the story branch
        alt branch absent on origin (deleted/premature merge)
            Gate-->>WF: blockingIssues[] → HALT for manual recovery
        else branch present
            Origin-->>Disk: fresh working tree
            Gate->>Disk: re-attach the sandbox
        end
    else clone still intact (warm)
        Gate->>Disk: reuse it
    end
    Gate->>RD: recommend a stage
    RD-->>WF: blockingIssues[] non-empty → HALT
    RD->>Disk: emit deltasSincePause[] (artifacts changed since their stage)
    Gate->>Disk: re-verify finished stages' artifacts (earlier-stage gap → blocking HALT)
    WF->>WF: continue from the correct stage
```

| Step | What it does | Requirement |
| --- | --- | --- |
| suspend | Persist a snapshot of state (not the filesystem) and pause; optionally post a non-blocking "paused" tracker comment | FR12 |
| re-materialize gate | Before anything else on resume, rebuild a missing clone: re-clone, fetch, checkout the story branch, re-attach the sandbox | FR12a |
| branch-absent HALT | If the story branch is gone from `origin` (deleted after a premature merge), emit `blockingIssues[]` and HALT | FR12a (R3-14) |
| resume-detector | Recommend a stage **and** emit `blockingIssues[]` (non-empty ⇒ HALT) + `deltasSincePause[]`; completed-stage agent outputs are restored from the snapshot, not re-dispatched | FR13 (R3-15/R3-26) |
| re-verify artifacts | A deterministic gate re-checks completed-stage artifacts against the fresh clone before skipping them; an **earlier**-stage proof gap is a blocking HALT | FR13 (R3-16) |
| continue | Resume from the right stage — under 2 seconds when warm | NFR3 |

> This replaces the old skill's lock file, `.summaries/*.json`, and **two** Claude Code hooks
> (`PreCompact`, `Stop`). There is **no** lock file: each run's private working dir keeps concurrent runs
> isolated by construction (FR22). Only `PreCompact`'s pause needed re-homing onto `suspend()`; `Stop`'s
> "never yield mid-pipeline" guarantee is structurally inherited from `.then()`/`.dountil` sequencing,
> and the earlier `PostToolUse:Skill` auto-advance hook is not ported at all (R3-27).

---

## 10. Supervised execution (opt-in approval gates)

By default the pipeline is fully autonomous (FR19) — no stage blocks on a human. When a run's
`approvalGates` names a gate, the owning stage `suspend()`s for a human decision at that point, riding
the **same** snapshot + re-materialize machinery as durability (§9) — so a pause is safe for hours or
days. Four gates ship; each is inert unless named.

```mermaid
flowchart TD
    CFG(["approvalGates[] (run input)"]) --> REG{"Which gate fires where?"}
    REG -->|review-clarifications| G1["Review stage · ask QP1–QP3 before promoting"]
    REG -->|qa-clarifications| G2["QA loop · risk / severity / waiver / fix-approach"]
    REG -->|pre-finalise| G3["Finalise · before accept / comment / close"]
    REG -->|on-halt| G4["Any HALT · develop-cap, three-strikes, QA halts, alignment / high-risk"]

    G1 --> SUS["Stage suspend(payload) + resumeSchema"]
    G2 --> SUS
    G3 --> SUS
    G4 --> SUS
    SUS --> WAIT{"Human decision via Studio / run.resume()<br/>(optionally mirrored as a PR/issue comment)"}
    WAIT -->|"approve / continue / answers"| GO["Re-enter the suspended step and proceed"]
    WAIT -->|"deny / abort"| BAIL["bail() → clean teardown (FR23)"]
    GO --> LOG["Append decision (+ approver) to approvalLog + report"]
    BAIL --> LOG

    classDef gate fill:#d6eaf8,stroke:#2471a3,color:#1a5276;
    classDef halt fill:#ffd5d5,stroke:#c0392b,color:#7b241c;
    classDef ok fill:#d5f5e3,stroke:#1e8449,color:#145a32;
    class CFG ok;
    class G1,G2,G3,G4,SUS,WAIT gate;
    class BAIL halt;
```

| Gate | Shape | What it pauses for | Requirement |
| --- | --- | --- | --- |
| `review-clarifications` | Question / answer | The review agent's QP1–QP3 clarifications before promoting the story; answers feed the review + develop context (no questions ⇒ no pause) | FR27 |
| `qa-clarifications` | Question / answer | The QA loop's three human-decision points — risk-context, ambiguous-gate (severity / **waiver** / priority), fix-approach; a waiver needs approver + reason | FR28, NFR10 |
| `pre-finalise` | Approve / deny | Before finalise accepts the story, posts the DoD comment, and closes the tracker issue | FR25 |
| `on-halt` | Continue / abort / override | Any terminal HALT (develop cap, three-strikes, QA halts/cap, alignment-mismatch, high-risk) — actively await instead of ending the run | FR26 |

> The HITL primitive is the workflow step's native `suspend()`/`run.resume()` — **not** tool-level
> `requireApproval` (which only fires on agent-initiated tool calls). Every consequential side-effect
> stays in deterministic step code, so the stage boundary is the seam. With `approvalGates` empty (the
> default) none of this fires and the run matches the FR19 autonomous happy path exactly.

---

## 11. The data the workflow remembers (state)

Everything the workflow carries between steps is one typed object (a zod `stateSchema`, ported from the
old `develop-pipeline.lock` plus repo/workspace and approval fields). It's easiest to read in seven
groups. Path fields (`storyDir`, `reportPath`) now always point **inside the clone**, never the app's
own folder.

```mermaid
classDiagram
    class StoryProgress {
        storyId
        storyDir
        reportPath
        currentStep (1..8)
        pipelineMode (lite|standard)
        startedAt
    }
    class Branches {
        epicBranch
        storyBranch
        prUrl
    }
    class Tracker {
        tracker (github|jira|bitbucket)
        trackerIssue
    }
    class LoopCounters {
        developIter
        qaCycle
        lastCompleted
        lastCommitHash
    }
    class TargetRepo {
        repoUrl
        repoHost
        repoOwner
        repoName
        baseBranch
    }
    class Workspace {
        workingDir
        sandboxId
        provisioned
        credentialsRef (opaque only)
    }
    class Approvals {
        approvalGates[]
        suspendedFor (durability|approval)
        pendingApproval
        approvalLog[]
    }
    note "All seven groups are fields of ONE zod stateSchema (a port of develop-pipeline.lock + repo/workspace + approval fields). The lock file itself is NOT reproduced; per-runId isolation replaces it."
```

| Group | Why it exists | Requirement |
| --- | --- | --- |
| StoryProgress | Which story, where its files/report live (in the clone), and which of the 8 stages is current | FR1, FR21 |
| Branches | The epic/story branch names and the opened PR URL | FR4, FR8 |
| Tracker | Which tracker and which issue progress is mirrored to | FR14 |
| LoopCounters | The counters that enforce the 5-pass / 5-cycle caps and detect stalls | FR6, FR9, NFR1 |
| TargetRepo | The repo the run is pointed at, parsed from `repoUrl` | FR0, FR15 |
| Workspace | The clone location, sandbox, provisioned flag, and the *opaque* credentials reference (never the secret) | FR0, FR12a, NFR8 |
| Approvals | The opt-in gate config, why the run is suspended, the in-flight request, and the decision audit trail | FR24–FR28, NFR10 |

> **Dual status-field sync:** every status change writes **both** the frontmatter `status:`
> (lowercase-kebab) and the body `Status:` (Title Case) in the same edit — they must never drift.

---

## 12. How the work is broken into epics

Eight epics, layered by dependency. **E6 (provisioning) is the foundation** — every other epic runs on
the clone it produces. E12 is the pipeline spine. E7/E8/E9 build in parallel on top. E10 wires the control
flow once the tools and agents exist. E11 (resume/durability) builds on E6's re-materialization. **E13
(supervised execution) is optional/opt-in** — it layers approval gates onto the spine, the loops, and
the suspend/resume machinery, and reuses the tracker adapter. (The E-numbers are the **global** epic-registry IDs, assigned by epic-doc generation order — so they read non-sequentially; the dependency layering, not the numbering, is the point here.)

```mermaid
flowchart TD
    E6["E6 · Workspace provisioning"]
    E12["E12 · Workflow foundation"]
    E7["E7 · Deterministic tools"]
    E8["E8 · Tracker adapter"]
    E9["E9 · Functional agents"]
    E10["E10 · Control flow + loops"]
    E11["E11 · Resume + durability"]
    E13["E13 · Supervised execution (opt-in)"]

    E6 --> E12 & E7 & E8 & E9
    E12 --> E7 & E8 & E9
    E7 --> E10
    E9 --> E10
    E8 -.->|wired in| E10
    E10 --> E11
    E7 --> E11
    E9 --> E11
    E6 -->|re-materialization| E11
    E12 --> E13
    E10 --> E13
    E11 --> E13
    E8 -.->|optional surface| E13

    classDef spine fill:#d6eaf8,stroke:#2471a3;
    classDef parallel fill:#d5f5e3,stroke:#1e8449;
    classDef risk fill:#fadbd8,stroke:#cb4335;
    classDef optional fill:#ede7f6,stroke:#6c3483;
    class E6,E12 spine;
    class E7,E8,E9 parallel;
    class E10,E11 risk;
    class E13 optional;
```

| Epic | Delivers | Builds on |
| --- | --- | --- |
| E6 · Workspace provisioning | The run-input contract, the clone-into-per-run-dir step, the sandbox, credentials, re-materialize gate, cleanup | — (foundation) |
| E12 · Workflow foundation | The workflow skeleton, the state schema, the Phase-0 resolve tools, additive registration | E6 |
| E7 · Deterministic tools | The plain-code tool set: branch, commit/push, status, artifact checks, counters, context loader | E6, E12 |
| E8 · Tracker adapter | The provider-agnostic tracker with GitHub/Jira/Bitbucket backends | E6, E12 |
| E9 · Functional agents | The six functional agents + seven analysis agents, with autonomous defaults baked in | E6, E12 |
| E10 · Control flow + loops | Wiring the spine: sequence, review-skip, both bounded loops, lite routing, HALT-with-snapshot | E7, E9 (E8 wired in) |
| E11 · Resume + durability | Suspend/resume, snapshot persistence, resume-detector + re-verify, the audit report | E6, E7, E9, E10 |
| E13 · Supervised execution (opt-in) | The `approvalGates` input + gate registry, the four shipped gates, deny/abort teardown, resume-detector awareness | E12, E10, E11 (reuses E8) |

---

*All diagrams in this document were validated against the Mermaid renderer. They display in GitHub, VS
Code, and Mermaid Live.*
