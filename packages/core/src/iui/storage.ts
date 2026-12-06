import type { DayPlanTask } from "./day-plan";

/**
 * Host-owned key-value backend (localStorage shaped).
 * The SDK never owns personal data; hosts supply persistence.
 */
export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Versioned snapshot adapter. Stored payloads carry a schema
 * version so a host upgrade can ignore stale shapes safely.
 */
export interface StorageAdapter<T> {
  readonly version: string;
  get(): T | null;
  set(value: T): void;
  clear(): void;
}

export function createMemoryStorageAdapter<T>(
  initial: T | null = null,
  version = "1",
): StorageAdapter<T> {
  let value = initial;
  return {
    version,
    get: () => value,
    set: (next) => {
      value = next;
    },
    clear: () => {
      value = null;
    },
  };
}

export function createJsonStorageAdapter<T>(
  backend: StorageBackend,
  key: string,
  version = "1",
  isValid?: (value: unknown) => value is T,
): StorageAdapter<T> {
  return {
    version,
    get: () => {
      const raw = backend.getItem(key);
      if (raw === null) return null;
      try {
        const parsed = JSON.parse(raw) as { version?: unknown; data?: unknown };
        if (parsed.version !== version) return null;
        if (isValid && !isValid(parsed.data)) return null;
        return (parsed.data ?? null) as T | null;
      } catch {
        return null;
      }
    },
    set: (value) => {
      backend.setItem(key, JSON.stringify({ version, data: value }));
    },
    clear: () => {
      backend.removeItem(key);
    },
  };
}

function isTaskArray(value: unknown): value is DayPlanTask[] {
  return Array.isArray(value);
}

/**
 * Day plan task storage over any JSON backend, with the same
 * getTasks and setTasks shape hosts already implement.
 */
export function createDayPlanTaskStorage(
  backend: StorageBackend,
  key = "iui-day-plan-tasks",
  version = "1",
): {
  getTasks(): DayPlanTask[];
  setTasks(tasks: DayPlanTask[]): void;
  clear(): void;
} {
  const adapter = createJsonStorageAdapter<DayPlanTask[]>(backend, key, version, isTaskArray);
  return {
    getTasks: () => adapter.get() ?? [],
    setTasks: (tasks) => adapter.set(tasks),
    clear: () => adapter.clear(),
  };
}
