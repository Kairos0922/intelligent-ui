import { findMatchingBrace, parseExpression, SurfaceExpressionError, type SurfaceExpr } from "./expression";
import {
  canonicalKnownTag,
  isKnownTagName,
  SANDBOX_TAG,
  STATE_TAG,
  VOID_TAGS,
} from "./tags";
import type { DiagnosticSeverity, SurfaceDiagnostic } from "./types";

export const MAX_SOURCE_LENGTH = 200_000;
export const MAX_SOURCE_NODES = 2_000;
export const MAX_SOURCE_DEPTH = 64;

export interface SourceStaticAttr {
  kind: "static";
  value: unknown;
}

export interface SourceExpressionAttr {
  kind: "expression";
  expr: SurfaceExpr;
  source: string;
}

export type SourceAttr = SourceStaticAttr | SourceExpressionAttr;

export interface SourceTextNode {
  kind: "text";
  value: string;
}

export interface SourceInterpolationNode {
  kind: "interpolation";
  expr: SurfaceExpr;
  source: string;
}

export interface SourceMarkdownNode {
  kind: "markdown";
  source: string;
}

export interface SourceElementNode {
  kind: "element";
  tag: string;
  attrs: Record<string, SourceAttr>;
  children: SourceChild[];
  selfClosing: boolean;
}

export type SourceChild =
  | SourceTextNode
  | SourceInterpolationNode
  | SourceMarkdownNode
  | SourceElementNode;

export interface SourceStateDeclaration {
  name: string;
  expr: SurfaceExpr;
  source: string;
}

export interface ParsedSource {
  kind: "source";
  children: SourceChild[];
  state: SourceStateDeclaration[];
}

export interface SourceParseResult {
  document: ParsedSource;
  pending: boolean;
  diagnostics: SurfaceDiagnostic[];
}

interface OpenFrame {
  node: SourceElementNode;
  text: string;
  offset: number;
}

interface OpenTagProbe {
  kind: "open";
  rawName: string;
  nameEnd: number;
}

interface CloseTagProbe {
  kind: "close";
  rawName: string;
  nameEnd: number;
}

type TagProbe =
  | OpenTagProbe
  | CloseTagProbe
  | { kind: "incomplete" }
  | { kind: "none" };

const KNOWN_PREFIXES = [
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
  "Show",
  "Each",
  "Sandbox",
  "State",
].map((tag) => tag.toLowerCase());

function couldBeTagPrefix(rawName: string): boolean {
  if (rawName.length === 0) return true;
  if (/^[A-Z]/.test(rawName)) return true;
  const lower = rawName.toLowerCase();
  return KNOWN_PREFIXES.some((tag) => tag.startsWith(lower));
}

function canonicalSourceTag(raw: string): string {
  return canonicalKnownTag(raw) ?? raw;
}

export function probeTagStart(source: string, index: number): TagProbe {
  if (source[index] !== "<") return { kind: "none" };
  let cursor = index + 1;
  if (cursor >= source.length) return { kind: "incomplete" };
  let closing = false;
  if (source[cursor] === "/") {
    closing = true;
    cursor += 1;
    if (cursor >= source.length) return { kind: "incomplete" };
  }
  const first = source[cursor] ?? "";
  if (!/[A-Za-z]/.test(first)) return { kind: "none" };
  const start = cursor;
  while (cursor < source.length) {
    const ch = source[cursor] ?? "";
    if (!/[A-Za-z0-9-]/.test(ch)) break;
    cursor += 1;
  }
  const rawName = source.slice(start, cursor);
  const known = isKnownTagName(rawName);
  const maybeExtension = /^[A-Z]/.test(rawName);
  if (cursor >= source.length) {
    return couldBeTagPrefix(rawName) ? { kind: "incomplete" } : { kind: "none" };
  }
  const next = source[cursor] ?? "";
  const boundary = next === ">" || next === "/" || /\s/.test(next);
  if (!boundary) return { kind: "none" };
  if (!known && !maybeExtension) return { kind: "none" };
  return closing
    ? { kind: "close", rawName, nameEnd: cursor }
    : { kind: "open", rawName, nameEnd: cursor };
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseUnquotedValue(raw: string): unknown {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw)) {
    const num = Number(raw);
    if (Number.isFinite(num)) return num;
  }
  return raw;
}

interface TagParseResult {
  status: "ok" | "incomplete";
  attrs?: Record<string, SourceAttr>;
  selfClosing?: boolean;
  end?: number;
  diagnostics?: SurfaceDiagnostic[];
}

