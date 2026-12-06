import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import {
  createDshDayPlanHost,
  createLocalStorageDayPlanStorage,
  createMemoryDayPlanStorage,
} from "../packages/dsh/lib/index.js";

test("day plan state survives a simulated restart with memory storage", () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.record({ title: fc.stringMatching(/^[a-zA-Z0-9 ]{1,16}$/) }),
        { minLength: 1, maxLength: 5 },
      ),
      fc.nat({ max: 4 }),
      (templates, pick) => {
        const tasks = templates.map((entry, index) => ({
          id: `t${index}`,
          title: entry.title,
          status: "pending",
        }));
        const completeIndex = pick % tasks.length;
        const storage = createMemoryDayPlanStorage([]);
        const first = createDshDayPlanHost({ storage });
        first.setTasks(tasks.map((task) => ({ ...task })));
        first.completeTask(tasks[completeIndex].id);

        const restarted = createDshDayPlanHost({ storage });
        const restored = restarted.getTasks();
        assert.equal(restored.length, tasks.length);
        restored.forEach((task, index) => {
          if (index === completeIndex) {
            assert.equal(task.status, "done");
            assert.equal(typeof task.completedAt, "string");
            assert.ok(task.completedAt.length > 0);
          } else {
            assert.deepEqual(task, tasks[index]);
          }
        });
      },
    ),
    { seed: 20261206, numRuns: 120 },
  );
});

test("day plan state survives a restart through serialized local storage", () => {
  const backing = new Map();
  const fakeLocalStorage = {
    getItem: (key) => (backing.has(key) ? backing.get(key) : null),
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: (key) => backing.delete(key),
  };
  globalThis.window = { localStorage: fakeLocalStorage };
  try {
    const storage = createLocalStorageDayPlanStorage("test-day-plan");
    const first = createDshDayPlanHost({ storage });
    first.setTasks([
      { id: "a", title: "Alpha", status: "pending" },
      { id: "b", title: "Beta", status: "pending" },
    ]);
    first.completeTask("a");

    const raw = JSON.parse(backing.get("test-day-plan"));
    assert.equal(raw.length, 2);

    const restartedStorage = createLocalStorageDayPlanStorage("test-day-plan");
    const restarted = createDshDayPlanHost({ storage: restartedStorage });
    const restored = restarted.getTasks();
    assert.equal(restored.length, 2);
    assert.equal(restored.find((task) => task.id === "a").status, "done");
    assert.deepEqual(restored.find((task) => task.id === "b"), {
      id: "b",
      title: "Beta",
      status: "pending",
    });
  } finally {
    delete globalThis.window;
  }
});
