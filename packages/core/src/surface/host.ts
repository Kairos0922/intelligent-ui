import { safeResolvedImageUrl, safeSurfaceUrl } from "./safety.js";
import type {
  ActionCapability,
  ExtensionCapability,
  JsonSchema,
  LinkCapability,
  SandboxProfile,
  SurfaceActionIntent,
  SurfaceHost,
  SurfaceMessages,
} from "./types.js";
import { DEFAULT_SURFACE_MESSAGES } from "./types.js";

export interface ActionCheckInput {
  name: string;
  args: Record<string, unknown>;
  host: SurfaceHost;
  hasHandler: boolean;
}

export type ActionCheckResult =
  { ok: true; intent: SurfaceActionIntent } | { ok: false; message: string };

export function resolveMessages(host: SurfaceHost): SurfaceMessages {
  return { ...DEFAULT_SURFACE_MESSAGES, ...(host.messages ?? {}) };
}

export function findActionCapability(
  host: SurfaceHost,
  name: string,
): ActionCapability | undefined {
  return host.capabilities?.actions?.find((action) => action.name === name);
}

export function findExtensionCapability(
  host: SurfaceHost,
  name: string,
): ExtensionCapability | undefined {
  return host.capabilities?.extensions?.find((extension) => extension.name === name);
}

export function allowedSandboxProfiles(host: SurfaceHost): SandboxProfile[] {
  const sandbox = host.capabilities?.sandbox;
  if (!sandbox) return [];
  if (sandbox === true) return ["visual", "interactive"];
  const requested = sandbox.profiles ?? [];
  const allowed: SandboxProfile[] = [];
  if (requested.includes("visual")) allowed.push("visual");
  if (requested.includes("interactive")) allowed.push("interactive");
  return allowed;
}

/**
 * Resolve an Image src under host ownership. Without a host resolver only
 * inline raster data URLs are accepted, so model output cannot trigger
 * arbitrary network requests.
 */
export function resolveHostImageSource(host: SurfaceHost, raw: unknown): string | null {
  const images = host.capabilities?.images;
  if (images === false) return null;
  if (images && typeof images === "object" && typeof images.resolve === "function") {
    if (typeof raw !== "string") return null;
    try {
      return safeResolvedImageUrl(images.resolve(raw));
    } catch {
      return null;
    }
  }
  return safeSurfaceUrl(raw, "image");
}

export interface HostLinkPolicy {
  allow(url: string): boolean;
  open?: (url: string) => void;
}

