import * as React from "react";
import type { Context } from "@deepseek-ai/cordis";
import {
  createIuiHost,
  formatIuiActionMessage,
  type IuiHost,
} from "@intelligent-ui/adapter";
import type { DayPlanHost, Op } from "@intelligent-ui/core";
import coreCss from "@intelligent-ui/core/styles.css?raw";
import { DSH_MANIFEST, dshAction, dshFilterPrompt, dshForwardBlockEvent } from "./manifest.js";
import { createDshDayPlanHost } from "./day-plan.js";
import { createDshPassHost, type DshPassHost } from "./pass.js";
import {
  createPassActionRunner,
  type PassActionRunner,
} from "./pass-actions.js";
import { installPassLifecycleCleanup } from "./pass-lifecycle.js";
import { createSessionViewRegistry } from "./session-views.js";

export const name = "intelligent-ui";

/** Services this client plugin needs before `apply` runs. */
export const inject = ["sessions", "slots", "remote"];

/** Cordis event API available at runtime; DSH's type package does not widen Context here. */
type EventContext = Context & {
  on(
    name: string,
    listener: (...args: unknown[]) => void,
    options?: { global?: boolean },
  ): () => void;
};

const TOOL_NAME = "render_iui";
const STYLE_ID = "iui-dsh-styles";

/**
 * Latest card per session (desktop fix, 2026-12-07). The desktop host
 * renders one toolview per call, so repeated render_iui calls stack
 * duplicate cards. The client keeps only the newest DOM mount visible and
 * keeps the older host alive so a transient duplicate that unmounts cannot
 * leave the surviving card hidden and empty (DSH 0.3 retry/stream mounts).
 */
const sessionViews = createSessionViewRegistry<HTMLElement>();

let sharedPassHost: DshPassHost | null = null;
let sharedPassActions: PassActionRunner | null = null;
let sharedDayPlanHost: DayPlanHost | null = null;

function getDayPlanHost(): DayPlanHost {
  sharedDayPlanHost ??= createDshDayPlanHost();
  return sharedDayPlanHost;
}

function executeDayPlanHostAction(action: {
  kind: string;
  envelope?: { action: string; payload?: Record<string, unknown> };
}): void {
  if (action.kind !== "block" || !action.envelope) return;
  const name = action.envelope.action;
  const payload = action.envelope.payload ?? {};
  const taskId = typeof payload.taskId === "string" ? payload.taskId : "";
  const reminderAt = typeof payload.reminderAt === "string" ? payload.reminderAt : undefined;
  const reason = typeof payload.reason === "string" ? payload.reason : undefined;
  if (name === "show_task") getDayPlanHost().openTask(taskId);
  if (name === "complete_task") getDayPlanHost().completeTask(taskId);
  if (name === "open_calendar") getDayPlanHost().openCalendar({ reminderAt });
  if (name === "set_reminder") getDayPlanHost().setReminder(taskId, reminderAt);
  if (name === "request_notification") getDayPlanHost().requestNotification(taskId);
  if (name === "host_conflict_report") getDayPlanHost().reportConflict(taskId, reason);
}

/** Lazily create one host-side pass store for the whole DSH client. */
function getPassHost(): DshPassHost {
  sharedPassHost ??= createDshPassHost();
  return sharedPassHost;
}

/** Lazily create the Protocol §5–§13 ledger for pass actions. */
function getPassActions(): PassActionRunner {
  sharedPassActions ??= createPassActionRunner({
    host: getPassHost(),
    userId: "dsh-browser",
    tenantId: "dsh",
  });
  return sharedPassActions;
}

/**
 * Clear pass snapshots, in-memory data, and the action ledger without creating
 * a host. The host instance stays alive so a login in another session cannot
 * race the second IndexedDB wipe.
 */
function clearPassHost(): Promise<void> {
  sharedPassActions = null;
  return sharedPassHost?.clear() ?? Promise.resolve();
}

function actionCredentialId(action: {
  kind: "block" | "action" | "prompt";
  envelope?: { payload?: Record<string, unknown> };
  args?: Record<string, unknown>;
}): string | null {
  const value =
    action.kind === "block"
      ? action.envelope?.payload?.credentialId
      : action.kind === "action"
        ? action.args?.credentialId
        : undefined;
  return typeof value === "string" && value ? value : null;
}

