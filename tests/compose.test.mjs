import assert from "node:assert/strict";
import test from "node:test";
import { validateAnswerOps } from "../packages/core/dist-lib/agent.js";
import { composeClaimProofAction } from "../packages/core/dist-lib/compose.js";

const provenance = {
  authority: "claimed",
  source: { id: "host-records", kind: "host" },
  retrievedAt: "2026-12-17T00:00:00Z",
  verification: {
    sourceIdentity: "unverified",
    integrity: "unverified",
    schema: "valid",
    crossSource: "not_checked",
  },
};

const capabilities = {
  schemaVersion: "1.0",
  hostId: "compose-test",
  capabilities: {
    canNotify: false,
    canPersist: false,
    canOpenWallet: false,
    canVerifyPass: false,
    canWriteCalendar: false,
    canDeepLink: true,
  },
  actions: [
    {
      name: "start_day",
      description: "Start the day",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5000,
      argsSchema: {
        type: "object",
        properties: { source: { type: "string", enum: ["today", "tomorrow"] } },
        required: ["source"],
        additionalProperties: false,
      },
    },
    {
      name: "delete_plan",
      description: "Delete the plan",
      risk: "irreversible",
      requiresConfirmation: true,
      idempotent: false,
      compensation: "none",
      timeoutMs: 5000,
    },
  ],
};

function base(overrides = {}) {
  return {
    claim: "## Plan the day once\n\nA calm start needs one decision.",
    proof: {
      type: "properties",
      props: {
        title: "This week",
        items: [{ label: "Focus time", value: "6h 20m" }],
      },
    },
    explanation: "The host measured focus time from saved tasks.",
    provenanceNote: "Source: host task records.",
    locale: "en-US",
    timeZone: "UTC",
    provenance,
    ...overrides,
  };
}

test("claim-proof-action composes a validated ordered answer with host provenance", () => {
  const ops = composeClaimProofAction(base());
  assert.deepEqual(
    ops.map((op) => op.t),
    ["answer", "md", "comp", "md", "md", "done"],
  );
  assert.equal(ops[0].slots.conclusion.id, "landing-claim");
  assert.equal(ops[0].slots.primaryArtifact.id, "landing-proof");
  assert.deepEqual(ops[0].slots.explanation, [{ kind: "op", id: "landing-explanation" }]);
  assert.deepEqual(ops[0].slots.provenance, [{ kind: "op", id: "landing-provenance" }]);
  assert.equal(ops[0].provenance, provenance);
  assert.equal(ops[0].actions, undefined);
  assert.equal(ops[1].v, base().claim);
  assert.equal(ops[2].type, "properties");

  const result = validateAnswerOps(ops);
  assert.deepEqual(result.issues, []);
  assert.equal(result.envelope?.slots.conclusion.id, "landing-claim");
  assert.equal(result.envelope?.slots.primaryArtifact?.id, "landing-proof");
});

test("a declared action is the only action and its host schema is enforced", () => {
  const ops = composeClaimProofAction(
    base({
      idPrefix: "home",
      action: {
        name: "start_day",
        label: "Start the day",
        args: { source: "today" },
      },
      capabilities,
    }),
  );
  const envelope = ops[0];
  assert.deepEqual(envelope.actions, [
    { id: "home-action", name: "start_day", args: { source: "today" }, confirmHint: "Start the day" },
  ]);
  assert.deepEqual(envelope.slots.primaryAction, { kind: "action", id: "home-action" });
  const result = validateAnswerOps(ops, { capabilities });
  assert.deepEqual(result.issues, []);

  assert.throws(
    () => composeClaimProofAction(base({ action: { name: "start_day" } })),
    /capabilities manifest/,
  );
  assert.throws(
    () =>
      composeClaimProofAction(
        base({ action: { name: "missing_action" }, capabilities }),
      ),
    /not declared/,
  );
  assert.throws(
    () =>
      composeClaimProofAction(
        base({ action: { name: "start_day", args: { source: "later" } }, capabilities }),
      ),
    /arguments are invalid/,
  );
  assert.throws(
    () =>
      composeClaimProofAction(
        base({ action: { name: "delete_plan" }, capabilities }),
      ),
    /irreversible/,
  );
});

test("defaults stay minimal and invalid composition input fails early", () => {
  const ops = composeClaimProofAction({
    claim: "## One decision",
    proof: { type: "card", props: { title: "Proof" }, id: "proof-1" },
    locale: "en-US",
    timeZone: "UTC",
  });
  assert.deepEqual(
    ops.map((op) => op.t),
    ["answer", "md", "comp", "done"],
  );
  assert.equal(ops[0].slots.primaryAction, undefined);
  assert.equal(ops[0].actions, undefined);
  assert.equal(ops[0].slots.primaryArtifact.id, "proof-1");
  assert.throws(() => composeClaimProofAction(base({ claim: "   " })), /claim is required/);
  assert.throws(
    () => composeClaimProofAction(base({ idPrefix: "bad prefix" })),
    /idPrefix/,
  );
  assert.throws(
    () =>
      composeClaimProofAction(
        base({ proof: { type: "card", id: "landing-claim" } }),
      ),
    /duplicate proof id/,
  );

  const heading = composeClaimProofAction(
    base({ claim: "Plan once", claimLevel: 2 }),
  );
  assert.equal(heading[1].t, "p");
  assert.equal(heading[1].lvl, 2);
  assert.equal(heading[2].t, "md");
});
