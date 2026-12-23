import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import "./view.css";
import { mountSurface } from "@intelligent-ui/core";
import "@intelligent-ui/core/styles.css";
import { SELECT_PLAN_ACTION } from "@intelligent-ui/decision-kit";

const container = document.getElementById("surface");
const status = document.getElementById("status");
if (!container || !status) throw new Error("Missing surface container");

const app = new App({ name: "Intelligent UI", version: "0.3.0" });
const runtime = mountSurface({
  container,
  theme: "inherit",
  host: {
    capabilities: {
      actions: [SELECT_PLAN_ACTION],
    },
    async onAction(intent) {
      if (intent.name !== "select_plan") return;
      status.textContent = "Sending selection…";
      try {
        const response = await app.sendMessage({
          role: "user",
          content: [{ type: "text", text: `Selected plan: ${JSON.stringify(intent.args)}` }],
        });
        if (response.isError) throw new Error("The host did not accept the selection.");
        status.textContent = "Selection sent to the conversation.";
      } catch (error) {
        status.textContent =
          error instanceof Error ? error.message : "Could not send the selection.";
      }
    },
  },
});

app.ontoolresult = (result) => {
  // Each completed tool result is a new surface with its own initial inputs.
  runtime.reset();
  if (result.isError) {
    status.textContent = "The tool did not return a usable surface.";
    return;
  }
  const content = result.structuredContent;
  const ir =
    content && typeof content === "object" && !Array.isArray(content)
      ? (content as { ir?: unknown }).ir
      : null;
  if (runtime.updateIR(ir)) {
    status.textContent = "";
  } else {
    status.textContent = "The surface could not be displayed. Read the tool's text result.";
  }
};
app.ontoolcancelled = () => {
  runtime.reset();
  status.textContent = "The tool call was cancelled.";
};
function applyContext(context: McpUiHostContext | undefined) {
  if (!context) return;
  if (context.theme) {
    applyDocumentTheme(context.theme);
    container?.setAttribute("data-host-theme", context.theme);
  }
  if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
}

app.onhostcontextchanged = (context) => applyContext(context);
void app
  .connect()
  .then(() => applyContext(app.getHostContext()))
  .catch((error: unknown) => {
    status.textContent = error instanceof Error ? error.message : "Could not connect to the host.";
  });
window.addEventListener("pagehide", () => runtime.destroy(), { once: true });
