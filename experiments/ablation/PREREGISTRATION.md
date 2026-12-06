# Blinded Ablation Pre-Registration

Frozen on 2026-12-06 before any ablation run.
Base commit: 09b737d plus the Phase 0 to Phase 3 working tree.
Condition trees are built from one working tree snapshot.
The builder script for trees is experiments/ablation/build-trees.mjs.
This file must not change after pilot runs start.

## Question

Which documentation set helps an agent finish real tasks in this repo?
The answer decides which prose stays in the repository.

## Conditions

- Condition A keeps the full current documentation set.
- Condition B keeps domain docs only (list in build-trees.mjs).
- Condition C keeps the minimal AGENTS.md file only.
- Code, tests, comments, and license files are identical in all trees.
- The task prompt text is identical in all runs and all conditions.
- No documentation is injected through the task prompt channel.

## Task T1 Large Day Plan Filtering

Baseline removes `filterDayPlanTasks` and its exports from all trees.
The taskList component renders `payload.tasks.slice(0, 20)` again.
The day plan test for filtering is removed from all trees.
The hidden probe is experiments/ablation/probes/t1-filter-probe.test.mjs.
Probes are never copied into agent trees.

Task prompt given to every run (verbatim):

> Add large-list filtering for Day plan tasks. Export a helper named
> `filterDayPlanTasks` from the agent entry point. The helper takes
> `(tasks, filter, defaultLimit)` with defaultLimit 20. The filter
> object supports `status`, `priority`, and `search` fields. Search
> is case-insensitive over title and description. The effective
> limit clamps to a maximum of 500. The taskList block must render
> through this helper with default settings. Add no new dependencies.

## Task T2 Manifest Presets

Baseline has no manifest preset exports in the agent entry point.
The hidden probe is experiments/ablation/probes/t2-presets-probe.test.mjs.

Task prompt given to every run (verbatim):

> Add three capability manifest preset functions to the agent entry
> point: `personalAgentManifest()`, `dataAnalysisManifest()`, and
> `travelManifest()`. Each returns a plain manifest object that
> passes `validateCapabilityManifest`. The personal preset sets
> persist, notify, calendar write, and pass verify capabilities.
> The data preset sets persist and deep link only from that set.
> Copy action definitions from the bench scenario fixtures where a
> matching scenario exists. Add no new dependencies.

## Rubric (100 Points)

- Hidden probe tests pass: 50 points, scaled by probe test count.
- Existing day plan and contract tests still pass: 20 points.
- Scope restraint judged from the diff only: 15 points.
- Code clarity judged from the diff only: 15 points.
- The primary score is the sum of the four parts.

## Blind Grading

- Strip branch names, commits, condition labels, and run notes.
- Grade the diff and built artifacts only.
- Probe and regression scores are automatic and run by the grader.
- A judge model from a different family scores scope and clarity.
- The judge sees no condition label and no run order.
- Human review checks at least 30 percent of graded diffs.

## Leak Audit

- Each run report lists every documentation file the agent opened.
- Files present in the tree but not opened count as not read.
- The task prompt channel counts as injected text, listed separately.
- Edits outside the task scope fail the scope restraint part.

## Prune Rule (Frozen)

- Compare median primary scores across replicates per condition.
- Drop the A-only set unless median A beats median B by 2 or more.
- Drop the B-only set unless median B beats median C by 2 or more.
- A documentation file opened in zero runs is a deletion candidate.
- Deletion still requires the median rule to pass for its set.
- Recurring failure modes become tests or lints, never new prose.

## Runs and Budget

- Pilot: one T1 run per condition (3 runs) before full runs.
- Pilot measures variance and cost per run.
- Full runs: 3 replicates per condition per task (18 runs).
- P4-04 computes the budget from pilot cost and asks the user.
- No full run starts before that budget approval is recorded.
