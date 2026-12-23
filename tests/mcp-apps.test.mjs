import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { validateSurfaceIR } from "@intelligent-ui/core";
import { EXAMPLE_DECISION } from "@intelligent-ui/decision-kit";
import { createServer } from "../packages/mcp-apps/server.mjs";

test("MCP client discovers tools, reads the view, and receives text and IR", async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer();
  const client = new Client({ name: "test-host", version: "1.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    const listing = await client.listTools();
    const tool = listing.tools.find((item) => item.name === "compare_plans");
    assert.equal(tool._meta.ui.resourceUri, "ui://intelligent-ui/surface.html");
    const result = await client.callTool({ name: "compare_plans", arguments: EXAMPLE_DECISION });
    assert.equal(result.isError, undefined);
    assert.equal(validateSurfaceIR(result.structuredContent.ir).ok, true);
    assert.match(result.content[0].text, /CNY 2450.00/);
    const resource = await client.readResource({ uri: tool._meta.ui.resourceUri });
    assert.equal(resource.contents[0].mimeType, "text/html;profile=mcp-app");
    assert.match(resource.contents[0].text, /id="surface"/);
    const invalid = await client.callTool({
      name: "compare_plans",
      arguments: {
        ...EXAMPLE_DECISION,
        defaults: { seats: -1, units: 0, budgetCents: 0 },
      },
    });
    assert.equal(invalid.isError, true);
    const empty = await client.callTool({ name: "render_surface", arguments: { source: "" } });
    assert.equal(empty.isError, true);
  } finally {
    await client.close();
    await server.close();
  }
});

test("MCP server can be launched directly over stdio", async () => {
  const client = new Client({ name: "stdio-test-host", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../packages/mcp-apps/server.mjs", import.meta.url))],
  });
  await client.connect(transport);
  try {
    const listing = await client.listTools();
    assert.deepEqual(listing.tools.map((tool) => tool.name).sort(), [
      "compare_plans",
      "render_surface",
    ]);
    const result = await client.callTool({ name: "compare_plans", arguments: EXAMPLE_DECISION });
    assert.match(result.content[0].text, /CNY 2450.00/);
  } finally {
    await client.close();
  }
});
