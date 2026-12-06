#!/usr/bin/env node
/**
 * Blind judge diff packer (task P4-06 support).
 *
 * Builds anonymized unified diffs for the 15 replicate runs
 * (pilots excluded: their trees were rebuilt before this step,
 * see PILOT-REPORT.md). Writes R01.diff..R15.diff plus a
 * judge-map.json outside the repository. The map file must
 * stay outside the repo while judging is in progress.
 *
 * Usage: node experiments/ablation/make-judge-diffs.mjs [trees-root]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const treesRoot = resolve(
  process.argv[2] ??
    "/private/var/folders/wb/znr7xrp16d72trg220mxrfch0000gn/T/opencode/ablation-trees",
);

const SKIP = new Set(["node_modules", "dist", "dist-lib", "dist-pkg", ".git"]);

function walk(dir, base, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, base, out);
    else if (entry.isFile()) {
      if (entry.name.startsWith("zz-probe")) continue;
      out.set(relative(base, path).split(sep).join("/"), path);
    }
  }
  return out;
}

function unifiedDiff(beforePath, afterPath, rel) {
  let raw = "";
  try {
    raw = execFileSync("git", ["diff", "--no-index", "--", beforePath, afterPath], {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
    });
  } catch (error) {
    // git diff exits 1 when files differ; stdout carries the diff.
    raw = error.stdout ?? "";
    if (raw === "") throw error;
  }
  const lines = raw.split("\n");
  const out = [];
  for (const line of lines) {
    if (line.startsWith("--- ")) out.push(`--- a/${rel}`);
    else if (line.startsWith("+++ ")) out.push(`+++ b/${rel}`);
    else if (line.startsWith("diff --git")) continue;
    else if (line.startsWith("index ")) continue;
    else out.push(line);
  }
  return `${out.join("\n").replace(/\n+$/, "")}\n`;
}

const runs = [];
for (const condition of ["A", "B", "C"]) {
  for (const replicate of [2, 3]) {
    runs.push({ condition, task: "t1", replicate, dir: `${condition}-t1-r${replicate}` });
  }
  for (const replicate of [1, 2, 3]) {
    runs.push({ condition, task: "t2", replicate, dir: `${condition}-t2-r${replicate}` });
  }
}

// Deterministic shuffle with seed 42 (mulberry32).
let state = 42;
function rand() {
  state |= 0;
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
for (let i = runs.length - 1; i > 0; i -= 1) {
  const j = Math.floor(rand() * (i + 1));
  [runs[i], runs[j]] = [runs[j], runs[i]];
}

const judgeDir = join(treesRoot, "judge");
mkdirSync(judgeDir, { recursive: true });
const map = {};

runs.forEach((run, index) => {
  const label = `R${String(index + 1).padStart(2, "0")}`;
  const pristineFiles = new Map();
  walk(join(treesRoot, run.condition), join(treesRoot, run.condition), pristineFiles);
  const runFiles = new Map();
  walk(join(treesRoot, "runs", run.dir), join(treesRoot, "runs", run.dir), runFiles);

  const allRel = new Set([...pristineFiles.keys(), ...runFiles.keys()]);
  const parts = [];
  const changed = [];
  for (const rel of [...allRel].sort()) {
    const beforePath = pristineFiles.get(rel);
    const afterPath = runFiles.get(rel);
    const before = beforePath && existsSync(beforePath) ? readFileSync(beforePath, "utf8") : "";
    const after = afterPath && existsSync(afterPath) ? readFileSync(afterPath, "utf8") : "";
    if (before === after) continue;
    changed.push(rel);
    parts.push(unifiedDiff(beforePath ?? "/dev/null", afterPath ?? "/dev/null", rel));
  }
  const diffText = parts.join("");
  writeFileSync(join(judgeDir, `${label}.diff`), diffText);
  map[label] = {
    condition: run.condition,
    task: run.task,
    replicate: run.replicate,
    runDir: run.dir,
    changedFiles: changed,
    diffSha256: createHash("sha256").update(diffText).digest("hex"),
  };
  console.log(`${label}: ${run.dir} files=${changed.length}`);
});

writeFileSync(join(treesRoot, "judge-map.json"), `${JSON.stringify(map, null, 2)}\n`);
console.log(`wrote ${Object.keys(map).length} diffs to ${judgeDir}`);
