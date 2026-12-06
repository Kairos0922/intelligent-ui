#!/usr/bin/env node
/**
 * Clean-environment install rehearsal (task P8-03).
 *
 * Builds all packages, packs tarballs, installs five of them
 * into a fresh temporary app directory, and runs a smoke script
 * that imports every npm-facing entry point. The DSH tarball
 * is a plugin tarball, so this script only checks its presence.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repoRoot = resolve(".");
const version = "0.2.2";

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", timeout: 900000 });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} exited ${result.status}`);
  }
}

run("npm", ["run", "build"], repoRoot);
run("npm", ["run", "pack:all"], repoRoot);

const tarball = (pkg) => join(repoRoot, "dist-pkg", `intelligent-ui-${pkg}-${version}.tgz`);
const installPkgs = ["core", "adapter", "react", "ai-sdk", "mcp-apps"];
for (const pkg of [...installPkgs, "dsh"]) {
  if (!existsSync(tarball(pkg))) {
    throw new Error(`missing tarball for ${pkg}`);
  }
}
console.log("tarball presence ok for 6 packages");

const appDir = mkdtempSync(join(tmpdir(), "iui-rehearsal-app-"));
writeFileSync(
  join(appDir, "package.json"),
  JSON.stringify({ name: "iui-rehearsal-app", private: true, type: "module" }, null, 2),
);
run("npm", ["install", "--no-audit", "--no-fund", ...installPkgs.map(tarball)], appDir);

writeFileSync(
  join(appDir, "smoke.mjs"),
  [
    'import assert from "node:assert/strict";',
    'import { createIntelligentUI } from "@intelligent-ui/core";',
    'import { iuiSystemPrompt, personalAgentManifest, validateCapabilityManifest } from "@intelligent-ui/core/agent";',
    'import { formatAction } from "@intelligent-ui/adapter";',
    'import { IntelligentUI } from "@intelligent-ui/react";',
    'import { createIuiServer } from "@intelligent-ui/mcp-apps";',
    'assert.equal(typeof createIntelligentUI, "function");',
    'assert.equal(typeof formatAction, "function");',
    'assert.ok(IntelligentUI);',
    'assert.equal(typeof createIuiServer, "function");',
    'const prompt = iuiSystemPrompt({ preset: "personalAgent" });',
    'assert.ok(prompt.includes("taskList"));',
    'const checked = validateCapabilityManifest(personalAgentManifest());',
    'assert.equal(checked.issues.length, 0);',
    'console.log("smoke ok: core, agent, adapter, react, mcp imports resolved");',
    "",
  ].join("\n"),
);
run("node", ["smoke.mjs"], appDir);
console.log(`REHEARSAL PASS app=${appDir} tarballs=${readdirSync(join(repoRoot, "dist-pkg")).length}`);
