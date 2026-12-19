/** Public primitive names for the IUI-2 program kernel. */
export const PROGRAM_TAGS = [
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

export type ProgramTag = (typeof PROGRAM_TAGS)[number];

export const PROGRAM_STATE_TAG = "State";

/**
 * Primitives that never take children. A missing self-closing slash on these
 * tags is tolerated so streamed HTML-style output does not swallow siblings.
 */
export const VOID_PROGRAM_TAGS = new Set([
  "Metric",
  "Table",
  "Image",
  "Slider",
  "NumberInput",
  "TextInput",
  "Select",
]);

const CANONICAL_TAGS = new Map<string, string>(
  PROGRAM_TAGS.map((tag) => [tag.toLowerCase(), tag] as const),
);
CANONICAL_TAGS.set(PROGRAM_STATE_TAG.toLowerCase(), PROGRAM_STATE_TAG);

export function canonicalTagName(raw: string): string {
  return CANONICAL_TAGS.get(raw.toLowerCase()) ?? raw;
}

export function isKnownTagName(raw: string): boolean {
  return CANONICAL_TAGS.has(raw.toLowerCase());
}

export function isProgramTag(tag: string): tag is ProgramTag {
  return CANONICAL_TAGS.get(tag.toLowerCase()) === tag && tag !== PROGRAM_STATE_TAG;
}
