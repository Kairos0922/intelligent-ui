import type { ProgramExpr } from "./expression";
import { renderInline, renderMarkdown } from "./markdown";
import { safeProgramUrl } from "./safety";
import { PROGRAM_TAGS, type ProgramTag } from "./tags";
import type {
  HElementNode,
  HNode,
  HTextNode,
  ProgramChild,
  ProgramDiagnostic,
  ProgramDocument,
  ProgramElementNode,
  ProgramEvent,
  ProgramEventHandler,
} from "./types";

export type PropType = "string" | "number" | "boolean" | "enum" | "array" | "any" | "event";

export interface PropSpec {
  type: PropType;
  values?: readonly string[];
  required?: boolean;
  min?: number;
  max?: number;
}

export type ChildMode = "blocks" | "inline" | "markdown" | "none";

export interface ComponentSpec {
  tag: ProgramTag;
  childMode: ChildMode;
  props: Record<string, PropSpec>;
}

const str: PropSpec = { type: "string" };
const bool: PropSpec = { type: "boolean" };
const any: PropSpec = { type: "any" };
const event: PropSpec = { type: "event" };
const number: PropSpec = { type: "number" };
const array: PropSpec = { type: "array" };
const gapProp: PropSpec = { type: "enum", values: ["sm", "md", "lg"] };

const SPECS_LIST: ComponentSpec[] = [
  {
    tag: "Stack",
    childMode: "blocks",
    props: { gap: gapProp },
  },
  {
    tag: "Row",
    childMode: "blocks",
    props: {
      gap: gapProp,
      wrap: { type: "boolean" },
      align: { type: "enum", values: ["start", "center", "end", "stretch"] },
      justify: { type: "enum", values: ["start", "center", "end", "between"] },
    },
  },
  {
    tag: "Grid",
    childMode: "blocks",
    props: {
      columns: { type: "number", min: 1, max: 4 },
      gap: gapProp,
    },
  },
  {
    tag: "Box",
    childMode: "blocks",
    props: {
      tone: { type: "enum", values: ["plain", "surface", "muted", "accent", "warning"] },
      padding: { type: "enum", values: ["none", "sm", "md", "lg"] },
    },
  },
  {
    tag: "Markdown",
    childMode: "markdown",
    props: {},
  },
  {
    tag: "Text",
    childMode: "inline",
    props: {
      variant: { type: "enum", values: ["body", "title", "subtitle", "caption", "label"] },
      tone: {
        type: "enum",
        values: ["default", "muted", "accent", "success", "warning", "danger"],
      },
    },
  },
  {
    tag: "Callout",
    childMode: "blocks",
    props: {
      tone: { type: "enum", values: ["info", "success", "warning", "danger"] },
      title: str,
    },
  },
  {
    tag: "Metric",
    childMode: "none",
    props: {
      label: { ...str, required: true },
      value: { ...any, required: true },
      detail: str,
      tone: {
        type: "enum",
        values: ["default", "muted", "accent", "success", "warning", "danger"],
      },
    },
  },
  {
    tag: "Badge",
    childMode: "inline",
    props: {
      tone: { type: "enum", values: ["neutral", "accent", "success", "warning", "danger"] },
    },
  },
  {
    tag: "Table",
    childMode: "none",
    props: {
      columns: { ...array, required: true },
      rows: { ...array, required: true },
      caption: str,
    },
  },
  {
    tag: "Image",
    childMode: "none",
    props: {
      src: { ...str, required: true },
      alt: { ...str, required: true },
      caption: str,
    },
  },
  {
    tag: "Button",
    childMode: "inline",
    props: {
      variant: { type: "enum", values: ["primary", "secondary", "quiet"] },
      disabled: bool,
      onClick: event,
    },
  },
  {
    tag: "Slider",
    childMode: "none",
    props: {
      label: { ...str, required: true },
      value: { ...any, required: true },
      min: number,
      max: number,
      step: number,
      suffix: str,
      onInput: event,
      onChange: event,
    },
  },
  {
    tag: "NumberInput",
    childMode: "none",
    props: {
      label: { ...str, required: true },
      value: { ...any, required: true },
      min: number,
      max: number,
      step: number,
      placeholder: str,
      suffix: str,
      onInput: event,
      onChange: event,
    },
  },
  {
    tag: "TextInput",
    childMode: "none",
    props: {
      label: { ...str, required: true },
      value: { ...any, required: true },
      placeholder: str,
      onInput: event,
      onChange: event,
    },
  },
  {
    tag: "Select",
    childMode: "none",
    props: {
      label: { ...str, required: true },
      value: { ...any, required: true },
      options: { ...array, required: true },
      onInput: event,
      onChange: event,
    },
  },
];

