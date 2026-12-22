import type { PrimitiveTag } from "./tags.js";

export type PropType = "string" | "number" | "boolean" | "enum" | "array" | "any" | "event";

export interface PropSpec {
  readonly type: PropType;
  readonly values?: readonly string[];
  readonly required?: boolean;
  readonly min?: number;
  readonly max?: number;
}

export type ChildMode = "blocks" | "inline" | "markdown" | "none";

export interface ComponentSpec {
  readonly tag: PrimitiveTag;
  readonly childMode: ChildMode;
  readonly props: Readonly<Record<string, PropSpec>>;
}

const str: PropSpec = { type: "string" };
const bool: PropSpec = { type: "boolean" };
const any: PropSpec = { type: "any" };
const event: PropSpec = { type: "event" };
const number: PropSpec = { type: "number" };
const array: PropSpec = { type: "array" };
const gap: PropSpec = { type: "enum", values: ["sm", "md", "lg"] };

const SPEC_LIST: ComponentSpec[] = [
  {
    tag: "Stack",
    childMode: "blocks",
    props: { gap },
  },
  {
    tag: "Row",
    childMode: "blocks",
    props: {
      gap,
      wrap: bool,
      align: { type: "enum", values: ["start", "center", "end", "stretch"] },
      justify: { type: "enum", values: ["start", "center", "end", "between"] },
    },
  },
  {
    tag: "Grid",
    childMode: "blocks",
    props: {
      columns: { type: "number", min: 1, max: 4 },
      gap,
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

// The registry is shared by the compiler and consumers. Freeze its nested
// descriptors so a consumer cannot change the protocol for other runtimes.
for (const spec of SPEC_LIST) {
  for (const prop of Object.values(spec.props)) {
    if (prop.values) Object.freeze(prop.values);
    Object.freeze(prop);
  }
  Object.freeze(spec.props);
  Object.freeze(spec);
}
Object.freeze(SPEC_LIST);

const SPEC_MAP = new Map<string, ComponentSpec>(
  SPEC_LIST.map((spec) => [spec.tag.toLowerCase(), spec] as const),
);

export function componentSpec(tag: string): ComponentSpec | undefined {
  return SPEC_MAP.get(tag.toLowerCase());
}

export function primitiveSpecs(): readonly ComponentSpec[] {
  return SPEC_LIST;
}
