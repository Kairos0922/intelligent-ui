import { defineTool } from "@deepseek-ai/dsh-tools";
import type { Context } from "@deepseek-ai/cordis";
import { compileSurface, type JsonValue } from "@intelligent-ui/core";
import { DSH_TOOL_NAME } from "./manifest.js";
import { DSH_SYSTEM_PROMPT, DSH_TOOL_DESCRIPTION } from "./prompt.js";

export const name = "intelligent-ui";

export const inject = ["tools"];

interface SurfaceToolValue {
  ir: JsonValue;
  diagnostics: JsonValue[];
}

function diagnosticText(diagnostics: readonly unknown[]): string {
  return diagnostics
    .slice(0, 8)
    .map((item) => {
      if (item && typeof item === "object") {
        const record = item as { path?: unknown; message?: unknown };
        const path = typeof record.path === "string" ? record.path : "surface";
        const message = typeof record.message === "string" ? record.message : String(item);
        return `${path}: ${message}`;
      }
      return String(item);
    })
    .join("; ");
}

function renderModelResult(value: SurfaceToolValue): string {
  const diagnostics = Array.isArray(value.diagnostics) ? value.diagnostics : [];
  const nodes = (() => {
    if (!value.ir || typeof value.ir !== "object") return 0;
    const nodes = (value.ir as { nodes?: unknown }).nodes;
    return Array.isArray(nodes) ? nodes.length : 0;
  })();

  if (nodes === 0) {
    if (diagnostics.length === 0) {
      return "No interface was rendered because the surface was empty. Call render_surface again with complete IUI-2 source.";
    }
    return `No interface was rendered. Fix these diagnostics and call render_surface again with complete IUI-2 source: ${diagnosticText(diagnostics)}`;
  }

  if (diagnostics.length > 0) {
    return `Rendered ${nodes} IUI-2 node(s) with ${diagnostics.length} issue(s): ${diagnosticText(diagnostics)}. The valid parts are visible to the user. If the issues affect the answer, call render_surface once more with one corrected complete source; otherwise do not call it again in this turn.`;
  }

  return `Rendered ${nodes} IUI-2 node(s). The interface is visible to the user. Do not call render_surface again in this turn unless the user asks for a change.`;
}

export function apply(ctx: Context): void {
  ctx.tools.register(
    defineTool({
      name: DSH_TOOL_NAME,
      description: `${DSH_TOOL_DESCRIPTION}\n\n${DSH_SYSTEM_PROMPT}`,
      host: "independent",
      parameters: {
        source: {
          type: "string",
          required: true,
          description:
            "Complete IUI-2 surface source. Mix top-level Markdown with declarative tags; do not wrap it in a code fence.",
        },
      },
      output: {
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            ir: {
              type: "json",
              required: true,
              description: "Compiled IUI-2 Surface IR.",
            },
            diagnostics: {
              type: "array",
              required: true,
              items: { type: "json" },
              description: "Compilation diagnostics; valid nodes still render.",
            },
          },
        },
        render(_args: unknown, value: SurfaceToolValue) {
          return [{ type: "text", text: renderModelResult(value) }];
        },
        presentationMeta(_args: unknown, value: SurfaceToolValue) {
          return { ir: value.ir, diagnostics: value.diagnostics };
        },
      },
      presentCall() {
        return {
          card: "generic",
          title: "Rendering interface",
          kind: "other",
        };
      },
      isConcurrencySafe() {
        return true;
      },
      async execute(args: { source: string }): Promise<SurfaceToolValue> {
        const result = compileSurface(args.source, { final: true });
        // The tool's canonical output is JSON, including expression ASTs.
        return JSON.parse(
          JSON.stringify({
            ir: result.ir,
            diagnostics: result.diagnostics,
          }),
        ) as SurfaceToolValue;
      },
    }),
  );
}
