# Evaluation guide

The retained tasks are synthetic. They provide reproducible checks for explicit representation signals and plan calculations. They do not measure real user value, model quality, or a 100-fold improvement.

## Deterministic checks

Run `npm run eval` from the root. The report covers 100 tasks in 20 families, including 40 plan simulations. The development split has 80 tasks and the holdout split has 20 tasks from separate families. The expected representation labels and task signals are authored together, so policy agreement is a regression check. Have independent reviewers assess the labels before treating them as evaluation evidence.

## Export model prompts

Build core first with `npm run build -w @intelligent-ui/core`. Export matching prompts for both variants.

```sh
npm run --silent eval:tasks -- --split holdout --variant markdown > markdown-prompts.jsonl
npm run --silent eval:tasks -- --split holdout --variant core > core-prompts.jsonl
```

Use the same model, settings, task and run IDs for both variants. Store the returned answers as JSONL. A record can include measured token counts and elapsed time.

```json
{"caseId":"explain-1","runId":"1","model":"example-model","variant":"core","text":"<Metric label=\"Count\" value={2} />","inputTokens":120,"outputTokens":35,"elapsedMs":500}
```

Run `npm run eval -- --generations generations.jsonl` to summarize nonempty answers, compilable core surfaces and observed token and time medians. A compilable surface alone does not establish that an answer is correct or useful.

## Measure task outcomes

Collect independent task results in a separate JSONL file. Each record needs the case ID, run ID, model, variant, success and completion time. Token counts and time to first interaction are optional.

```json
{"caseId":"explain-1","runId":"1","model":"example-model","variant":"markdown","success":true,"completionMs":4000,"inputTokens":120,"outputTokens":35}
{"caseId":"explain-1","runId":"1","model":"example-model","variant":"core","success":true,"completionMs":3500,"firstInteractiveMs":900,"inputTokens":140,"outputTokens":45}
```

```sh
npm run eval -- --observations observations.jsonl --generations generations.jsonl
```

The report groups results by model and variant. Paired time reduction uses matching case and run IDs where both variants succeeded. Review success rates and unmatched counts alongside this measure because the successful subset can differ from the full task population.

For optional cost estimates, supply your own rates per million tokens and currency in a JSON file.

```json
{"currency":"USD","models":{"example-model":{"inputPerMillion":2,"outputPerMillion":8}}}
```

```sh
npm run eval -- --observations observations.jsonl --rates rates.json
```

Cost per successful task includes the token costs of failed attempts. It is null when rates or token counts are missing, or when no task succeeds. Example rates are illustrative.

For a meaningful product study, define task success and the scoring rubric in advance, randomize presentation order, collect real user outcomes and report uncertainty. Keep holdout tasks separate from tuning. Record model and host versions, latency conditions and costs. The repository contains no completed live model or human study.
