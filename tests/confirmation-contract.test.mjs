import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirmationRequirement,
  createActionRuntime,
  findConfirmationRequirement,
  validateCapabilityManifest,
} from "../packages/core/dist-lib/agent.js";

const manifest = validateCapabilityManifest({
  schemaVersion: "1.0",
  hostId: "confirm-host",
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
      name: "read_report",
      description: "Read a report",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5000,
    },
    {
      name: "refresh_pass",
      description: "Refresh the pass",
      risk: "reversible",
      requiresConfirmation: true,
      idempotent: true,
      compensation: "reversible",
      timeoutMs: 5000,
    },
    {
      name: "delete_pass",
      description: "Delete the pass",
      risk: "irreversible",
      requiresConfirmation: false,
      idempotent: false,
      compensation: "manual",
      timeoutMs: 5000,
    },
  ],
}).manifest;

test("confirmation requirement follows descriptor and risk", () => {
  assert.deepEqual(findConfirmationRequirement(manifest, "read_report"), {
    required: false,
    risk: "read",
  });
  assert.deepEqual(findConfirmationRequirement(manifest, "refresh_pass"), {
    required: true,
    risk: "reversible",
  });
  assert.deepEqual(findConfirmationRequirement(manifest, "delete_pass"), {
    required: true,
    risk: "irreversible",
  });
  assert.equal(findConfirmationRequirement(manifest, "missing_action"), null);
  const descriptor = manifest.actions.find((action) => action.name === "delete_pass");
  assert.deepEqual(confirmationRequirement(descriptor), {
    required: true,
    risk: "irreversible",
  });
});

test("execution waits in awaiting_confirmation until host confirms", async () => {
  const runtime = createActionRuntime({ manifest, userId: "u1", tenantId: "t1" });
  const { operation } = await runtime.propose({
    action: { id: "a1", name: "refresh_pass" },
    source: "model",
    answerId: "ans1",
  });
  const waiting = await runtime.decide(operation.operationId);
  assert.equal(waiting.state, "awaiting_confirmation");

  try {
    await runtime.start(operation.operationId);
  } catch {
    // A rejected start is also a valid wait outcome.
  }
  assert.equal(runtime.get(operation.operationId).state, "awaiting_confirmation");

  const authorized = await runtime.confirm(operation.operationId);
  assert.equal(authorized.state, "authorized");
  const running = await runtime.start(operation.operationId);
  assert.equal(running.state, "running");
});
