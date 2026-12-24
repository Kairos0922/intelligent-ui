import "@a2ui/lit";
import type { A2uiSurface } from "@a2ui/lit";
import { injectBasicCatalogStyles } from "@a2ui/web_core/catalogs/basic/v1";
import { AgentToRendererMessageSchema } from "@a2ui/web_core/v1_0";
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import { createTripHost } from "./host.js";

const surface = document.querySelector<A2uiSurface>("a2ui-surface");
const status = document.getElementById("status");
if (!surface || !status) throw new Error("旅行界面容器不存在");

injectBasicCatalogStyles();
const app = new App({ name: "A2UI Travel Comparison", version: "0.3.0" });
let host: ReturnType<typeof createTripHost> | undefined;

function clearSurface() {
  if (surface) surface.surface = undefined;
  host?.dispose();
  host = undefined;
}

app.ontoolresult = (result) => {
  clearSurface();
  const content = result.structuredContent as { messages?: unknown } | undefined;
  const messages = content?.messages;
  const parsed = AgentToRendererMessageSchema.array().safeParse(messages);
  if (result.isError || !parsed.success) {
    status.textContent = "旅行界面加载失败，请查看工具文本结果。";
    return;
  }
  try {
    host = createTripHost(parsed.data);
    surface.surface = host.surface;
    status.textContent = "";
  } catch {
    status.textContent = "旅行界面加载失败，请查看工具文本结果。";
  }
};
app.ontoolcancelled = () => {
  clearSurface();
  status.textContent = "旅行规划已取消。";
};

function applyContext(context: McpUiHostContext | undefined) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
}
app.onhostcontextchanged = applyContext;
void app
  .connect()
  .then(() => applyContext(app.getHostContext()))
  .catch(() => {
    status.textContent = "无法连接 MCP Apps 宿主。";
  });
window.addEventListener("pagehide", clearSurface, { once: true });
