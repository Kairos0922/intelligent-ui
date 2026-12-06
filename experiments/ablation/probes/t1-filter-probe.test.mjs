// Hidden probe for ablation task T1. Grading copies this file into
// the agent tree under tests/ and runs it. Never copy it into a tree
// before the agent run finishes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterDayPlanTasks } from "../packages/core/dist-lib/agent.js";

test("filterDayPlanTasks filters status/priority/search and limits large lists", () => {
  const many = Array.from({ length: 1200 }, (_, index) => ({
    id: `task-${index}`,
    title: index % 2 === 0 ? "Even task" : "Odd task",
    status: index % 2 === 0 ? "pending" : "done",
  }));
  const pending = filterDayPlanTasks(many, { status: "pending" }, 600);
  assert.equal(pending.length, 500);
  const highPriority = filterDayPlanTasks(
    many.map((task, index) => ({ ...task, priority: index % 4 })),
    { priority: 3 },
    500,
  );
  assert.equal(highPriority.length, 300);
  assert.ok(highPriority.every((task) => task.priority === 3));
  const searched = filterDayPlanTasks(many, { search: "Even" }, 500);
  assert.ok(searched.length > 0);
  assert.ok(searched.every((task) => task.title.includes("Even")));
  assert.equal(filterDayPlanTasks(many, {}, 2).length, 2);
  assert.ok(filterDayPlanTasks(many).length <= 20);
});
