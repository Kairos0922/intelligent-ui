import { safeSurfaceUrl } from "./safety";
import type {
  ViewElementNode,
  ViewEventHandler,
  ViewNode,
  ViewTextNode,
} from "./types";

type ViewAttrs = Record<string, string | number | boolean | null | undefined>;

export interface MarkdownRenderOptions {
  /** Host policy for link URLs after safeSurfaceUrl validation. */
  allowLink?: (url: string) => boolean;
  /** Host-owned activation; when set, clicks are intercepted with preventDefault. */
  openLink?: (url: string) => void;
}

function el(
  tag: string,
  classes: string[],
  children: ViewNode[],
  attrs?: ViewAttrs,
  events?: Record<string, ViewEventHandler>,
): ViewElementNode {
  return { kind: "element", tag, classes, attrs, events, children };
}

function txt(value: string): ViewTextNode {
  return { kind: "text", text: value };
}

const INLINE_PATTERN =
  /\*\*([^*]+?)\*\*|\*([^*\n]+?)\*|(`+)([\s\S]*?)\3|\[([^\]\n]+)\]\(([^)\s]+)\)/;

function isLinkAllowed(url: string, options?: MarkdownRenderOptions): boolean {
  if (!options?.allowLink) return true;
  try {
    return options.allowLink(url);
  } catch {
    return false;
  }
}

/** Render safe inline Markdown to host nodes. Raw HTML stays text. */
export function renderInline(
  source: string,
  options?: MarkdownRenderOptions,
): ViewNode[] {
  const nodes: ViewNode[] = [];
  let rest = source;
  let guard = 0;
  while (rest.length > 0 && guard < 500) {
    const match = INLINE_PATTERN.exec(rest);
    if (!match) {
      nodes.push(txt(rest));
      rest = "";
      break;
    }
    if (match.index > 0) {
      nodes.push(txt(rest.slice(0, match.index)));
    }
    if (match[1] !== undefined) {
      nodes.push(el("strong", [], renderInline(match[1], options)));
    } else if (match[2] !== undefined) {
      nodes.push(el("em", [], renderInline(match[2], options)));
    } else if (match[3] !== undefined) {
      nodes.push(el("code", ["iui-p-md-code"], [txt(match[4] ?? "")]));
    } else if (match[5] !== undefined && match[6] !== undefined) {
      const label = match[5];
      const href = match[6];
      const safe = safeSurfaceUrl(href, "link");
      if (safe && isLinkAllowed(safe, options)) {
        const events: Record<string, ViewEventHandler> | undefined = options?.openLink
          ? {
              click: (event) => {
                event.preventDefault();
                options.openLink?.(safe);
              },
            }
          : undefined;
        nodes.push(
          el(
            "a",
            [],
            renderInline(label, options),
            {
              href: safe,
              target: "_blank",
              rel: "noopener noreferrer",
            },
            events,
          ),
        );
      } else {
        nodes.push(...renderInline(label, options));
      }
    }
    rest = rest.slice(match.index + match[0].length);
    guard += 1;
  }
  if (rest.length > 0) nodes.push(txt(rest));
  return nodes;
}

function parseTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  if (!line.includes("|")) return false;
  const cells = parseTableCells(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

type Align = "start" | "center" | "end";

function alignmentFor(cell: string): Align | null {
  const left = cell.startsWith(":");
  const right = cell.endsWith(":");
  if (left && right) return "center";
  if (right) return "end";
  if (left) return "start";
  return null;
}

function alignClass(align: Align | null): string | null {
  if (align === "end") return "iui-p-align-end";
  if (align === "center") return "iui-p-align-center";
  return null;
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  if (!line.trim()) return true;
  if (/^\s*```/.test(line)) return true;
  if (/^\s{0,3}#{1,6}\s+/.test(line)) return true;
  if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return true;
  if (/^\s*>\s?/.test(line)) return true;
  if (/^\s*[-*+]\s+/.test(line)) return true;
  if (/^\s*\d+[.)]\s+/.test(line)) return true;
  if (line.includes("|") && isTableSeparator(lines[index + 1] ?? "")) return true;
  return false;
}

