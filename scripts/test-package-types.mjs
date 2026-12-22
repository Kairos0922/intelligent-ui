import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile, access } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const npm = process.env.npm_execpath;
if (!npm) throw new Error("Run this script through npm run test:package.");
const require = createRequire(import.meta.url);
const tsc = require.resolve("typescript/bin/tsc");
const temporary = await mkdtemp(join(tmpdir(), "iui-package-"));

function runNpm(args, cwd = root) {
  return execFileSync(process.execPath, [npm, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, npm_config_cache: join(temporary, "npm-cache") },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

try {
  const [core] = JSON.parse(
    runNpm([
      "pack",
      "-w",
      "@intelligent-ui/core",
      "--json",
      "--ignore-scripts",
      "--pack-destination",
      temporary,
    ]),
  );
  const [dsh] = JSON.parse(
    runNpm(["pack", "-w", "@intelligent-ui/dsh", "--json", "--dry-run", "--ignore-scripts"]),
  );
  const dshFiles = new Set(dsh.files.map((file) => file.path));
  for (const file of [
    "LICENSE",
    "README.md",
    "cordis.patch.yml",
    "lib/index.js",
    "lib/index.d.ts",
    "lib/client.js",
  ]) {
    assert.ok(dshFiles.has(file), `Missing DSH package file: ${file}`);
  }

  await writeFile(
    join(temporary, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  runNpm(
    [
      "install",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      join(temporary, core.filename),
    ],
    temporary,
  );

  await writeFile(
    join(temporary, "consumer.mts"),
    `
import { SurfaceRuntime, componentSpec, type ViewEvent } from "@intelligent-ui/core";
import "@intelligent-ui/core/styles.css";
const event: ViewEvent = { type: "input", value: "hello", preventDefault() {} };
const runtime = new SurfaceRuntime({ renderer: { render() {} } });
componentSpec("Stack");
// @ts-expect-error A renderer must implement render.
new SurfaceRuntime({ renderer: 123 });
// @ts-expect-error Registry descriptors are readonly.
componentSpec("Stack")!.props.gap = { type: "number" };
void event;
runtime.destroy();
`,
  );
  for (const [module, resolution] of [
    ["NodeNext", "NodeNext"],
    ["ESNext", "Bundler"],
  ]) {
    execFileSync(
      process.execPath,
      [
        tsc,
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "false",
        "--noUncheckedSideEffectImports",
        "--target",
        "ES2022",
        "--module",
        module,
        "--moduleResolution",
        resolution,
        "consumer.mts",
      ],
      { cwd: temporary, stdio: "inherit" },
    );
  }
  const css = await readFile(
    join(temporary, "node_modules/@intelligent-ui/core/dist-lib/surface.css"),
    "utf8",
  );
  assert.ok(css.includes(".iui-surface"));
  await access(join(temporary, "node_modules/@intelligent-ui/core/dist-lib/types/index.d.ts"));
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import { compileSurface } from "@intelligent-ui/core"; if (!compileSurface("Hello").ir.nodes.length) process.exit(1);',
    ],
    { cwd: temporary, stdio: "inherit" },
  );
  console.log("Packed packages and strict NodeNext/Bundler consumers passed.");
} finally {
  await rm(temporary, { recursive: true, force: true });
}
