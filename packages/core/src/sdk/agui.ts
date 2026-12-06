import type { Op } from "../iui/protocol";
import type { IuiActionEnvelope } from "./agent";

/**
 * Minimal AG-UI 1.0 event adapter (P9-02, mainline item 1).
 * Maps IUI ops onto the standard AG-UI event names so any AG-UI frontend
 * (CopilotKit, reference client, framework integrations) can transport an
 * Intelligent UI answer. Interrupt/resume carries the human-approval
 * round trip in the standard shape; grant policy stays in the action
 * runtime (P9-15), this module only moves events.
 */
export interface AguiEvent {
  type: string;
  threadId?: string;
  runId?: string;
  messageId?: string;
  toolCallId?: string;
  toolCallName?: string;
  delta?: string | Array<{ op: string; path: string; value?: unknown }>;
  role?: string;
  content?: unknown;
  result?: unknown;
  outcome?: string;
  snapshot?: unknown;
  name?: string;
  value?: unknown;
  [key: string]: unknown;
}

export interface AguiRunOptions {
  threadId: string;
  runId: string;
  /** stable message id for streamed text (default derived from runId) */
  messageId?: string;
  /** named surface target beyond the chat bubble (P9-12), e.g. "page:hero" */
  surfaceTarget?: string;
}

function pointerPath(id: string, path: string): string {
  return `/${id}/${path.split(".").join("/")}`;
}

export function opsToAguiEvents(ops: Op[], options: AguiRunOptions): AguiEvent[] {
  const { threadId, runId } = options;
  const messageId = options.messageId ?? `msg-${runId}`;
  const events: AguiEvent[] = [{ type: "RUN_STARTED", threadId, runId }];
  let textOpen = false;
  let finished = false;

  const openText = () => {
    if (!textOpen) {
      events.push({ type: "TEXT_MESSAGE_START", threadId, runId, messageId, role: "assistant" });
      textOpen = true;
    }
  };
  const closeText = () => {
    if (textOpen) {
      events.push({ type: "TEXT_MESSAGE_END", threadId, runId, messageId });
      textOpen = false;
    }
  };
  const toolCall = (name: string, args: unknown, id: string) => {
    const toolCallId = `tc-${id}`;
    if (options.surfaceTarget && args && typeof args === "object" && !Array.isArray(args)) {
      args = { ...(args as Record<string, unknown>), target: options.surfaceTarget };
    }
    events.push({ type: "TOOL_CALL_START", threadId, runId, toolCallId, toolCallName: name, parentMessageId: messageId });
    events.push({ type: "TOOL_CALL_ARGS", threadId, runId, toolCallId, delta: JSON.stringify(args) });
    events.push({ type: "TOOL_CALL_END", threadId, runId, toolCallId });
    events.push({
      type: "TOOL_CALL_RESULT", threadId, runId, messageId, toolCallId,
      role: "tool", content: [{ type: "text", text: JSON.stringify(args) }],
    });
  };

  for (const op of ops) {
    switch (op.t) {
      case "answer": {
        const { t: _t, ...envelope } = op as unknown as Record<string, unknown>;
        events.push({ type: "STATE_SNAPSHOT", threadId, runId, snapshot: { envelope } });
        break;
      }
      case "p": {
        closeText();
        const lvl = op.lvl ?? 0;
        if (lvl > 0) {
          openText();
          events.push({ type: "TEXT_MESSAGE_CONTENT", threadId, runId, messageId, delta: `${"#".repeat(lvl)} ` });
        }
        break;
      }
      case "md":
        openText();
        events.push({ type: "TEXT_MESSAGE_CONTENT", threadId, runId, messageId, delta: op.v });
        break;
      case "table":
        closeText();
        toolCall("table", { id: op.id, head: op.head, rows: op.rows }, op.id ?? `table-${events.length}`);
        break;
      case "comp":
        closeText();
        toolCall(op.type, { id: op.id, props: op.props }, op.id);
        break;
      case "set":
        events.push({
          type: "STATE_DELTA", threadId, runId,
          delta: [{ op: "replace", path: pointerPath(op.id, op.path), value: op.v }],
        });
        break;
      case "del":
        events.push({
          type: "STATE_DELTA", threadId, runId,
          delta: [{ op: "remove", path: `/${op.id}` }],
        } as AguiEvent);
        break;
      case "ask":
        closeText();
        toolCall("chips", { suggestions: op.v }, `ask-${events.length}`);
        break;
      case "done":
        closeText();
        events.push({ type: "RUN_FINISHED", threadId, runId, outcome: "success" });
        finished = true;
        break;
      case "model":
      default:
        break;
    }
  }
  if (!finished) {
    closeText();
    events.push({ type: "RUN_FINISHED", threadId, runId, outcome: "success" });
  }
  return events;
}

/** RUN_FINISHED with the standard interrupt outcome (waits for resume). */
export function aguiInterruptEvent(options: {
  threadId: string;
  runId: string;
  action: unknown;
  reason?: string;
}): AguiEvent {
  return {
    type: "RUN_FINISHED",
    threadId: options.threadId,
    runId: options.runId,
    outcome: "interrupt",
    interrupt: { action: options.action, reason: options.reason ?? "confirmation_required" },
  } as AguiEvent;
}

/** Serialize an action envelope as an AG-UI resume payload. */
export function actionToAguiResume(envelope: IuiActionEnvelope): Record<string, unknown> {
  const resume: Record<string, unknown> = { action: envelope.action };
  if (envelope.blockId) resume.blockId = envelope.blockId;
  if (envelope.blockType) resume.blockType = envelope.blockType;
  if (envelope.answerId) resume.answerId = envelope.answerId;
  if (envelope.payload) resume.payload = envelope.payload;
  return resume;
}

/** Parse an AG-UI resume payload back into an action envelope. */
export function parseAguiResume(resume: unknown): IuiActionEnvelope | null {
  if (!resume || typeof resume !== "object" || Array.isArray(resume)) return null;
  const record = resume as Record<string, unknown>;
  const inner =
    record.action && typeof record.action === "object" && !Array.isArray(record.action)
      ? (record.action as Record<string, unknown>)
      : record.payload && typeof record.payload === "object" && !Array.isArray(record.payload) && typeof record.action === "string"
        ? record
        : record;
  if (typeof inner.action !== "string" || !inner.action) return null;
  const envelope: IuiActionEnvelope = { action: inner.action };
  if (typeof inner.blockId === "string") envelope.blockId = inner.blockId;
  if (typeof inner.blockType === "string") envelope.blockType = inner.blockType;
  if (typeof inner.answerId === "string") envelope.answerId = inner.answerId;
  const payload = inner.payload;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    envelope.payload = payload as Record<string, unknown>;
  }
  return envelope;
}