const SPEC_MAP = new Map<string, ComponentSpec>(
  SPECS_LIST.map((spec) => [spec.tag.toLowerCase(), spec] as const),
);

if (SPEC_MAP.size !== PROGRAM_TAGS.length) {
  throw new Error("Program component spec list must match PROGRAM_TAGS");
}

export function componentSpec(tag: string): ComponentSpec | undefined {
  return SPEC_MAP.get(tag.toLowerCase());
}

export interface BuildContext {
  evalValue(expr: ProgramExpr, source: string, path: string): unknown;
  dispatch(expr: ProgramExpr, source: string, path: string, event: ProgramEvent): void;
  idFor(path: string): string;
  report(diagnostic: ProgramDiagnostic): void;
  locale: string;
}

interface EventBinding {
  expr: ProgramExpr;
  source: string;
}

interface ResolvedProps {
  values: Record<string, unknown>;
  events: Record<string, EventBinding>;
}

function htext(text: string): HTextNode {
  return { kind: "text", text };
}

function hel(
  tag: string,
  classes: string[],
  children: HNode[],
  attrs?: Record<string, string | number | boolean | null | undefined>,
  props?: Record<string, unknown>,
  events?: Record<string, ProgramEventHandler>,
): HElementNode {
  return { kind: "element", tag, classes, attrs, props, events, children };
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

function resolveProps(node: ProgramElementNode, ctx: BuildContext, path: string): ResolvedProps {
  const values: Record<string, unknown> = {};
  const events: Record<string, EventBinding> = {};
  for (const [name, attr] of Object.entries(node.attrs)) {
    if (name.startsWith("on") && attr.kind === "expression") {
      events[name] = { expr: attr.expr, source: attr.source };
      continue;
    }
    if (attr.kind === "expression") {
      values[name] = ctx.evalValue(attr.expr, attr.source, path);
    } else {
      values[name] = attr.value;
    }
  }
  return { values, events };
}

function inlineText(
  children: ProgramChild[],
  ctx: BuildContext,
  path: string,
  elements: boolean,
): string {
  let out = "";
  children.forEach((child, index) => {
    if (child.kind === "text") {
      out += child.value;
    } else if (child.kind === "interpolation") {
      out += toText(ctx.evalValue(child.expr, child.source, `${path}.${index}`));
    } else if (child.kind === "markdown") {
      out += child.source;
    } else if (elements) {
      ctx.report({
        code: "invalid-prop",
        message: `<${child.tag}> is not allowed inside inline text`,
        path: `${path}.${index}`,
      });
    }
  });
  return out;
}

function markdownWrapper(source: string): HElementNode {
  return hel("div", ["iui-p-md"], renderMarkdown(source));
}

function buildBlocks(children: ProgramChild[], ctx: BuildContext, path: string): HNode[] {
  const out: HNode[] = [];
  let run = "";
  const flushRun = () => {
    if (run.trim()) out.push(markdownWrapper(run));
    run = "";
  };
  children.forEach((child, index) => {
    const childPath = `${path}.${index}`;
    if (child.kind === "text") {
      run += child.value;
      return;
    }
    if (child.kind === "interpolation") {
      run += toText(ctx.evalValue(child.expr, child.source, childPath));
      return;
    }
    flushRun();
    if (child.kind === "markdown") {
      if (child.source.trim()) out.push(markdownWrapper(child.source));
      return;
    }
    const built = buildElement(child, ctx, childPath);
    out.push(...built);
  });
  flushRun();
  return out;
}

function formatMetric(value: unknown, locale: string): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    try {
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
    } catch {
      return toText(value);
    }
  }
  return toText(value);
}

