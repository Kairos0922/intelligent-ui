#!/usr/bin/env node
/**
 * Prompt token baseline for the optimization plan (task P0-05).
 *
 * Requires a built core package at packages/core/dist-lib/agent.js.
 * Token numbers are estimates at 4 chars per token and are labeled
 * as estimates in every output line. Read-only script.
 */
import { BLOCK_CATALOG, catalogPrompt, iuiSystemPrompt } from "../packages/core/dist-lib/agent.js";
import { SCENARIOS } from "../bench/scenarios.mjs";

function report(label, text) {
  const chars = text.length;
  const tokens = Math.ceil(chars / 4);
  console.log(`${label}\tchars=${chars}\ttokens_estimate=${tokens}`);
  return chars;
}

const defaultPrompt = iuiSystemPrompt();
report("default_prompt", defaultPrompt);
report("default_catalog", catalogPrompt());

for (const scenario of SCENARIOS) {
  const text = iuiSystemPrompt({ include: scenario.blocks });
  report(`scenario_${scenario.id}`, text);
}

console.log("\nper_block_catalog_line:");
const lengths = [];
for (const block of BLOCK_CATALOG) {
  const line = catalogPrompt({ include: [block.type] });
  lengths.push({ type: block.type, kind: block.kind, chars: line.length });
}
lengths.sort((a, b) => b.chars - a.chars);
for (const entry of lengths) {
  console.log(`${entry.type}\t${entry.kind}\t${entry.chars}`);
}
const total = lengths.reduce((sum, entry) => sum + entry.chars, 0);
console.log(`per_block_total_chars=${total}`);
console.log(`per_block_max=${lengths[0].type} ${lengths[0].chars}`);
