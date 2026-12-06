#!/usr/bin/env node
/**
 * Baseline inventory for the optimization plan (task P0-01).
 *
 * Prints tracked file counts and byte totals from git, grouped by
 * top-level path and by extension, plus a Markdown list sorted by size.
 * Read-only: this script writes nothing to the repository.
 */
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { extname } from "node:path";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

let totalBytes = 0;
const byTop = new Map();
const byExt = new Map();
const markdown = [];

function add(map, key, bytes) {
  const entry = map.get(key) ?? { files: 0, bytes: 0 };
  entry.files += 1;
  entry.bytes += bytes;
  map.set(key, entry);
}

for (const file of files) {
  let bytes = 0;
  try {
    bytes = statSync(file).size;
  } catch {
    continue;
  }
  totalBytes += bytes;
  add(byTop, file.split("/")[0], bytes);
  const ext = extname(file).toLowerCase() || "(none)";
  add(byExt, ext, bytes);
  if (ext === ".md") markdown.push({ file, bytes });
}

console.log(`tracked_files=${files.length}`);
console.log(`tracked_bytes=${totalBytes}`);

console.log("\nby_top_level:");
for (const [name, entry] of [...byTop.entries()].sort((a, b) => b[1].bytes - a[1].bytes)) {
  const pct = ((entry.bytes * 100) / totalBytes).toFixed(1);
  console.log(`  ${name}\t${entry.bytes} bytes\t${entry.files} files\t${pct}%`);
}

console.log("\nby_extension:");
for (const [name, entry] of [...byExt.entries()].sort((a, b) => b[1].bytes - a[1].bytes)) {
  console.log(`  ${name}\t${entry.bytes} bytes\t${entry.files} files`);
}

markdown.sort((a, b) => b.bytes - a.bytes);
const mdBytes = markdown.reduce((sum, entry) => sum + entry.bytes, 0);
console.log(`\nmarkdown_files=${markdown.length}`);
console.log(`markdown_bytes=${mdBytes}`);
for (const entry of markdown) {
  console.log(`  ${entry.bytes}\t${entry.file}`);
}
