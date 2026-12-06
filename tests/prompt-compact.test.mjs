import { test } from "node:test";
import assert from "node:assert/strict";
import {
  IUI_SYSTEM_PROMPT,
  IUI_SYSTEM_PROMPT_COMPACT,
  iuiSystemPrompt,
} from "../packages/core/dist-lib/agent.js";

test("P9-05 compact default prompt under 5000 chars, full prompt unchanged in size class", () => {
  assert.ok(IUI_SYSTEM_PROMPT_COMPACT.length < 5000, `compact=${IUI_SYSTEM_PROMPT_COMPACT.length}`);
  assert.ok(IUI_SYSTEM_PROMPT.length > 10000, `full=${IUI_SYSTEM_PROMPT.length}`);
  assert.ok(IUI_SYSTEM_PROMPT_COMPACT.length < IUI_SYSTEM_PROMPT.length / 2);
});

test("P9-05 compact prompt still names every default block and the wire rules", () => {
  for (const name of ["card", "chart", "taskList", "tabs", "checklist"]) {
    assert.ok(IUI_SYSTEM_PROMPT_COMPACT.includes(`- ${name} —`), name);
  }
  assert.ok(IUI_SYSTEM_PROMPT_COMPACT.includes('"t":"comp"'));
  assert.ok(IUI_SYSTEM_PROMPT_COMPACT.includes("[iui-action]"));
});

test("P9-05 compact preset prompts are smaller than compact default", () => {
  const preset = iuiSystemPrompt({ compact: true, preset: "dataAnalysis" });
  assert.ok(preset.length < IUI_SYSTEM_PROMPT_COMPACT.length);
  assert.ok(preset.includes("- chart —"));
});
