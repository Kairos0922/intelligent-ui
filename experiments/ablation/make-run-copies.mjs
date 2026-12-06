#!/usr/bin/env node
/**
 * Per-replicate run copy maker (task P4-05 support).
 *
 * Copies a pristine condition tree to one directory per replicate
 * run, then installs dependencies and builds the core in each copy.
 * Usage: node experiments/ablation/make-run-copies.mjs <t1|t2> <root>
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve, sep } from "node:path";

const task = process.argv[2];
const treesRoot = resolve(
  process.argv[3] ??
    "/private/var/folders/wb/znr7xrp16d72trg220mxrfch0000gn/T/opencode/ablation-trees",
);
if (task !== "t1" && task !== "t2") {
  throw new Error("usage: make-run-copies.mjs <t1|t2> [trees-root]");
}

const replicates = task === "t1" ? [2, 3] : [1, 2, 3];
const skip = new Set(["node_modules", "dist", "dist-lib", "dist-pkg", ".git"]);

function copyCondition(condition, replicate) {
  const source = join(treesRoot, condition);
  const destName = `${condition}-${task}-r${replicate}`;
  const dest = join(treesRoot, "runs", destName);
  rmSync(dest, { recursive: true, force: true });
  cpSync(source, dest, {
    recursive: true,
    filter: (path) => !path.split(sep).some((part) => skip.has(part)),
  });
  console.log(`copied ${destName}`);
  for (const args of [["ci", "--no-audit", "--no-fund"], ["run", "build:core"]]) {
    const result = spawnSync("npm", args, {
      cwd: dest,
      stdio: "ignore",
      timeout: 600000,
    });
    if (result.status !== 0) {
      throw new Error(`${destName}: npm ${args.join(" ")} exited ${result.status}`);
    }
  }
  console.log(`ready ${destName}`);
  return dest;
}

mkdirSync(join(treesRoot, "runs"), { recursive: true });
for (const condition of ["A", "B", "C"]) {
  for (const replicate of replicates) {
    if (!existsSync(join(treesRoot, condition))) {
      throw new Error(`missing condition tree ${condition}`);
    }
    copyCondition(condition, replicate);
  }
}
console.log("all run copies ready");
