import type { Context } from "@deepseek-ai/cordis";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { compileSurface, validateSurfaceIR } from "@intelligent-ui/core";
import { createTripSurface } from "./surface.js";

export const name = "iui-travel-planner";
export const inject = ["tools"];

export function apply(ctx: Context): void {
  ctx.tools.register(
    defineTool({
      name: "plan_trip",
      description:
        "生成杭州三日模拟旅行行程，展示可调整的预算、节奏、天气与预约约束。选择 balanced、culture 或 nature 作为兴趣偏好。",
      host: "independent",
      parameters: {
        focus: {
          type: "string",
          enum: ["balanced", "culture", "nature"],
          required: true,
          description: "旅行兴趣偏好，分别为均衡、历史文化、自然风景。",
        },
      },
      output: {
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            ir: { type: "json", required: true },
            diagnostics: { type: "array", items: { type: "json" }, required: true },
          },
        },
        render(_args, value) {
          return [
            {
              type: "text",
              text: value.diagnostics.length
                ? "旅行界面生成失败，请检查诊断。"
                : "已生成杭州三日模拟旅行行程。可在界面调整情景、节奏与预算。",
            },
          ];
        },
        presentationMeta(_args, value) {
          return value;
        },
      },
      presentCall() {
        return { card: "generic", title: "规划杭州三日旅行", kind: "other" };
      },
      isConcurrencySafe() {
        return true;
      },
      async execute({ focus }) {
        const result = compileSurface(createTripSurface(focus), { final: true });
        const validation = validateSurfaceIR(result.ir);
        const diagnostics = [...result.diagnostics, ...validation.diagnostics];
        if (diagnostics.some((item) => item.severity !== "info" && item.severity !== "warning")) {
          throw new Error("旅行界面编译失败");
        }
        return JSON.parse(JSON.stringify({ ir: result.ir, diagnostics }));
      },
    }),
  );
}
