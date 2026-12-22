import assert from "node:assert/strict";
import test from "node:test";
import { validateSurfaceIR } from "../packages/core/dist-lib/index.js";
import { apply } from "../packages/dsh/lib/index.js";

function registeredTool() {
  let registered;
  apply({
    tools: {
      register(tool) {
        registered = tool;
      },
    },
  });
  assert.ok(registered);
  return registered;
}

test("DSH registers a tool that returns replayable surface metadata", async () => {
  const tool = registeredTool();
  assert.equal(tool.name, "render_surface");
  const result = await tool.execute({ source: '<Metric label="Count" value={2} />' }, {});
  assert.equal(validateSurfaceIR(result.ir).ok, true);
  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(tool.output.presentationMeta({}, result), result);
  assert.match(tool.output.render({}, result)[0].text, /Rendered 1 IUI-2 node/);
});

test("DSH reports an empty surface without presenting it as rendered", async () => {
  const tool = registeredTool();
  const result = await tool.execute({ source: "" }, {});
  assert.equal(result.ir.nodes.length, 0);
  assert.match(tool.output.render({}, result)[0].text, /No interface was rendered/);
});
