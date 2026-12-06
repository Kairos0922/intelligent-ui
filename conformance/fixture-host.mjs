// Reference fixture host for the Day plan conformance kit.
// A real Personal Agent host replaces the backend and the
// notification and calendar sinks. Everything else (storage
// shape, freshness, deep links, audit log) is the kit contract.
import {
  createDayPlanTaskStorage,
  parseSurfaceLink,
  surfaceLinkFor,
} from "../packages/core/dist-lib/agent.js";

export function memoryBackend() {
  const backing = new Map();
  return {
    backing,
    getItem: (key) => (backing.has(key) ? backing.get(key) : null),
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: (key) => backing.delete(key),
  };
}

export class FixtureDayPlanHost {
  constructor(backend = memoryBackend()) {
    this.backend = backend;
    this.storage = createDayPlanTaskStorage(backend, "fixture-day-plan", "1");
    this.tasks = this.storage.getTasks();
    this.conflicted = new Set();
    this.notifications = [];
    this.calendarEvents = [];
    this.audit = [];
  }

  persist() {
    this.storage.setTasks(this.tasks);
  }

  getTasks() {
    return this.tasks;
  }

  setTasks(tasks) {
    this.tasks = tasks;
    this.persist();
  }

  completeTask(taskId) {
    this.tasks = this.tasks.map((task) =>
      task.id === taskId
        ? { ...task, status: "done", completedAt: task.completedAt ?? new Date().toISOString() }
        : task,
    );
    this.conflicted.delete(taskId);
    this.audit.push({ type: "complete", taskId });
    this.persist();
  }

  setReminder(taskId, reminderAt) {
    this.tasks = this.tasks.map((task) =>
      task.id === taskId ? { ...task, reminderAt } : task,
    );
    this.audit.push({ type: "set_reminder", taskId, reminderAt });
    this.persist();
  }

  reportConflict(taskId, reason) {
    this.conflicted.add(taskId);
    this.audit.push({ type: "conflict", taskId, reason });
  }

  taskFreshness(taskId) {
    return this.conflicted.has(taskId) ? "stale" : undefined;
  }

  requestNotification(taskId) {
    const link = surfaceLinkFor({ answerId: "fixture-answer", blockId: taskId });
    this.notifications.push({ taskId, link });
    this.audit.push({ type: "notify", taskId });
    return link;
  }

  openFromLink(link) {
    const ref = parseSurfaceLink(link);
    if (!ref || ref.answerId !== "fixture-answer") return null;
    if (ref.blockId === undefined) return { tasks: this.tasks };
    return this.tasks.find((task) => task.id === ref.blockId) ?? null;
  }

  addToCalendar(taskId, date) {
    this.calendarEvents.push({ taskId, date });
    this.audit.push({ type: "calendar", taskId, date });
  }

  purge() {
    this.tasks = [];
    this.conflicted.clear();
    this.storage.clear();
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
