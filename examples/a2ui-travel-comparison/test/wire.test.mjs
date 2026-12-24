import assert from "node:assert/strict";
import test from "node:test";
import { MessageProcessor } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { AgentToRendererMessageSchema } from "@a2ui/web_core/v1_0";
import { BUDGETS, PACES, SCENARIOS, planTrip } from "../../dsh-travel-planner/lib/planner.js";
import { presentTrip } from "../../dsh-travel-planner/lib/surface.js";
import {
  BASIC_CATALOG_ID,
  createReplanMessages,
  createTripMessages,
  readTripOptions,
  SURFACE_ID,
} from "../lib/wire.js";

test("A2UI v1 messages preserve all 108 planner outcomes", () => {
  assert.equal(BASIC_CATALOG_ID, basicCatalog.id);
  const processor = new MessageProcessor([basicCatalog]);
  try {
    for (const focus of ["balanced", "culture", "nature"]) {
      const initialProcessor = new MessageProcessor([basicCatalog]);
      try {
        initialProcessor.processMessages(createTripMessages(focus));
        const initialSurface = initialProcessor.model.surfacesMap.get(SURFACE_ID);
        assert.deepEqual(initialSurface.dataModel.get("/options/focus"), [focus]);
      } finally {
        initialProcessor.dispose();
      }
    }
    const initial = createTripMessages();
    for (const message of initial) AgentToRendererMessageSchema.parse(message);
    processor.processMessages(initial);
    const surface = processor.model.surfacesMap.get(SURFACE_ID);
    assert.ok(surface);
    let count = 0;
    for (const focus of ["balanced", "culture", "nature"])
      for (const scenario of SCENARIOS)
        for (const pace of PACES)
          for (const budgetYuan of BUDGETS) {
            const options = { focus, scenario: scenario.value, pace, budgetYuan };
            const result = presentTrip(planTrip(options), scenario.value === "completedRain");
            const messages = createReplanMessages(options);
            for (const message of messages) AgentToRendererMessageSchema.parse(message);
            processor.processMessages(messages);
            assert.equal(surface.dataModel.get("/result/summary"), result.summary);
            const children = surface.componentsModel.get("resultBody").properties.children;
            const lines = children
              .filter((id) => id !== "copy")
              .map((id) => surface.componentsModel.get(id).properties.text);
            const expected = result.ok
              ? [
                  result.total,
                  result.costs,
                  ...result.days.flatMap((day) => [day.title, ...day.lines]),
                  `调整说明 · ${result.changes}`,
                  `未选活动 · ${result.omitted}`,
                ]
              : ["预算与约束冲突", result.costs];
            assert.deepEqual(lines, expected);
            assert.equal(children.includes("copy"), result.ok);
            count++;
          }
    assert.equal(count, 108);
  } finally {
    processor.dispose();
  }
});

test("single-choice values map to the planner and reject unsupported choices", () => {
  const choices = {
    focus: ["nature"],
    scenario: ["completedRain"],
    pace: ["relaxed"],
    budget: ["1000"],
  };
  assert.deepEqual(readTripOptions(choices), {
    focus: "nature",
    scenario: "completedRain",
    pace: "relaxed",
    budgetYuan: 1000,
  });
  assert.equal(readTripOptions(null), undefined);
  assert.equal(readTripOptions({ ...choices, budget: ["1"] }), undefined);
  assert.equal(readTripOptions({ ...choices, scenario: [] }), undefined);
  assert.equal(readTripOptions({ ...choices, focus: "nature" }), undefined);
  assert.equal(readTripOptions({ ...choices, focus: ["nature", "culture"] }), undefined);
});
