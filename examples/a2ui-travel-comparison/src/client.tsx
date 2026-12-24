import { A2uiSurface } from "@a2ui/react";
import type { AgentToRendererMessage } from "@a2ui/web_core/v1_0";
import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-client-ui-renderer/client";
import type { ToolCallViewProps } from "@deepseek-ai/dsh-client-ui-tool/client";
import { useEffect, useState } from "react";
import { createTripHost } from "./host.js";

export const name = "a2ui-travel-comparison";
export const inject = ["slots"];

const styles = `
[data-a2ui-trip] {
  --a2ui-color-background: var(--dsw-alias-bg-base, Canvas);
  --a2ui-color-on-background: var(--dsw-alias-label-primary, CanvasText);
  --a2ui-color-surface: var(--dsw-alias-card-fill, Canvas);
  --a2ui-color-on-surface: var(--dsw-alias-label-primary, CanvasText);
  --a2ui-color-primary: var(--dsw-alias-brand-primary-new-colorprimary-new-color, #1769df);
  --a2ui-color-on-primary: var(--dsw-alias-label-on-color, #fff);
  --a2ui-color-border: var(--dsw-alias-border-l2, #ccc);
  --a2ui-color-secondary: var(--dsw-alias-bg-base, #eee);
  --a2ui-color-on-secondary: var(--dsw-alias-label-primary, CanvasText);
  padding: 12px;
  min-width: 0;
}
`;

function TripSurface({ messages }: { messages: AgentToRendererMessage[] }) {
  const [state, setState] = useState<{
    messages: AgentToRendererMessage[];
    host?: ReturnType<typeof createTripHost>;
  }>();
  useEffect(() => {
    try {
      const host = createTripHost(messages);
      setState({ messages, host });
      return () => host.dispose();
    } catch {
      setState({ messages });
    }
  }, [messages]);
  if (!state || state.messages !== messages) return <div role="status">正在准备旅行界面…</div>;
  if (!state.host) return <div role="status">旅行界面加载失败。</div>;
  return (
    <div data-a2ui-trip="" className="a2ui-surface">
      <style>{styles}</style>
      <A2uiSurface surface={state.host.surface} />
    </div>
  );
}

function TravelToolView(props: ToolCallViewProps) {
  if (props.phase !== "result") return <div role="status">正在准备旅行界面…</div>;
  const meta = props.block.meta as { messages?: unknown } | undefined;
  if (!Array.isArray(meta?.messages)) return <div role="status">旅行界面数据不可用。</div>;
  return <TripSurface messages={meta.messages as AgentToRendererMessage[]} />;
}

export function apply(ctx: Context): void {
  ctx.slots.inject("tool.call.toolview", () =>
    ctx.slots.register({ name: "tool.call.toolview", key: "plan_trip_a2ui" }, TravelToolView),
  );
}
