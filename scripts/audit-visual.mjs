// Visual quality audit (P9-55). Measures defect counts in the core
// stylesheets so improvements are numbers, not opinions.
// Usage: node scripts/audit-visual.mjs [cssDir]
// cssDir defaults to packages/core/src/styles and must contain
// tokens-core.css and components.css (used to audit old revisions
// extracted with git show).
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? "packages/core/src/styles";
const tokens = readFileSync(join(dir, "tokens-core.css"), "utf8");
const css = readFileSync(join(dir, "components.css"), "utf8");

function count(re, text) {
  return [...text.matchAll(re)].length;
}

// Distinct font sizes in component styles (off-ramp sprawl).
const sizes = new Set([...css.matchAll(/font-size:\s*([0-9.]+)px/g)].map((m) => m[1]));
// Distinct literal radii (token sprawl).
const radii = new Set(
  [...css.matchAll(/border-radius:\s*([^;]+);/g)].flatMap((m) =>
    m[1].trim().split(/\s+/).filter((t) => /^[0-9.]+px$/.test(t) && t !== "999px"),
  ),
);
// Raw hex colors outside token definitions (lines that are not --var defs).
const rawHex = css
  .split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .reduce((n, line) => n + count(/#[0-9a-fA-F]{3,8}\b/g, line), 0);
// Distinct font stacks.
const fonts = new Set(
  [...css.matchAll(/font-family:\s*([^;]+);/g)]
    .map((m) => m[1].trim().replace(/var\((--iui-[\w-]+)[^)]*\)/, "$1"))
    .filter((v) => !v.startsWith("--") && v !== "inherit"),
);
// Spacing declarations on the 4px grid.
let onGrid = 0;
let offGrid = 0;
const offGridSamples = [];
for (const m of css.matchAll(/(?:margin|padding|gap|row-gap|column-gap)[^;{]*:\s*([^;]+);/g)) {
  const value = m[1];
  if (value.includes("var(") || value.includes("%") || value.includes("auto")) continue;
  for (const token of value.trim().split(/\s+/)) {
    const px = /^(-?[0-9.]+)px$/.exec(token);
    if (!px) continue;
    const n = Number(px[1]);
    if (n === 0 || n % 4 === 0) onGrid++;
    else {
      offGrid++;
      if (offGridSamples.length < 8) offGridSamples.push(token);
    }
  }
}
const gradients = count(/gradient\(/g, css);
const rawShadows = [...css.matchAll(/box-shadow:\s*([^;]+);/g)].filter(
  (m) => m[1].trim() !== "none" && !m[1].includes("var(--iui-"),
).length;

// Contrast of the main text roles on the main surfaces, per theme.
function parseTokens(block) {
  const out = {};
  for (const m of block.matchAll(/(--iui-[\w-]+):\s*(#[0-9a-fA-F]{3,8}|var\(--iui-[\w-]+\));/g)) out[m[1]] = m[2];
  return out;
}
function luminance(hex) {
  const parts = hex.length === 4 ? [1, 2, 3].map((i) => hex[i] + hex[i]) : [1, 3, 5].map((i) => hex.slice(i, i + 2));
  const lin = parts.map((p) => {
    const c = Number.parseInt(p, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrast(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)];
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
const lightBlock = tokens.slice(tokens.indexOf(":root {"), tokens.indexOf(":root.dark"));
const darkBlock = tokens.slice(tokens.indexOf(":root.dark"));
const light = parseTokens(lightBlock);
const dark = { ...light, ...parseTokens(darkBlock) };
function resolve(map, name, seen = new Set()) {
  const raw = map[name];
  if (!raw || seen.has(name)) return "#000000";
  const varMatch = /^var\((--iui-[\w-]+)\)$/.exec(raw.trim());
  if (varMatch) {
    seen.add(name);
    return resolve(map, varMatch[1], seen);
  }
  return raw;
}
const contrastChecks = [];
for (const [themeName, map] of [["light", light], ["dark", dark]]) {
  const pairs = [
    ["--iui-text", "--iui-bg"],
    ["--iui-muted", "--iui-bg"],
    ["--iui-subtle", "--iui-bg"],
    ["--iui-text", "--iui-surface"],
    ["--iui-muted", "--iui-surface"],
    ["--iui-on-solid", "--iui-solid"],
    ["--iui-accent", "--iui-bg"],
  ];
  for (const [fg, bg] of pairs) {
    const ratio = contrast(resolve(map, fg), resolve(map, bg));
    contrastChecks.push({ theme: themeName, fg, bg, ratio: Number(ratio.toFixed(2)), pass: ratio >= 4.5 });
  }
}
const contrastFails = contrastChecks.filter((c) => !c.pass).length;

// Composite defect index: every off-grid spacing token, raw hex,
// distinct size beyond 8-step ramp, distinct radius beyond 4,
// distinct font stack beyond 1, gradient, raw shadow, contrast fail x10.
// Interaction and signal coverage. These are reported separately from the
// defect index because motion is a quality signal, not a zero-sum count.
const motion = {
  transitions: count(/transition:/g, css),
  activeStates: count(/:active/g, css),
  focusVisibleStates: count(/:focus-visible/g, css),
  reducedMotionGuard: /@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(css),
  durations: [...tokens.matchAll(/--iui-duration-(instant|fast|normal|slow):\s*([^;]+);/g)].map((m) => ({
    step: m[1],
    value: m[2].trim(),
  })),
  easings: [...tokens.matchAll(/--iui-easing-([\w-]+):\s*([^;]+);/g)].map((m) => ({
    name: m[1],
    value: m[2].trim(),
  })),
};
const signal = {
  primaryActionUsesAccent: /--iui-button-primary-bg:\s*var\(--iui-accent\)/.test(lightBlock),
  pillRadiusToken: /--iui-radius-pill:\s*999px/.test(lightBlock),
  accentReferences: count(/var\(--iui-accent\)/g, css),
};

const defectIndex =
  offGrid +
  rawHex +
  Math.max(0, sizes.size - 8) * 10 +
  Math.max(0, radii.size - 4) * 10 +
  Math.max(0, fonts.size - 1) * 25 +
  gradients * 25 +
  rawShadows * 10 +
  contrastFails * 10;

const report = {
  dir,
  distinctFontSizes: [...sizes].sort((a, b) => Number(a) - Number(b)),
  distinctFontSizesCount: sizes.size,
  distinctLiteralRadii: [...radii].sort(),
  distinctLiteralRadiiCount: radii.size,
  rawHexColors: rawHex,
  distinctFontStacks: [...fonts],
  spacingOnGrid: onGrid,
  spacingOffGrid: offGrid,
  spacingOffGridSamples: offGridSamples,
  spacingOnGridRate: onGrid + offGrid ? Number((onGrid / (onGrid + offGrid)).toFixed(3)) : 1,
  gradients,
  rawShadows,
  contrastFails,
  contrastChecks,
  motion,
  signal,
  defectIndex,
};
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
