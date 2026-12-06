import { createIntelligentUI, type Op } from "../src/sdk/index";
import type { DayPlanTask } from "../src/iui/day-plan";

const app = document.getElementById("app")!;
const lastEvent = document.getElementById("last-event")!;
const simulateButton = document.getElementById("simulate-change")!;

let tasks: DayPlanTask[] = [
  { id: "t1", title: "Buy milk", status: "pending", deadlineAt: "2026-12-07T10:00:00.000Z" },
  { id: "t2", title: "Write report", status: "pending", reminderAt: "2026-12-07T09:00:00.000Z" },
];
const staleIds = new Set<string>();

function opsFor(current: DayPlanTask[]): Op[] {
  return [
    {
      t: "comp",
      id: "task-list",
      type: "taskList",
      props: { payload: { kind: "day-plan", version: "1.0", tasks: current } },
    },
    { t: "done" },
  ];
}

const ui = createIntelligentUI({
  container: app,
  theme: "light",
  taskFreshness: (taskId) => (staleIds.has(taskId) ? "stale" : undefined),
  onEvent: (event) => {
    if (event.type !== "block") return;
    lastEvent.textContent = event.name;
    const taskId = event.detail?.taskId;
    if (event.name === "complete_task" && typeof taskId === "string") {
      tasks = tasks.map((task) =>
        task.id === taskId ? { ...task, status: "done" as const } : task,
      );
      staleIds.delete(taskId);
      ui.begin();
      ui.apply(opsFor(tasks));
    }
  },
});

ui.apply(opsFor(tasks));

simulateButton.addEventListener("click", () => {
  staleIds.add("t1");
  ui.begin();
  ui.apply(opsFor(tasks));
});
