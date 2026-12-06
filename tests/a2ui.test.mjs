import { test } from "node:test";
import assert from "node:assert/strict";
import { A2UI_CATALOG_PACKS, a2uiDeleteSurface, opsToA2uiMessages, packCatalogId } from "../packages/core/dist-lib/agent.js";

function componentsOf(messages) {
  return messages.find((m) => m.updateComponents).updateComponents.components;
}

test("P9-03 table sample becomes v1.0 createSurface plus flat Table component", () => {
  const messages = opsToA2uiMessages(
    [
      { t: "p", lvl: 2, id: "h1" },
      { t: "md", v: "Compared" },
      { t: "table", head: ["", "Train"], rows: [["Time", "3h20"]] },
      { t: "done" },
    ],
    { surfaceId: "s1" },
  );
  assert.equal(messages[0].version, "1.0");
  assert.equal(messages[0].createSurface.surfaceId, "s1");
  assert.equal(messages[0].createSurface.components, undefined, "v1.0 createSurface carries no components");
  const table = componentsOf(messages).find((c) => c.component === "Table");
  assert.deepEqual(table.columns, ["", "Train"]);
  assert.deepEqual(table.rows, [["Time", "3h20"]]);
  const root = componentsOf(messages)[0];
  assert.ok(root.children.includes(table.id));
  const data = messages.find((m) => m.updateDataModel && m.updateDataModel.path === "/");
  assert.ok(Object.values(data.updateDataModel.value).includes("Compared"));
});

test("P9-03 form and card samples map to catalog components with target metadata", () => {
  const messages = opsToA2uiMessages(
    [
      { t: "comp", id: "c1", type: "form", props: { groups: [{ label: "Budget", options: ["Low", "High"] }] } },
      { t: "comp", id: "c2", type: "card", props: { title: "Note", body: "Hello card" } },
      { t: "done" },
    ],
    { surfaceId: "s2", target: "page:hero" },
  );
  const names = componentsOf(messages).map((c) => c.component);
  assert.ok(names.includes("ChoicePicker"));
  assert.ok(names.includes("Card"));
  assert.equal(messages[0].createSurface.metadata.target, "page:hero");
  const data = messages.find((m) => m.updateDataModel && m.updateDataModel.path === "/");
  assert.ok(Object.values(data.updateDataModel.value).includes("Hello card"));
});

test("P9-03 set op becomes single-path updateDataModel and deleteSurface is well formed", () => {
  const messages = opsToA2uiMessages(
    [
      { t: "comp", id: "c1", type: "chart", props: {} },
      { t: "set", id: "c1", path: "series", v: [{ name: "A", values: [1] }] },
      { t: "done" },
    ],
    { surfaceId: "s3" },
  );
  const update = messages.find((m) => m.updateDataModel && m.updateDataModel.path !== "/");
  assert.equal(update.updateDataModel.path, "/c1/series");
  assert.deepEqual(update.updateDataModel.value, [{ name: "A", values: [1] }]);
  assert.deepEqual(a2uiDeleteSurface("s3"), { version: "1.0", deleteSurface: { surfaceId: "s3" } });
});

test("P9-14 del op emits a later updateComponents without the deleted component", () => {
  const messages = opsToA2uiMessages(
    [
      { t: "comp", id: "gone", type: "card", props: { title: "Bye" } },
      { t: "comp", id: "stay", type: "card", props: { title: "Stay" } },
      { t: "del", id: "gone" },
      { t: "done" },
    ],
    { surfaceId: "s4" },
  );
  const updates = messages.filter((m) => m.updateComponents);
  assert.ok(updates.length >= 2, "initial components plus deletion update");
  const last = updates.at(-1).updateComponents.components;
  assert.ok(!last.some((c) => c.id === "gone"));
  assert.ok(last.some((c) => c.id === "stay"));
});

test("P9-19 domain catalog packs carry their catalogId onto the surface", () => {
  assert.deepEqual([...A2UI_CATALOG_PACKS.dayPlan.components], ["TaskList", "Reminder", "Calendar", "Checklist", "Card", "Tabs", "Text"]);
  const messages = opsToA2uiMessages(
    [{ t: "comp", id: "t1", type: "taskList", props: { payload: { kind: "day-plan", version: "1.0", tasks: [] } } }, { t: "done" }],
    { surfaceId: "day1", catalogId: packCatalogId("dayPlan") },
  );
  assert.equal(messages[0].createSurface.catalogId, "intelligent-ui/day-plan@1");
  assert.ok(componentsOf(messages).some((c) => c.component === "TaskList"));
});
