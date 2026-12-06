import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import {
  applyOfflineQueue,
  createMemoryDayPlanStorage,
} from "../packages/dsh/lib/index.js";

const CURRENT = [
  { id: "t1", title: "Alpha", status: "pending" },
  { id: "t2", title: "Beta", status: "pending" },
  { id: "t3", title: "Gamma", status: "done" },
];

const patchArb = fc.record({
  id: fc.constantFrom("t1", "t2", "t3", "new1"),
  title: fc.stringMatching(/^[a-zA-Z0-9 ]{1,20}$/),
  status: fc.constantFrom("pending", "done", "cancelled"),
});

test("offline queue result does not depend on input order", () => {
  fc.assert(
    fc.property(fc.array(patchArb, { maxLength: 6 }), (templates) => {
      const queued = templates.map((patch, index) => ({
        ...patch,
        sequence: index,
      }));
      const forward = applyOfflineQueue(CURRENT, queued);
      const reversed = applyOfflineQueue(CURRENT, [...queued].reverse());
      assert.deepEqual(reversed, forward);
    }),
    { seed: 20261206, numRuns: 150 },
  );
});

test("offline queue applies patches in sequence order", () => {
  fc.assert(
    fc.property(
      fc.stringMatching(/^[a-z]{1,8}$/),
      fc.stringMatching(/^[a-z]{1,8}$/),
      (firstTitle, secondTitle) => {
        const result = applyOfflineQueue(CURRENT, [
          { id: "t1", title: secondTitle, sequence: 2 },
          { id: "t1", title: firstTitle, sequence: 1 },
        ]);
        const task = result.find((entry) => entry.id === "t1");
        assert.equal(task.title, secondTitle);
      },
    ),
    { seed: 20261206, numRuns: 100 },
  );
});

test("purge sweep leaves zero day plan records", () => {
  const storage = createMemoryDayPlanStorage(CURRENT);
  assert.equal(storage.getTasks().length, 3);
  storage.setTasks([]);
  assert.deepEqual(storage.getTasks(), []);
});
