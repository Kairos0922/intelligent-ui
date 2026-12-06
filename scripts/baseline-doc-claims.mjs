#!/usr/bin/env node
/**
 * Doc claims inventory for the optimization plan (task P0-07).
 *
 * Counts hardcoded version strings and size claims in tracked
 * Markdown, TypeScript, and JSON files. The package lock file is
 * out of scope. Read-only: this script writes nothing.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const rootPkg = JSON.parse(readFileSync("package.json", "utf8"));
const version = rootPkg.version;

const patterns = [
  { label: "version", regex: new RegExp(version.replaceAll(".", "\\."), "g") },
  { label: "blocks33", regex: /\b33 blocks\b/g },
  { label: "tests90", regex: /\b90 of 90\b/g },
  { label: "tasks25", regex: /\b25-task\b/g },
  { label: "tasks60", regex: /\b60-task\b/g },
];

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean)
  .filter((file) => /\.(md|ts|tsx|json)$/.test(file))
  .filter((file) => !file.endsWith("package-lock.json"));

for (const pattern of patterns) {
  let total = 0;
  const perFile = [];
  for (const file of files) {
    let text = "";
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const hits = text.match(pattern.regex)?.length ?? 0;
    if (hits > 0) {
      perFile.push({ file, hits });
      total += hits;
    }
  }
  console.log(`\npattern ${pattern.label}: ${total} hit(s) in ${perFile.length} file(s)`);
  for (const entry of perFile) {
    console.log(`  ${entry.hits}\t${entry.file}`);
  }
}
