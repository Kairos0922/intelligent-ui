// A local, deterministic DSH adapter used only by the acceptance test.
import { appendFileSync } from "node:fs";
import { LlmAdapter } from "@deepseek-ai/dsh-llm";

class TravelFixtureAdapter extends LlmAdapter {
  listModels(provider) {
    return Promise.resolve([{ provider, id: "fixture", name: "Travel fixture" }]);
  }
  async *stream(options) {
    const hasTool = options.tools?.some((tool) => tool.name === "plan_trip");
    const lastUser = options.messages.findLastIndex((message) => message.role === "user");
    const hasResult = options.messages
      .slice(lastUser + 1)
      .some((message) => message.role === "tool");
    if (hasTool && !hasResult) {
      const id = `fixture-travel-${options.messages.filter((message) => message.role === "user").length}`;
      const args = JSON.stringify({ focus: "balanced" });
      if (process.env.IUI_TRAVEL_TRACE) {
        appendFileSync(process.env.IUI_TRAVEL_TRACE, "plan_trip\n");
      }
      yield { type: "block-start", index: 0, blockType: "tool-call" };
      yield { type: "tool-call-delta", index: 0, id, name: "plan_trip", argumentsDelta: args };
      yield {
        type: "block-end",
        index: 0,
        block: { type: "tool-call", id, name: "plan_trip", arguments: args },
      };
      yield { type: "finish", reason: { kind: "tool-calls" } };
      return;
    }
    const text = hasResult ? "行程已生成，可在卡片中调整。" : "旅行示例测试。";
    yield { type: "block-start", index: 0, blockType: "text" };
    yield { type: "text-delta", index: 0, text };
    yield { type: "block-end", index: 0, block: { type: "text", text } };
    yield { type: "finish", reason: { kind: "stop" } };
  }
}

export const name = "iui-travel-fixture-model";
export const inject = ["llm"];
export function apply(ctx) {
  ctx.llm.registerAdapter(["iui-travel-fixture"], new TravelFixtureAdapter());
}
