import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { createTripMessages } from "./lib/wire.js";

export const RESOURCE_URI = "ui://a2ui-travel-comparison/itinerary.html";

export function createServer() {
  const server = new McpServer({ name: "a2ui-travel-comparison", version: "0.3.0" });
  registerAppTool(
    server,
    "plan_trip_a2ui_mcp",
    {
      title: "规划杭州三日旅行",
      description: "生成可调整的杭州三日模拟行程。兴趣偏好为 balanced、culture 或 nature。",
      inputSchema: z.object({ focus: z.enum(["balanced", "culture", "nature"]) }),
      _meta: { ui: { resourceUri: RESOURCE_URI } },
    },
    async ({ focus }) => {
      const messages = createTripMessages(focus);
      const data = messages.find((message) => message.updateDataModel)?.updateDataModel?.value;
      return {
        content: [{ type: "text", text: data.result.summary }],
        structuredContent: { focus, messages },
      };
    },
  );
  registerAppResource(
    server,
    "杭州旅行规划",
    RESOURCE_URI,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => ({
      contents: [
        {
          uri: RESOURCE_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readFile(new URL("./lib/mcp/view.html", import.meta.url), "utf8"),
        },
      ],
    }),
  );
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await createServer().connect(new StdioServerTransport());
}