function parseOpenTag(source: string, start: number, probe: OpenTagProbe): TagParseResult {
  let cursor = probe.nameEnd;
  const attrs: Record<string, SourceAttr> = Object.create(null) as Record<string, SourceAttr>;
  const diagnostics: SurfaceDiagnostic[] = [];
  while (cursor < source.length) {
    while (cursor < source.length && /\s/.test(source[cursor] ?? "")) cursor += 1;
    if (cursor >= source.length) return { status: "incomplete" };
    if (source.startsWith("/>", cursor)) {
      return { status: "ok", attrs, selfClosing: true, end: cursor + 2, diagnostics };
    }
    if (source[cursor] === ">") {
      return { status: "ok", attrs, selfClosing: false, end: cursor + 1, diagnostics };
    }
    const ch = source[cursor] ?? "";
    if (!/[A-Za-z_]/.test(ch)) {
      diagnostics.push({
        code: "syntax",
        message: `Unexpected character "${ch}" in start tag`,
        offset: start + cursor,
      });
      cursor += 1;
      continue;
    }
    const nameStart = cursor;
    while (cursor < source.length && /[A-Za-z0-9_-]/.test(source[cursor] ?? "")) {
      cursor += 1;
    }
    const name = source.slice(nameStart, cursor);
    while (cursor < source.length && /\s/.test(source[cursor] ?? "")) cursor += 1;
    if (cursor >= source.length) return { status: "incomplete" };
    if (source[cursor] !== "=") {
      attrs[name] = { kind: "static", value: true };
      continue;
    }
    cursor += 1;
    while (cursor < source.length && /\s/.test(source[cursor] ?? "")) cursor += 1;
    if (cursor >= source.length) return { status: "incomplete" };
    const valueChar = source[cursor] ?? "";
    if (valueChar === '"' || valueChar === "'") {
      cursor += 1;
      const valueStart = cursor;
      let closed = false;
      while (cursor < source.length) {
        if (source[cursor] === valueChar) {
          closed = true;
          break;
        }
        cursor += 1;
      }
      if (!closed) return { status: "incomplete" };
      const raw = source.slice(valueStart, cursor);
      cursor += 1;
      attrs[name] = { kind: "static", value: decodeEntities(raw) };
      continue;
    }
    if (valueChar === "{") {
      const end = findMatchingBrace(source, cursor);
      if (end < 0) return { status: "incomplete" };
      const exprSource = source.slice(cursor + 1, end).trim();
      try {
        const expr = parseExpression(exprSource);
        attrs[name] = { kind: "expression", expr, source: exprSource };
      } catch (error) {
        if (error instanceof SurfaceExpressionError) {
          diagnostics.push({
            code: "expression",
            message: error.message,
            offset: start + cursor + 1 + error.offset,
          });
        } else {
          diagnostics.push({
            code: "expression",
            message: "Invalid expression",
            offset: start + cursor + 1,
          });
        }
      }
      cursor = end + 1;
      continue;
    }
    if (valueChar === ">") {
      diagnostics.push({
        code: "syntax",
        message: `Missing value for attribute "${name}"`,
        offset: start + cursor,
      });
      attrs[name] = { kind: "static", value: true };
      continue;
    }
    const valueStart = cursor;
    while (cursor < source.length && !/[\s/>]/.test(source[cursor] ?? "")) {
      cursor += 1;
    }
    if (cursor >= source.length) return { status: "incomplete" };
    const raw = source.slice(valueStart, cursor);
    attrs[name] = { kind: "static", value: parseUnquotedValue(raw) };
  }
  return { status: "incomplete" };
}

function parseCloseTag(source: string, start: number, probe: CloseTagProbe): TagParseResult {
  let cursor = probe.nameEnd;
  while (cursor < source.length && /\s/.test(source[cursor] ?? "")) cursor += 1;
  if (cursor >= source.length) return { status: "incomplete" };
  if (source[cursor] === ">") {
    return { status: "ok", end: cursor + 1, diagnostics: [] };
  }
  const closeIndex = source.indexOf(">", cursor);
  if (closeIndex < 0) return { status: "incomplete" };
  return {
    status: "ok",
    end: closeIndex + 1,
    diagnostics: [
      {
        code: "syntax",
        message: `Unexpected tokens in closing tag </${probe.rawName}>`,
        offset: start + cursor,
      },
    ],
  };
}

function makeLiteralExpr(value: unknown): { expr: SurfaceExpr; source: string } {
  if (typeof value === "string") {
    return { expr: { kind: "literal", value }, source: JSON.stringify(value) };
  }
  return {
    expr: { kind: "literal", value: value as never },
    source: String(value),
  };
}

function findFrameIndex(stack: OpenFrame[], rawName: string): number {
  const wanted = rawName.toLowerCase();
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const frame = stack[index];
    if (frame && frame.node.tag.toLowerCase() === wanted) return index;
  }
  return -1;
}