/** Normalize the host link capability. Exceptions never widen the policy. */
export function resolveHostLinkPolicy(host: SurfaceHost): HostLinkPolicy {
  const links: LinkCapability | boolean | undefined = host.capabilities?.links;
  if (links === false) return { allow: () => false };
  if (!links || links === true) return { allow: () => true };
  return {
    allow: (url) => {
      try {
        return links.allow ? links.allow(url) : true;
      } catch {
        return false;
      }
    },
    open:
      typeof links.open === "function"
        ? (url) => {
            try {
              links.open?.(url);
            } catch {
              // Host navigation handlers must not break rendering.
            }
          }
        : undefined,
  };
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function typeMatches(type: NonNullable<JsonSchema["type"]>, value: unknown): boolean {
  const types = Array.isArray(type) ? type : [type];
  return types.some((item) => {
    switch (item) {
      case "object":
        return isPlainRecord(value);
      case "array":
        return Array.isArray(value);
      case "string":
        return typeof value === "string";
      case "number":
        return typeof value === "number" && Number.isFinite(value);
      case "integer":
        return typeof value === "number" && Number.isInteger(value);
      case "boolean":
        return typeof value === "boolean";
      case "null":
        return value === null;
      default:
        return false;
    }
  });
}

/**
 * Small JSON Schema subset for host action args and extension props.
 * Returns human-readable issues; an empty array means valid.
 */
export function validateJsonSchema(
  schema: JsonSchema,
  value: unknown,
  path = "$",
  depth = 0,
): string[] {
  if (depth > 32) return [`${path}: schema is too deep`];
  const issues: string[] = [];
  if (schema.type && !typeMatches(schema.type, value)) {
    issues.push(
      `${path}: expected ${Array.isArray(schema.type) ? schema.type.join(" or ") : schema.type}`,
    );
    return issues;
  }
  if (schema.enum && !schema.enum.some((item) => Object.is(item, value))) {
    issues.push(`${path}: value is not one of the allowed values`);
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      issues.push(`${path}: shorter than ${schema.minLength} characters`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      issues.push(`${path}: longer than ${schema.maxLength} characters`);
    }
    if (schema.pattern) {
      try {
        if (!new RegExp(schema.pattern).test(value)) {
          issues.push(`${path}: does not match the required pattern`);
        }
      } catch {
        issues.push(`${path}: schema pattern is invalid`);
      }
    }
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      issues.push(`${path}: below ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      issues.push(`${path}: above ${schema.maximum}`);
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      issues.push(`${path}: fewer than ${schema.minItems} items`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      issues.push(`${path}: more than ${schema.maxItems} items`);
    }
    if (schema.items) {
      value.forEach((item, index) => {
        issues.push(
          ...validateJsonSchema(schema.items as JsonSchema, item, `${path}[${index}]`, depth + 1),
        );
      });
    }
  }
  if (isPlainRecord(value)) {
    const properties = schema.properties ?? {};
    for (const required of schema.required ?? []) {
      if (!Object.hasOwn(value, required)) issues.push(`${path}.${required}: required`);
    }
    for (const [key, item] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) {
        issues.push(
          ...validateJsonSchema(properties[key] as JsonSchema, item, `${path}.${key}`, depth + 1),
        );
        continue;
      }
      if (schema.additionalProperties === false) {
        issues.push(`${path}.${key}: additional properties are not allowed`);
      } else if (typeof schema.additionalProperties === "object") {
        issues.push(
          ...validateJsonSchema(schema.additionalProperties, item, `${path}.${key}`, depth + 1),
        );
      }
    }
  }
  return issues;
}

/**
 * Check one action proposal against the host manifest. The SDK never executes
 * the action: a valid proposal becomes one intent delivered to host.onAction.
 */
export function checkSurfaceAction(input: ActionCheckInput): ActionCheckResult {
  const { name, args, host, hasHandler } = input;
  if (!name.trim()) return { ok: false, message: "Action name is required." };
  if (!hasHandler) {
    return {
      ok: false,
      message: `Action "${name}" was not proposed because no host handler is set.`,
    };
  }
  const capability = findActionCapability(host, name);
  if (!capability) {
    return { ok: false, message: `Action "${name}" is not declared by the host.` };
  }
  if ((capability.risk ?? "reversible") === "irreversible") {
    return {
      ok: false,
      message: `Action "${name}" is irreversible and cannot be proposed from a surface.`,
    };
  }
  if (!isPlainRecord(args)) {
    return { ok: false, message: `Action "${name}" arguments must be an object.` };
  }
  if (capability.argsSchema) {
    const issues = validateJsonSchema(capability.argsSchema, args, "args");
    if (issues.length > 0) {
      return {
        ok: false,
        message: `Action "${name}" has invalid arguments: ${issues[0] ?? "schema mismatch"}`,
      };
    }
  }
  return { ok: true, intent: { name, args: { ...args } } };
}

export interface HostHealthIssue {
  code: string;
  message: string;
}

/** Optional deterministic check for host capability declarations. */
export function validateHostCapabilities(host: SurfaceHost): HostHealthIssue[] {
  const issues: HostHealthIssue[] = [];
  const actionNames = new Set<string>();
  for (const action of host.capabilities?.actions ?? []) {
    if (!action.name.trim())
      issues.push({ code: "invalid-action", message: "Action name is empty" });
    if (actionNames.has(action.name)) {
      issues.push({ code: "duplicate-action", message: `Duplicate action "${action.name}"` });
    }
    actionNames.add(action.name);
  }
  const extensionNames = new Set<string>();
  for (const extension of host.capabilities?.extensions ?? []) {
    if (!extension.name.trim()) {
      issues.push({ code: "invalid-extension", message: "Extension name is empty" });
    }
    if (extensionNames.has(extension.name)) {
      issues.push({
        code: "duplicate-extension",
        message: `Duplicate extension "${extension.name}"`,
      });
    }
    extensionNames.add(extension.name);
  }
  return issues;
}
