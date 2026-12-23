import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import {
  buildSurfacePrompt,
  compileSurface,
  SurfaceRuntime,
  surfaceViewToText,
} from "@intelligent-ui/core";
import {
  calculateDecision,
  createDecisionSurface,
  renderDecisionMarkdown,
  SELECT_PLAN_ACTION,
} from "@intelligent-ui/decision-kit";
import { pathToFileURL } from "node:url";

const resourceUri = "ui://intelligent-ui/surface.html";

const planSchema = z.object({
  id: z.string(),
  name: z.string(),
  baseCents: z.number().int(),
  seatCents: z.number().int(),
  includedUnits: z.number().int(),
  unitCents: z.number().int(),
});
const caseSchema = z.object({
  title: z.string(),
  currency: z.enum(["CNY", "USD", "EUR"]),
  plans: z.array(planSchema).min(2).max(5),
  defaults: z.object({
    seats: z.number().int(),
    units: z.number().int(),
    budgetCents: z.number().int(),
  }),
});

function sourceResult(source, text) {
  const compiled = compileSurface(source, { final: true });
  if (!compiled.ir.nodes.length) {
    return { isError: true, content: [{ type: "text", text: "The surface is empty." }] };
  }
  if (
    compiled.diagnostics.some((item) => item.severity !== "warning" && item.severity !== "info")
  ) {
    return {
      isError: true,
      content: [
        { type: "text", text: compiled.diagnostics.map((item) => item.message).join("\n") },
      ],
    };
  }
  let view;
  const runtime = new SurfaceRuntime({
    renderer: {
      render(next) {
        view = next;
      },
    },
  });
  try {
    runtime.updateIR(compiled.ir);
    return {
      content: [{ type: "text", text: text ?? (view ? surfaceViewToText(view) : "Empty surface") }],
      structuredContent: { ir: compiled.ir },
    };
  } finally {
    runtime.destroy();
  }
}

export function createServer() {
  const server = new McpServer({ name: "intelligent-ui", version: "0.3.0" });
  const meta = { ui: { resourceUri } };
  registerAppTool(
    server,
    "compare_plans",
    {
      title: "Compare plans",
      description:
        "Compare monthly plan costs using integer minor units. Users can adjust seats, usage and budget.",
      inputSchema: caseSchema,
      _meta: meta,
    },
    async (scenario) => {
      try {
        calculateDecision(scenario);
        return sourceResult(
          createDecisionSurface(scenario, { selection: "host" }),
          renderDecisionMarkdown(scenario),
        );
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: "text", text: error instanceof Error ? error.message : "Invalid comparison" },
          ],
        };
      }
    },
  );
  registerAppTool(
    server,
    "render_surface",
    {
      title: "Render an interactive answer",
      description: `Render a complete IUI-2 source when interaction or custom layout helps. Use ordinary text for simple answers.

${buildSurfacePrompt({ actions: [SELECT_PLAN_ACTION] })}`,
      inputSchema: z.object({ source: z.string() }),
      _meta: meta,
    },
    async ({ source }) => sourceResult(source),
  );
  registerAppResource(
    server,
    "Intelligent UI surface",
    resourceUri,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => ({
      contents: [
        {
          uri: resourceUri,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readFile(new URL("./dist/view.html", import.meta.url), "utf8"),
        },
      ],
    }),
  );
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await createServer().connect(new StdioServerTransport());
}
