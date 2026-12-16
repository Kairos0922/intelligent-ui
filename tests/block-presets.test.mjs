import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BLOCK_CATALOG,
  BLOCK_PRESETS,
  DEMOTED_BLOCK_TYPES,
  iuiSystemPrompt,
  presetPromptBlocks,
  selectPromptBlocks,
} from "../packages/core/dist-lib/agent.js";

test("every preset stays inside the catalog without demoted blocks", () => {
  const catalogTypes = new Set(BLOCK_CATALOG.map((block) => block.type));
  for (const [name, types] of Object.entries(BLOCK_PRESETS)) {
    for (const type of types) {
      assert.equal(catalogTypes.has(type), true, `${name} has unknown ${type}`);
      assert.equal(
        DEMOTED_BLOCK_TYPES.includes(type),
        false,
        `${name} includes demoted ${type}`,
      );
    }
    assert.equal(new Set(types).size, types.length, `${name} has duplicates`);
  }
});

test("presetPromptBlocks matches the declared lists", () => {
  assert.equal(presetPromptBlocks("personalAgent").length, 16);
  assert.equal(presetPromptBlocks("dataAnalysis").length, 10);
  assert.equal(presetPromptBlocks("dailyTravel").length, 14);
  assert.equal(presetPromptBlocks("dailyLife").length, 13);
  assert.deepEqual(
    presetPromptBlocks("personalAgent").map((block) => block.type).sort(),
    [...BLOCK_PRESETS.personalAgent].sort(),
  );
});

test("prompt preset option shortens the prompt and keeps personal blocks", () => {
  const presetPrompt = iuiSystemPrompt({ preset: "personalAgent" });
  const defaultPrompt = iuiSystemPrompt();
  assert.ok(presetPrompt.length < defaultPrompt.length);
  assert.match(presetPrompt, /taskList/);
  assert.match(presetPrompt, /reminder/);
  assert.match(presetPrompt, /filterBar/);
  assert.equal(
    selectPromptBlocks({ preset: "dailyLife" }).length,
    presetPromptBlocks("dailyLife").length,
  );
});
