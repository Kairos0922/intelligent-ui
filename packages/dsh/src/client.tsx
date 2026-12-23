import * as React from "react";
import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-client-ui-renderer/client";
import type { ToolCallViewProps } from "@deepseek-ai/dsh-client-ui-tool/client";
import {
  compileSurface,
  mountSurface,
  type SurfaceActionIntent,
  type SurfaceIR,
  type SurfaceRuntime,
} from "@intelligent-ui/core";
import coreCss from "../../core/src/surface/theme.css?raw";
import { DSH_CAPABILITIES, DSH_TOOL_NAME, isAllowedDshLinkUrl } from "./manifest.js";

export const name = "intelligent-ui";

export const inject = ["slots"];

type Phase = ToolCallViewProps["phase"];

interface BlockLike {
  args?: {
    text?(key: string): unknown;
    value?(key: string): unknown;
  };
  meta?: unknown;
}

type ToolViewProps = ToolCallViewProps;

interface Payload {
  ir: SurfaceIR | null;
  issues: string[];
}

const STYLE_ID = "iui-dsh-styles";

/** Semantic tokens exposed by the DSH web and desktop clients. */
const VIEW_CSS = `
.iui-dsh-tool {
  --iui-bg: transparent;
  --iui-text: var(--dsw-alias-label-primary);
  --iui-muted: var(--dsw-alias-label-secondary);
  --iui-border: var(--dsw-alias-border-l2);
  --iui-border-strong: var(--dsw-alias-border-l3);
  --iui-surface: var(--dsw-alias-card-fill);
  --iui-neutral-100: var(--dsw-alias-bg-base);
  --iui-accent: var(--dsw-alias-brand-primary-new-colorprimary-new-color);
  --iui-accent-soft: var(--dsw-alias-state-business-tertiary);
  --iui-focus: var(--dsw-focus-ring-color);
  --iui-control-bg: var(--dsw-alias-bg-base);
  position: relative;
  min-width: 0;
  margin: 2px 0 12px;
  padding: 16px 18px;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
}
.iui-dsh-mount {
  min-width: 0;
}
.iui-dsh-tool .iui-surface[data-theme="inherit"] {
  --ipg-font: var(--dsw-font-family, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  --ipg-on-accent: var(--dsw-alias-label-on-color);
  --ipg-success: var(--dsw-alias-state-success-primary);
  --ipg-success-soft: var(--dsw-alias-state-success-tertiary);
  --ipg-success-border: color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent);
  --ipg-warning: var(--dsw-alias-state-warn-label);
  --ipg-warning-soft: var(--dsw-alias-state-warn-tertiary);
  --ipg-warning-border: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, transparent);
  --ipg-danger: var(--dsw-alias-state-error-primary);
  --ipg-danger-soft: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  --ipg-danger-border: color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, transparent);
  --ipg-info-soft: var(--dsw-alias-state-business-tertiary);
  --ipg-info-border: color-mix(in srgb, var(--dsw-alias-state-business-primary) 32%, transparent);
}
.iui-dsh-status {
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
  line-height: 1.5;
  padding: 6px 0;
}
.iui-dsh-error {
  margin-top: 6px;
  color: var(--dsw-alias-state-error-primary, #d33);
  font-size: 12px;
  line-height: 1.5;
}
`;

function installStyles(styleId = STYLE_ID): () => void {
  document.getElementById(styleId)?.remove();
  const style = document.createElement("style");
  style.id = styleId;
  style.textContent = coreCss + VIEW_CSS;
  document.head.append(style);
  return () => {
    if (style.isConnected) style.remove();
  };
}

function issueText(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (item && typeof item === "object") {
      const record = item as { path?: unknown; message?: unknown };
      const path = typeof record.path === "string" ? record.path : "surface";
      const message = typeof record.message === "string" ? record.message : String(item);
      return `${path}: ${message}`;
    }
    return String(item);
  });
}

function isSurfaceIR(value: unknown): value is SurfaceIR {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as { kind?: unknown; version?: unknown; nodes?: unknown };
  return (
    record.kind === "surface-ir" &&
    typeof record.version === "string" &&
    Array.isArray(record.nodes)
  );
}

function readSource(block: BlockLike): string {
  const args = block.args;
  if (!args) return "";
  if (typeof args.text === "function") {
    const text = args.text("source");
    if (typeof text === "string") return text;
  }
  if (typeof args.value === "function") {
    const value = args.value("source");
    if (typeof value === "string") return value;
  }
  return "";
}

