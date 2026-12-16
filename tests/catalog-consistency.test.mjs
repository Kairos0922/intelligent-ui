import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  BLOCK_CATALOG,
  BLOCK_TYPES,
  filterDayPlanTasks,
} from "../packages/core/dist-lib/agent.js";
import * as sdkEntry from "../packages/core/dist-lib/index.js";
import { BLOCK_SHAPES } from "../bench/lib/scoring.mjs";

test("catalog types are unique and complete", () => {
  const types = BLOCK_CATALOG.map((block) => block.type);
  assert.equal(types.length, 35);
  assert.equal(new Set(types).size, types.length);
  for (const type of types) {
    assert.equal(BLOCK_TYPES.has(type), true, `${type} missing from BLOCK_TYPES`);
  }
});

test("catalog kind counts match the documented split", () => {
  const counts = {};
  for (const block of BLOCK_CATALOG) {
    counts[block.kind] = (counts[block.kind] ?? 0) + 1;
  }
  assert.deepEqual(counts, {
    media: 6,
    layout: 3,
    content: 10,
    interactive: 9,
    domain: 7,
  });
});

test("every catalog block has a title, description, and props", () => {
  for (const block of BLOCK_CATALOG) {
    assert.ok(block.title.length > 0, `${block.type} has no title`);
    assert.ok(block.description.length > 0, `${block.type} has no description`);
    assert.ok(block.props, `${block.type} has no props`);
    assert.ok(block.props.properties, `${block.type} has no prop properties`);
  }
});

test("filter helper is exported from both entry points", () => {
  assert.equal(typeof filterDayPlanTasks, "function");
  assert.equal(typeof sdkEntry.filterDayPlanTasks, "function");
});

test("bench block shapes stay inside the catalog", () => {
  const types = new Set(BLOCK_CATALOG.map((block) => block.type));
  for (const type of Object.keys(BLOCK_SHAPES)) {
    assert.equal(types.has(type), true, `${type} in BLOCK_SHAPES but not in catalog`);
  }
});

test("every catalog type is mentioned in core component sources", () => {
  const dirs = ["packages/core/src/iui", "packages/core/src/iui/components"];
  const fullText = dirs
    .flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => name.endsWith(".ts"))
        .map((name) => readFileSync(join(dir, name), "utf8")),
    )
    .join("\n");
  assert.ok(fullText.length > 0);
  for (const block of BLOCK_CATALOG) {
    assert.ok(
      fullText.includes(`"${block.type}"`),
      `${block.type} missing from core sources`,
    );
  }
});
