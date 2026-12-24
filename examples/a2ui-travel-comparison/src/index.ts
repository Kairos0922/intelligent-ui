import type { Context } from "@deepseek-ai/cordis";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { createTripMessages } from "./wire.js";
import type { Focus } from "../../dsh-travel-planner/src/planner.js";

export const name = "a2ui-travel-comparison";
export const inject = ["tools"];

export function apply(ctx: Context): void {
  ctx.tools.register(
    defineTool({
      name: "plan_trip_a2ui",
      description: "生成可交互的杭州三日模拟行程。兴趣偏好为 balanced、culture 或 nature。",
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
            messages: { type: "array", items: { type: "json" }, required: true },
            focus: { type: "string", required: true },
          },
        },
        render() {
          return [{ type: "text", text: "已生成杭州三日模拟旅行行程，可在界面调整旅行选项。" }];
        },
        presentationMeta(_args, value) {
          return value;
        },
      },
      presentCall() {
        return { card: "generic", title: "规划杭州三日旅行（A2UI）", kind: "other" };
      },
      isConcurrencySafe() {
        return true;
      },
      async execute({ focus }) {
        const interest = focus as Focus;
        return JSON.parse(
          JSON.stringify({ focus: interest, messages: createTripMessages(interest) }),
        );
      },
    }),
  );
}
