/** Core L1 primitives. These are the only structured tags shipped in the protocol. */
export const PRIMITIVE_TAGS = [
  "Stack",
  "Row",
  "Grid",
  "Box",
  "Markdown",
  "Text",
  "Callout",
  "Metric",
  "Badge",
  "Table",
  "Image",
  "Button",
  "Slider",
  "NumberInput",
  "TextInput",
  "Select",
] as const;

export type PrimitiveTag = (typeof PRIMITIVE_TAGS)[number];

/** L1 control-flow tags. They are core syntax, not host extensions. */
export const CONTROL_TAGS = ["Show", "Each"] as const;

export type ControlTag = (typeof CONTROL_TAGS)[number];

export const STATE_TAG = "State";
export const SANDBOX_TAG = "Sandbox";

/** L1 core tags: 16 primitives plus Show and Each. */
export const CORE_TAGS = [...PRIMITIVE_TAGS, ...CONTROL_TAGS] as const;

export type CoreTag = (typeof CORE_TAGS)[number];
export type KnownTag = CoreTag | "Sandbox";

export const CORE_TAG_SET = new Set<string>(CORE_TAGS);
export const PRIMITIVE_TAG_SET = new Set<string>(PRIMITIVE_TAGS);

/**
 * Tags that never own children. A missing self-closing slash on a streamed
 * fragment is tolerated so an opening tag cannot swallow its siblings.
 */
export const VOID_TAGS = new Set<string>([
  "Metric",
  "Table",
  "Image",
  "Slider",
  "NumberInput",
  "TextInput",
  "Select",
  SANDBOX_TAG,
]);

const CANONICAL = new Map<string, KnownTag | typeof STATE_TAG>();
for (const tag of CORE_TAGS) CANONICAL.set(tag.toLowerCase(), tag);
CANONICAL.set(SANDBOX_TAG.toLowerCase(), SANDBOX_TAG);
CANONICAL.set(STATE_TAG.toLowerCase(), STATE_TAG);

export function canonicalKnownTag(raw: string): KnownTag | typeof STATE_TAG | null {
  return CANONICAL.get(raw.toLowerCase()) ?? null;
}

export function isKnownTagName(raw: string): boolean {
  return CANONICAL.has(raw.toLowerCase());
}

export function isExtensionTagName(raw: string): boolean {
  return /^[A-Z][A-Za-z0-9-]*$/.test(raw) && !isKnownTagName(raw) && raw !== STATE_TAG;
}
