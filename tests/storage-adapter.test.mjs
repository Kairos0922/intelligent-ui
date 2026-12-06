import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDayPlanTaskStorage,
  createJsonStorageAdapter,
  createMemoryStorageAdapter,
} from "../packages/core/dist-lib/agent.js";

function fakeBackend() {
  const backing = new Map();
  return {
    backing,
    getItem: (key) => (backing.has(key) ? backing.get(key) : null),
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: (key) => backing.delete(key),
  };
}

test("memory adapter roundtrips, versions, and clears", () => {
  const adapter = createMemoryStorageAdapter({ count: 1 }, "3");
  assert.equal(adapter.version, "3");
  assert.deepEqual(adapter.get(), { count: 1 });
  adapter.set({ count: 2 });
  assert.deepEqual(adapter.get(), { count: 2 });
  adapter.clear();
  assert.equal(adapter.get(), null);
});

test("json adapter stores a versioned envelope", () => {
  const backend = fakeBackend();
  const adapter = createJsonStorageAdapter(backend, "key", "7");
  assert.equal(adapter.get(), null);
  adapter.set(["a", "b"]);
  const raw = JSON.parse(backend.backing.get("key"));
  assert.equal(raw.version, "7");
  assert.deepEqual(raw.data, ["a", "b"]);
  const reopened = createJsonStorageAdapter(backend, "key", "7");
  assert.deepEqual(reopened.get(), ["a", "b"]);
});

test("json adapter rejects version mismatch and corrupt data", () => {
  const backend = fakeBackend();
  const v1 = createJsonStorageAdapter(backend, "key", "1");
  v1.set([1, 2, 3]);
  const v2 = createJsonStorageAdapter(backend, "key", "2");
  assert.equal(v2.get(), null);
  backend.setItem("key", "{not json");
  assert.equal(v1.get(), null);
});

test("json adapter clear removes the stored record", () => {
  const backend = fakeBackend();
  const adapter = createJsonStorageAdapter(backend, "key");
  adapter.set({ ok: true });
  adapter.clear();
  assert.equal(backend.backing.has("key"), false);
  assert.equal(adapter.get(), null);
});

test("day plan task storage matches the host storage shape", () => {
  const backend = fakeBackend();
  const storage = createDayPlanTaskStorage(backend, "tasks");
  assert.deepEqual(storage.getTasks(), []);
  storage.setTasks([{ id: "t1", title: "Alpha", status: "pending" }]);
  const reopened = createDayPlanTaskStorage(backend, "tasks");
  assert.deepEqual(reopened.getTasks(), [
    { id: "t1", title: "Alpha", status: "pending" },
  ]);
  reopened.clear();
  assert.deepEqual(reopened.getTasks(), []);
});
