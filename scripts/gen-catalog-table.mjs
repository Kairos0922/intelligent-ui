#!/usr/bin/env node
/**
 * Catalog table generator for the optimization plan (task P1-05).
 *
 * Prints a Markdown table with one row per catalog block.
 * Requires a built core package at packages/core/dist-lib/agent.js.
 * The text between the catalog markers in SDK.md must match
 * the output of this script exactly.
 */
import { BLOCK_CATALOG } from "../packages/core/dist-lib/agent.js";

function cell(text) {
  return String(text)
    .replaceAll("|", "\\|")
    .replaceAll("\n", " ")
    .replaceAll(";", ",");
}

const lines = ["| Type | Kind | Title | Description |", "|---|---|---|---|"];
for (const block of BLOCK_CATALOG) {
  lines.push(
    `| \`${block.type}\` | ${cell(block.kind)} | ${cell(block.title)} | ${cell(block.description)} |`,
  );
}
process.stdout.write(`${lines.join("\n")}\n`);
