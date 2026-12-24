import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { build } from "vite";
import { createServer, RESOURCE_URI } from "../mcp-server.mjs";
import { planTrip } from "../../dsh-travel-planner/lib/planner.js";
import { presentTrip } from "../../dsh-travel-planner/lib/surface.js";
import { openBrowser, until } from "./browser-driver.mjs";

const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
const server = createServer();
const client = new Client({ name: "a2ui-browser-test", version: "1" });
const home = await mkdtemp(join(tmpdir(), "iui-a2ui-mcp-"));
let http, browser;
try {
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  const [fixture, second, resource] = await Promise.all([
    client.callTool({ name: "plan_trip_a2ui_mcp", arguments: { focus: "balanced" } }),
    client.callTool({ name: "plan_trip_a2ui_mcp", arguments: { focus: "culture" } }),
    client.readResource({ uri: RESOURCE_URI }),
  ]);
  assert.ok(!fixture.isError && !second.isError);
  const bundle = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      target: "es2022",
      lib: {
        entry: fileURLToPath(new URL("../test/mcp-bridge.mjs", import.meta.url)),
        formats: ["es"],
      },
    },
  });
  const output = (Array.isArray(bundle) ? bundle[0] : bundle).output;
  const code = output.find((item) => item.type === "chunk").code;
  const expected = presentTrip(
    planTrip({
      focus: "nature",
      scenario: "completedRain",
      pace: "relaxed",
      budgetYuan: 1000,
    }),
    true,
  );
  const html = `<!doctype html><html><body><pre id="result">Running</pre>
    <iframe id="view" title="MCP Apps view"></iframe><script type="module" src="/host.js"></script></body></html>`;
  const routes = new Map([
    ["/", ["text/html", html]],
    ["/host.js", ["text/javascript", code]],
    ["/view", ["text/html", resource.contents[0].text]],
    ["/fixture", ["application/json", JSON.stringify(fixture)]],
    ["/fixture-2", ["application/json", JSON.stringify(second)]],
    ["/expected", ["application/json", JSON.stringify(expected)]],
  ]);
  http = createHttpServer((request, response) => {
    const route = routes.get(request.url ?? "/");
    if (!route) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { "content-type": route[0] });
    response.end(route[1]);
  });
  await new Promise((resolve) => http.listen(0, "127.0.0.1", resolve));
  browser = await openBrowser(home);
  await browser.send("Page.navigate", { url: `http://127.0.0.1:${http.address().port}/` });
  const outcome = await until(async () => {
    const state = await browser.evaluate(
      `({state:document.body?.dataset.result, detail:document.getElementById("result")?.textContent})`,
    );
    return state?.state ? state : null;
  }, "MCP Apps browser test timed out.");
  assert.equal(outcome.state, "pass", outcome.detail);
  assert.deepEqual(browser.exceptions, []);
  console.log(outcome.detail);
} finally {
  await browser?.close();
  if (http) await new Promise((resolve) => http.close(resolve));
  await client.close();
  await server.close();
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
