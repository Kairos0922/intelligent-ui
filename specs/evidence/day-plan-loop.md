# Day Plan Loop Evidence

This file records evidence for the six Personal Agent loop steps.
Each step lists deterministic evidence and any hosted record.
Hosted records are dated. They do not claim later host versions.

## Steps 1 and 2: Morning Plan and Offline Completion

Deterministic evidence (2026-12-06):

- Command: `node --test conformance/day-plan-loop.test.mjs`
- Step 1 test: morning plan tasks are available from the host.
- Step 2 test: offline completion persists across a restart.
- Result: 6 of 6 conformance tests pass.
- Fixture: in-memory backend plus serialized JSON storage.
- Adapter code: `packages/dsh/src/day-plan.ts` (0.2.2).
- Host target: DSH 0.2.2-rc.3 or later within the 0.2.x line.

Hosted record (existing, not rerun for this file):

- Source: `README.md` test status table and `packages/dsh/SMOKE.md`.
- Hosted provider web smoke passed on DSH 0.2.2-rc.1.
- The smoke used an explicit complete-ops second-turn recovery.
- The model action turn in that smoke was prose only.
- Live DSH model passes are recorded for 0.2.1-rc.2 and 0.2.1-rc.3.
- Deterministic DSH passes are recorded for rc.2, rc.3, and rc.4.
- Caveat: rc.3 has package-level verification in the README table.
- Caveat: no hosted smoke record exists for the rc.3 bundle.

## Steps 3 and 4: Conflict Stale Mark and Notification Open

Deterministic evidence (2026-12-06):

- Command: `node --test conformance/day-plan-loop.test.mjs`
- Step 3 test: a calendar conflict marks the task stale.
- Step 4 test: a notification deep link restores the task after restart.
- Result: 6 of 6 conformance tests pass.
- Browser evidence: `npx playwright test tests/day-plan.spec.ts`.
- Browser result: 4 of 4 tests pass, including the stale mark test.
- Adapter code: `packages/dsh/src/day-plan.ts` (0.2.2).
- Host target: DSH 0.2.2-rc.3 or later within the 0.2.x line.

Hosted record gaps (stated plainly):

- No hosted record exists for the step 3 stale mark today.
- The stale mark reached the DSH host code in P5-08 (2026-12-06).
- No hosted record exists for a notification tap restore today.
- DSH notification requests exist in `packages/dsh/src/day-plan.ts`.
- A hosted restore test needs a signed-in DSH profile session.
- That session is a user-side credential action, not done here.

## Steps 5 and 6: Sign-Out Purge and Audit Receipt

Deterministic evidence (2026-12-06):

- Command: `node --test conformance/day-plan-loop.test.mjs`
- Step 5 test: sign-out purge leaves zero personal records.
- Step 6 test: the audit receipt lists executed actions.
- Result: 6 of 6 conformance tests pass.
- Fixture purge clears tasks, conflict marks, and stored JSON.
- Adapter code: `packages/dsh/src/day-plan.ts` (0.2.2).

Hosted record for pass purge (existing, dated):

- Source: `specs/README.md` stage 1b record (2026-11-19).
- Method: isolated profile with a real account UI sign-out.
- Host version: DSH 0.2.2-rc.3.
- Result: pass block entered the cleared state on sign-out.
- Result: IndexedDB snapshots and meta went from 1/2 to 0/0.
- Result: re-login loaded only a fresh verified snapshot.
- Caveat: provider-side revocation was suppressed by a test patch.
- Caveat: hosted `session/disposed` remains unproven.

Hosted record gaps (stated plainly):

- No hosted record exists for a day plan purge today.
- Day plan purge is deterministic-fixture evidence only.
- No receipt surface exists in a hosted build today.
- Audit events exist in `packages/dsh/src/pass-actions.ts`.
- The hosted smoke record includes a cancel and confirm pass.
- That pass used DSH 0.2.2-rc.1 with explicit recovery.