function renderButton(
  values: Record<string, unknown>,
  events: Record<string, EventBinding>,
  children: ProgramChild[],
  ctx: BuildContext,
  path: string,
): HNode[] {
  const variant = asEnum(values.variant, ["primary", "secondary", "quiet"] as const, "primary");
  const disabled = asBoolean(values.disabled, false);
  const label = inlineText(children, ctx, path, false).trim();
  const binding = events.onClick;
  const clickHandler: ProgramEventHandler | undefined = binding
    ? () => ctx.dispatch(binding.expr, binding.source, path, { type: "click" })
    : undefined;
  return [
    hel(
      "button",
      ["iui-p-button", `iui-p-button--${variant}`],
      label ? [htext(label)] : [],
      { type: "button", disabled },
      undefined,
      clickHandler ? { click: clickHandler } : undefined,
    ),
  ];
}

function fieldShell(
  id: string,
  label: string,
  control: HNode[],
  extraClass?: string,
): HElementNode {
  return hel("div", ["iui-p-field", ...(extraClass ? [extraClass] : [])], [
    hel("label", ["iui-p-field-label"], [htext(label)], { for: id }),
    ...control,
  ]);
}

function renderSlider(
  values: Record<string, unknown>,
  events: Record<string, EventBinding>,
  ctx: BuildContext,
  path: string,
): HNode[] {
  const label = asString(values.label, "Slider");
  const min = asNumber(values.min, 0);
  const rawMax = asNumber(values.max, 100);
  const max = rawMax > min ? rawMax : min + 1;
  const step = Math.max(0.0001, asNumber(values.step, 1));
  const rawValue = asNumber(values.value, min);
  const value = Math.min(max, Math.max(min, rawValue));
  const suffix = asString(values.suffix, "");
  const id = ctx.idFor(path);
  const binding = events.onInput ?? events.onChange;
  const eventHandler: ProgramEventHandler | undefined = binding
    ? (native) => {
        const target = native.target as HTMLInputElement | null;
        const next = Number(target?.value);
        ctx.dispatch(binding.expr, binding.source, path, {
          type: "input",
          value: Number.isFinite(next) ? next : value,
        });
      }
    : undefined;
  const output = `${toText(value)}${suffix}`;
  const input = hel(
    "input",
    ["iui-p-range"],
    [],
    { type: "range", id, min, max, step, "aria-valuetext": output },
    { value: String(value) },
    eventHandler ? { input: eventHandler } : undefined,
  );
  return [
    hel("div", ["iui-p-field", "iui-p-field--range"], [
      hel("div", ["iui-p-field-head"], [
        hel("label", ["iui-p-field-label"], [htext(label)], { for: id }),
        hel("output", ["iui-p-field-output"], [htext(output)], { for: id }),
      ]),
      input,
    ]),
  ];
}

function renderNumberInput(
  values: Record<string, unknown>,
  events: Record<string, EventBinding>,
  ctx: BuildContext,
  path: string,
): HNode[] {
  const label = asString(values.label, "Number");
  const rawValue = values.value;
  const valueText =
    rawValue === null || rawValue === undefined
      ? ""
      : typeof rawValue === "number" && Number.isFinite(rawValue)
        ? String(rawValue)
        : asString(rawValue, "");
  const id = ctx.idFor(path);
  const binding = events.onInput ?? events.onChange;
  const eventHandler: ProgramEventHandler | undefined = binding
    ? (native) => {
        const target = native.target as HTMLInputElement | null;
        const raw = target?.value ?? "";
        const value = raw.trim() === "" ? null : Number(raw);
        ctx.dispatch(binding.expr, binding.source, path, {
          type: "input",
          value: value !== null && Number.isFinite(value) ? value : null,
        });
      }
    : undefined;
  const attrs: Record<string, string | number | boolean | null | undefined> = {
    type: "number",
    id,
    inputmode: "decimal",
  };
  if (typeof values.min === "number" && Number.isFinite(values.min)) attrs.min = values.min;
  if (typeof values.max === "number" && Number.isFinite(values.max)) attrs.max = values.max;
  if (typeof values.step === "number" && Number.isFinite(values.step)) attrs.step = values.step;
  const placeholder = asString(values.placeholder, "");
  if (placeholder) attrs.placeholder = placeholder;
  const suffix = asString(values.suffix, "");
  const input = hel(
    "input",
    ["iui-p-input"],
    [],
    attrs,
    { value: valueText },
    eventHandler ? { input: eventHandler } : undefined,
  );
  const control: HNode[] = suffix
    ? [hel("div", ["iui-p-control"], [input, hel("span", ["iui-p-suffix"], [htext(suffix)])])]
    : [input];
  return [fieldShell(id, label, control)];
}

