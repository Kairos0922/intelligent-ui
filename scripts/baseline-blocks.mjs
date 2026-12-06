#!/usr/bin/env node
/**
 * Block coverage scan for the optimization plan (task P0-03).
 *
 * Reads block types from the catalog, registration calls from the
 * component sources, and name hits in bench, tests, and the selftest.
 * Read-only: this script writes nothing to the repository.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const catalog = readFileSync("packages/core/src/sdk/catalog.ts", "utf8");
const blockTypes = [
  ...catalog.matchAll(/\{\s*\n\s*type:\s*"([A-Za-z]+)",\s*\n\s*title:/g),
].map((match) => match[1]);

function gitFiles(patterns) {
  const out = execFileSync("git", ["ls-files", "-z", ...patterns], {
    encoding: "utf8",
  });
  return out.split("\0").filter(Boolean);
}

function corpusText(patterns) {
  return gitFiles(patterns)
    .map((file) => {
      try {
        return readFileSync(file, "utf8");
      } catch {
        return "";
      }
    })
    .join("\n");
}

const benchText = corpusText(["bench/*.mjs", "bench/lib/*.mjs", "bench/providers/*.mjs"]);
const testsText = corpusText(["tests/*.mjs", "tests/*.ts"]);
const selftestText = readFileSync("packages/core/src/sdk-selftest.ts", "utf8");

const coreText = corpusText(["packages/core/src/iui/*.ts", "packages/core/src/iui/components/*.ts"]);

console.log(`catalog_blocks=${blockTypes.length}`);

const zeroCoverage = [];
const missingInCore = [];
for (const type of blockTypes) {
  const inBench = benchText.includes(type);
  const inTests = testsText.includes(type);
  const inSelftest = selftestText.includes(type);
  const inCore = coreText.includes(`"${type}"`) || coreText.includes(`'${type}'`);
  console.log(
    `${type}\tbench=${inBench}\ttests=${inTests}\tselftest=${inSelftest}\tcore_mention=${inCore}`,
  );
  if (!inBench && !inTests && !inSelftest) zeroCoverage.push(type);
  if (!inCore) missingInCore.push(type);
}

console.log(`zero_coverage=${zeroCoverage.length}: ${zeroCoverage.join(", ")}`);
console.log(`missing_in_core=${missingInCore.length}: ${missingInCore.join(", ")}`);
