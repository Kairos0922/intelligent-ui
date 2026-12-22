import { validateJsonSchema } from "./host.js";
import { renderInline, renderMarkdown, type MarkdownRenderOptions } from "./markdown.js";
import { safeSurfaceUrl } from "./safety.js";
import type {
  ExtensionCapability,
  IREachNode,
  IRElementChildNode,
  IRElementNode,
  IREventBinding,
  IRExtensionNode,
  IRNode,
  IRSandboxNode,
  IRSegment,
  IRShowNode,
  IRValue,
  SandboxProfile,
  SurfaceDiagnostic,
  SurfaceEvent,
  SurfaceExpr,
  SurfaceIR,
  SurfaceMessages,
  SurfaceView,
  ViewElementNode,
  ViewEventHandler,
  ViewNode,
} from "./types.js";
import { MAX_SANDBOX_HTML } from "./compiler.js";

export type ViewEvalResult = { ok: true; value: unknown } | { ok: false };

export interface ViewBuildContext {
  locale: string;
  idPrefix: string;
  messages: SurfaceMessages;
  evaluate(value: IRValue, locals: Record<string, unknown>, path: string): ViewEvalResult;
  dispatch(
    expr: SurfaceExpr,
    source: string,
    path: string,
    event: SurfaceEvent,
    locals: Record<string, unknown>,
  ): void;
  report(diagnostic: SurfaceDiagnostic): void;
  hostExtension(name: string): ExtensionCapability | undefined;
  rendererSupportsExtension(name: string): boolean;
  sandboxAllowed(profile: SandboxProfile): boolean;
  rendererSupportsSandbox(): boolean;
  /** Host image resolution; omitted means inline data:image URLs only. */
  resolveImage?: (raw: unknown) => string | null;
  /** Host Markdown link policy; omitted allows safe URLs with browser navigation. */
  linkAllowed?: (url: string) => boolean;
  /** Host-owned Markdown link activation; intercepts anchor clicks. */
  openLink?: (url: string) => void;
}

function markdownOptions(ctx: ViewBuildContext): MarkdownRenderOptions {
  return {
    allowLink: (url) => (ctx.linkAllowed ? ctx.linkAllowed(url) : true),
    openLink: ctx.openLink,
  };
}

type ViewAttrs = Record<string, string | number | boolean | null | undefined>;

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

function el(
  tag: string,
  classes: string[],
  children: ViewNode[],
  attrs?: ViewAttrs,
  props?: Record<string, unknown>,
  events?: Record<string, ViewEventHandler>,
): ViewElementNode {
  return { kind: "element", tag, classes, attrs, props, events, children };
}

function txt(text: string): ViewNode {
  return { kind: "text", text };
}

function withKey(node: ViewNode, key: string): ViewNode {
  node.key = key;
  return node;
}

function withKeys(nodes: ViewNode[], keyPrefix: string): ViewNode[] {
  if (nodes.length === 1) {
    const node = nodes[0];
    if (node) node.key = keyPrefix;
    return nodes;
  }
  return nodes.map((node, index) => withKey(node, `${keyPrefix}/${index}`));
}

function toText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return value.map((item) => toText(item)).join(", ");
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
}

function asString(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return fallback;
}

function asNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

function asEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function formatNumber(value: number, locale: string, digits = 2): string {
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
  } catch {
    return String(value);
  }
}

function formatMetric(value: unknown, locale: string): string {
  if (typeof value === "number" && Number.isFinite(value)) return formatNumber(value, locale);
  return toText(value);
}

function sanitizeId(prefix: string, path: string): string {
  return `${prefix}-${path.replace(/[^A-Za-z0-9_-]/g, "-")}`;
}

