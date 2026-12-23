import type { SurfaceView, ViewNode } from "./types.js";

const BLOCKS = new Set([
  "div",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "blockquote",
  "pre",
  "section",
  "aside",
  "figure",
  "figcaption",
  "label",
  "output",
  "table",
]);

/** Produce a readable text fallback for hosts that cannot display a surface. */
export function surfaceViewToText(view: SurfaceView): string {
  function visit(node: ViewNode): string {
    if (node.kind === "text") return node.text;
    if (node.kind === "extension" || node.kind === "sandbox") {
      return node.fallback.map(visit).join("");
    }
    if (node.tag === "br") return "\n";
    if (node.tag === "img") return String(node.attrs?.alt ?? "");
    if (node.tag === "input" || node.tag === "select") return String(node.props?.value ?? "");
    if (node.tag === "tr") {
      return `\n${node.children
        .map(visit)
        .map((text) => text.trim())
        .join(" | ")}\n`;
    }
    const text = node.children.map(visit).join("");
    return BLOCKS.has(node.tag) ? `\n${text}\n` : text;
  }
  return view.children
    .map(visit)
    .join("")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