function renderTextInput(
  values: Record<string, unknown>,
  events: Record<string, EventBinding>,
  ctx: BuildContext,
  path: string,
): HNode[] {
  const label = asString(values.label, "Text");
  const valueText = asString(values.value, "");
  const placeholder = asString(values.placeholder, "");
  const id = ctx.idFor(path);
  const binding = events.onInput ?? events.onChange;
  const eventHandler: ProgramEventHandler | undefined = binding
    ? (native) => {
        const target = native.target as HTMLInputElement | null;
        ctx.dispatch(binding.expr, binding.source, path, {
          type: "input",
          value: target?.value ?? "",
        });
      }
    : undefined;
  const attrs: Record<string, string | number | boolean | null | undefined> = {
    type: "text",
    id,
  };
  if (placeholder) attrs.placeholder = placeholder;
  return [
    fieldShell(id, label, [
      hel(
        "input",
        ["iui-p-input"],
        [],
        attrs,
        { value: valueText },
        eventHandler ? { input: eventHandler } : undefined,
      ),
    ]),
  ];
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
      const rawValue = record.value ?? record.label;
      const rawLabel = record.label ?? record.value;
      if (rawValue !== undefined && rawLabel !== undefined) {
        options.push({ value: toText(rawValue), label: toText(rawLabel) });
      }
    }
  }
  return options;
}

function renderSelect(
  values: Record<string, unknown>,
  events: Record<string, EventBinding>,
  ctx: BuildContext,
  path: string,
): HNode[] {
  const label = asString(values.label, "Select");
  const id = ctx.idFor(path);
  const options = normalizeOptions(values.options);
  if (!Array.isArray(values.options) && values.options !== undefined) {
    ctx.report({
      code: "invalid-prop",
      message: "Select options must be an array",
      path,
    });
  }
  const rawValue = values.value;
  const valueText = rawValue === null || rawValue === undefined ? "" : toText(rawValue);
  const binding = events.onChange ?? events.onInput;
  const eventHandler: ProgramEventHandler | undefined = binding
    ? (native) => {
        const target = native.target as HTMLSelectElement | null;
        ctx.dispatch(binding.expr, binding.source, path, {
          type: "change",
          value: target?.value ?? "",
        });
      }
    : undefined;
  const select = hel(
    "select",
    ["iui-p-input", "iui-p-select"],
    options.map((option) =>
      hel("option", [], [htext(option.label)], { value: option.value }),
    ),
    { id },
    { value: valueText },
    eventHandler ? { change: eventHandler } : undefined,
  );
  return [fieldShell(id, label, [select])];
}

