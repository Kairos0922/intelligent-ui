import { frag } from "./dom";
import { safeUrl } from "./security";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderInline(md: string): DocumentFragment {
  const html = escapeHtml(md)
    .replace(
      /\[([^\]]+)\]\(([^)\s]+)\)/g,
      (match, label: string, href: string) => {
        // `href` is already HTML-escaped; only http(s)/mailto/tel and relative
        // targets survive, so a model cannot inject a javascript: link.
        const safe = safeUrl(href, "link");
        if (!safe) return label;
        return `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`;
      },
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const f = frag();
  f.append(tpl.content);
  return f;
}

const UL = /^\s*[-*]\s/;
const OL = /^\s*\d+[.)]\s/;

function appendMarkdownLine(f: DocumentFragment | HTMLElement, line: string): void {
  const heading = line.match(/^\s{0,3}#{1,6}\s+(.+)$/);
  if (heading) {
    const strong = document.createElement("strong");
    strong.append(renderInline(heading[1] ?? ""));
    f.append(strong);
  } else {
    f.append(renderInline(line.replace(/^\s{0,3}#{1,6}\s*/, "")));
  }
}

function appendListRun(f: DocumentFragment | HTMLElement, lines: string[], start: number): number {
  const ordered = OL.test(lines[start] ?? "");
  const list = document.createElement(ordered ? "ol" : "ul");
  let index = start;
  while (index < lines.length) {
    const item = lines[index] ?? "";
    if (ordered ? !OL.test(item) : !UL.test(item)) break;
    const li = document.createElement("li");
    li.append(renderInline(item.replace(/^\s*(?:[-*]|\d+[.)])\s/, "")));
    list.append(li);
    index += 1;
  }
  f.append(list);
  return index;
}

function appendMixed(f: DocumentFragment | HTMLElement, lines: string[], firstTag?: string): void {
  let index = 0;
  let started = false;
  let block: HTMLElement | null = null;
  let first = true;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (UL.test(line) || OL.test(line)) {
      index = appendListRun(f, lines, index);
      started = true;
      block = null;
      first = true;
    } else {
      if (firstTag && !started && !line.trim()) {
        index += 1;
        continue;
      }
      let target: DocumentFragment | HTMLElement = f;
      if (firstTag) {
        if (!block) {
          block = document.createElement(started ? "p" : firstTag);
          f.append(block);
          started = true;
          first = true;
        }
        target = block;
      }
      if (!first) target.append(document.createElement("br"));
      appendMarkdownLine(target, line);
      first = false;
      index += 1;
    }
  }
}

/**
 * Render a streamed block whose markdown is still growing.
 * The block element may be swapped (p -> ul -> ol) while streaming;
 * the current element is returned so callers can keep their reference.
 */
export function renderBlock(
  container: HTMLElement,
  md: string,
  opts: { allowList?: boolean } = {},
): HTMLElement {
  const lines = md.split("\n");
  // a trailing empty line is just an unfinished newline while streaming
  while (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();

  const allowList = opts.allowList !== false;
  /** the block's "base" tag: recorded when a list swap happens, otherwise the
   *  element's own tag (headings keep their level) */
  const baseTag = (el: HTMLElement) => (el.dataset.tag ?? el.tagName).toUpperCase();
  const base = baseTag(container);
  const isHeading = /^H[1-6]$/.test(base);
  const isList = (line: string) => UL.test(line) || OL.test(line);
  const headingList = allowList && isHeading && lines.some(isList);
  const canList = allowList && !isHeading;
  const isUl = canList && lines.length > 0 && lines.every((l) => UL.test(l));
  const isOl = canList && lines.length > 0 && lines.every((l) => OL.test(l));
  const hasList = canList && lines.some(isList);
  const wantTag = isUl ? "UL" : isOl ? "OL" : base;

  // A heading op sometimes receives bullet lines in a later md op. Keep
  // the heading as a sibling of the lists instead of literal markers.
  if (headingList) {
    let section = container;
    if (section.tagName !== "DIV" || section.dataset.tag !== base.toLowerCase()) {
      const next = document.createElement("div");
      for (const a of Array.from(section.attributes)) next.setAttribute(a.name, a.value);
      next.classList.add("iui-md-section");
      next.dataset.tag = base.toLowerCase();
      section.replaceWith(next);
      section = next;
    }
    const f = frag();
    appendMixed(f, lines, base.toLowerCase());
    section.replaceChildren(f);
    return section;
  }

  let el = container;
  if (el.tagName !== wantTag) {
    const next = document.createElement(wantTag.toLowerCase());
    for (const a of Array.from(el.attributes)) next.setAttribute(a.name, a.value);
    next.dataset.tag = baseTag(el).toLowerCase();
    el.parentElement?.replaceChild(next, el);
    el = next;
  }

  if (isUl || isOl) {
    const f = frag();
    for (const line of lines) {
      const li = document.createElement("li");
      li.append(renderInline(line.replace(/^\s*(?:[-*]|\d+[.)])\s/, "")));
      f.append(li);
    }
    el.replaceChildren(f);
  } else if (hasList) {
    const f = frag();
    appendMixed(f, lines);
    el.replaceChildren(f);
  } else {
    const f = frag();
    lines.forEach((p, i) => {
      if (i) f.append(document.createElement("br"));
      appendMarkdownLine(f, p);
    });
    el.replaceChildren(f);
  }
  return el;
}
