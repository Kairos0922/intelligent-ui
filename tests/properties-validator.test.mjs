import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { validateNdjson, validateOps } from "../packages/core/dist-lib/agent.js";

const HOST_FIELDS = ["operationId", "idempotencyKey", "authorizedAt", "auditId", "confirmedBy"];

function collectKeys(value, out) {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, out);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      out.add(key);
      collectKeys(child, out);
    }
  }
  return out;
}

test("validateOps never throws on arbitrary JSON values", () => {
  fc.assert(
    fc.property(fc.jsonValue({ maxDepth: 3 }), (value) => {
      assert.doesNotThrow(() => validateOps(value));
      assert.doesNotThrow(() => validateOps([value]));
    }),
    { seed: 20261206, numRuns: 200 },
  );
});

test("validateNdjson never throws on arbitrary strings", () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 1000 }), (value) => {
      assert.doesNotThrow(() => validateNdjson(value));
    }),
    { seed: 20261206, numRuns: 200 },
  );
});

test("validated ops never carry host-only fields", () => {
  fc.assert(
    fc.property(
      fc.jsonValue({ maxDepth: 3 }),
      fc.constantFrom(...HOST_FIELDS),
      (injected, hostField) => {
        const ops = [
          {
            t: "comp",
            id: "c1",
            type: "card",
            props: { title: "x", injected, [hostField]: "evil" },
          },
          { t: "p", v: "hello", injected, [hostField]: "evil" },
        ];
        const result = validateOps(ops);
        const keys = collectKeys(result.ops, new Set());
        for (const field of HOST_FIELDS) {
          assert.equal(keys.has(field), false, `${field} survived validation`);
        }
      },
    ),
    { seed: 20261206, numRuns: 200 },
  );
});