/** Map DSH's semantic alias tokens onto the core's host-neutral tokens. */
const DSH_TOKENS: Record<string, string> = {
  "--iui-bg": "transparent",
  "--iui-text": "var(--dsw-alias-label-primary)",
  "--iui-muted": "var(--dsw-alias-label-secondary)",
  "--iui-subtle": "var(--dsw-alias-label-tertiary)",
  "--iui-border": "var(--dsw-alias-border-l2)",
  "--iui-border-soft": "var(--dsw-alias-border-l1)",
  "--iui-border-strong": "var(--dsw-alias-border-l3)",
  "--iui-control-border": "var(--dsw-alias-border-l2)",
  "--iui-check-border": "var(--dsw-alias-border-l2)",
  "--iui-control-bg": "var(--dsw-alias-bg-base)",
  "--iui-surface": "var(--dsw-alias-card-fill)",
  "--iui-elevated": "var(--dsw-alias-card-fill-hover)",
  "--iui-hover": "var(--dsw-alias-interactive-bg-hover-solid)",
  "--iui-solid": "var(--dsw-alias-label-primary)",
  "--iui-on-solid": "var(--dsw-alias-bg-base)",
  "--iui-prompt": "var(--dsw-alias-bg-base)",
  "--iui-prompt-after": "var(--dsw-alias-state-business-tertiary)",
  "--iui-chip": "var(--dsw-alias-bg-multi-select)",
  "--iui-switcher": "var(--dsw-alias-interactive-bg-hover-solid)",
  "--iui-focus": "var(--dsw-focus-ring-color)",
  "--iui-success": "var(--dsw-alias-state-business-primary)",
  "--iui-progress": "var(--dsw-alias-state-business-primary)",
  "--iui-progress-track": "var(--dsw-alias-border-l1)",
  "--iui-completed": "var(--dsw-alias-label-tertiary)",
  "--iui-font": "var(--dsw-font-family, ui-sans-serif, -apple-system, sans-serif)",
  "--iui-font-size": "14px",
  "--iui-line-height": "1.5",
  "--iui-accent": "var(--dsw-alias-brand-primary-new-colorprimary-new-color)",
  "--iui-page-padding-inline": "18px",
  "--iui-radius-lg": "12px",
  "--iui-radius-md": "8px",
  "--iui-radius-sm": "6px",
  "--iui-tracking": "0",
  "--iui-map-bg": "var(--dsw-alias-bg-base)",
  "--iui-map-card": "var(--dsw-alias-bg-base)",
  "--iui-map-control": "var(--dsw-alias-bg-base)",
  "--iui-map-control-border": "var(--dsw-alias-border-l2)",
  "--iui-map-halo": "var(--dsw-alias-border-l1)",
  "--iui-map-label": "var(--dsw-alias-label-secondary)",
  "--iui-map-pin": "var(--dsw-alias-label-primary)",
  "--iui-map-pin-border": "var(--dsw-alias-bg-base)",
  "--iui-map-pin-selected": "var(--dsw-alias-state-business-primary)",
};

