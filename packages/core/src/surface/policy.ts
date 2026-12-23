import { allowedSandboxProfiles, findExtensionCapability } from "./host.js";
import type { SandboxProfile, SurfaceHost } from "./types.js";

export type SurfaceRepresentation = "markdown" | "core" | "extension" | "sandbox";

export interface RepresentationInput {
  /** The answer needs controls, inputs, or other interaction. */
  interactive?: boolean;
  /** The answer needs structured layout beyond prose and tables. */
  structured?: boolean;
  /** A host extension is required for this answer. */
  needsExtension?: string;
  /** A self-contained visual or simulation needs L3 isolation. */
  needsSandbox?: boolean;
  sandboxProfile?: SandboxProfile;
  host?: SurfaceHost;
}

export interface RepresentationChoice {
  representation: SurfaceRepresentation;
  reason: string;
  /** Host must provide this capability; otherwise the fallback applies. */
  requires?: { kind: "extension"; name: string } | { kind: "sandbox"; profile: SandboxProfile };
  fallback?: "markdown" | "core";
}

export const REPRESENTATION_POLICY = `Representation policy (prefer the lowest layer that works):
L0 Markdown: prose, headings, lists, quotes, code, links, simple tables. Use for any answer that needs no interaction or host UI.
L1 Core: the 16 primitives plus Show and Each for interactive or structured answers. Use default styles; do not add CSS.
L2 Host extension: only a component declared by the host in its capability contract. If it is not listed, do not use it.
L3 Sandbox: only when the host enables the requested profile. Use for a self-contained visual, chart, or simulation, never for personal data, forms, or host actions. Always give title and fallback.`;

/**
 * Deterministic layer choice shared by prompts, host docs, and tests.
 * Requested capabilities that the host does not grant fall back to the best
 * available core layer instead of being silently invented.
 */
export function chooseRepresentation(input: RepresentationInput): RepresentationChoice {
  const host = input.host ?? {};
  let unavailable: string | undefined;
  if (input.needsSandbox) {
    const profile = input.sandboxProfile ?? "visual";
    if (allowedSandboxProfiles(host).includes(profile)) {
      return {
        representation: "sandbox",
        reason: `The host enables the "${profile}" sandbox profile for self-contained content.`,
        requires: { kind: "sandbox", profile },
      };
    }
    unavailable = `Sandbox profile "${profile}" is not enabled by the host.`;
  }
  if (input.needsExtension) {
    if (findExtensionCapability(host, input.needsExtension)) {
      return {
        representation: "extension",
        reason: `The host declares extension "${input.needsExtension}".`,
        requires: { kind: "extension", name: input.needsExtension },
      };
    }
    const fallback = input.interactive || input.structured ? "core" : "markdown";
    return {
      representation: fallback,
      reason: `Extension "${input.needsExtension}" is not declared by the host.`,
      fallback,
    };
  }
  if (input.interactive || input.structured) {
    return {
      representation: "core",
      reason: unavailable ?? "The answer needs structured or interactive core components.",
      ...(unavailable ? { fallback: "core" as const } : {}),
    };
  }
  return {
    representation: "markdown",
    reason: unavailable ?? "The answer is prose, lists, links, or a simple table.",
    ...(unavailable ? { fallback: "markdown" as const } : {}),
  };
}

export type AnswerTask = "explain" | "compare" | "calculate" | "explore" | "collect";

export interface AnswerSignals {
  task: AnswerTask;
  /** True when changing inputs or inspecting details improves the task. */
  interactionUseful?: boolean;
  /** Number of fields the user needs to supply together. */
  inputFields?: number;
  /** The host needs a layout beyond a simple Markdown table. */
  customLayout?: boolean;
  needsExtension?: string;
  needsSandbox?: boolean;
  sandboxProfile?: SandboxProfile;
  host?: SurfaceHost;
}

/**
 * Select a representation from explicit task signals supplied by the host.
 * This is a deterministic baseline for evaluation, not a natural-language classifier.
 */
export function recommendRepresentation(signals: AnswerSignals): RepresentationChoice {
  const collect = signals.task === "collect" && (signals.inputFields ?? 0) > 1;
  const interactive = signals.interactionUseful === true || collect;
  const choice = chooseRepresentation({
    interactive,
    structured: signals.customLayout === true,
    needsExtension: signals.needsExtension,
    needsSandbox: signals.needsSandbox,
    sandboxProfile: signals.sandboxProfile,
    host: signals.host,
  });
  if (choice.requires || choice.fallback) return choice;
  return {
    ...choice,
    reason: interactive
      ? "The task benefits from changing or collecting inputs in place."
      : signals.customLayout
        ? "The task needs a structured layout beyond a simple table."
        : "A text answer or Markdown table can express the result.",
  };
}