function stableSerialize(value: unknown, seen = new WeakSet<object>()): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  const type = typeof value;
  if (type === "string") return `s:${JSON.stringify(value)}`;
  if (type === "number") return `n:${String(value)}`;
  if (type === "boolean") return `b:${String(value)}`;
  if (type === "bigint") return `i:${String(value)}`;
  if (type === "function") return "fn";
  if (type !== "object") return `${type}:${String(value)}`;
  if (seen.has(value as object)) return "cycle";
  seen.add(value as object);
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item, seen)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const body = keys
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key], seen)}`)
    .join(",");
  seen.delete(value as object);
  return `{${body}}`;
}

function viewSignature(node: ViewNode): unknown {
  if (node.kind === "text") return ["t", node.text];
  if (node.kind === "extension") {
    return ["x", node.name, node.signature, node.fallback.map(viewSignature)];
  }
  if (node.kind === "sandbox") return ["s", node.signature];
  return [
    "e",
    node.tag,
    node.classes ?? [],
    node.attrs ?? {},
    node.props ?? {},
    node.children.map(viewSignature),
  ];
}

function keyToken(value: unknown, index: number): string {
  if (typeof value === "string") return value.length > 0 ? value : String(index);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return String(value);
  return String(index);
}

function evaluateSegments(
  segments: readonly IRSegment[],
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): { ok: boolean; text: string } {
  let text = "";
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (!segment) continue;
    if (segment.kind === "text") {
      text += segment.value;
      continue;
    }
    const result = ctx.evaluate(
      { kind: "expr", expr: segment.expr, source: segment.source },
      locals,
      `${path}.segments.${index}`,
    );
    if (!result.ok) return { ok: false, text: "" };
    text += toText(result.value);
  }
  return { ok: true, text };
}

function inlineText(
  node: IRElementNode,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): { ok: boolean; text: string } {
  let text = "";
  for (let index = 0; index < node.children.length; index += 1) {
    const child = node.children[index];
    if (child && child.kind === "text") {
      const result = evaluateSegments(child.segments, locals, `${path}.children.${index}`, ctx);
      if (!result.ok) return { ok: false, text: "" };
      text += result.text;
    }
  }
  return { ok: true, text };
}

function resolveProps(
  node: IRElementNode | IRExtensionNode,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): Record<string, unknown> | null {
  const values: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(node.props)) {
    const result = ctx.evaluate(value, locals, `${path}.props.${name}`);
    if (!result.ok) return null;
    values[name] = result.value;
  }
  return values;
}

function buildFallbackView(
  fallback: IRValue | undefined,
  kind: "error" | "unavailable" | "empty",
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
  defaultText: string,
): ViewElementNode {
  let text = defaultText;
  if (fallback) {
    const result = ctx.evaluate(fallback, locals, `${path}.fallback`);
    if (result.ok) {
      const display = toText(result.value);
      if (display.length > 0) text = display;
    }
  }
  const classes = ["iui-p-md", "iui-p-fallback", `iui-p-fallback--${kind}`];
  const attrs: ViewAttrs = { "data-fallback": kind };
  if (kind !== "empty") attrs.role = "status";
  return el("div", classes, renderMarkdown(text, markdownOptions(ctx)), attrs);
}

function failureView(
  fallback: IRValue | undefined,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
  kind: "error" | "unavailable" = "error",
  defaultText = ctx.messages.fallbackUnavailable,
): ViewNode {
  return buildFallbackView(fallback, kind, locals, path, ctx, defaultText);
}

function markdownBlock(source: string, ctx: ViewBuildContext): ViewElementNode {
  return el("div", ["iui-p-md"], renderMarkdown(source, markdownOptions(ctx)));
}

function fieldShell(
  id: string,
  label: string,
  control: ViewNode[],
  extraClass?: string,
): ViewElementNode {
  return el(
    "div",
    ["iui-p-field", ...(extraClass ? [extraClass] : [])],
    [el("label", ["iui-p-field-label"], [txt(label)], { for: id }), ...control],
  );
}

interface NormalizedOption {
  value: string;
  label: string;
}

function normalizeOptions(raw: unknown): NormalizedOption[] {
  if (!Array.isArray(raw)) return [];
  const options: NormalizedOption[] = [];
  for (const item of raw) {
    if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
      const value = toText(item);
      options.push({ value, label: value });
      continue;
    }
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      const ownValue = own(record, "value");
      const ownLabel = own(record, "label");
      const rawValue = ownValue ?? ownLabel;
      const rawLabel = ownLabel ?? ownValue;
      if (rawValue !== undefined && rawLabel !== undefined) {
        options.push({ value: toText(rawValue), label: toText(rawLabel) });
      }
    }
  }
  return options;
}

function eventBinding(node: IRElementNode, name: string): IREventBinding | undefined {
  return node.events[name];
}

function renderTable(
  props: Record<string, unknown>,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
  node: IRElementNode,
): ViewNode {
  const columnsRaw = props.columns;
  if (!Array.isArray(columnsRaw) || columnsRaw.length === 0) {
    ctx.report({
      code: "invalid-prop",
      message: "Table columns must be a non-empty array",
      path: `${path}.props.columns`,
    });
    return failureView(node.fallback, locals, path, ctx);
  }
  const rowsRaw = props.rows;
  if (!Array.isArray(rowsRaw)) {
    ctx.report({
      code: "invalid-prop",
      message: "Table rows must be an array",
      path: `${path}.props.rows`,
    });
    return failureView(node.fallback, locals, path, ctx);
  }
  const columns = columnsRaw.map((column) => toText(column));
  const rows: unknown[][] = [];
  for (let rowIndex = 0; rowIndex < rowsRaw.length; rowIndex += 1) {
    const row = rowsRaw[rowIndex];
    if (Array.isArray(row)) {
      rows.push(row);
    } else if (row && typeof row === "object") {
      const record = row as Record<string, unknown>;
      rows.push(columns.map((column) => own(record, column)));
    } else {
      ctx.report({
        code: "invalid-prop",
        message: "Table rows must be arrays or objects",
        path: `${path}.props.rows.${rowIndex}`,
      });
      return failureView(node.fallback, locals, path, ctx);
    }
  }
  const numericColumn = columns.map((_, columnIndex) => {
    const present = rows
      .map((row) => row[columnIndex])
      .filter((value) => value !== null && value !== undefined && value !== "");
    return present.length > 0 && present.every((value) => typeof value === "number");
  });
  const caption = asString(props.caption, "").trim();
  const headCells = columns.map((column, columnIndex) =>
    el("th", numericColumn[columnIndex] ? ["iui-p-align-end"] : [], [txt(column)], {
      scope: "col",
    }),
  );
  const bodyRows = rows.map((row) =>
    el(
      "tr",
      [],
      columns.map((_, columnIndex) => {
        const value = row[columnIndex];
        const classes: string[] = [];
        if (numericColumn[columnIndex]) classes.push("iui-p-align-end");
        if (typeof value === "number") classes.push("iui-p-num");
        return el("td", classes, [txt(toText(value))]);
      }),
    ),
  );
  const tableChildren: ViewNode[] = [];
  if (caption) tableChildren.push(el("caption", ["iui-p-table-caption"], [txt(caption)]));
  tableChildren.push(el("thead", [], [el("tr", [], headCells)]));
  tableChildren.push(el("tbody", [], bodyRows));
  const table = el(
    "table",
    ["iui-p-table"],
    tableChildren,
    caption ? undefined : { "aria-label": ctx.messages.tableLabel },
  );
  return el("div", ["iui-p-table-wrap"], [table], {
    role: "region",
    tabindex: 0,
    "aria-label": caption || ctx.messages.tableLabel,
  });
}

function renderButton(
  node: IRElementNode,
  props: Record<string, unknown>,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const variant = asEnum(props.variant, ["primary", "secondary", "quiet"] as const, "primary");
  const disabled = asBoolean(props.disabled, false);
  const source = inlineText(node, locals, path, ctx);
  if (!source.ok) return [failureView(node.fallback, locals, path, ctx)];
  const label = source.text.trim();
  if (!label) {
    ctx.report({
      code: "empty-label",
      message: "Button needs a visible label",
      path,
    });
    return [failureView(node.fallback, locals, path, ctx, "error", ctx.messages.buttonLabel)];
  }
  const binding = eventBinding(node, "onClick");
  const events: Record<string, ViewEventHandler> | undefined =
    binding && !disabled
      ? {
          click: () => {
            ctx.dispatch(
              binding.expr,
              binding.source,
              `${path}.events.onClick`,
              { type: "click" },
              locals,
            );
          },
        }
      : undefined;
  return [
    el(
      "button",
      ["iui-p-button", `iui-p-button--${variant}`],
      [txt(label)],
      { type: "button", disabled },
      undefined,
      events,
    ),
  ];
}

function renderSlider(
  node: IRElementNode,
  props: Record<string, unknown>,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const label = asString(props.label, "Slider");
  const min = asNumber(props.min, 0);
  const rawMax = asNumber(props.max, 100);
  const max = rawMax > min ? rawMax : min + 1;
  const step = Math.max(0.0001, asNumber(props.step, 1));
  const value = Math.min(max, Math.max(min, asNumber(props.value, min)));
  const suffix = asString(props.suffix, "");
  const id = sanitizeId(ctx.idPrefix, path);
  const name = eventBinding(node, "onInput") ? "onInput" : "onChange";
  const events: Record<string, ViewEventHandler> | undefined = eventBinding(node, name)
    ? {
        input: (event) => {
          const binding = eventBinding(node, name);
          if (!binding || typeof event.value !== "string") return;
          const next = Number(event.value);
          ctx.dispatch(
            binding.expr,
            binding.source,
            `${path}.events.${name}`,
            { type: "input", value: Number.isFinite(next) ? next : value },
            locals,
          );
        },
      }
    : undefined;
  const output = `${formatMetric(value, ctx.locale)}${suffix}`;
  return [
    el(
      "div",
      ["iui-p-field", "iui-p-field--range"],
      [
        el(
          "div",
          ["iui-p-field-head"],
          [
            el("label", ["iui-p-field-label"], [txt(label)], { for: id }),
            el("output", ["iui-p-field-output"], [txt(output)], { for: id }),
          ],
        ),
        el(
          "input",
          ["iui-p-range"],
          [],
          {
            type: "range",
            id,
            min,
            max,
            step,
            "aria-valuetext": output,
          },
          { value: String(value) },
          events,
        ),
      ],
    ),
  ];
}

function renderNumberInput(
  node: IRElementNode,
  props: Record<string, unknown>,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const label = asString(props.label, "Number");
  const rawValue = props.value;
  const valueText =
    rawValue === null || rawValue === undefined
      ? ""
      : typeof rawValue === "number" && Number.isFinite(rawValue)
        ? String(rawValue)
        : asString(rawValue, "");
  const id = sanitizeId(ctx.idPrefix, path);
  const name = eventBinding(node, "onInput") ? "onInput" : "onChange";
  const events: Record<string, ViewEventHandler> | undefined = eventBinding(node, name)
    ? {
        input: (event) => {
          const binding = eventBinding(node, name);
          if (!binding || typeof event.value !== "string") return;
          const raw = event.value;
          const parsed = raw.trim() === "" ? null : Number(raw);
          ctx.dispatch(
            binding.expr,
            binding.source,
            `${path}.events.${name}`,
            {
              type: "input",
              value: parsed !== null && Number.isFinite(parsed) ? parsed : null,
            },
            locals,
          );
        },
      }
    : undefined;
  const attrs: ViewAttrs = { type: "number", id, inputmode: "decimal" };
  if (typeof props.min === "number" && Number.isFinite(props.min)) attrs.min = props.min;
  if (typeof props.max === "number" && Number.isFinite(props.max)) attrs.max = props.max;
  if (typeof props.step === "number" && Number.isFinite(props.step)) attrs.step = props.step;
  const placeholder = asString(props.placeholder, "");
  if (placeholder) attrs.placeholder = placeholder;
  const suffix = asString(props.suffix, "");
  const input = el("input", ["iui-p-input"], [], attrs, { value: valueText }, events);
  const control: ViewNode[] = suffix
    ? [el("div", ["iui-p-control"], [input, el("span", ["iui-p-suffix"], [txt(suffix)])])]
    : [input];
  return [fieldShell(id, label, control)];
}

function renderTextInput(
  node: IRElementNode,
  props: Record<string, unknown>,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const label = asString(props.label, "Text");
  const valueText = asString(props.value, "");
  const id = sanitizeId(ctx.idPrefix, path);
  const name = eventBinding(node, "onInput") ? "onInput" : "onChange";
  const events: Record<string, ViewEventHandler> | undefined = eventBinding(node, name)
    ? {
        input: (event) => {
          const binding = eventBinding(node, name);
          if (!binding || typeof event.value !== "string") return;
          ctx.dispatch(
            binding.expr,
            binding.source,
            `${path}.events.${name}`,
            { type: "input", value: event.value },
            locals,
          );
        },
      }
    : undefined;
  const attrs: ViewAttrs = { type: "text", id };
  const placeholder = asString(props.placeholder, "");
  if (placeholder) attrs.placeholder = placeholder;
  return [
    fieldShell(id, label, [el("input", ["iui-p-input"], [], attrs, { value: valueText }, events)]),
  ];
}

function renderSelect(
  node: IRElementNode,
  props: Record<string, unknown>,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const label = asString(props.label, "Select");
  if (!Array.isArray(props.options)) {
    ctx.report({
      code: "invalid-prop",
      message: "Select options must be an array",
      path: `${path}.props.options`,
    });
    return [failureView(node.fallback, locals, path, ctx)];
  }
  const id = sanitizeId(ctx.idPrefix, path);
  const options = normalizeOptions(props.options);
  if (options.length === 0) {
    ctx.report({
      code: "invalid-prop",
      message: "Select needs at least one valid option",
      path: `${path}.props.options`,
    });
    return [failureView(node.fallback, locals, path, ctx)];
  }
  const valueText = props.value === null || props.value === undefined ? "" : toText(props.value);
  const name = eventBinding(node, "onChange") ? "onChange" : "onInput";
  const events: Record<string, ViewEventHandler> | undefined = eventBinding(node, name)
    ? {
        change: (event) => {
          const binding = eventBinding(node, name);
          if (!binding || typeof event.value !== "string") return;
          ctx.dispatch(
            binding.expr,
            binding.source,
            `${path}.events.${name}`,
            { type: "change", value: event.value },
            locals,
          );
        },
      }
    : undefined;
  const select = el(
    "select",
    ["iui-p-input", "iui-p-select"],
    options.map((option) => el("option", [], [txt(option.label)], { value: option.value })),
    { id },
    { value: valueText },
    events,
  );
  return [fieldShell(id, label, [select])];
}

function renderCoreElement(
  node: IRElementNode,
  props: Record<string, unknown>,
  locals: Record<string, unknown>,
  path: string,
  ctx: ViewBuildContext,
  keyPrefix: string,
): ViewNode[] {
  const children = (): ViewNode[] => renderBlocks(node.children, locals, path, keyPrefix, ctx);

  switch (node.tag) {
    case "Stack": {
      const gap = asEnum(props.gap, ["sm", "md", "lg"] as const, "md");
      return [el("div", ["iui-p-stack", `iui-p-gap-${gap}`], children())];
    }
    case "Row": {
      const gap = asEnum(props.gap, ["sm", "md", "lg"] as const, "md");
      const align = asEnum(props.align, ["start", "center", "end", "stretch"] as const, "stretch");
      const justify = asEnum(
        props.justify,
        ["start", "center", "end", "between"] as const,
        "start",
      );
      const wrap = asBoolean(props.wrap, true);
      return [
        el(
          "div",
          [
            "iui-p-row",
            `iui-p-gap-${gap}`,
            `iui-p-align-${align}`,
            `iui-p-justify-${justify}`,
            ...(wrap ? ["iui-p-wrap"] : []),
          ],
          children(),
        ),
      ];
    }
    case "Grid": {
      const columns = Math.max(1, Math.min(4, Math.round(asNumber(props.columns, 2))));
      const gap = asEnum(props.gap, ["sm", "md", "lg"] as const, "md");
      return [el("div", ["iui-p-grid", `iui-p-cols-${columns}`, `iui-p-gap-${gap}`], children())];
    }
    case "Box": {
      const tone = asEnum(
        props.tone,
        ["plain", "surface", "muted", "accent", "warning"] as const,
        "surface",
      );
      const padding = asEnum(props.padding, ["none", "sm", "md", "lg"] as const, "md");
      return [el("div", ["iui-p-box", `iui-p-box--${tone}`, `iui-p-pad-${padding}`], children())];
    }
    case "Markdown": {
      const source = inlineText(node, locals, path, ctx);
      if (!source.ok) return [failureView(node.fallback, locals, path, ctx)];
      const trimmed = source.text.trim();
      return trimmed ? [markdownBlock(trimmed, ctx)] : [];
    }
    case "Text": {
      const source = inlineText(node, locals, path, ctx);
      if (!source.ok) return [failureView(node.fallback, locals, path, ctx)];
      const variant = asEnum(
        props.variant,
        ["body", "title", "subtitle", "caption", "label"] as const,
        "body",
      );
      const tone = asEnum(
        props.tone,
        ["default", "muted", "accent", "success", "warning", "danger"] as const,
        "default",
      );
      const tag = variant === "title" ? "h2" : variant === "subtitle" ? "h3" : "p";
      return [
        el(
          tag,
          ["iui-p-text", `iui-p-text--${variant}`, `iui-p-tone-${tone}`],
          renderInline(source.text.trim(), markdownOptions(ctx)),
        ),
      ];
    }
    case "Callout": {
      const tone = asEnum(props.tone, ["info", "success", "warning", "danger"] as const, "info");
      const title = asString(props.title, "").trim();
      const content: ViewNode[] = [];
      if (title) content.push(el("p", ["iui-p-callout-title"], [txt(title)]));
      content.push(...children());
      return [el("div", ["iui-p-callout", `iui-p-callout--${tone}`], content, { role: "note" })];
    }
    case "Metric": {
      const label = asString(props.label, "");
      const detail = asString(props.detail, "").trim();
      const tone = asEnum(
        props.tone,
        ["default", "muted", "accent", "success", "warning", "danger"] as const,
        "default",
      );
      const content: ViewNode[] = [
        el("p", ["iui-p-metric-label"], [txt(label)]),
        el("p", ["iui-p-metric-value"], [txt(formatMetric(props.value, ctx.locale))]),
      ];
      if (detail) content.push(el("p", ["iui-p-metric-detail"], [txt(detail)]));
      return [el("div", ["iui-p-metric", `iui-p-tone-${tone}`], content)];
    }
    case "Badge": {
      const tone = asEnum(
        props.tone,
        ["neutral", "accent", "success", "warning", "danger"] as const,
        "neutral",
      );
      const source = inlineText(node, locals, path, ctx);
      if (!source.ok) return [failureView(node.fallback, locals, path, ctx)];
      return [
        el(
          "span",
          ["iui-p-badge", `iui-p-badge--${tone}`],
          source.text.trim() ? [txt(source.text.trim())] : [],
        ),
      ];
    }
    case "Table":
      return [renderTable(props, locals, path, ctx, node)];
    case "Image": {
      const rawSrc = props.src;
      const src = ctx.resolveImage ? ctx.resolveImage(rawSrc) : safeSurfaceUrl(rawSrc, "image");
      if (!src) {
        ctx.report({
          code: "unsafe-url",
          message: "Image src is not allowed by the host URL policy",
          path: `${path}.props.src`,
        });
        return [failureView(node.fallback, locals, path, ctx)];
      }
      if (typeof props.alt !== "string" || props.alt.trim() === "") {
        ctx.report({
          code: "invalid-prop",
          message: "Image alt must be a non-empty string",
          path: `${path}.props.alt`,
        });
        return [failureView(node.fallback, locals, path, ctx)];
      }
      const caption = asString(props.caption, "").trim();
      const content: ViewNode[] = [
        el("img", ["iui-p-image"], [], {
          src,
          alt: props.alt,
          loading: "lazy",
          decoding: "async",
        }),
      ];
      if (caption) content.push(el("figcaption", ["iui-p-figure-caption"], [txt(caption)]));
      return [el("figure", ["iui-p-figure"], content)];
    }
    case "Button":
      return renderButton(node, props, locals, path, ctx);
    case "Slider":
      return renderSlider(node, props, locals, path, ctx);
    case "NumberInput":
      return renderNumberInput(node, props, locals, path, ctx);
    case "TextInput":
      return renderTextInput(node, props, locals, path, ctx);
    case "Select":
      return renderSelect(node, props, locals, path, ctx);
  }
}

function renderElementNode(
  node: IRElementNode,
  locals: Record<string, unknown>,
  path: string,
  keyPrefix: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  try {
    const props = resolveProps(node, locals, path, ctx);
    if (!props) {
      return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
    }
    const built = renderCoreElement(node, props, locals, path, ctx, keyPrefix);
    return withKeys(built, keyPrefix);
  } catch (error) {
    ctx.report({
      code: "render-error",
      message: error instanceof Error ? error.message : "Component render failed",
      path,
    });
    return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
  }
}

function renderShowNode(
  node: IRShowNode,
  locals: Record<string, unknown>,
  path: string,
  keyPrefix: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const result = ctx.evaluate(node.when, locals, `${path}.when`);
  if (!result.ok) {
    return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
  }
  if (result.value) {
    return renderBlocks(node.children, locals, path, `${keyPrefix}/then`, ctx);
  }
  if (!node.fallback) return [];
  return [
    withKey(
      buildFallbackView(node.fallback, "empty", locals, path, ctx, ctx.messages.fallbackEmpty),
      keyPrefix,
    ),
  ];
}

function renderEachNode(
  node: IREachNode,
  locals: Record<string, unknown>,
  path: string,
  keyPrefix: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const itemsResult = ctx.evaluate(node.items, locals, `${path}.items`);
  if (!itemsResult.ok) {
    return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
  }
  const items = itemsResult.value;
  if (!Array.isArray(items)) {
    ctx.report({
      code: "invalid-prop",
      message: "Each items must evaluate to an array",
      path: `${path}.items`,
    });
    return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
  }
  if (items.length === 0) {
    if (!node.fallback) return [];
    return [
      withKey(
        buildFallbackView(node.fallback, "empty", locals, path, ctx, ctx.messages.fallbackEmpty),
        keyPrefix,
      ),
    ];
  }
  const out: ViewNode[] = [];
  const seenKeys = new Set<string>();
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const itemLocals = { ...locals, [node.as]: item };
    let token = String(index);
    if (node.key) {
      const keyResult = ctx.evaluate(node.key, itemLocals, `${path}.key`);
      if (!keyResult.ok) {
        return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
      }
      const raw = keyResult.value;
      if (
        raw === null ||
        raw === undefined ||
        typeof raw === "string" ||
        typeof raw === "number" ||
        typeof raw === "boolean"
      ) {
        token = keyToken(raw, index);
      } else {
        ctx.report({
          code: "invalid-key",
          message: "Each key must be a string, number, or boolean",
          path: `${path}.key`,
          severity: "warning",
        });
      }
    }
    let unique = token;
    if (seenKeys.has(unique)) {
      ctx.report({
        code: "duplicate-key",
        message: `Duplicate Each key "${unique}" was disambiguated by index`,
        path: `${path}.key`,
        severity: "warning",
      });
      unique = `${token}#${index}`;
    }
    seenKeys.add(unique);
    const itemPrefix = `${keyPrefix}/item/${encodeURIComponent(unique)}`;
    const rendered = renderBlocks(
      node.children,
      itemLocals,
      `${path}.items.${index}`,
      itemPrefix,
      ctx,
    );
    out.push(...rendered);
  }
  return out;
}

