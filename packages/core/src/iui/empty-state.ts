import {
  findAction,
  isPlainObject,
  validateJsonSchema,
  type ContractIssue,
  type EmptyStateReason,
} from "./contracts";
import { h } from "./dom";
import type { Ctx } from "./registry";
import { safeText } from "./security";

/**
 * Render one empty-state message and at most one host-owned next action
 * (P9-62). The resolver is host configuration, never model output. An action
 * is shown only when the host manifest declares its name and its arguments
 * pass the descriptor schema.
 */
export function emptyStateNode(
  block: HTMLElement,
  ctx: Ctx,
  reason: EmptyStateReason,
  fallbackMessage: string,
  extraClass = "",
): HTMLElement {
  const blockType = block.dataset.block ?? "";
  const blockId = block.dataset.blockId;
  const resolved = ctx.resolveEmptyState?.({
    blockType,
    reason,
    ...(blockId ? { blockId } : {}),
  });
  const message = safeText(resolved?.message, 280).trim() || fallbackMessage;
  const wrap = h("div", {
    class: ["iui-empty", extraClass].filter(Boolean).join(" "),
    "data-iui-empty": reason,
  });
  wrap.append(h("p", { class: "iui-empty-message", text: message }));

  const candidate = resolved?.action;
  if (!candidate || typeof candidate !== "object") return wrap;

  const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
  const label = safeText(candidate.label, 80).trim();
  const descriptor = name ? findAction(ctx.capabilities, name) : null;
  if (!descriptor || !label) return wrap;

  const hasArgs = candidate.args !== undefined;
  const args = hasArgs && isPlainObject(candidate.args) ? candidate.args : undefined;
  const issues: ContractIssue[] = [];
  if (hasArgs && !args) {
    issues.push({ path: "args", message: "args must be an object", code: "invalid_args" });
  } else {
    validateJsonSchema(descriptor.argsSchema, args ?? {}, "args", issues);
  }
  if (issues.length) return wrap;

  const button = h("button", {
    type: "button",
    class: "iui-cta iui-empty-action",
    text: label,
    "data-action-name": descriptor.name,
    "data-risk": descriptor.risk,
  });
  if (descriptor.requiresConfirmation || descriptor.risk === "irreversible") {
    button.dataset.confirm = "true";
  }
  button.addEventListener("click", () => {
    const detail: Record<string, unknown> = { ...(args ?? {}) };
    delete detail.blockId;
    delete detail.blockType;
    ctx.emit?.(descriptor.name, detail);
  });
  wrap.append(button);
  return wrap;
}
