import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { canonicalJson, idempotencyKeyFor } from "../packages/core/dist-lib/agent.js";

const valueArb = fc.oneof(
  fc.integer({ min: -1000, max: 1000 }),
  fc.string({ maxLength: 8 }),
  fc.boolean(),
);

const argsArb = fc.record({
  alpha: valueArb,
  beta: valueArb,
  gamma: valueArb,
});

test("idempotency key is stable for equal inputs", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.string({ maxLength: 10 }),
      fc.string({ maxLength: 10 }),
      fc.string({ maxLength: 10 }),
      argsArb,
      async (tenantId, userId, action, args) => {
        const input = { tenantId, userId, action, args };
        const first = await idempotencyKeyFor(input);
        const second = await idempotencyKeyFor({ ...input, args: { ...args } });
        assert.equal(second, first);
      },
    ),
    { seed: 20261206, numRuns: 100 },
  );
});

test("idempotency key ignores args key order", async () => {
  await fc.assert(
    fc.asyncProperty(argsArb, async (args) => {
      const reversed = {};
      for (const key of Object.keys(args).reverse()) {
        reversed[key] = args[key];
      }
      assert.equal(canonicalJson(reversed), canonicalJson(args));
      const base = { tenantId: "t", userId: "u", action: "a" };
      const first = await idempotencyKeyFor({ ...base, args });
      const second = await idempotencyKeyFor({ ...base, args: reversed });
      assert.equal(second, first);
    }),
    { seed: 20261206, numRuns: 100 },
  );
});

test("idempotency key changes when any input part changes", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.string({ maxLength: 6 }),
      fc.string({ maxLength: 6 }),
      async (left, right) => {
        fc.pre(left !== right);
        const base = {
          tenantId: "tenant",
          userId: "user",
          action: "act",
          args: { marker: left },
        };
        const changedArgs = await idempotencyKeyFor({
          ...base,
          args: { marker: right },
        });
        const changedTenant = await idempotencyKeyFor({ ...base, tenantId: right });
        const changedUser = await idempotencyKeyFor({ ...base, userId: right });
        const changedAction = await idempotencyKeyFor({ ...base, action: right });
        const original = await idempotencyKeyFor(base);
        assert.notEqual(changedArgs, original);
        assert.notEqual(changedTenant, original);
        assert.notEqual(changedUser, original);
        assert.notEqual(changedAction, original);
      },
    ),
    { seed: 20261206, numRuns: 100 },
  );
});
