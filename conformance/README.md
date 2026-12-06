# Personal Agent Host Conformance Kit

This kit checks a host against the Day plan loop.
The loop has six steps for a personal agent host.
A host passes when all six suite tests pass.
The fixture host in this directory is the reference.

## Run the Suite

Run these commands from the repository root.

```bash
npm run build:core
node --test conformance/day-plan-loop.test.mjs
```

CI runs the same suite after the typecheck step.

## The Six Steps

- Step 1: morning plan tasks are available from the host.
- Step 2: offline completion persists across a restart.
- Step 3: a calendar conflict marks the task stale.
- Step 4: a notification deep link restores the task.
- Step 5: sign-out purge leaves zero personal records.
- Step 6: the audit receipt lists executed actions.

## Host Checklist

- Store tasks with `createDayPlanTaskStorage` from the core.
- Use `personalAgentManifest()` from the agent entry point.
- Validate the preset with `validateCapabilityManifest`.
- Report conflicts with `reportConflict(taskId, reason)`.
- Answer freshness queries with `taskFreshness(taskId)`.
- Build notification links with `surfaceLinkFor`.
- Resolve links with `parseSurfaceLink` on activation.
- Clear all task storage when the account signs out.
- Keep an audit list for complete and conflict actions.
- Return a receipt summary from the audit list.

## Files

| File | Purpose |
|---|---|
| `fixture-host.mjs` | Reference fixture host for the suite |
| `day-plan-loop.test.mjs` | Six step conformance tests |

## Evidence

Loop evidence lives in `specs/evidence/day-plan-loop.md`.
That file separates deterministic results from hosted records.
Read the caveats in that file before you claim host support.
