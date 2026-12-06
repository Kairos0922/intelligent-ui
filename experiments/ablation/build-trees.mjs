#!/usr/bin/env node
/**
 * Ablation condition tree builder (task P4-02).
 *
 * Copies the working tree to an output root outside the repo,
 * reverts the T1 feature in the base copy, then derives three
 * trees that differ only in Markdown files:
 *   A: full current documentation
 *   B: domain documentation only
 *   C: minimal AGENTS.md only
 * Prints a SHA-256 over all non-Markdown files per tree and
 * fails unless the three hashes are equal.
 *
 * Usage: node experiments/ablation/build-trees.mjs [output-root]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outRoot = resolve(
  process.argv[2] ??
    "/private/var/folders/wb/znr7xrp16d72trg220mxrfch0000gn/T/opencode/ablation-trees",
);

if (outRoot.startsWith(repoRoot + sep)) {
  throw new Error("output root must be outside the repository");
}

const SKIP_SEGMENTS = new Set([
  ".git",
  "node_modules",
  "dist",
  "dist-lib",
  "dist-pkg",
  "coverage",
  "test-results",
  "playwright-report",
  "blob-report",
]);

function excluded(absolutePath) {
  const rel = relative(repoRoot, absolutePath);
  if (rel.startsWith("experiments" + sep + "ablation")) return true;
  return rel.split(sep).some((part) => SKIP_SEGMENTS.has(part));
}

function replaceOnce(text, search, replacement, label) {
  const count = text.split(search).length - 1;
  if (count !== 1) {
    throw new Error(`${label}: expected 1 match, found ${count}`);
  }
  return text.replace(search, replacement);
}

function revertT1(treeRoot) {
  const dayPlanPath = join(treeRoot, "packages/core/src/iui/day-plan.ts");
  let dayPlan = readFileSync(dayPlanPath, "utf8");
  const start = dayPlan.indexOf("export interface DayPlanTaskFilter");
  const end = dayPlan.indexOf("export function validateDayListPayload");
  if (start < 0 || end <= start) {
    throw new Error("T1 revert: day-plan markers not found");
  }
  dayPlan = dayPlan.slice(0, start) + dayPlan.slice(end);
  dayPlan = replaceOnce(
    dayPlan,
    "const tasks = filterDayPlanTasks(payload.tasks);",
    "const tasks = payload.tasks.slice(0, 20);",
    "T1 revert component call",
  );
  writeFileSync(dayPlanPath, dayPlan);

  for (const rel of ["packages/core/src/sdk/agent.ts", "packages/core/src/sdk/index.ts"]) {
    const path = join(treeRoot, rel);
    let text = readFileSync(path, "utf8");
    text = replaceOnce(text, "  DayPlanTaskFilter,\n", "", `T1 revert type ${rel}`);
    text = replaceOnce(
      text,
      'export { filterDayPlanTasks } from "../iui/day-plan";\n',
      "",
      `T1 revert export ${rel}`,
    );
    writeFileSync(path, text);
  }

  const testPath = join(treeRoot, "tests/day-plan.test.mjs");
  let testText = readFileSync(testPath, "utf8");
  testText = replaceOnce(testText, "  filterDayPlanTasks,\n", "", "T1 revert test import");
  const testStart = testText.indexOf('test("filterDayPlanTasks filters');
  if (testStart < 0) throw new Error("T1 revert: test block not found");
  const testEndMarker = "\n});\n";
  const testEnd = testText.indexOf(testEndMarker, testStart);
  if (testEnd < 0) throw new Error("T1 revert: test block end not found");
  testText =
    testText.slice(0, testStart) + testText.slice(testEnd + testEndMarker.length);
  writeFileSync(testPath, testText);
}

function listMarkdown(treeRoot) {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && entry.name.endsWith(".md")) {
        out.push(relative(treeRoot, path).split(sep).join("/"));
      }
    }
  };
  walk(treeRoot);
  return out.sort();
}

const KEEP_B = new Set([
  "AGENTS.md",
  "SDK.md",
  "ADAPTERS.md",
  "LICENSE",
  "NOTICE.md",
  "docs/DECISION-LOG.md",
  "specs/DAY-PLAN-ARTIFACT-SPEC.md",
  "specs/PROTOCOL-SPEC.en.md",
  "packages/core/README.md",
  "packages/core/LICENSE",
  "packages/dsh/README.md",
]);

const KEEP_C = new Set([
  "AGENTS.md",
  "LICENSE",
  "NOTICE.md",
  "packages/core/LICENSE",
]);

function applyCondition(treeRoot, keepSet) {
  if (!keepSet) return;
  for (const rel of listMarkdown(treeRoot)) {
    if (!keepSet.has(rel)) rmSync(join(treeRoot, rel));
  }
}

function hashNonMarkdown(treeRoot) {
  const hash = createHash("sha256");
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && !entry.name.endsWith(".md")) {
        files.push(relative(treeRoot, path).split(sep).join("/"));
      }
    }
  };
  walk(treeRoot);
  files.sort();
  for (const rel of files) {
    hash.update(rel);
    hash.update("\0");
    hash.update(readFileSync(join(treeRoot, rel)));
    hash.update("\0");
  }
  return { sha256: hash.digest("hex"), fileCount: files.length };
}

mkdirSync(outRoot, { recursive: true });
const baseDir = join(outRoot, "base");
for (const name of ["base", "A", "B", "C"]) {
  rmSync(join(outRoot, name), { recursive: true, force: true });
}
cpSync(repoRoot, baseDir, { recursive: true, filter: (s) => !excluded(s) });
revertT1(baseDir);

const conditions = [
  ["A", null],
  ["B", KEEP_B],
  ["C", KEEP_C],
];

const manifest = {
  baseCommit: execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: repoRoot,
    encoding: "utf8",
  }).trim(),
  trees: {},
};

for (const [name, keepSet] of conditions) {
  const treeDir = join(outRoot, name);
  cpSync(baseDir, treeDir, { recursive: true });
  applyCondition(treeDir, keepSet);
  const { sha256, fileCount } = hashNonMarkdown(treeDir);
  manifest.trees[name] = {
    sha256,
    nonMarkdownFiles: fileCount,
    markdownFiles: listMarkdown(treeDir),
  };
  console.log(`${name}: sha256=${sha256} non-md=${fileCount} md=${manifest.trees[name].markdownFiles.length}`);
}

const hashes = conditions.map(([name]) => manifest.trees[name].sha256);
if (new Set(hashes).size !== 1) {
  throw new Error(`non-Markdown hashes differ: ${hashes.join(", ")}`);
}
console.log("hashes equal across A, B, C");

rmSync(baseDir, { recursive: true, force: true });
writeFileSync(join(outRoot, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`manifest written to ${join(outRoot, "manifest.json")}`);
console.log(`base tree stat: ${statSync(outRoot).isDirectory()}`);