const VIEW_CSS = `
.iui-dsh-tool {
  position: relative;
  margin: 2px 0 12px;
  min-width: 0;
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  padding: 16px 18px;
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

/** Core CSS is written for a standalone page; scope its root tokens to the view. */
const SCOPED_CSS = coreCss
  .replace(/:root\s*\{/g, ".iui-theme{")
  .replace(/:root\.dark/g, ".iui-theme.dark");

function installStyles(): () => void {
  document.getElementById(STYLE_ID)?.remove();
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = SCOPED_CSS + VIEW_CSS;
  document.head.append(style);
  return () => {
    if (style.isConnected) style.remove();
  };
}

type Phase = "preparing" | "start" | "result";

interface BlockLike {
  args?: { value(key: string): unknown };
  meta?: unknown;
}

interface ToolViewProps {
  phase: Phase;
  block: BlockLike;
  callId: string;
  sessionId: string;
  toolName?: string;
}

interface Payload {
  ops: Op[] | null;
  issues: string[];
}

function issueText(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((issue) => {
    if (issue && typeof issue === "object" && "path" in issue && "message" in issue) {
      return `${String((issue as { path: unknown }).path)}: ${String((issue as { message: unknown }).message)}`;
    }
    return String(issue);
  });
}

function readPayload(block: BlockLike): Payload {
  const meta = block.meta;
  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    const record = meta as { ops?: unknown; issues?: unknown };
    if (Array.isArray(record.ops)) {
      return { ops: record.ops as Op[], issues: issueText(record.issues) };
    }
  }
  const value = block.args?.value("ops");
  if (Array.isArray(value)) return { ops: value as Op[], issues: [] };
  return { ops: null, issues: [] };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function createToolView(ctx: Context) {
  // biome-ignore lint/correctness/noComponentHookFactories: DSH factory API requires a component closed over ctx
  return function IuiToolView(props: ToolViewProps): React.ReactElement {
    const mountRef = React.useRef<HTMLDivElement>(null);
    const hostRef = React.useRef<IuiHost | null>(null);
    const [sendError, setSendError] = React.useState<string | null>(null);
    const [renderError, setRenderError] = React.useState<string | null>(null);
    const payload = React.useMemo(() => readPayload(props.block), [props.block]);
    const opsKey = payload.ops === null ? "" : JSON.stringify(payload.ops);
    const issuesKey = payload.issues.join("\u0000");

    React.useEffect(() => {
      const container = mountRef.current;
      if (!container) return;
      const host = createIuiHost({
        container,
        embedded: true,
        locale: (typeof document !== "undefined" && document.documentElement.lang) || "zh-CN",
        theme: "inherit",
        darkSelector: "[data-ds-dark-theme]",
        tokens: DSH_TOKENS,
        scroll: "none",
        animate: true,
        capabilities: DSH_MANIFEST,
        actionPolicy: (event) =>
          dshForwardBlockEvent(
            event.name,
            typeof event.detail.blockType === "string" ? event.detail.blockType : undefined,
          ),
        passHost: getPassHost(),
        taskFreshness: (taskId: string) => getDayPlanHost().taskFreshness?.(taskId),
        onAction: async (action) => {
          try {
            // Answer actions are confirmed by the core runtime's dialog before
            // onAction fires. A declared block action has no such dialog, so
            // confirm it here before it reaches the session. A cancelled
            // confirmation leaves the current interface untouched and the
            // control can be used again.
            const actionName =
              action.kind === "block"
                ? action.envelope.action
                : action.kind === "action"
                  ? action.name
                  : null;
            const descriptor = actionName ? dshAction(actionName) : null;
            if (
              action.kind === "block" &&
              action.envelope.action === "filter" &&
              action.envelope.blockType === "filterBar"
            ) {
              const binding = ctx.sessions.binding(props.sessionId);
              if (!binding) throw new Error("This session is no longer available.");
              const result = await binding.session.prompt(
                [{ type: "text", text: dshFilterPrompt(action.envelope.payload) }],
                "queue",
              );
              if (!result.ok) {
                throw new Error(result.error?.message ?? "The host rejected the action.");
              }
              setSendError(null);
              return;
            }
            if (
              action.kind === "block" &&
              descriptor?.requiresConfirmation
            ) {
              const confirmed =
                typeof window !== "undefined" &&
                window.confirm(`Allow this action?\n\n${descriptor.description}`);
              if (!confirmed) {
                setSendError("Action cancelled. Nothing was sent.");
                return;
              }
            }
            executeDayPlanHostAction(action);
            if (action.kind === "action" && !descriptor) {
              throw new Error(`Unsupported action: ${action.name}`);
            }
            const payload =
              action.kind === "block"
                ? action.envelope.payload ?? {}
                : action.kind === "action"
                  ? action.args ?? {}
                  : {};
            if (descriptor?.name === "show_code") {
              const credentialId = actionCredentialId(action);
              if (!credentialId) throw new Error("show_code requires a credentialId.");
              window.dispatchEvent(
                new CustomEvent("iui:pass-show-code", { detail: { credentialId } }),
              );
              setSendError(null);
              return;
            }
            if (descriptor?.name === "open_issuer_link") {
              const url = payload.url;
              if (typeof url !== "string" || !url.startsWith("https://")) {
                throw new Error("open_issuer_link requires an https URL.");
              }
              if (!getPassHost().isIssuerLinkAllowed(url)) {
                throw new Error("open_issuer_link URL is not on the issuer allowlist.");
              }
              window.open(url, "_blank", "noopener,noreferrer");
              setSendError(null);
              return;
            }
            if (
              descriptor?.name === "refresh" ||
              descriptor?.name === "request_verification"
            ) {
              const credentialId = actionCredentialId(action);
              if (!credentialId) throw new Error(`${descriptor.name} requires a credentialId.`);
              const answerId =
                action.kind === "block"
                  ? action.envelope.answerId
                  : action.kind === "action"
                    ? action.answerId
                    : undefined;
              const blockId = action.kind === "block" ? action.envelope.blockId : undefined;
              const run = await getPassActions().refresh({
                credentialId,
                answerId: answerId ?? props.callId,
                ...(blockId ? { blockId } : {}),
                action: descriptor.name,
                source: action.kind === "block" ? "block" : "host",
              });
              if (run.state.state !== "succeeded") {
                throw new Error(
                  run.state.reconciliation
                    ? "Refresh timed out. Check the pass status before travel."
                    : "Refresh failed. The pass status is unchanged.",
                );
              }
            }
            if (action.kind === "action" && descriptor) {
              const args = action.args ?? {};
              if (descriptor.name === "copy_text" && typeof args.text === "string") {
                await navigator.clipboard?.writeText(args.text);
              } else if (
                descriptor.name === "open_link" &&
                typeof args.url === "string" &&
                args.url.startsWith("https://")
              ) {
                window.open(args.url, "_blank", "noopener,noreferrer");
              } else if (descriptor.name === "save_note") {
                const key = "intelligent-ui:dsh:notes";
                const stored = window.localStorage.getItem(key);
                const notes = stored ? JSON.parse(stored) : [];
                notes.push({
                  title: typeof args.title === "string" ? args.title : "Saved note",
                  body: typeof args.body === "string" ? args.body : "",
                  savedAt: new Date().toISOString(),
                });
                window.localStorage.setItem(key, JSON.stringify(notes));
              }
            }
            // Prompt choices (chips, form CTAs) are real user intent and go
            // to the session as plain user text. Block and answer actions
            // were executed locally above and are not sent back: the remote
            // prompt API has no source field, so anything sent through it
            // renders as a user bubble, and a structured envelope inside a
            // bubble is the leak fixed in P9-32. A later hidden inject
            // channel (P9-34) may deliver action notices invisibly.
            if (action.kind === "prompt") {
              const binding = ctx.sessions.binding(props.sessionId);
              if (!binding) throw new Error("This session is no longer available.");
              const result = await binding.session.prompt(
                [{ type: "text", text: action.text }],
                "queue",
              );
              if (!result.ok) {
                throw new Error(result.error?.message ?? "The host rejected the action.");
              }
            } else {
              // P9-34: notify the model through the hidden inject channel
              // (server remote iui.injectAction), never through a user
              // prompt. Best-effort: the action already executed locally.
              // Reading ctx.remote for an unregistered namespace can throw,
              // so the lookup stays inside the try.
              try {
                if (iuiRemote) {
                  const injectResult = await iuiRemote.injectAction({
                    sessionId: props.sessionId,
                    text: formatIuiActionMessage(action),
                  });
                  console.debug("[iui] injectAction result", JSON.stringify(injectResult)?.slice(0, 800));
                } else {
                  console.warn("[iui] remote.iui namespace unavailable; action notice skipped");
                }
              } catch (error) {
                console.warn("[iui] injectAction failed", error);
              }
            }
            setSendError(null);
          } catch (error) {
            setSendError(errorMessage(error));
          }
        },
      });
      hostRef.current = host;
      const wrapper = container.parentElement ?? container;
      sessionViews.mount(props.sessionId, wrapper);
      const syncTheme = () => host.ui.setTheme("inherit");
      syncTheme();
      const observer = new MutationObserver(syncTheme);
      const options: MutationObserverInit = {
        attributes: true,
        attributeFilter: ["class", "data-theme", "data-ds-dark-theme"],
      };
      observer.observe(document.documentElement, options);
      if (document.body) observer.observe(document.body, options);
      return () => {
        observer.disconnect();
        sessionViews.unmount(props.sessionId, wrapper);
        host.destroy();
        hostRef.current = null;
      };
    }, [props.callId, props.sessionId]);

    // biome-ignore lint/correctness/useExhaustiveDependencies: serialized payload keys are the intended deps
    React.useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      if (payload.ops !== null && payload.ops.length > 0) {
        try {
          host.show(payload.ops);
          setRenderError(null);
        } catch (error) {
          setRenderError(errorMessage(error));
        }
      } else if (payload.issues.length > 0) {
        setRenderError(payload.issues.join("; "));
      }
    }, [opsKey, issuesKey]);

    const hasOps = payload.ops !== null && payload.ops.length > 0;
    const status =
      props.phase === "preparing"
        ? "Preparing interface…"
        : !hasOps
          ? renderError ?? "No renderable interface."
          : null;
    const error = sendError ?? (hasOps ? renderError : null);

    return React.createElement(
      "div",
      { className: "iui-dsh-tool", "data-iui-phase": props.phase },
      React.createElement("div", { ref: mountRef, className: "iui-dsh-mount" }),
      status
        ? React.createElement("div", { className: "iui-dsh-status", role: "status" }, status)
        : null,
      error
        ? React.createElement("div", { className: "iui-dsh-error", role: "status" }, error)
        : null,
    );
  };
}

/**
 * Hidden-channel bridge (P9-34). The remote.iui namespace appears only
 * after the server half of this package registers its service, so the
 * client injects it dynamically (the sidechat pattern) instead of listing
 * it in the static inject array, which would gate the whole toolview.
 * Accessing ctx.remote without this inject throws in the host runtime.
 */
let iuiRemote: {
  injectAction(request: { sessionId: string; text: string }): Promise<unknown>;
} | null = null;

/**
 * Hand-authored Typert contribution for the iui namespace (P9-34). Host
 * plugins normally generate this from the server service; the strict
 * generated codecs are unnecessary here, so both directions use the
 * src-json codec, which the host validation accepts as-is.
 */
const identityCodec = (typeSymbol: string, jsonSchema: Record<string, unknown>) => ({
  mode: "strict" as const,
  typeSymbol,
  create: () => ({ parse: (value: unknown) => value }),
  jsonSchema,
});

const IUI_REMOTE_CONTRIBUTION = {
  package: "@intelligent-ui/dsh",
  descriptors: [
    {
      id: "@intelligent-ui/dsh#iui/injectAction",
      service: "iui",
      namespace: "iui",
      method: "injectAction",
      invocation: { kind: "direct" as const },
      parameters: [
        {
          name: "request",
          wire: "request",
          source: "json" as const,
          codec: identityCodec("@intelligent-ui/dsh#iui/injectAction/request", {
            type: "object",
            properties: {
              sessionId: { type: "string" },
              text: { type: "string" },
            },
            required: ["sessionId", "text"],
          }),
        },
      ],
      result: identityCodec("@intelligent-ui/dsh#iui/injectAction/result", {
        type: "object",
        properties: { injected: { type: "boolean" } },
        required: ["injected"],
      }),
    },
  ],
};

export function apply(ctx: Context): void {
  ctx.effect(() => installStyles(), "intelligent-ui: styles");
  const injectFn = (
    ctx as unknown as {
      inject?: (
        deps: string[],
        callback: (scope: Context) => (() => void) | void,
      ) => () => void;
    }
  ).inject;
  const remoteRoot = (
    ctx as unknown as {
      remote?: { $mount?: (contribution: unknown) => Promise<() => Promise<void>> };
    }
  ).remote;
  if (typeof remoteRoot?.$mount === "function") {
    void remoteRoot
      .$mount(IUI_REMOTE_CONTRIBUTION)
      .catch((error: unknown) => console.warn("[iui] remote mount failed", error));
  }
  if (typeof injectFn === "function") {
    ctx.effect(
      () =>
        injectFn.call(ctx, ["remote.iui"], (scope) => {
          const remote = (
            scope as unknown as {
              remote?: {
                iui?: {
                  injectAction(request: {
                    sessionId: string;
                    text: string;
                  }): Promise<unknown>;
                };
              };
            }
          ).remote?.iui;
          iuiRemote = remote ?? null;
          return () => {
            iuiRemote = null;
          };
        }),
      "intelligent-ui: hidden action channel bridge (P9-34)",
    );
  }
  installPassLifecycleCleanup(ctx as EventContext, clearPassHost);
  ctx.effect(
    () => () => {
      void clearPassHost().catch(() => {});
    },
    "intelligent-ui: clear pass state on unload",
  );
  ctx.slots.inject("tool.call.toolview", () =>
    ctx.slots.register(
      { name: "tool.call.toolview", key: TOOL_NAME },
      createToolView(ctx),
    ),
  );
}
