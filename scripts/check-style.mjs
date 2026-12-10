// Visual spec gate (specs/VISUAL-SPEC-EDITORIAL-2026-12-08.md).
// Core styles must stay on the editorial scales: type sizes from the fixed
// ramp, radii from the token set, no raw hex outside token definitions,
// shadows only through tokens. Runs over every core stylesheet except the
// token source file, which defines the values themselves.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = "packages/core/src/styles";
const FONT_SIZES = new Set(["11", "12", "13", "14", "15", "16", "17", "20", "24"]);
const problems = [];

function checkFile(path) {
  const lines = readFileSync(path, "utf8").split("\n");
  lines.forEach((line, index) => {
    const at = `${path}:${index + 1}`;
    for (const m of line.matchAll(/font-size:\s*([0-9.]+)px/g)) {
      if (!FONT_SIZES.has(m[1])) problems.push(`${at}: font-size ${m[1]}px is off the type ramp`);
    }
    for (const m of line.matchAll(/border-radius:\s*([^;]+);/g)) {
      for (const token of m[1].trim().split(/\s+/)) {
        if (/^[0-9.]+px$/.test(token) && token !== "0px" && token !== "2px" && token !== "999px") {
          problems.push(`${at}: border-radius ${token} is off the radius scale`);
        }
      }
    }
    if (!/^\s*--[\w-]+:\s*#/.test(line)) {
      for (const m of line.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
        problems.push(`${at}: raw hex color ${m[0]} outside a token definition`);
      }
    }
    if (!line.trimStart().startsWith("--")) {
      for (const m of line.matchAll(/font-family:\s*([^;]+);/g)) {
        const value = m[1].trim();
        if (value !== "inherit" && !value.includes("var(--iui-")) {
          problems.push(`${at}: font-family must use a font token`);
        }
      }
      if (line.includes("gradient(")) {
        problems.push(`${at}: gradients are not allowed`);
      }
    }
    for (const m of line.matchAll(/box-shadow:\s*([^;]+);/g)) {
      const value = m[1].trim();
      if (value !== "none" && !value.includes("var(--iui-")) {
        problems.push(`${at}: box-shadow must use a shadow token`);
      }
    }
  });
}

for (const name of readdirSync(DIR).sort()) {
  if (!name.endsWith(".css") || name === "tokens-core.css") continue;
  checkFile(join(DIR, name));
}

if (problems.length > 0) {
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  process.stderr.write(`\ncheck-style found ${problems.length} problem(s).\n`);
  process.exit(1);
}
process.stdout.write("check-style passed: type ramp, radius scale, token colors, token shadows, font tokens, no gradients.\n");