/**
 * Incremental-friendly source parser.
 *
 * The parser re-reads the full buffered source on each call and stops before
 * a token that is still incomplete. Open elements are auto-closed per pass so
 * streamed prefixes remain renderable.
 */
export function parseSurfaceSource(
  rawSource: string,
  options: { final?: boolean } = {},
): SourceParseResult {
  const diagnostics: SurfaceDiagnostic[] = [];
  let source = rawSource;
  if (source.length > MAX_SOURCE_LENGTH) {
    diagnostics.push({
      code: "limit",
      message: `Source exceeds ${MAX_SOURCE_LENGTH} characters and was clipped`,
      offset: MAX_SOURCE_LENGTH,
    });
    source = source.slice(0, MAX_SOURCE_LENGTH);
  }

  const rootChildren: SourceChild[] = [];
  const stateDeclarations: SourceStateDeclaration[] = [];
  const stack: OpenFrame[] = [];
  let rootText = "";
  let pending = false;
  let nodeCount = 0;
  let limitHit = false;
  let cursor = 0;

  const currentText = (): string =>
    stack.length === 0 ? rootText : (stack[stack.length - 1]?.text ?? "");
  const setCurrentText = (value: string): void => {
    if (stack.length === 0) rootText = value;
    else {
      const top = stack[stack.length - 1];
      if (top) top.text = value;
    }
  };
  const appendCurrentText = (chunk: string): void => {
    if (chunk) setCurrentText(currentText() + chunk);
  };

  const pushDiagnostic = (diagnostic: SurfaceDiagnostic): void => {
    diagnostics.push(diagnostic);
  };

  const addChild = (node: SourceChild): boolean => {
    if (node.kind !== "text") {
      nodeCount += 1;
      if (nodeCount > MAX_SOURCE_NODES) {
        if (!limitHit) {
          pushDiagnostic({
            code: "limit",
            message: `Source exceeds ${MAX_SOURCE_NODES} nodes`,
          });
          limitHit = true;
        }
        return false;
      }
    }
    if (stack.length === 0) rootChildren.push(node);
    else stack[stack.length - 1]?.node.children.push(node);
    return true;
  };

  const flushRootText = (): void => {
    if (!rootText.trim()) {
      rootText = "";
      return;
    }
    const node: SourceChild = { kind: "markdown", source: rootText };
    rootText = "";
    addChild(node);
  };

  const flushFrameText = (frame: OpenFrame): void => {
    if (frame.text.length === 0) return;
    const node: SourceChild = { kind: "text", value: frame.text };
    frame.text = "";
    nodeCount += 1;
    if (nodeCount > MAX_SOURCE_NODES) {
      if (!limitHit) {
        pushDiagnostic({
          code: "limit",
          message: `Source exceeds ${MAX_SOURCE_NODES} nodes`,
        });
        limitHit = true;
      }
      return;
    }
    frame.node.children.push(node);
  };

  const flushCurrentText = (): void => {
    if (stack.length === 0) flushRootText();
    else {
      const top = stack[stack.length - 1];
      if (top) flushFrameText(top);
    }
  };

  const flushInterpolation = (expr: SurfaceExpr, exprSource: string): void => {
    flushCurrentText();
    addChild({ kind: "interpolation", expr, source: exprSource });
  };

  const handleStateTag = (attrs: Record<string, SourceAttr>, tagStart: number): void => {
    for (const [name, attr] of Object.entries(attrs)) {
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
        pushDiagnostic({
          code: "invalid-state",
          message: `State name "${name}" must be an identifier`,
          offset: tagStart,
        });
        continue;
      }
      if (attr.kind === "expression") {
        stateDeclarations.push({ name, expr: attr.expr, source: attr.source });
      } else {
        const literal = makeLiteralExpr(attr.value);
        stateDeclarations.push({ name, expr: literal.expr, source: literal.source });
      }
    }
  };

  const handleClose = (rawName: string, tagStart: number): void => {
    const canonical = canonicalSourceTag(rawName);
    if (canonical === STATE_TAG || VOID_TAGS.has(canonical)) return;
    const matchIndex = findFrameIndex(stack, rawName);
    if (matchIndex < 0) {
      pushDiagnostic({
        code: "syntax",
        message: `Unexpected closing tag </${rawName}>`,
        offset: tagStart,
      });
      return;
    }
    const hadInner = stack.length - 1 > matchIndex;
    while (stack.length - 1 > matchIndex) {
      const inner = stack.pop();
      if (!inner) continue;
      flushFrameText(inner);
      if (hadInner) {
        pushDiagnostic({
          code: "syntax",
          message: `Implicitly closed <${inner.node.tag}> before </${rawName}>`,
          offset: tagStart,
          severity: "warning",
        });
      }
    }
    const target = stack.pop();
    if (target) flushFrameText(target);
  };

  const handleOpen = (
    rawName: string,
    attrs: Record<string, SourceAttr>,
    parsedSelfClosing: boolean,
    tagStart: number,
  ): void => {
    const canonical = canonicalSourceTag(rawName);
    if (canonical === STATE_TAG) {
      flushCurrentText();
      if (stack.length > 0) {
        pushDiagnostic({
          code: "syntax",
          message: "State declarations must be at the top level",
          offset: tagStart,
          severity: "warning",
        });
      }
      handleStateTag(attrs, tagStart);
      return;
    }
    flushCurrentText();
    const voidTag = VOID_TAGS.has(canonical);
    const node: SourceElementNode = {
      kind: "element",
      tag: canonical,
      attrs,
      children: [],
      selfClosing: parsedSelfClosing || voidTag,
    };
    if (!addChild(node)) return;
    if (node.selfClosing) return;
    if (stack.length >= MAX_SOURCE_DEPTH) {
      pushDiagnostic({
        code: "limit",
        message: `Element nesting exceeds ${MAX_SOURCE_DEPTH}`,
        offset: tagStart,
      });
      limitHit = true;
      return;
    }
    stack.push({ node, text: "", offset: tagStart });
  };

  while (cursor < source.length && !limitHit) {
    const inRoot = stack.length === 0;
    const nextLt = source.indexOf("<", cursor);
    const nextBrace = inRoot ? -1 : source.indexOf("{", cursor);

    if (inRoot) {
      if (nextLt < 0) {
        appendCurrentText(source.slice(cursor));
        break;
      }
      if (nextLt > cursor) {
        appendCurrentText(source.slice(cursor, nextLt));
        cursor = nextLt;
      }
    } else {
      let next = -1;
      if (nextLt >= 0 && nextBrace >= 0) next = Math.min(nextLt, nextBrace);
      else if (nextLt >= 0) next = nextLt;
      else if (nextBrace >= 0) next = nextBrace;
      if (next < 0) {
        appendCurrentText(source.slice(cursor));
        cursor = source.length;
        break;
      }
      if (next > cursor) {
        appendCurrentText(source.slice(cursor, next));
        cursor = next;
      }
      if (source[cursor] === "{") {
        const end = findMatchingBrace(source, cursor);
        if (end < 0) {
          pending = true;
          break;
        }
        const exprSource = source.slice(cursor + 1, end).trim();
        try {
          flushInterpolation(parseExpression(exprSource), exprSource);
        } catch (error) {
          pushDiagnostic({
            code: "expression",
            message: error instanceof Error ? error.message : "Invalid expression",
            offset: cursor + 1,
          });
        }
        cursor = end + 1;
        continue;
      }
    }

    const probe = probeTagStart(source, cursor);
    if (probe.kind === "none") {
      appendCurrentText("<");
      cursor += 1;
      continue;
    }
    if (probe.kind === "incomplete") {
      pending = true;
      break;
    }
    const tagStart = cursor;
    const parsed =
      probe.kind === "open"
        ? parseOpenTag(source, cursor, probe)
        : parseCloseTag(source, cursor, probe);
    if (parsed.status === "incomplete") {
      pending = true;
      break;
    }
    if (parsed.diagnostics) diagnostics.push(...parsed.diagnostics);
    cursor = parsed.end ?? cursor + 1;
    if (probe.kind === "close") {
      handleClose(probe.rawName, tagStart);
      continue;
    }
    handleOpen(probe.rawName, parsed.attrs ?? {}, Boolean(parsed.selfClosing), tagStart);
  }

  // Streaming auto-close: open frames are closed per pass so prefixes stay
  // renderable. A non-final pass with open frames is still pending.
  const hadOpenFrames = stack.length > 0;
  if (hadOpenFrames && !options.final) pending = true;
  while (stack.length > 0) {
    const frame = stack.pop();
    if (!frame) continue;
    if (options.final) {
      pushDiagnostic({
        code: "syntax",
        message: `Unclosed tag <${frame.node.tag}> was auto-closed`,
        severity: "warning",
        offset: frame.offset,
      });
    }
    flushFrameText(frame);
  }
  flushRootText();

  if (options.final && pending) {
    pushDiagnostic({
      code: "syntax",
      message: "Incomplete input at end of source",
      severity: "warning",
    });
  }

  const document: ParsedSource = {
    kind: "source",
    children: rootChildren,
    state: stateDeclarations,
  };
  return { document, pending: options.final ? false : pending, diagnostics };
}

export function severityOf(diagnostic: SurfaceDiagnostic): DiagnosticSeverity {
  return diagnostic.severity ?? "error";
}

export { SANDBOX_TAG };