function renderSandboxNode(
  node: IRSandboxNode,
  locals: Record<string, unknown>,
  path: string,
  keyPrefix: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const fallback = (kind: "error" | "unavailable", message: string): ViewNode[] => [
    withKey(failureView(node.fallback, locals, path, ctx, kind, message), keyPrefix),
  ];
  if (!ctx.sandboxAllowed(node.profile) || !ctx.rendererSupportsSandbox()) {
    ctx.report({
      code: "sandbox-unavailable",
      message: `Sandbox profile "${node.profile}" is not enabled by this host`,
      path,
      severity: "warning",
    });
    return fallback("unavailable", ctx.messages.sandboxUnavailable);
  }
  const htmlResult = ctx.evaluate(node.html, locals, `${path}.html`);
  const titleResult = ctx.evaluate(node.title, locals, `${path}.title`);
  if (!htmlResult.ok || !titleResult.ok) {
    return fallback("error", ctx.messages.fallbackUnavailable);
  }
  const html = htmlResult.value;
  const title = titleResult.value;
  if (typeof html !== "string" || typeof title !== "string" || title.trim() === "") {
    ctx.report({
      code: "invalid-prop",
      message: "Sandbox html and title must be strings and title must not be empty",
      path,
    });
    return fallback("error", ctx.messages.fallbackUnavailable);
  }
  if (html.trim() === "") {
    ctx.report({
      code: "invalid-prop",
      message: "Sandbox html must not be empty",
      path: `${path}.html`,
    });
    return fallback("error", ctx.messages.fallbackUnavailable);
  }
  if (html.length > MAX_SANDBOX_HTML) {
    ctx.report({
      code: "limit",
      message: `Sandbox html exceeds ${MAX_SANDBOX_HTML} characters`,
      path: `${path}.html`,
    });
    return fallback("error", ctx.messages.fallbackUnavailable);
  }
  const height =
    typeof node.height === "number" && node.height >= 120 && node.height <= 640
      ? Math.round(node.height)
      : 240;
  const fallbackNodes = [
    failureView(node.fallback, locals, path, ctx, "unavailable", ctx.messages.sandboxUnavailable),
  ];
  const view: ViewNode = {
    kind: "sandbox",
    key: keyPrefix,
    path,
    html,
    title,
    profile: node.profile,
    height,
    fallback: fallbackNodes,
    signature: stableSerialize(["sandbox", html, title, node.profile, height]),
  };
  return [view];
}

