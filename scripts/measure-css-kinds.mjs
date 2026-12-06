#!/usr/bin/env node
/**
 * CSS-by-kind measurement for the optimization plan (task P6-07).
 *
 * Splits packages/core/src/styles/components.css into top-level
 * blocks and attributes each block to the first catalog kind whose
 * block type name appears in the selector text. Blocks with no
 * type match count as unclassified (shared base, prose, tokens).
 * Requires a built core at packages/core/dist-lib/agent.js.
 */
import { readFileSync } from "node:fs";
import { BLOCK_CATALOG } from "../packages/core/dist-lib/agent.js";

const css = readFileSync("packages/core/src/styles/components.css", "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "");

const blocks = [];
let depth = 0;
let start = 0;
for (let i = 0; i < css.length; i += 1) {
  if (css[i] === "{") depth += 1;
  else if (css[i] === "}") {
    depth -= 1;
    if (depth === 0) {
      blocks.push(css.slice(start, i + 1));
      start = i + 1;
    }
  }
}

const kindByType = new Map(BLOCK_CATALOG.map((block) => [block.type, block.kind]));
const types = [...kindByType.keys()];
const totals = new Map();
let unclassified = 0;

for (const block of blocks) {
  const selector = block.slice(0, block.indexOf("{"));
  let assigned = null;
  for (const type of types) {
    const re = new RegExp(`(^|[^a-z0-9])${type}([^a-z0-9]|$)`);
    if (re.test(selector)) {
      assigned = kindByType.get(type);
      break;
    }
  }
  if (assigned) {
    totals.set(assigned, (totals.get(assigned) ?? 0) + block.length);
  } else {
    unclassified += block.length;
  }
}

console.log(`total_css_chars=${css.length}`);
for (const [kind, bytes] of [...totals.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`${kind}\t${bytes}`);
}
console.log(`unclassified\t${unclassified}`);
