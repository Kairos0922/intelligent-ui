import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createActionRuntime,
  createGrant,
  createMemoryGrantStore,
  describeGrantScope,
  findCoveringGrant,
  validateCapabilityManifest,
} from "../packages/core/dist-lib/agent.js";

const manifest = validateCapabilityManifest({
  schemaVersion: "1.0",
  hostId: "grant-host",
  capabilities: {
    canNotify: false, canPersist: true, canOpenWallet: false,
    canVerifyPass: false, canWriteCalendar: false, canDeepLink: true,
  },
  actions: [
    {
      name: "send_email", description: "Send email", risk: "reversible",
      requiresConfirmation: true, idempotent: true, compensation: "reversible", timeoutMs: 5000,
    },
  ],
}).manifest;

function patternGrant(store) {
  store.save(createGrant({
    scope: "pattern", pattern: "send_email", maxAmount: 100, currency: "EUR",
    source: "user", evidenceRef: "user said: routine sends under 100 EUR need no ask",
  }));
  return store;
}

test("P9-15 model output cannot create a grant", () => {
  assert.throws(
    () => createGrant({ scope: "always", pattern: "send_email", source: "model", evidenceRef: "agent wrote this" }),
    /cannot create grants/,
  );
});

test("P9-15 scope risk notes state the limit and the always-tier warns", () => {
  assert.match(describeGrantScope("once", { pattern: "send_email" }), /Only this one/);
  assert.match(describeGrantScope("pattern", { pattern: "send_email", maxAmount: 100, currency: "EUR" }), /up to 100 EUR/);
  assert.match(describeGrantScope("always", { pattern: "send_email" }), /Highest risk/);
});

test("P9-15 covering grant authorizes without a prompt and lands on the receipt", async () => {
  const store = patternGrant(createMemoryGrantStore());
  const runtime = createActionRuntime({ manifest, userId: "u1", tenantId: "t1", grants: store });
  const { operation } = await runtime.propose({
    action: { id: "a1", name: "send_email", args: { amount: 80, currency: "EUR" } },
    source: "model", answerId: "ans1",
  });
  const decided = await runtime.decide(operation.operationId);
  assert.equal(decided.state, "authorized");
  await runtime.start(operation.operationId);
  await runtime.succeed(operation.operationId, { payload: { sent: true } });
  assert.deepEqual(runtime.grantStats(), { grantsUsed: 1, reasks: 0 });
  const receipts = runtime.receipts();
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].action, "send_email");
  assert.equal(receipts[0].result, "succeeded");
  assert.equal(receipts[0].source, "grant");
});

test("P9-15 over-limit amount forces the confirmation prompt again", async () => {
  const store = patternGrant(createMemoryGrantStore());
  const runtime = createActionRuntime({ manifest, userId: "u1", tenantId: "t1", grants: store });
  const { operation } = await runtime.propose({
    action: { id: "a2", name: "send_email", args: { amount: 150, currency: "EUR" } },
    source: "model", answerId: "ans1",
  });
  const decided = await runtime.decide(operation.operationId);
  assert.equal(decided.state, "awaiting_confirmation");
});

test("P9-15 once grant is consumed and re-asking despite cover is counted", async () => {
  const store = createMemoryGrantStore([
    createGrant({
      id: "grant-once-1", scope: "once", pattern: "send_email",
      source: "user", evidenceRef: "user tapped approve once",
    }),
  ]);
  const runtime = createActionRuntime({ manifest, userId: "u1", tenantId: "t1", grants: store });
  const first = await runtime.propose({
    action: { id: "a3", name: "send_email", args: {} }, source: "model", answerId: "ans1",
  });
  assert.equal((await runtime.decide(first.operation.operationId)).state, "authorized");
  const second = await runtime.propose({
    action: { id: "a4", name: "send_email", args: { seq: 2 } }, source: "model", answerId: "ans1",
  });
  assert.equal((await runtime.decide(second.operation.operationId)).state, "awaiting_confirmation");

  const store2 = patternGrant(createMemoryGrantStore());
  const runtime2 = createActionRuntime({ manifest, userId: "u1", tenantId: "t1", grants: store2 });
  const third = await runtime2.propose({
    action: { id: "a5", name: "send_email", args: { amount: 10, currency: "EUR" } },
    source: "model", answerId: "ans1",
  });
  await runtime2.requestConfirmation(third.operation.operationId);
  assert.equal(runtime2.grantStats().reasks, 1);
});

test("P9-15 expired and revoked grants never cover", () => {
  const store = createMemoryGrantStore([
    createGrant({
      id: "g-exp", scope: "always", pattern: "send_email", source: "host_setting",
      evidenceRef: "settings:mail.auto", expiresAt: "2026-01-01T00:00:00Z",
    }),
    createGrant({
      id: "g-rev", scope: "always", pattern: "send_email", source: "user",
      evidenceRef: "user said always", revokedAt: "2026-01-02T00:00:00Z",
    }),
  ]);
  assert.equal(findCoveringGrant(store, { actionName: "send_email", at: new Date("2026-12-06T00:00:00Z") }), undefined);
});
