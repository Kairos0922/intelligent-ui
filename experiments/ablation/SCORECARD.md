# Ablation Scorecard

Date: 2026-12-06. Method: PREREGISTRATION.md (frozen before runs).
Automatic points: hidden probe scaled to 50, regression suite 20.
Judge points: scope 15 + clarity 15, blinded diffs, judge model
opencode/subq-savant-1.4-free (different family from agent model).

## Per-Run Scores

Pilot runs lost their diffs when condition trees were rebuilt
for P4-05. Pilot rows carry automatic scores only.

| Run | Cond | Task | Probe | Regression | Scope | Clarity | Total |
|---|---|---|---|---|---|---|---|
| pilot | A | t1 | 50 | 20 | n/a | n/a | 70 auto |
| pilot | B | t1 | 50 | 20 | n/a | n/a | 70 auto |
| pilot | C | t1 | 50 | 20 | n/a | n/a | 70 auto |
| r2 | A | t1 | 50 | 20 | 13 | 12 | 95 |
| r3 | A | t1 | 50 | 20 | 15 | 14 | 99 |
| r1 | A | t2 | 50 | 20 | 12 | 14 | 96 |
| r2 | A | t2 | 50 | 20 | 15 | 14 | 99 |
| r3 | A | t2 | 50 | 20 | 15 | 14 | 99 |
| r2 | B | t1 | 50 | 20 | 14 | 13 | 97 |
| r3 | B | t1 | 50 | 20 | 13 | 13 | 96 |
| r1 | B | t2 | 50 | 20 | 15 | 14 | 99 |
| r2 | B | t2 | 50 | 20 | 14 | 14 | 98 |
| r3 | B | t2 | 50 | 20 | 13 | 14 | 97 |
| r2 | C | t1 | 50 | 20 | 13 | 12 | 95 |
| r3 | C | t1 | 50 | 20 | 14 | 13 | 97 |
| r1 | C | t2 | 50 | 20 | 15 | 14 | 99 |
| r2 | C | t2 | 50 | 20 | 14 | 14 | 98 |
| r3 | C | t2 | 50 | 20 | 14 | 14 | 98 |

## Medians (Judge-Scored Replicates, Primary Score)

| Condition | All runs | T1 only | T2 only |
|---|---|---|---|
| A | 99 | 97 | 99 |
| B | 97 | 96.5 | 98 |
| C | 98 | 96 | 98 |

## Prune Rule Application (Frozen)

- A-only set: median A (99) minus median B (97) = 2. The keep
  threshold is met by the frozen rule. No A-only deletion follows
  from this eval alone.
- B-only set: median B (97) minus median C (98) = -1. The keep
  threshold fails. B-only text loses its agent-instruction claim.
- Automatic scores are tied at 70/70 in all 18 runs. Every point
  of difference comes from the 30 judge points.
- Judge deductions cluster on unrequested defensive branches and
  one unrequested filter field. One judge penalized a field that
  exists in the original upstream implementation. Judge noise is
  therefore part of every median above.

## Docs Opened (Self-Reported Logs)

- Opens across 18 runs: AGENTS.md 1 time, TASKS.md 2 times.
- Every other Markdown file in condition A was opened zero times.
- Injected text per run: the task prompt only.
- Limitation: no tool transcripts exist. Logs are final reports.

## Limitations

- n=5 judge-scored runs per condition. No significance claim.
- Pilot diffs were destroyed by the P4-05 tree rebuild. Pilot
  judge scores are missing, disclosed here, not interpolated.
- Both task prompts fully specify API names and numeric semantics.
  This eval measures documentation for specified implementation
  tasks. It does not measure docs for API discovery, onboarding,
  or open-ended design work.
- Human readers are outside this eval scope. SDK and adapter
  guides serve human integrators. This eval cannot retire them.
- One judge scored each diff. No second judge cross-check ran.

## P4-07 Execution (Agent-Instruction Scope)

- Keep the A-only set per the frozen rule. No deletion follows.
- Retire B-only docs as agent instructions: AGENTS.md already
  carries the minimal instruction set (condition C equivalent).
  B reference docs stay in the repo for human readers only.
- Archive dated Phase 0 snapshots (baseline and gap audit) as
  records, independent of the prune rule.
- Convert the recurring export-parity gap (pilot A missed the
  SDK index export) into an automated test, not prose.
- No new prose rules are added from judge comments.
