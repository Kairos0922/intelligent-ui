# Personal Agent Gap Audit

This audit maps the Day plan loop against each host adapter.
The loop has six steps. A step is present only with code evidence.
Partial means a contract exists but host execution is missing.
Absent means no code evidence exists in the named package.

## The Six Steps

- Step 1 is the morning plan surface with source labels.
- Step 2 is offline completion with ordered queue sync.
- Step 3 is conflict display with a stale mark.
- Step 4 is a notification open with surface restore.
- Step 5 is a sign-out purge of personal records.
- Step 6 is an audit receipt for executed actions.

## Matrix

| Step | Core | DSH | React | MCP Apps | AI SDK |
|---|---|---|---|---|---|
| 1 Morning plan | Partial, `packages/core/src/iui/day-plan.ts` | Present, `packages/dsh/src/day-plan.ts` | Partial, render only in `packages/react/src/index.tsx` | Partial, render only in `packages/mcp-apps/src/server.ts` | Partial, render only in `packages/ai-sdk/src/index.tsx` |
| 2 Offline queue | Partial, host interface in `packages/core/src/iui/day-plan.ts` | Present, queue code in `packages/dsh/src/day-plan.ts` | Absent, no day plan host | Absent, no day plan host | Absent, no day plan host |
| 3 Conflict stale mark | Partial, pass only in `packages/core/src/iui/compiler.ts` | Absent for day plan | Absent | Absent | Absent |
| 4 Notification open | Partial, action names in `packages/core/src/iui/day-plan.ts` | Partial, notify events in `packages/dsh/src/day-plan.ts` | Absent | Absent | Absent |
| 5 Sign-out purge | Partial, pass host clear in `packages/core/src/iui/pass.ts` | Partial, pass clear in `packages/dsh/src/client.tsx` | Absent | Absent | Absent |
| 6 Audit receipt | Partial, events in `packages/core/src/iui/contracts.ts` | Partial, events in `packages/dsh/src/pass-actions.ts` | Absent | Absent | Absent |

## Reading Notes

- Step 3 for day plan has spec text in `specs/DAY-PLAN-ARTIFACT-SPEC.md`.
- No day plan component renders a stale mark from that text today.
- Step 4 in DSH sends host events for task open and reminder set.
- No code restores a surface after a full application restart today.
- Step 5 clears pass records in DSH. Day plan records stay intact.
- Step 6 has audit events in code. No receipt surface exists today.
- The React, MCP Apps, and AI SDK packages render surfaces only.
- Those packages have no storage, queue, notify, or purge host code.
