import type { HostCapabilityManifest } from "@intelligent-ui/core";

/**
 * Capabilities the DSH adapter is allowed to expose to the model.
 *
 * The list is deliberately small and contains only read-only or reversible
 * actions. DSH verifies travel-pass signatures in the host controller and can
 * read issuer feeds; it has no Wallet writer, notification channel, or calendar
 * writer in the web profile, so those capabilities stay false. A reversible
 * action must opt into confirmation; the client checks this flag before sending
 * the action back to the session.
 */
export const DSH_MANIFEST: HostCapabilityManifest = {
  schemaVersion: "1.0",
  hostId: "dsh",
  hostVersion: "0.2.2",
  locale: "en-US",
  timeZone: "UTC",
  capabilities: {
    canNotify: false,
    canPersist: true,
    canOpenWallet: false,
    canVerifyPass: true,
    canWriteCalendar: false,
    canDeepLink: true,
  },
  actions: [
    {
      name: "copy_text",
      description: "Copy the selected text to the clipboard.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          text: { type: "string", minLength: 1, maxLength: 20_000 },
        },
        required: ["text"],
        additionalProperties: false,
      },
    },
    {
      name: "open_link",
      description: "Open an https link in the user's browser.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          url: { type: "string", pattern: "^https://" },
        },
        required: ["url"],
        additionalProperties: false,
      },
    },
    {
      name: "show_code",
      description: "Open the scannable code for a travel pass when the host allows presentation.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          credentialId: { type: "string", minLength: 1, maxLength: 160 },
        },
        required: ["credentialId"],
        additionalProperties: false,
      },
    },
    {
      name: "refresh",
      description: "Refresh a travel pass from its issuer and re-verify the signature.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 15_000,
      argsSchema: {
        type: "object",
        properties: {
          credentialId: { type: "string", minLength: 1, maxLength: 160 },
        },
        required: ["credentialId"],
        additionalProperties: false,
      },
    },
    {
      name: "request_verification",
      description: "Ask the host to verify a travel pass signature and freshness again.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 15_000,
      argsSchema: {
        type: "object",
        properties: {
          credentialId: { type: "string", minLength: 1, maxLength: 160 },
        },
        required: ["credentialId"],
        additionalProperties: false,
      },
    },
    {
      name: "open_issuer_link",
      description: "Open the issuer's https information page in the user's browser.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          url: { type: "string", pattern: "^https://" },
        },
        required: ["url"],
        additionalProperties: false,
      },
    },
    {
      name: "save_note",
      description: "Save the selected summary as a note in the current workspace.",
      risk: "reversible",
      requiresConfirmation: true,
      idempotent: true,
      compensation: "reversible",
      timeoutMs: 15_000,
      argsSchema: {
        type: "object",
        properties: {
          title: { type: "string", minLength: 1, maxLength: 200 },
          body: { type: "string", minLength: 1, maxLength: 20_000 },
        },
        required: ["title", "body"],
        additionalProperties: false,
      },
    },
    {
      name: "show_task",
      description: "Focus or open the host details for a Day plan task.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          taskId: { type: "string", minLength: 1, maxLength: 160 },
        },
        required: ["taskId"],
        additionalProperties: false,
      },
    },
    {
      name: "complete_task",
      description: "Mark a Day plan task complete in the host task store.",
      risk: "reversible",
      requiresConfirmation: true,
      idempotent: true,
      compensation: "reversible",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          taskId: { type: "string", minLength: 1, maxLength: 160 },
        },
        required: ["taskId"],
        additionalProperties: false,
      },
    },
    {
      name: "open_calendar",
      description: "Open the host calendar around a Day plan task or reminder.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          taskId: { type: "string", minLength: 1, maxLength: 160 },
          reminderAt: { type: "string", minLength: 1, maxLength: 64 },
        },
        additionalProperties: false,
      },
    },
    {
      name: "set_reminder",
      description: "Change the host reminder time for a Day plan task.",
      risk: "reversible",
      requiresConfirmation: true,
      idempotent: true,
      compensation: "reversible",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          taskId: { type: "string", minLength: 1, maxLength: 160 },
          reminderAt: { type: "string", minLength: 1, maxLength: 64 },
        },
        required: ["taskId", "reminderAt"],
        additionalProperties: false,
      },
    },
    {
      name: "request_notification",
      description: "Ask the host to schedule a notification for a Day plan task.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          taskId: { type: "string", minLength: 1, maxLength: 160 },
        },
        required: ["taskId"],
        additionalProperties: false,
      },
    },
    {
      name: "host_conflict_report",
      description: "Report a Day plan host-side state conflict to the user.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5_000,
      argsSchema: {
        type: "object",
        properties: {
          taskId: { type: "string", minLength: 1, maxLength: 160 },
          reason: { type: "string", minLength: 1, maxLength: 200 },
        },
        required: ["taskId", "reason"],
        additionalProperties: false,
      },
    },
  ],
};

/** The only risk levels DSH may declare. */
export const DSH_ALLOWED_RISKS = new Set(["read", "reversible"]);

export function dshAction(name: string) {
  return DSH_MANIFEST.actions.find((action) => action.name === name) ?? null;
}

/**
 * Local-only block events in DSH. Tab and step selections are view state
 * the card handles itself. Map filter stays local through the conditional
 * forwarding rule below. Kept exported for callers that enumerate local
 * view events.
 */
export const DSH_LOCAL_EVENTS = new Set(["select", "step", "view", "change", "copy", "flip"]);

/**
 * Forwarding policy (P9-32, default-deny). Only manifest-declared actions
 * and a filterBar filter reach the host action handler. Form submit stays in
 * the card: the CTA also emits a plain prompt, which is the single
 * user-visible message. Unknown events are never forwarded, so a new core
 * event cannot leak its envelope into the transcript.
 */
export function dshForwardBlockEvent(name: string, blockType?: string): boolean {
  if (name === "filter") return blockType === "filterBar";
  return dshAction(name) !== null;
}

/** Plain user text for a filterBar submission. Never contains an action envelope. */
export function dshFilterPrompt(payload?: Record<string, unknown>): string {
  const query =
    typeof payload?.query === "string" ? payload.query.trim().slice(0, 200) : "";
  const rawFilters =
    payload?.filters &&
    typeof payload.filters === "object" &&
    !Array.isArray(payload.filters)
      ? (payload.filters as Record<string, unknown>)
      : {};
  const parts = query ? [query] : [];
  for (const [key, value] of Object.entries(rawFilters).slice(0, 4)) {
    if (typeof value !== "string" || !value.trim()) continue;
    parts.push(`${key.slice(0, 40)}: ${value.trim().slice(0, 80)}`);
  }
  return parts.length ? `Search: ${parts.join(" · ")}` : "Search: all results";
}
