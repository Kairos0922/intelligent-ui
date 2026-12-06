import { test } from "node:test";
import assert from "node:assert/strict";
import { opsFromToolCall, repairPromptForIssues } from "../packages/core/dist-lib/agent.js";

test("P9-06 unknown block issue becomes actionable repair guidance", () => {
  const { issues } = opsFromToolCall(
    JSON.stringify({ ops: [{ t: "comp", id: "c1", type: "nopeBlock", props: {} }, { t: "done" }] }),
  );
  assert.ok(issues.length > 0, "unknown block must produce an issue");
  const guidance = repairPromptForIssues(issues);
  assert.match(guidance, /rejected by validation/);
  assert.ok(guidance.includes("card"), "guidance lists valid types");
  assert.match(guidance, /resend the complete op list/);
});

test("P9-06 bad props issue guidance names the path", () => {
  const { issues } = opsFromToolCall(
    JSON.stringify({ ops: [{ t: "table", head: ["A", "B"], rows: [["1"]] }, { t: "done" }] }),
  );
  const guidance = repairPromptForIssues(issues);
  assert.match(guidance, /Fix exactly these problems/);
  assert.ok(guidance.length > 100);
});