function renderExtensionNode(
  node: IRExtensionNode,
  locals: Record<string, unknown>,
  path: string,
  keyPrefix: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const capability = ctx.hostExtension(node.name);
  if (!capability) {
    ctx.report({
      code: "extension-missing",
      message: `Extension <${node.name}> is not declared by the host`,
      path,
      severity: "warning",
    });
    return [
      withKey(
        failureView(
          node.fallback,
          locals,
          path,
          ctx,
          "unavailable",
          ctx.messages.extensionUnavailable,
        ),
        keyPrefix,
      ),
    ];
  }
  if (!ctx.rendererSupportsExtension(node.name)) {
    ctx.report({
      code: "extension-unavailable",
      message: `Extension <${node.name}> has no renderer in this host`,
      path,
      severity: "warning",
    });
    return [
      withKey(
        failureView(
          node.fallback,
          locals,
          path,
          ctx,
          "unavailable",
          ctx.messages.extensionUnavailable,
        ),
        keyPrefix,
      ),
    ];
  }
  const valueProps: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(node.props)) {
    const result = ctx.evaluate(value, locals, `${path}.props.${name}`);
    if (!result.ok) {
      return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
    }
    valueProps[name] = result.value;
  }
  if (capability.propsSchema) {
    const issues = validateJsonSchema(capability.propsSchema, valueProps, "props");
    if (issues.length > 0) {
      ctx.report({
        code: "invalid-prop",
        message: `Extension <${node.name}> props are invalid: ${issues[0] ?? "schema mismatch"}`,
        path: `${path}.props`,
      });
      return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
    }
  }
  if (node.children.length > 0 && !capability.acceptsChildren) {
    ctx.report({
      code: "invalid-children",
      message: `Extension <${node.name}> does not accept children`,
      path: `${path}.children`,
    });
    return [withKey(failureView(node.fallback, locals, path, ctx), keyPrefix)];
  }
  const allowedEvents = new Set(capability.allowedEvents ?? []);
  const events: Record<string, (value: unknown) => void> = {};
  for (const name of Object.keys(node.events)) {
    if (!allowedEvents.has(name)) {
      ctx.report({
        code: "invalid-event",
        message: `Event prop "${name}" on <${node.name}> is not allowed by the host`,
        path: `${path}.events.${name}`,
        severity: "warning",
      });
      continue;
    }
    const binding = node.events[name];
    if (!binding) continue;
    events[name] = (value) => {
      ctx.dispatch(
        binding.expr,
        binding.source,
        `${path}.events.${name}`,
        { type: "extension", value },
        locals,
      );
    };
  }
  const children = capability.acceptsChildren
    ? renderBlocks(node.children, locals, path, `${keyPrefix}/children`, ctx)
    : [];
  const fallbackNodes = [
    failureView(node.fallback, locals, path, ctx, "unavailable", ctx.messages.extensionUnavailable),
  ];
  const signature = stableSerialize([
    "extension",
    node.name,
    valueProps,
    children.map(viewSignature),
    fallbackNodes.map(viewSignature),
  ]);
  return [
    {
      kind: "extension",
      key: keyPrefix,
      name: node.name,
      path,
      props: valueProps,
      events,
      children,
      fallback: fallbackNodes,
      signature,
    },
  ];
}

