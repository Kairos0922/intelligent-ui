import { test } from "node:test";
import assert from "node:assert/strict";
import {
  actionToAguiResume,
  aguiInterruptEvent,
  opsToAguiEvents,
  parseAguiResume,
} from "../packages/core/dist-lib/agent.js";

const OPS = [
  { t: "p", lvl: 2, id: "h1" },
  { t: "md", v: "Compared" },
  { t: "table", head: ["", "Train"], rows: [["Time", "3h20"]] },
  { t: "comp", id: "c1", type: "card", props: { title: "Note", body: "hi" } },
  { t: "set", id: "c1", path: "value", v: 3 },
  { t: "ask", v: ["More"] },
  { t: "done" },
];

test("P9-02 ops map to ordered AG-UI events", () => {
  const events = opsToAguiEvents(OPS, { threadId: "t1", runId: "r1" });
  assert.equal(events[0].type, "RUN_STARTED");
  assert.equal(events.at(-1).type, "RUN_FINISHED");
  assert.equal(events.at(-1).outcome, "success");
  const types = events.map((e) => e.type);
  assert.ok(types.includes("TEXT_MESSAGE_START"));
  assert.ok(types.includes("TEXT_MESSAGE_CONTENT"));
  assert.ok(types.includes("TOOL_CALL_START"));
  assert.ok(types.includes("STATE_DELTA"));
  const delta = events.find((e) => e.type === "STATE_DELTA");
  assert.deepEqual(delta.delta, [{ op: "replace", path: "/c1/value", value: 3 }]);
  const tableArgs = JSON.parse(events.find((e) => e.type === "TOOL_CALL_ARGS").delta);
  assert.deepEqual(tableArgs.head, ["", "Train"]);
});

test("P9-02 interrupt and resume round-trip an action envelope", () => {
  const interrupt = aguiInterruptEvent({
    threadId: "t1", runId: "r1",
    action: { name: "send_email" },
    reason: "needs_scope",
  });
  assert.equal(interrupt.outcome, "interrupt");
  const envelope = { action: "select", blockId: "c1", blockType: "tabs", payload: { value: "B" } };
  const resume = actionToAguiResume(envelope);
  assert.deepEqual(parseAguiResume(resume), envelope);
  assert.equal(parseAguiResume({ nope: true }), null);
  assert.equal(parseAguiResume("text"), null);
});

test("P9-12 named surface target rides on tool call args", () => {
  const events = opsToAguiEvents(OPS, { threadId: "t1", runId: "r2", surfaceTarget: "page:hero" });
  const args = JSON.parse(events.find((e) => e.type === "TOOL_CALL_ARGS").delta);
  assert.equal(args.target, "page:hero");
  const untargeted = opsToAguiEvents(OPS, { threadId: "t1", runId: "r3" });
  const plain = JSON.parse(untargeted.find((e) => e.type === "TOOL_CALL_ARGS").delta);
  assert.equal(plain.target, undefined);
});
