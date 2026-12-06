#!/usr/bin/env node
/**
 * Doc claims check for the optimization plan (task P1-08).
 *
 * Verifies hardcoded claims in scoped Markdown against machine
 * sources: root package version, built catalog counts, counted
 * unit tests, and the generated catalog table in SDK.md.
 * Requires a built core package at packages/core/dist-lib/agent.js.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { BLOCK_CATALOG } from "../packages/core/dist-lib/agent.js";

const rootPkg = JSON.parse(readFileSync("package.json", "utf8"));
const errors = [];

function fail(message) {
  errors.push(message);
}

function scopedMarkdownFiles() {
  const tracked = execFileSync("git", ["ls-files", "-z", "*.md"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
  return tracked
    .filter(
      (file) =>
        !/^(specs|experiments)\//.test(file) && file !== "INTELLIGENT-UI-PLAN.md",
    )
    .sort();
}

const files = scopedMarkdownFiles();

function maskFences(text) {
  let inFence = false;
  return text
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        return " ".repeat(line.length);
      }
      return inFence ? " ".repeat(line.length) : line;
    })
    .join("\n");
}

const texts = new Map(
  files.map((file) => [
    file,
    existsSync(file) ? maskFences(readFileSync(file, "utf8")) : "",
  ]),
);

// Rule 1: digit-plus-blocks claims must equal the catalog length.
for (const [file, text] of texts) {
  for (const match of text.matchAll(/(\d+) blocks\b/g)) {
    if (Number(match[1]) !== BLOCK_CATALOG.length) {
      fail(`${file}: claim ${match[1]} blocks, catalog has ${BLOCK_CATALOG.length}`);
    }
  }
}

// Rule 2: the kind split sentence must match catalog counts.
const kindCounts = {};
for (const block of BLOCK_CATALOG) {
  kindCounts[block.kind] = (kindCounts[block.kind] ?? 0) + 1;
}
const splitRe =
  /has (\d+) blocks: (\d+) `media`, (\d+) `layout`, (\d+) `content`, (\d+) `interactive`, and (\d+) `domain`/;
for (const [file, text] of texts) {
  const match = text.match(splitRe);
  if (!match) continue;
  const claimed = {
    total: Number(match[1]),
    media: Number(match[2]),
    layout: Number(match[3]),
    content: Number(match[4]),
    interactive: Number(match[5]),
    domain: Number(match[6]),
  };
  if (claimed.total !== BLOCK_CATALOG.length) {
    fail(`${file}: split total ${claimed.total}, catalog has ${BLOCK_CATALOG.length}`);
  }
  for (const kind of ["media", "layout", "content", "interactive", "domain"]) {
    if (claimed[kind] !== (kindCounts[kind] ?? 0)) {
      fail(`${file}: split ${kind} claim ${claimed[kind]}, catalog has ${kindCounts[kind] ?? 0}`);
    }
  }
}

// Rule 3: tarball and status version claims must equal the root version.
for (const [file, text] of texts) {
  for (const match of text.matchAll(/intelligent-ui-[a-z-]+-(\d+\.\d+\.\d+)\.tgz/g)) {
    if (match[1] !== rootPkg.version) {
      fail(`${file}: tarball version ${match[1]}, root version is ${rootPkg.version}`);
    }
  }
  for (const match of text.matchAll(/Version (\d+\.\d+\.\d+) is a source release/g)) {
    if (match[1] !== rootPkg.version) {
      fail(`${file}: status version ${match[1]}, root version is ${rootPkg.version}`);
    }
  }
}

// Rule 4: unit test count claims must equal the counted test cases.
let countedTests = 0;
for (const name of readdirSync("tests")) {
  if (!name.endsWith(".test.mjs")) continue;
  const text = readFileSync(`tests/${name}`, "utf8");
  countedTests += text.match(/\b(?:test|it)\(/g)?.length ?? 0;
}
for (const file of ["README.md", "SDK.md"]) {
  const text = texts.get(file) ?? "";
  for (const match of text.matchAll(/(?:Unit tests|Node tests) \| (\d+) of (\d+) pass/g)) {
    if (Number(match[1]) !== countedTests || Number(match[2]) !== countedTests) {
      fail(
        `${file}: test claim ${match[1]} of ${match[2]}, counted ${countedTests} tests`,
      );
    }
  }
}

// Rule 5: the generated catalog table in SDK.md must match the generator.
const sdk = readFileSync("SDK.md", "utf8");
const startMarker = "<!-- generated:catalog-table:start -->\n";
const endMarker = "<!-- generated:catalog-table:end -->";
const start = sdk.indexOf(startMarker);
const end = sdk.indexOf(endMarker);
if (start < 0 || end < 0) {
  fail("SDK.md: catalog table markers are missing");
} else {
  const generated = execFileSync("node", ["scripts/gen-catalog-table.mjs"], {
    encoding: "utf8",
  });
  const segment = sdk.slice(start + startMarker.length, end);
  if (segment !== generated) {
    fail("SDK.md: catalog table does not match generator output");
  }
}

if (errors.length > 0) {
  for (const error of errors) process.stderr.write(`${error}\n`);
  process.stderr.write(`\ncheck-doc-claims found ${errors.length} problem(s).\n`);
  process.exit(1);
}

process.stdout.write(
  `check-doc-claims passed: version ${rootPkg.version}, ${BLOCK_CATALOG.length} blocks, ${countedTests} unit tests.\n`,
);
