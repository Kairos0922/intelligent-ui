import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryStorageAdapter } from "../packages/core/dist-lib/agent.js";
import { FixtureDayPlanHost, memoryBackend } from "./fixture-host.mjs";
import { ReactExampleDayPlanHost } from "../examples/react-host/day-plan-host.mjs";

const SEED = [
  { id: "t1", title: "Buy milk", status: "pending", deadlineAt: "2026-12-07T10:00:00.000Z" },
  { id: "t2", title: "Write report", status: "pending", reminderAt: "2026-12-07T09:00:00.000Z" },
];

const FACTORIES = [
  {
    label: "fixture",
    make: () => {
      const backend = memoryBackend();
      return {
        host: new FixtureDayPlanHost(backend),
        restart: () => new FixtureDayPlanHost(backend),
      };
    },
  },
  {
    label: "react-example",
    make: () => {
      const adapter = createMemoryStorageAdapter([], "1");
      return {
        host: new ReactExampleDayPlanHost(adapter),
        restart: () => new ReactExampleDayPlanHost(adapter),
      };
    },
  },
];

function runLoop(label, make) {
  test(`${label} step 1: morning plan tasks are available from the host`, () => {
    const { host } = make();
    host.setTasks(SEED.map((task) => ({ ...task })));
    const tasks = host.getTasks();
    assert.equal(tasks.length, 2);
    for (const task of tasks) {
      assert.ok(task.id.length > 0);
      assert.ok(task.title.length > 0);
      assert.equal(task.status, "pending");
    }
  });

  test(`${label} step 2: offline completion persists across a restart`, () => {
    const { host, restart } = make();
    host.setTasks(SEED.map((task) => ({ ...task })));
    host.completeTask("t1");
    const restarted = restart();
    const done = restarted.getTasks().find((task) => task.id === "t1");
    assert.equal(done.status, "done");
    assert.equal(typeof done.completedAt, "string");
  });

  test(`${label} step 3: a calendar conflict marks the task stale`, () => {
    const { host } = make();
    host.setTasks(SEED.map((task) => ({ ...task })));
    assert.equal(host.taskFreshness("t1"), undefined);
    host.reportConflict("t1", "calendar changed");
    assert.equal(host.taskFreshness("t1"), "stale");
    assert.equal(host.taskFreshness("t2"), undefined);
  });

  test(`${label} step 4: a notification deep link restores the task after restart`, () => {
    const { host, restart } = make();
    host.setTasks(SEED.map((task) => ({ ...task })));
    const link = host.requestNotification("t2");
    const restarted = restart();
    const restored = restarted.openFromLink(link);
    assert.equal(restored.id, "t2");
    assert.equal(restored.title, "Write report");
    const missingLink = `${link.split("/").slice(0, -1).join("/")}/missing`;
    assert.equal(restarted.openFromLink(missingLink), null);
  });

  test(`${label} step 5: sign-out purge leaves zero personal records`, () => {
    const { host, restart } = make();
    host.setTasks(SEED.map((task) => ({ ...task })));
    host.reportConflict("t1", "calendar changed");
    host.purge();
    assert.deepEqual(host.getTasks(), []);
    assert.equal(host.taskFreshness("t1"), undefined);
    assert.deepEqual(restart().getTasks(), []);
  });

  test(`${label} step 6: the audit receipt lists executed actions`, () => {
    const { host } = make();
    host.setTasks(SEED.map((task) => ({ ...task })));
    host.completeTask("t1");
    host.reportConflict("t2", "calendar changed");
    host.setReminder("t2", "2026-12-07T09:00:00.000Z");
    host.requestNotification("t2");
    host.addToCalendar("t1", "2026-12-07");
    assert.deepEqual(host.receipt(), {
      completed: ["t1"],
      conflicts: ["t2"],
      reminders: ["t2"],
      notifications: ["t2"],
      calendar: ["t1"],
    });
  });
}

for (const factory of FACTORIES) {
  runLoop(factory.label, factory.make);
}
