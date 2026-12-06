import { expect, test } from "@playwright/test";
import type { IuiEvent, Op } from "../packages/core/dist-lib/index.js";

test("Day plan taskList/reminder render and emit host actions", async ({ page }) => {
  await page.goto("/");
  const ops: Op[] = [
    {
      t: "comp",
      id: "task-list",
      type: "taskList",
      props: {
        payload: {
          kind: "day-plan",
          version: "1.0",
          tasks: [
            { id: "task-1", title: "Buy milk", status: "pending", deadlineAt: "2026-11-21T10:00:00Z" },
            { id: "task-2", title: "Write report", status: "done" },
          ],
        },
      },
    },
    {
      t: "comp",
      id: "day-reminder",
      type: "reminder",
      props: {
        reminder: {
          taskId: "task-1",
          title: "Buy milk",
          reminderAt: "2026-11-21T09:00:00Z",
        },
      },
    },
    { t: "done" },
  ];

  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const events: IuiEvent[] = [];
    const ui = mod.createIntelligentUI({
      container: document.body,
      theme: "light",
      onEvent: (event: IuiEvent) => events.push(event),
    });
    ui.apply(appliedOps);
    window.__dayPlanEvents = events;
  }, ops);

  await expect(page.getByRole("region", { name: "Day plan tasks" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Buy milk" })).toContainText("Buy milk");
  await expect(page.getByRole("group", { name: "Write report" })).toContainText("Write report");
  await expect(page.getByTestId("day-reminder")).toBeVisible();
  await expect(page.getByRole("status", { name: "Buy milk" })).toContainText("Reminder at");

  await page.getByTestId("complete-task-1").click();
  await page.getByTestId("open-task-1").click();
  await expect(page.getByRole("group", { name: "Buy milk" })).toHaveAttribute("tabindex", "0");
  await page.getByTestId("day-reminder-open-task-1").click();
  await page.getByTestId("day-reminder-calendar-task-1").click();
  await page.getByTestId("day-reminder-set-task-1").click();
  await page.getByTestId("day-reminder-notify-task-1").click();

  const events = await page.evaluate(() => window.__dayPlanEvents);
  const names = events.filter((event) => event.type === "block").map((event) => event.name);
  expect(names).toEqual([
    "complete_task",
    "show_task",
    "show_task",
    "open_calendar",
    "set_reminder",
    "request_notification",
  ]);
});

test("Day plan taskList is keyboard accessible", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    const events: IuiEvent[] = [];
    const ui = mod.createIntelligentUI({
      container: document.body,
      theme: "light",
      onEvent: (event: IuiEvent) => events.push(event),
    });
    ui.apply([
      {
        t: "comp",
        id: "task-list",
        type: "taskList",
        props: {
          payload: {
            kind: "day-plan",
            version: "1.0",
            tasks: [{ id: "task-1", title: "Buy milk", status: "pending" }],
          },
        },
      },
      { t: "done" },
    ]);
    window.__dayPlanEvents = events;
  });

  await expect(page.getByTestId("complete-task-1")).toBeVisible();
  await page.getByTestId("complete-task-1").focus();
  await expect(page.getByTestId("complete-task-1")).toBeFocused();
  await page.keyboard.press("Enter");
  const events = await page.evaluate(() => window.__dayPlanEvents);
  expect(events.some((event) => event.name === "complete_task")).toBe(true);
});

test("stale host freshness marks the task after a calendar change", async ({ page }) => {
  await page.goto("/");
  const ops: Op[] = [
    {
      t: "comp",
      id: "task-list",
      type: "taskList",
      props: {
        payload: {
          kind: "day-plan",
          version: "1.0",
          tasks: [{ id: "task-1", title: "Buy milk", status: "pending" }],
        },
      },
    },
    { t: "done" },
  ];

  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({
      container: document.body,
      theme: "light",
      taskFreshness: (taskId: string) => (taskId === "task-1" ? "stale" : undefined),
    });
    ui.apply(appliedOps);
  }, ops);

  const row = page.getByRole("group", { name: "Buy milk" });
  await expect(row).toContainText("Changed");
  await expect(row).toHaveAttribute("data-iui-freshness", "stale");
  await expect(page.locator(".iui-day-plan-stale")).toBeVisible();
});

test("partial chunks do not schedule scrolls", async ({ page }) => {
  await page.goto("/");
  const counts = await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    let rafCount = 0;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      rafCount += 1;
      return original(callback);
    };
    const ui = mod.createIntelligentUI({
      container: document.body,
      theme: "light",
      scroll: "window",
    });
    ui.ingest("");
    rafCount = 0;
    const line = JSON.stringify({ t: "p", v: "Hello scroll" });
    for (let i = 0; i < line.length; i += 4) {
      ui.ingest(line.slice(i, i + 4));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const partial = rafCount;
    ui.ingest("\n");
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { partial, total: rafCount };
  });
  expect(counts.partial).toBe(0);
  expect(counts.total).toBeGreaterThan(0);
});

declare global {
  interface Window {
    __dayPlanEvents?: IuiEvent[];
  }
}
