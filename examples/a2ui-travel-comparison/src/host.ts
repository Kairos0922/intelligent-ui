import type { LitComponentApi } from "@a2ui/lit";
import { MessageProcessor, type SurfaceModel } from "@a2ui/web_core";
import type { AgentToRendererMessage } from "@a2ui/web_core/v1_0";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { createReplanMessages, readTripOptions, SURFACE_ID } from "./wire.js";

export interface TripHost {
  processor: MessageProcessor<LitComponentApi>;
  surface: SurfaceModel<LitComponentApi>;
  dispose(): void;
}

/** Host actions are shared by the DSH, Lit and MCP Apps adapters. */
export function createTripHost(messages: AgentToRendererMessage[]): TripHost {
  const processor = new MessageProcessor<LitComponentApi>([basicCatalog]);
  try {
    processor.processMessages(messages);
  } catch (error) {
    processor.dispose();
    throw error;
  }
  const surface = processor.model.surfacesMap.get(SURFACE_ID);
  if (!surface) {
    processor.dispose();
    throw new Error("旅行界面未创建");
  }
  const subscription = surface.onAction.subscribe(async (action) => {
    if (action.name === "replan") {
      const options = readTripOptions(surface.dataModel.get("/options"));
      if (!options) {
        surface.dataModel.set("/result/status", "请选择有效的旅行选项。");
        return;
      }
      processor.processMessages(createReplanMessages(options));
    } else if (action.name === "copy") {
      const summary = surface.dataModel.get<string>("/result/summary");
      try {
        await navigator.clipboard.writeText(summary);
        surface.dataModel.set("/result/status", "已复制行程");
      } catch {
        surface.dataModel.set("/result/status", "复制失败，请手动选择行程文本。");
      }
    }
  });
  return {
    processor,
    surface,
    dispose() {
      subscription.unsubscribe();
      processor.dispose();
    },
  };
}
