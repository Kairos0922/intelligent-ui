import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import {
  createActionRuntime,
  isTerminalActionState,
  validateCapabilityManifest,
} from "../packages/core/dist-lib/agent.js";

const manifest = validateCapabilityManifest({
  schemaVersion: "1.0",
  hostId: "property-host",
  capabilities: {
    canNotify: false,
    canPersist: true,
    canOpenWallet: false,
    canVerifyPass: false,
    canWriteCalendar: false,
    canDeepLink: true,
  },
  actions: [
    {
      name: "refresh_pass",
      description: "Refresh the pass",
      risk: "reversible",
      requiresConfirmation: true,
      idempotent: true,
      compensation: "reversible",
      timeoutMs: 5000,
    },
  ],
}).manifest;

const KNOWN_STATES = new Set([
  "proposed",
  "awaiting_confirmation",
  "authorized",
  "running",
  "succeeded",
  "failed",
  "cancelled",
  "expired",
  "unknown",
  "reconciling",
  "manual_review",
]);

const stepArb = fc.constantFrom(
  "decide",
  "confirm",
  "start",
  "succeed",
  "fail",
  "cancel",
  "timeout",
  "expire",
  "beginReconciliation",
  "reconcileSucceeded",
);

async function applyStep(runtime, operationId, step) {
  try {
    if (step === "decide") await runtime.decide(operationId);
    else if (step === "confirm") await runtime.confirm(operationId);
    else if (step === "start") await runtime.start(operationId);
    else if (step === "succeed") await runtime.succeed(operationId);
    else if (step === "fail") {
      await runtime.fail(operationId, { code: "execution_failed", message: "boom" });
    } else if (step === "cancel") await runtime.cancel(operationId);
    else if (step === "timeout") await runtime.timeout(operationId);
    else if (step === "expire") await runtime.expire(operationId);
    else if (step === "beginReconciliation") await runtime.beginReconciliation(operationId);
    else if (step === "reconcileSucceeded") {
      await runtime.reconcile(operationId, "succeeded", ["ledger:1"]);
    }
  } catch {
    // Illegal transitions may throw. The invariant checks below
    // still run after every attempted step.
  }
}

test("random step sequences keep states known and terminal states sticky", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(stepArb, { minLength: 1, maxLength: 14 }),
      async (steps) => {
        const runtime = createActionRuntime({ manifest, userId: "u1", tenantId: "t1" });
        const { operation } = await runtime.propose({
          action: { id: "a1", name: "refresh_pass" },
          source: "model",
          answerId: "ans1",
        });
        let terminalState = null;
        for (const step of steps) {
          await applyStep(runtime, operation.operationId, step);
          const current = runtime.get(operation.operationId);
          assert.ok(current, `operation missing after step ${step}`);
          assert.equal(
            KNOWN_STATES.has(current.state),
            true,
            `unknown state ${current.state} after step ${step}`,
          );
          if (terminalState !== null) {
            assert.equal(
              current.state,
              terminalState,
              `terminal state ${terminalState} changed to ${current.state} at step ${step}`,
            );
          } else if (isTerminalActionState(current.state)) {
            terminalState = current.state;
          }
        }
      },
    ),
    { seed: 20261206, numRuns: 120 },
  );
});
