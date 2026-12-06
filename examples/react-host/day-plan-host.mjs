// Day plan host for the React example app.
// This is an independent implementation of the conformance kit
// contract on top of the core memory storage adapter. A real
// React host would back the adapter with local storage and
// forward notifications and calendar writes to device APIs.
import {
  createMemoryStorageAdapter,
  parseSurfaceLink,
  surfaceLinkFor,
} from "../../packages/core/dist-lib/agent.js";

const ANSWER_ID = "react-example-answer";

export class ReactExampleDayPlanHost {
  constructor(adapter = createMemoryStorageAdapter([], "1")) {
    this.adapter = adapter;
    this.conflicted = new Set();
    this.notifications = [];
    this.calendarEvents = [];
    this.audit = [];
  }

  getTasks() {
    return this.adapter.get() ?? [];
  }

  setTasks(tasks) {
    this.adapter.set(tasks);
  }

  completeTask(taskId) {
    this.setTasks(
      this.getTasks().map((task) =>
        task.id === taskId
          ? { ...task, status: "done", completedAt: task.completedAt ?? new Date().toISOString() }
          : task,
      ),
    );
    this.conflicted.delete(taskId);
    this.audit.push({ type: "complete", taskId });
  }

  setReminder(taskId, reminderAt) {
    this.setTasks(
      this.getTasks().map((task) => (task.id === taskId ? { ...task, reminderAt } : task)),
    );
    this.audit.push({ type: "set_reminder", taskId, reminderAt });
  }

  reportConflict(taskId, reason) {
    this.conflicted.add(taskId);
    this.audit.push({ type: "conflict", taskId, reason });
  }

  taskFreshness(taskId) {
    return this.conflicted.has(taskId) ? "stale" : undefined;
  }

  requestNotification(taskId) {
    const link = surfaceLinkFor({ answerId: ANSWER_ID, blockId: taskId });
    this.notifications.push({ taskId, link });
    this.audit.push({ type: "notify", taskId });
    return link;
  }

  openFromLink(link) {
    const ref = parseSurfaceLink(link);
    if (!ref || ref.answerId !== ANSWER_ID) return null;
    if (ref.blockId === undefined) return { tasks: this.getTasks() };
    return this.getTasks().find((task) => task.id === ref.blockId) ?? null;
  }

  addToCalendar(taskId, date) {
    this.calendarEvents.push({ taskId, date });
    this.audit.push({ type: "calendar", taskId, date });
  }

  purge() {
    this.adapter.clear();
    this.conflicted.clear();
    this.notifications = [];
    this.calendarEvents = [];
    this.audit = [];
  }

  receipt() {
    return {
      completed: this.audit.filter((entry) => entry.type === "complete").map((entry) => entry.taskId),
      conflicts: this.audit.filter((entry) => entry.type === "conflict").map((entry) => entry.taskId),
      reminders: this.audit.filter((entry) => entry.type === "set_reminder").map((entry) => entry.taskId),
      notifications: this.notifications.map((entry) => entry.taskId),
      calendar: this.calendarEvents.map((entry) => entry.taskId),
    };
  }
}
