import assert from "node:assert/strict";
import test from "node:test";
import { recommendRepresentation, SurfaceRuntime, surfaceViewToText } from "@intelligent-ui/core";

test("representation recommendations use explicit task signals", () => {
  assert.equal(recommendRepresentation({ task: "compare" }).representation, "markdown");
  assert.equal(
    recommendRepresentation({ task: "calculate", interactionUseful: true }).representation,
    "core",
  );
  assert.equal(
    recommendRepresentation({ task: "collect", inputFields: 1 }).representation,
    "markdown",
  );
  assert.equal(recommendRepresentation({ task: "collect", inputFields: 3 }).representation, "core");
  assert.equal(
    recommendRepresentation({ task: "explore", needsExtension: "Chart" }).fallback,
    "markdown",
  );
});

test("text fallback includes table rows and current control values", () => {
  let view;
  const runtime = new SurfaceRuntime({
    renderer: {
      render(next) {
        view = next;
      },
    },
  });
  try {
    assert.deepEqual(
      runtime.setSource(
        '<State count={2} /><Stack><Text variant="title">Report</Text>' +
          '<NumberInput label="Count" value={count} onInput={set("count", event.value)} />' +
          '<Table columns={["Name", "Value"]} rows={[["A", "B"]]} /></Stack>',
      ),
      [],
    );
    const text = surfaceViewToText(view);
    assert.match(text, /Report/);
    assert.match(text, /2/);
    assert.match(text, /A \| B/);
  } finally {
    runtime.destroy();
  }
});
