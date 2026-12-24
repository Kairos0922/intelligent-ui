import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { MessageProcessor } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { createServer, RESOURCE_URI } from "../mcp-server.mjs";
import { SURFACE_ID } from "../lib/wire.js";

test("MCP Apps returns an A2UI resource and a readable fallback", async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer();
  const client = new Client({ name: "a2ui-test-host", version: "1" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    const listing = await client.listTools();
    const tool = listing.tools.find((item) => item.name === "plan_trip_a2ui_mcp");
    assert.equal(tool._meta.ui.resourceUri, RESOURCE_URI);
    const result = await client.callTool({ name: tool.name, arguments: { focus: "culture" } });
    assert.equal(result.isError, undefined);
    assert.match(result.content[0].text, /杭州三日行程/);
    const processor = new MessageProcessor([basicCatalog]);
    try {
      processor.processMessages(result.structuredContent.messages);
      assert.deepEqual(
        processor.model.surfacesMap.get(SURFACE_ID).dataModel.get("/options/focus"),
        ["culture"],
      );
    } finally {
      processor.dispose();
    }
    const resource = await client.readResource({ uri: RESOURCE_URI });
    assert.equal(resource.contents[0].mimeType, "text/html;profile=mcp-app");
    assert.match(resource.contents[0].text, /a2ui-surface/);
    const invalid = await client.callTool({ name: tool.name, arguments: { focus: "unknown" } });
    assert.equal(invalid.isError, true);
  } finally {
    await client.close();
    await server.close();
  }
});

test("A2UI MCP server starts over stdio", async () => {
  const client = new Client({ name: "a2ui-stdio-test", version: "1" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../mcp-server.mjs", import.meta.url))],
  });
  await client.connect(transport);
  try {
    const result = await client.callTool({
      name: "plan_trip_a2ui_mcp",
      arguments: { focus: "nature" },
    });
    assert.equal(result.structuredContent.focus, "nature");
  } finally {
    await client.close();
  }
});
