import type {
  ActionCapability,
  HostCapabilities,
  SandboxProfile,
} from "@intelligent-ui/core";

export const DSH_TOOL_NAME = "render_surface";

export const DSH_ACTIONS: readonly ActionCapability[] = [
  {
    name: "copy_text",
    description: "Copy plain text to the user's clipboard.",
    risk: "read",
    argsSchema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "The text to copy.",
          minLength: 1,
          maxLength: 20_000,
        },
      },
      required: ["text"],
      additionalProperties: false,
    },
  },
  {
    name: "open_link",
    description: "Open an https URL in a new browser tab.",
    risk: "read",
    argsSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "An absolute https URL.",
          pattern: "^https://",
        },
      },
      required: ["url"],
      additionalProperties: false,
    },
  },
];

/**
 * L3 sandbox profiles are deliberately disabled for DSH: a browser iframe is
 * not a complete egress boundary, and DSH has no host-level network isolation
 * for sandbox frames yet.
 */
export const DSH_SANDBOX_PROFILES: readonly SandboxProfile[] = [];

export function isAllowedDshLinkUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export const DSH_CAPABILITIES: HostCapabilities = {
  actions: DSH_ACTIONS,
};
