#!/usr/bin/env node
/**
 * Chart-only entry measurement for the optimization plan (task P6-06).
 *
 * Bundles two entries with the Vite Node API: the full SDK index
 * entry and a minimal entry that imports only the compiler plus
 * the insights components (chart, stats, timeline, calendar).
 * Prints raw and gzip sizes for the recorded baseline comparison.
 */
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const repoRoot = resolve(".");
const work = mkdtempSync(join(tmpdir(), "iui-chart-entry-"));
writeFileSync(
  join(work, "package.json"),
  JSON.stringify({ name: "iui-measure", version: "0.0.0", type: "module" }),
);
const coreSrc = join(repoRoot, "packages/core/src");

const entries = {
  full: `export * from "${join(coreSrc, "sdk/index.ts")}";\n`,
  chart: [
    `import { Compiler } from "${join(coreSrc, "iui/compiler.ts")}";`,
    `import "${join(coreSrc, "iui/components/insights.ts")}";`,
    "export { Compiler };\n",
  ].join("\n"),
};

for (const [name, code] of Object.entries(entries)) {
  const entryPath = join(work, `${name}.ts`);
  writeFileSync(entryPath, code);
  const outDir = join(work, `out-${name}`);
  await build({
    root: work,
    configFile: false,
    logLevel: "warn",
    build: {
      lib: { entry: entryPath, formats: ["es"], fileName: () => "bundle.js" },
      minify: "esbuild",
      outDir,
      emptyOutDir: true,
    },
  });
  const bundle = readFileSync(join(outDir, "bundle.js"));
  const gz = gzipSync(bundle, { level: 9 }).length;
  console.log(`${name}\traw=${bundle.length}\tgzip=${gz}\tstat=${statSync(join(outDir, "bundle.js")).size}`);
}