function renderTable(
  values: Record<string, unknown>,
  ctx: BuildContext,
  path: string,
): HNode[] {
  const columnsRaw = values.columns;
  if (!Array.isArray(columnsRaw) || columnsRaw.length === 0) {
    if (columnsRaw !== undefined) {
      ctx.report({
        code: "invalid-prop",
        message: "Table columns must be a non-empty array",
        path,
      });
    }
    return [];
  }
  const columns = columnsRaw.map((column) => toText(column));
  let rowsRaw: unknown[] = [];
  if (Array.isArray(values.rows)) {
    rowsRaw = values.rows;
  } else if (values.rows !== undefined) {
    ctx.report({
      code: "invalid-prop",
      message: "Table rows must be an array",
      path,
    });
  }
  const rows: unknown[][] = rowsRaw.map((row) => {
    if (Array.isArray(row)) return row;
    if (row && typeof row === "object") {
      const record = row as Record<string, unknown>;
      return columns.map((column) => record[column]);
    }
    return [];
  });
  const numericColumn = columns.map((_, columnIndex) => {
    const present = rows
      .map((row) => row[columnIndex])
      .filter((value) => value !== null && value !== undefined && value !== "");
    return present.length > 0 && present.every((value) => typeof value === "number");
  });
  const caption = asString(values.caption, "").trim();
  const headCells = columns.map((column, columnIndex) =>
    hel(
      "th",
      numericColumn[columnIndex] ? ["iui-p-align-end"] : [],
      [htext(column)],
      { scope: "col" },
    ),
  );
  const bodyRows = rows.map((row) =>
    hel(
      "tr",
      [],
      columns.map((_, columnIndex) => {
        const value = row[columnIndex];
        const classes: string[] = [];
        if (numericColumn[columnIndex]) classes.push("iui-p-align-end");
        if (typeof value === "number") classes.push("iui-p-num");
        return hel("td", classes, [htext(toText(value))]);
      }),
    ),
  );
  const tableChildren: HNode[] = [];
  if (caption) tableChildren.push(hel("caption", ["iui-p-table-caption"], [htext(caption)]));
  tableChildren.push(hel("thead", [], [hel("tr", [], headCells)]));
  tableChildren.push(hel("tbody", [], bodyRows));
  const table = hel("table", ["iui-p-table"], tableChildren);
  return [
    hel(
      "div",
      ["iui-p-table-wrap"],
      [table],
      {
        role: "region",
        tabindex: 0,
        "aria-label": caption || "Data table",
      },
    ),
  ];
}

function renderImage(
  values: Record<string, unknown>,
  ctx: BuildContext,
  path: string,
): HNode[] {
  const rawSrc = values.src;
  const src = safeProgramUrl(rawSrc, "image");
  if (!src) {
    if (rawSrc !== undefined) {
      ctx.report({
        code: "unsafe-url",
        message: "Image src is not a safe URL",
        path,
      });
    }
    return [];
  }
  const alt = asString(values.alt, "");
  const caption = asString(values.caption, "").trim();
  const img = hel(
    "img",
    ["iui-p-image"],
    [],
    { src, alt, loading: "lazy", decoding: "async" },
  );
  const children: HNode[] = [img];
  if (caption) {
    children.push(hel("figcaption", ["iui-p-figure-caption"], [htext(caption)]));
  }
  return [hel("figure", ["iui-p-figure"], children)];
}

