import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createBackendDayPlanStorage,
  createDshDayPlanHost,
  createMemoryDayPlanStorage,
} from "../packages/dsh/lib/index.js";

test("DSH day plan host reports stale only after a conflict", () => {
  const storage = createMemoryDayPlanStorage([
    { id: "t1", title: "Alpha", status: "pending" },
    { id: "t2", title: "Beta", status: "pending" },
  ]);
  const host = createDshDayPlanHost({ storage });
  assert.equal(host.taskFreshness?.("t1"), undefined);
  host.reportConflict("t1", "calendar changed");
  assert.equal(host.taskFreshness?.("t1"), "stale");
  assert.equal(host.taskFreshness?.("t2"), undefined);
  host.completeTask("t1");
  assert.equal(host.taskFreshness?.("t1"), undefined);
});

test("backend day plan storage survives a new instance", () => {
  const backing = new Map();
  const backend = {
    getItem: (key) => (backing.has(key) ? backing.get(key) : null),
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: (key) => backing.delete(key),
  };
  const storage = createBackendDayPlanStorage(backend, "tasks", "1");
  storage.setTasks([{ id: "t1", title: "Alpha", status: "pending" }]);

  const reopened = createBackendDayPlanStorage(backend, "tasks", "1");
  assert.deepEqual(reopened.getTasks(), [
    { id: "t1", title: "Alpha", status: "pending" },
  ]);

  const upgraded = createBackendDayPlanStorage(backend, "tasks", "2");
  assert.deepEqual(upgraded.getTasks(), []);
});
