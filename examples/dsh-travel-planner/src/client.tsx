import type { Context } from "@deepseek-ai/cordis";
import { registerSurfaceToolView } from "../../../packages/dsh/src/client.js";

export const name = "iui-travel-planner";
export const inject = ["slots"];

export function apply(ctx: Context): void {
  registerSurfaceToolView(ctx, "plan_trip", "iui-dsh-travel-styles");
}
