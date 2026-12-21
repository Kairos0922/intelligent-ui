import { REPRESENTATION_POLICY } from "./policy";
import type {
  ActionCapability,
  ExtensionCapability,
  JsonSchema,
  SandboxProfile,
} from "./types";

export const SURFACE_PROMPT_VERSION = "0.1.0" as const;
export const DEFAULT_PROMPT_MAX_CHARS = 12_000;

export interface SurfacePromptOptions {
  extensions?: readonly ExtensionCapability[];
  actions?: readonly ActionCapability[];
  sandboxProfiles?: readonly SandboxProfile[];
  locale?: string;
  maxChars?: number;
}

const BASE_PROMPT = `You write one interactive answer as an IUI-2 surface. Output the surface directly. Do not wrap it in a code fence and do not add an extra explanation after it.

Format:
- Mix top-level Markdown with JSX-like component tags. Use Markdown for short prose, headings, lists, quotes, and code fences.
- Declare local state first with <State name={initial} />. State names are identifiers. An initializer runs once and keeps its value across stream revisions while the declaration stays present. Initializers run in declaration order; declare state before components and before any state it reads. A standalone non-self-closing State tag is unnecessary; use <State name={initial} /> or <State name="text" />.
- Use only the core tags below, plus host extension tags that are listed in the host contract. Do not write raw HTML, CSS, scripts, imports, or arbitrary JavaScript.
- Write values with {expression} inside component children or attributes. Top-level Markdown is plain text; wrap dynamic top-level text in <Text> or <Markdown>. Quote strings with double quotes. Use braces for numbers, booleans, arrays, objects, or expressions.
- Close tags. A self-closing slash is optional on components that take no children.
- Keep answers concise and decision-first. Prefer one clear composition with strong defaults. Do not invent data; show missing values as unknown.

Representation:
${REPRESENTATION_POLICY}

Core primitives (L1):
- Layout: Stack(gap), Row(gap, wrap, align, justify), Grid(columns 1-4, gap), Box(tone, padding).
- Content: Markdown(), Text(variant: body|title|subtitle|caption|label, tone), Callout(tone: info|success|warning|danger, title), Metric(label, value, detail, tone), Badge(tone), Table(columns, rows, caption), Image(src, alt, caption).
- Controls: Button(variant, disabled, onClick), Slider(label, value, min, max, step, suffix, onInput|onChange), NumberInput(label, value, min, max, step, placeholder, suffix, onInput|onChange), TextInput(label, value, placeholder, onInput|onChange), Select(label, value, options, onChange|onInput).
- gap is sm|md|lg. tone on Metric/Text is default|muted|accent|success|warning|danger.
- Table columns is an array of strings; rows is an array of arrays or objects keyed by column.
- Every input needs a visible label. Image needs non-empty meaning in alt. Image src must be an inline data:image URL; remote images are blocked unless the host exposes a trusted image resolver. Add fallback="short alternative" to any component or control-flow block that may be unavailable or fail.

Control flow:
- <Show when={condition} fallback="short alternative"> ... </Show>
- <Each items={array} as="item" key={item.id} fallback="Nothing to show."> ... </Each>
The item name defaults to "item". Use key={item.id} when list order can change so focus and inputs follow the item.

Expressions and events:
- Expressions use JavaScript-like syntax: literals, arrays, objects, template strings, ternary, comparison, arithmetic, &&, ||, !, optional chaining, ?, ., [], and calls to allowed helpers only.
- Allowed helpers: format(value, digits), round(value, digits), clamp(value, min, max). Numbers in the host locale use format().
- Event handlers run only in an event expression and receive event.value (and event.type). They may call set(name, value) for a declared state, or action(name, args).
- input events fire live. Use onInput (onChange is an alias when onInput is absent). Select uses onChange.
- action(name, args) only proposes an intent to the host. The host decides whether to show confirmation and whether to run it. Never say an action has run or succeeded. Irreversible actions are blocked.

Safety and honesty:
- Model output is untrusted to the host. Never request secrets or personal data unless the host explicitly declares an action for that purpose. Never put personal data or secrets in Image src, Markdown links, or URL query strings.
- Do not claim a tool result, payment, booking, deletion, or message was completed unless the host returned that fact.
- Use plain, accessible labels. Do not rely on color alone.
- If host extensions or actions are not listed below, do not use them.`;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1))}…`;
}

function schemaSummary(schema: JsonSchema | undefined): string {
  if (!schema) return "";
  try {
    return truncate(JSON.stringify(schema), 360);
  } catch {
    return "";
  }
}

function extensionLines(extensions: readonly ExtensionCapability[]): string[] {
  if (extensions.length === 0) {
    return ["Host extensions: none. Do not use custom component tags."];
  }
  const lines = ["Host extensions (L2) (only these are allowed):"];
  for (const extension of extensions) {
    const parts: string[] = [`- <${extension.name}>`];
    if (extension.description) parts.push(truncate(extension.description, 150));
    if (extension.propsSchema) {
      const schema = schemaSummary(extension.propsSchema);
      if (schema) parts.push(`props=${schema}`);
    }
    if (extension.acceptsChildren) parts.push("accepts children");
    if (extension.allowedEvents && extension.allowedEvents.length > 0) {
      parts.push(`events=${extension.allowedEvents.join(",")}`);
    }
    lines.push(parts.join(" "));
  }
  lines.push(
    "For every extension, include props that match its schema. If the extension is unavailable, the surface shows its fallback.",
  );
  return lines;
}

function actionLines(actions: readonly ActionCapability[]): string[] {
  if (actions.length === 0) {
    return ["Host actions: none. Do not call action()."];
  }
  const lines = ["Host actions (proposals only; the host decides):"];
  for (const action of actions) {
    if ((action.risk ?? "reversible") === "irreversible") continue;
    const parts: string[] = [`- ${action.name}`];
    if (action.risk) parts.push(`risk=${action.risk}`);
    if (action.description) parts.push(truncate(action.description, 150));
    if (action.argsSchema) {
      const schema = schemaSummary(action.argsSchema);
      if (schema) parts.push(`args=${schema}`);
    }
    lines.push(parts.join(" "));
  }
  lines.push(
    "Call action(name, args) only from an event handler. The host owns confirmation and execution.",
  );
  return lines;
}

function sandboxLines(profiles: readonly SandboxProfile[]): string[] {
  if (profiles.length === 0) {
    return ["Sandbox (L3): not enabled. Do not use <Sandbox>."];
  }
  return [
    `Sandbox (L3): enabled profiles: ${profiles.join(", ")}.`,
    "Use <Sandbox title=\"...\" profile=\"visual|interactive\" height={240} html={...} fallback=\"...\" /> only for a self-contained visual, chart, or simulation.",
    "The iframe has an opaque origin, a restrictive CSP that disables external resources and connections, and no host action bridge. Do not attempt network requests, external URLs, forms, or navigation; treat L3 as defense-in-depth and never put personal data in html. Use only the enabled profiles and always include title and fallback.",
    profiles.includes("interactive")
      ? "The interactive profile allows inline scripts inside the isolated frame. The visual profile blocks scripts."
      : "The visual profile blocks scripts; use inline HTML, CSS, SVG, or canvas drawing without scripts.",
  ];
}

/** Build the host-specific authoring prompt. Capability lists are exhaustive. */
export function buildSurfacePrompt(options: SurfacePromptOptions = {}): string {
  const sections: string[] = [BASE_PROMPT];
  if (options.locale) {
    sections.push(`Host locale: ${options.locale}. Use format() for locale-aware numbers.`);
  }
  sections.push(extensionLines(options.extensions ?? []).join("\n"));
  sections.push(actionLines(options.actions ?? []).join("\n"));
  sections.push(sandboxLines(options.sandboxProfiles ?? []).join("\n"));
  sections.push(
    "Output contract: return only the surface source. It must compile to versioned IUI-2 Surface IR.",
  );
  const full = sections.join("\n\n");
  const maxChars = Math.max(40, options.maxChars ?? DEFAULT_PROMPT_MAX_CHARS);
  if (full.length <= maxChars) return full;
  const suffix = "\n[contract truncated]";
  const budget = Math.max(0, maxChars - suffix.length);
  const clipped = full.slice(0, budget);
  const lastNewline = clipped.lastIndexOf("\n");
  const head = lastNewline > budget * 0.5 ? clipped.slice(0, lastNewline) : clipped;
  return `${head.trimEnd()}${suffix}`.slice(0, maxChars);
}

/** Baseline prompt with no host extensions, actions, or sandbox. */
export const SURFACE_PROMPT = buildSurfacePrompt();
