import { useState } from "react";
import { createRoot } from "react-dom/client";
import "@intelligent-ui/core/styles.css";
import { IntelligentUI } from "@intelligent-ui/react";
import type { Op } from "@intelligent-ui/core";
import { ReactExampleDayPlanHost } from "./day-plan-host.mjs";

const host = new ReactExampleDayPlanHost();
host.setTasks([
  { id: "t1", title: "Buy milk", status: "pending", deadlineAt: "2026-12-07T10:00:00.000Z" },
  { id: "t2", title: "Write report", status: "pending", reminderAt: "2026-12-07T09:00:00.000Z" },
]);

function App() {
  const [tasks, setTasks] = useState(host.getTasks());
  const ops: Op[] = [
    {
      t: "comp",
      id: "task-list",
      type: "taskList",
      props: { payload: { kind: "day-plan", version: "1.0", tasks } },
    },
    { t: "done" },
  ];
  return (
    <IntelligentUI
      ops={ops}
      theme="light"
      onAction={(action) => {
        if (action.kind !== "block") return;
        const payload = action.envelope.payload as { taskId?: unknown } | undefined;
        const taskId = payload?.taskId;
        if (action.envelope.action === "complete_task" && typeof taskId === "string") {
          host.completeTask(taskId);
          setTasks(host.getTasks());
        }
      }}
    />
  );
}

createRoot(document.getElementById("root")!).render(<App />);
