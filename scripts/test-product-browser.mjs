import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { compileSurface } from "@intelligent-ui/core";
import { createDecisionSurface, EXAMPLE_DECISION } from "@intelligent-ui/decision-kit";

const chrome = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
]
  .filter(Boolean)
  .find((path) => existsSync(path));
if (!chrome) throw new Error("Set CHROME_BIN to a Chrome or Chromium executable.");

const hostBundle = await build({
  configFile: false,
  logLevel: "silent",
  build: {
    write: false,
    target: "es2022",
    lib: {
      entry: fileURLToPath(new URL("../tests/mcp-host.mjs", import.meta.url)),
      name: "TestHost",
      formats: ["es"],
    },
  },
});
const hostCode = (Array.isArray(hostBundle) ? hostBundle[0] : hostBundle).output.find(
  (item) => item.type === "chunk",
).code;
const playgroundBuild = await build({
  configFile: false,
  logLevel: "silent",
  root: fileURLToPath(new URL("../examples/playground/", import.meta.url)),
  base: "/playground/",
  build: { write: false },
});
const assets = new Map(
  (Array.isArray(playgroundBuild) ? playgroundBuild[0] : playgroundBuild).output.map((item) => [
    `/playground/${item.fileName}`,
    item.type === "chunk" ? item.code : item.source,
  ]),
);
const fixture = JSON.stringify({
  content: [{ type: "text", text: "Plan comparison" }],
  structuredContent: {
    ir: compileSurface(createDecisionSurface(EXAMPLE_DECISION, { selection: "host" }), {
      final: true,
    }).ir,
  },
});
const secondFixture = JSON.stringify({
  content: [{ type: "text", text: "Second comparison" }],
  structuredContent: {
    ir: compileSurface(
      createDecisionSurface(
        { ...EXAMPLE_DECISION, defaults: { seats: 5, units: 600, budgetCents: 400000 } },
        { selection: "host" },
      ),
      { final: true },
    ).ir,
  },
});
const view = await readFile(new URL("../packages/mcp-apps/dist/view.html", import.meta.url));
const html = `<!doctype html><html><body><pre id="result">Running</pre>
<iframe id="mcp-view" title="MCP view"></iframe>
<iframe id="playground" title="Playground" src="/playground/index.html"></iframe>
<script type="module" src="/host.js"></script></body></html>`;
const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost").pathname;
  const files = new Map([
    ["/", html],
    ["/host.js", hostCode],
    ["/fixture", fixture],
    ["/fixture-2", secondFixture],
    ["/mcp-view.html", view],
    ...assets,
  ]);
  const data = files.get(path);
  if (data === undefined) {
    res.writeHead(404);
    res.end();
    return;
  }
  const type = path.endsWith(".js")
    ? "text/javascript"
    : path.endsWith(".css")
      ? "text/css"
      : path.startsWith("/fixture")
        ? "application/json"
        : "text/html";
  res.writeHead(200, { "content-type": type });
  res.end(data);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const profile = await mkdtemp(join(tmpdir(), "iui-product-browser-"));
try {
  const port = server.address().port;
  const output = await new Promise((resolve, reject) => {
    const child = spawn(chrome, [
      "--headless",
      "--disable-gpu",
      "--no-first-run",
      `--user-data-dir=${profile}`,
      "--dump-dom",
      "--virtual-time-budget=12000",
      `http://127.0.0.1:${port}/`,
    ]);
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Browser timed out"));
    }, 30000);
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr));
    });
  });
  if (!output.includes('data-result="pass"')) {
    throw new Error(
      `Product browser check failed: ${output.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1] ?? output}`,
    );
  }
  console.log("MCP Apps bridge and playground browser checks passed.");
} finally {
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, { recursive: true, force: true });
}