function renderElement(
  node: ProgramElementNode,
  ctx: BuildContext,
  path: string,
): HNode[] {
  const spec = componentSpec(node.tag);
  if (!spec) {
    return buildBlocks(node.children, ctx, path);
  }
  const { values, events } = resolveProps(node, ctx, path);
  switch (spec.tag) {
    case "Stack": {
      const gap = asEnum(values.gap, ["sm", "md", "lg"] as const, "md");
      return [
        hel("div", ["iui-p-stack", `iui-p-gap-${gap}`], buildBlocks(node.children, ctx, path)),
      ];
    }
    case "Row": {
      const gap = asEnum(values.gap, ["sm", "md", "lg"] as const, "md");
      const align = asEnum(
        values.align,
        ["start", "center", "end", "stretch"] as const,
        "stretch",
      );
      const justify = asEnum(
        values.justify,
        ["start", "center", "end", "between"] as const,
        "start",
      );
      const wrap = asBoolean(values.wrap, true);
      return [
        hel(
          "div",
          [
            "iui-p-row",
            `iui-p-gap-${gap}`,
            `iui-p-align-${align}`,
            `iui-p-justify-${justify}`,
            ...(wrap ? ["iui-p-wrap"] : []),
          ],
          buildBlocks(node.children, ctx, path),
        ),
      ];
    }
    case "Grid": {
      const rawColumns = Math.round(asNumber(values.columns, 2));
      const columns = Math.max(1, Math.min(4, rawColumns));
      const gap = asEnum(values.gap, ["sm", "md", "lg"] as const, "md");
      return [
        hel(
          "div",
          ["iui-p-grid", `iui-p-cols-${columns}`, `iui-p-gap-${gap}`],
          buildBlocks(node.children, ctx, path),
        ),
      ];
    }
    case "Box": {
      const tone = asEnum(
        values.tone,
        ["plain", "surface", "muted", "accent", "warning"] as const,
        "surface",
      );
      const padding = asEnum(
        values.padding,
        ["none", "sm", "md", "lg"] as const,
        "md",
      );
      return [
        hel(
          "div",
          ["iui-p-box", `iui-p-box--${tone}`, `iui-p-pad-${padding}`],
          buildBlocks(node.children, ctx, path),
        ),
      ];
    }
    case "Markdown": {
      const source = inlineText(node.children, ctx, path, false);
      return source.trim() ? [markdownWrapper(source)] : [];
    }
    case "Text": {
      const variant = asEnum(
        values.variant,
        ["body", "title", "subtitle", "caption", "label"] as const,
        "body",
      );
      const tone = asEnum(
        values.tone,
        ["default", "muted", "accent", "success", "warning", "danger"] as const,
        "default",
      );
      const tagName = variant === "title" ? "h2" : variant === "subtitle" ? "h3" : "p";
      const source = inlineText(node.children, ctx, path, false).trim();
      return [
        hel(
          tagName,
          ["iui-p-text", `iui-p-text--${variant}`, `iui-p-tone-${tone}`],
          renderInline(source),
        ),
      ];
    }
    case "Callout": {
      const tone = asEnum(
        values.tone,
        ["info", "success", "warning", "danger"] as const,
        "info",
      );
      const title = asString(values.title, "").trim();
      const children: HNode[] = [];
      if (title) children.push(hel("p", ["iui-p-callout-title"], [htext(title)]));
      children.push(...buildBlocks(node.children, ctx, path));
      return [
        hel("div", ["iui-p-callout", `iui-p-callout--${tone}`], children, { role: "note" }),
      ];
    }
    case "Metric": {
      const label = asString(values.label, "");
      const detail = asString(values.detail, "").trim();
      const tone = asEnum(
        values.tone,
        ["default", "muted", "accent", "success", "warning", "danger"] as const,
        "default",
      );
      const children: HNode[] = [
        hel("p", ["iui-p-metric-label"], [htext(label)]),
        hel("p", ["iui-p-metric-value"], [htext(formatMetric(values.value, ctx.locale))]),
      ];
      if (detail) children.push(hel("p", ["iui-p-metric-detail"], [htext(detail)]));
      return [hel("div", ["iui-p-metric", `iui-p-tone-${tone}`], children)];
    }
    case "Badge": {
      const tone = asEnum(
        values.tone,
        ["neutral", "accent", "success", "warning", "danger"] as const,
        "neutral",
      );
      const label = inlineText(node.children, ctx, path, false).trim();
      return [
        hel("span", ["iui-p-badge", `iui-p-badge--${tone}`], label ? [htext(label)] : []),
      ];
    }
    case "Table":
      return renderTable(values, ctx, path);
    case "Image":
      return renderImage(values, ctx, path);
    case "Button":
      return renderButton(values, events, node.children, ctx, path);
    case "Slider":
      return renderSlider(values, events, ctx, path);
    case "NumberInput":
      return renderNumberInput(values, events, ctx, path);
    case "TextInput":
      return renderTextInput(values, events, ctx, path);
    case "Select":
      return renderSelect(values, events, ctx, path);
  }
}

function buildElement(
  node: ProgramElementNode,
  ctx: BuildContext,
  path: string,
): HNode[] {
  return renderElement(node, ctx, path);
}

export function buildDocumentNodes(document: ProgramDocument, ctx: BuildContext): HNode[] {
  return buildBlocks(document.children, ctx, "root");
}
