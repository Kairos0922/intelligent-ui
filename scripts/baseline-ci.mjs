#!/usr/bin/env node
/**
 * CI cost audit for the optimization plan (task P0-02).
 *
 * Lists every build and install invocation in the root package
 * scripts and in the GitHub workflows, with file and line numbers.
 * Read-only: this script writes nothing to the repository.
 */
import { readFileSync } from "node:fs";

const targets = [
  "package.json",
  ".github/workflows/ci.yml",
  ".github/workflows/release.yml",
];

const patterns = [
  "npm run build",
  "npm ci",
  "playwright install",
  "npm run pack:all",
];

for (const file of targets) {
  const lines = readFileSync(file, "utf8").split("\n");
  console.log(`\n${file}`);
  for (const pattern of patterns) {
    const hits = [];
    lines.forEach((line, index) => {
      if (line.includes(pattern)) hits.push({ line: index + 1, text: line.trim() });
    });
    console.log(`  pattern "${pattern}": ${hits.length} hit(s)`);
    for (const hit of hits) {
      console.log(`    ${file}:${hit.line} ${hit.text}`);
    }
  }
}