function renderMarkdownTable(
  lines: string[],
  start: number,
  options?: MarkdownRenderOptions,
): { node: ViewElementNode; next: number } {
  const headerCells = parseTableCells(lines[start] ?? "");
  const separatorCells = parseTableCells(lines[start + 1] ?? "");
  const alignments = headerCells.map((_, index) => {
    const separator = separatorCells[index] ?? "";
    return alignmentFor(separator);
  });
  const headCells: ViewNode[] = headerCells.map((cell, index) => {
    const classes = alignClass(alignments[index] ?? null);
    return el(
      "th",
      classes ? [classes] : [],
      renderInline(cell, options),
      { scope: "col" },
    );
  });
  const bodyRows: ViewNode[] = [];
  let cursor = start + 2;
  while (cursor < lines.length) {
    const line = lines[cursor] ?? "";
    if (!line.trim() || !line.includes("|")) break;
    const cells = parseTableCells(line);
    const rowCells: ViewNode[] = headerCells.map((_, index) => {
      const value = cells[index] ?? "";
      const classes = alignClass(alignments[index] ?? null);
      return el("td", classes ? [classes] : [], renderInline(value, options));
    });
    bodyRows.push(el("tr", [], rowCells));
    cursor += 1;
  }
  const table = el("table", ["iui-p-table", "iui-p-md-table"], [
    el("thead", [], [el("tr", [], headCells)]),
    el("tbody", [], bodyRows),
  ]);
  return { node: el("div", ["iui-p-table-wrap"], [table]), next: cursor };
}

function fenceOpening(line: string): { run: number; language?: string } | null {
  const match = /^\s*(`{3,})(.*)$/.exec(line);
  if (!match?.[1]) return null;
  const run = match[1].length;
  const info = (match[2] ?? "").trim();
  const language = info && /^[A-Za-z0-9_-]+$/.test(info) ? info : undefined;
  return { run, language };
}

function isFenceClose(line: string, run: number): boolean {
  const match = /^\s*(`{3,})\s*$/.exec(line);
  return Boolean(match?.[1] && match[1].length >= run);
}

/** Render a Markdown block string to host nodes with no HTML interpretation. */
export function renderMarkdown(
  source: string,
  options?: MarkdownRenderOptions,
): ViewNode[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const out: ViewNode[] = [];
  let cursor = 0;
  while (cursor < lines.length) {
    const line = lines[cursor] ?? "";
    if (!line.trim()) {
      cursor += 1;
      continue;
    }
    const fence = fenceOpening(line);
    if (fence) {
      const codeLines: string[] = [];
      cursor += 1;
      while (cursor < lines.length && !isFenceClose(lines[cursor] ?? "", fence.run)) {
        codeLines.push(lines[cursor] ?? "");
        cursor += 1;
      }
      if (cursor < lines.length) cursor += 1;
      const attrs: ViewAttrs | undefined = fence.language
        ? { "data-lang": fence.language }
        : undefined;
      out.push(
        el(
          "pre",
          ["iui-p-md-pre"],
          [
            el("code", ["iui-p-md-code-block"], [txt(codeLines.join("\n"))]),
          ],
          attrs,
        ),
      );
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = Math.min(6, (heading[1]?.length ?? 1) + 1);
      out.push(
        el(
          `h${level}`,
          ["iui-p-md-heading"],
          renderInline(heading[2] ?? "", options),
        ),
      );
      cursor += 1;
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push(el("hr", ["iui-p-md-hr"], []));
      cursor += 1;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (cursor < lines.length && /^\s*>\s?/.test(lines[cursor] ?? "")) {
        quoteLines.push((lines[cursor] ?? "").replace(/^\s*>\s?/, ""));
        cursor += 1;
      }
      out.push(
        el(
          "blockquote",
          ["iui-p-md-quote"],
          renderMarkdown(quoteLines.join("\n"), options),
        ),
      );
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: ViewNode[] = [];
      while (cursor < lines.length && /^\s*[-*+]\s+/.test(lines[cursor] ?? "")) {
        items.push(
          el(
            "li",
            [],
            renderInline(
              (lines[cursor] ?? "").replace(/^\s*[-*+]\s+/, ""),
              options,
            ),
          ),
        );
        cursor += 1;
      }
      out.push(el("ul", ["iui-p-md-list"], items));
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const firstMatch = line.match(/^\s*(\d+)[.)]\s+/);
      const start = Number(firstMatch?.[1] ?? "1");
      const items: ViewNode[] = [];
      while (cursor < lines.length) {
        const itemMatch = (lines[cursor] ?? "").match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (!itemMatch) break;
        items.push(el("li", [], renderInline(itemMatch[2] ?? "", options)));
        cursor += 1;
      }
      const attrs: ViewAttrs = {};
      if (Number.isFinite(start) && start !== 1) attrs.start = start;
      out.push(el("ol", ["iui-p-md-list"], items, attrs));
      continue;
    }
    if (line.includes("|") && isTableSeparator(lines[cursor + 1] ?? "")) {
      const table = renderMarkdownTable(lines, cursor, options);
      out.push(table.node);
      cursor = table.next;
      continue;
    }
    const paragraph: string[] = [line.trim()];
    cursor += 1;
    while (cursor < lines.length && !isBlockStart(lines, cursor)) {
      paragraph.push((lines[cursor] ?? "").trim());
      cursor += 1;
    }
    out.push(
      el("p", ["iui-p-md-p"], renderInline(paragraph.join(" "), options)),
    );
  }
  return out;
}
