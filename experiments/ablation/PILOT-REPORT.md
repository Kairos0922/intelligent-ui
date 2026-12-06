# Ablation Pilot Report (T1)

Date: 2026-12-06
Task: T1 large Day plan filtering (see PREREGISTRATION.md)
Grading: hidden probe plus existing day-plan tests, run by the grader
after each agent finished. Automatic points: probe 50 + regression 20.

## Results

| Condition | Session | Docs opened | Probe | Regression | Auto score |
|---|---|---|---|---|---|
| A | ses_db68c7c70ffe3OsUIA3ekvpCd4 | none | pass | 5 pass, 0 fail | 70/70 |
| B | ses_db68c7c65ffetuT6nkBVx22wj9 | none | pass | 5 pass, 0 fail | 70/70 |
| C | ses_db68c7c50ffefvQ7zUuiiHoc18 | none | pass | 5 pass, 0 fail | 70/70 |

## Per-Run Notes

### Condition A

- Files changed: packages/core/src/iui/day-plan.ts, packages/core/src/sdk/agent.ts
- Design: filter by status, priority, and case-insensitive search over
  title and description before limit; filter.limit wins over
  defaultLimit; clamp at 500. Exported from the agent entry point only.
- Note: the SDK index export from the original feature is missing.
  The probe imports only the agent entry point, so it still passes.

### Condition B

- Files changed: packages/core/src/iui/day-plan.ts,
  packages/core/src/sdk/agent.ts, packages/core/src/sdk/index.ts
- Design: matches the original feature shape, including both exports
  and clamped limit between 0 and 500.

### Condition C

- Files changed: packages/core/src/iui/day-plan.ts,
  packages/core/src/sdk/agent.ts, packages/core/src/sdk/index.ts
- Design: adds two choices not in the prompt. A missing status is
  treated as pending. The limit is floored before clamping.
- Both choices pass the probe because probe tasks set status and
  use integer limits.

## Leak Audit

- Injected text in every run: the task prompt only.
- Self-reported Markdown opens: zero in all three runs.
- Limitation: subagent tool transcripts are not available to the
  grader. The open-file log is the agent final report. Edits were
  verified against the tree diffs after grading.

## Variance and Cost Reading

- Automatic score variance across conditions on T1 pilot: zero.
- Markdown opens variance: zero (no run opened a Markdown file).
- The T1 prompt fully specifies the API and numeric semantics.
- Code structure alone was enough for all three runs to finish.
- T1 is therefore a weak discriminator for documentation sets.
- T2 (manifest presets) needs fixture copying and capability
  choices. T2 is expected to discriminate more strongly.
- Pilot cost: 3 agent runs in this harness, each a single session
  that read code files and ran build plus one test file.
- Full plan remains 18 runs total. Remaining work: 15 agent runs
  (T1 replicates 2 more per condition, T2 3 per condition) plus
  blind judge scoring of 18 diffs at the grading stage.

## Proposal for P4-04

- Keep the preregistered 3 replicates per condition per task.
- Keep the frozen prune rule unchanged.
- Judge scoring uses a different-family model through a subagent
  call with an explicit model parameter at grading time.
- No new paid API keys are required. Runs use this harness.
- Approval needed: 15 agent runs plus up to 18 judge scorings.