export function renderBlocks(
  children: readonly (IRNode | IRElementChildNode)[],
  locals: Record<string, unknown>,
  path: string,
  keyPrefix: string,
  ctx: ViewBuildContext,
): ViewNode[] {
  const out: ViewNode[] = [];
  children.forEach((child, index) => {
    const childPath = `${path}.${index}`;
    const childKey = `${keyPrefix}/${index}`;
    try {
      switch (child.kind) {
        case "markdown":
        case "text": {
          const evaluated = evaluateSegments(child.segments, locals, childPath, ctx);
          if (!evaluated.ok) {
            out.push(withKey(failureView(undefined, locals, childPath, ctx), childKey));
            break;
          }
          const source = evaluated.text.trim();
          if (source) out.push(withKey(markdownBlock(source, ctx), childKey));
          break;
        }
        case "element":
          out.push(...renderElementNode(child, locals, childPath, childKey, ctx));
          break;
        case "show":
          out.push(...renderShowNode(child, locals, childPath, childKey, ctx));
          break;
        case "each":
          out.push(...renderEachNode(child, locals, childPath, childKey, ctx));
          break;
        case "sandbox":
          out.push(...renderSandboxNode(child, locals, childPath, childKey, ctx));
          break;
        case "extension":
          out.push(...renderExtensionNode(child, locals, childPath, childKey, ctx));
          break;
      }
    } catch (error) {
      ctx.report({
        code: "render-error",
        message: errorText(error, "Surface node failed to render"),
        path: childPath,
      });
      const fallback = "fallback" in child ? child.fallback : undefined;
      out.push(withKey(failureView(fallback, locals, childPath, ctx), childKey));
    }
  });
  return out;
}

/**
 * Build renderer-neutral ViewNodes from Surface IR. Rendering never mutates
 * IR or state; every failure becomes a safe fallback node.
 */
export function buildSurfaceView(ir: SurfaceIR, ctx: ViewBuildContext): SurfaceView {
  return {
    kind: "surface-view",
    children: renderBlocks(ir.nodes, {}, "root", "r", ctx),
  };
}

/** Count IR nodes for deterministic metrics and cost telemetry. */
export function countIRNodes(ir: SurfaceIR): number {
  let count = 0;
  const walk = (nodes: readonly { kind: string; children?: readonly unknown[] }[]): void => {
    for (const node of nodes) {
      count += 1;
      if (Array.isArray(node.children))
        walk(node.children as { kind: string; children?: readonly unknown[] }[]);
    }
  };
  walk(ir.nodes);
  return count;
}