function readPayload(block: BlockLike, phase: Phase): Payload {
  const meta = block.meta;
  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    const record = meta as { ir?: unknown; diagnostics?: unknown };
    if (isSurfaceIR(record.ir)) {
      return { ir: record.ir, issues: issueText(record.diagnostics) };
    }
  }
  const source = readSource(block);
  if (source.length > 0) {
    const final = phase === "result";
    const result = compileSurface(source, { final });
    const issues = final
      ? result.diagnostics.map((item) => {
          const path = item.path ?? "surface";
          return `${path}: ${item.message}`;
        })
      : [];
    return { ir: result.ir.nodes.length > 0 ? result.ir : null, issues };
  }
  return { ir: null, issues: [] };
}

function openDshUrl(raw: string): void {
  if (!isAllowedDshLinkUrl(raw)) return;
  window.open(new URL(raw).toString(), "_blank", "noopener,noreferrer");
}

const DSH_LINK_CAPABILITY = {
  allow: (url: string) => isAllowedDshLinkUrl(url),
  open: (url: string) => openDshUrl(url),
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function SurfaceToolView(props: ToolViewProps): React.ReactElement {
  return React.createElement(SurfaceToolContent, { ...props, key: props.callId });
}

function SurfaceToolContent(props: ToolViewProps): React.ReactElement {
  const mountRef = React.useRef<HTMLDivElement | null>(null);
  const runtimeRef = React.useRef<SurfaceRuntime | null>(null);
  const [status, setStatus] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  // Host blocks may be updated in place during streaming. Compare the
  // serialized payload so effects follow the content of each revision.
  const payloadKey = JSON.stringify(readPayload(props.block, props.phase));

  React.useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const handleAction = async (intent: SurfaceActionIntent): Promise<void> => {
      setActionError(null);
      try {
        if (intent.name === "copy_text") {
          const text = intent.args.text;
          if (typeof text !== "string" || !text) {
            throw new Error("copy_text requires text.");
          }
          if (!navigator.clipboard?.writeText) {
            throw new Error("Clipboard access is not available in this host.");
          }
          await navigator.clipboard.writeText(text);
          return;
        }
        if (intent.name === "open_link") {
          const url = intent.args.url;
          if (typeof url !== "string") {
            throw new Error("open_link requires a URL.");
          }
          if (typeof url !== "string" || !isAllowedDshLinkUrl(url)) {
            throw new Error("open_link only accepts https URLs.");
          }
          openDshUrl(url);
          return;
        }
        throw new Error(`Unsupported host action: ${intent.name}`);
      } catch (error) {
        setActionError(errorMessage(error));
      }
    };

    const runtime = mountSurface({
      container,
      theme: "inherit",
      locale: (typeof document !== "undefined" && document.documentElement.lang) || "en-US",
      host: {
        capabilities: {
          ...DSH_CAPABILITIES,
          links: DSH_LINK_CAPABILITY,
        },
        onAction: handleAction,
      },
    });
    runtimeRef.current = runtime;
    return () => {
      runtime.destroy();
      runtimeRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const payload = JSON.parse(payloadKey) as Payload;
    if (payload.ir !== null) {
      const ok = runtime.updateIR(payload.ir);
      if (ok) {
        setStatus(payload.issues.length > 0 ? payload.issues.join("; ") : null);
      } else {
        const reasons = runtime.diagnostics
          .slice(0, 6)
          .map((item) => `${item.path ?? "surface"}: ${item.message}`)
          .join("; ");
        setStatus(reasons || "The interface could not be rendered.");
      }
      return;
    }
    if (payload.issues.length > 0) {
      setStatus(payload.issues.join("; "));
      return;
    }
    setStatus(props.phase !== "result" ? "Preparing interface…" : "No renderable interface.");
  }, [payloadKey, props.phase]);

  return React.createElement(
    "div",
    { className: "iui-dsh-tool", "data-iui-phase": props.phase },
    React.createElement("div", {
      ref: mountRef,
      className: "iui-dsh-mount",
    }),
    status
      ? React.createElement("div", { className: "iui-dsh-status", role: "status" }, status)
      : null,
    actionError
      ? React.createElement("div", { className: "iui-dsh-error", role: "status" }, actionError)
      : null,
  );
}

/** Register the shared surface view for a host tool. */
export function registerSurfaceToolView(ctx: Context, toolName: string, styleId = STYLE_ID): void {
  ctx.effect(() => installStyles(styleId), `intelligent-ui: styles ${toolName}`);
  ctx.slots.inject("tool.call.toolview", () =>
    ctx.slots.register({ name: "tool.call.toolview", key: toolName }, SurfaceToolView),
  );
}

export function apply(ctx: Context): void {
  registerSurfaceToolView(ctx, DSH_TOOL_NAME);
}
