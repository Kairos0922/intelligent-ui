import {
  findMatchingBrace,
  parseExpression,
  SurfaceExpressionError,
  type SurfaceExpr,
} from "./expression.js";
import { canonicalKnownTag, isKnownTagName, SANDBOX_TAG, STATE_TAG, VOID_TAGS } from "./tags.js";
import type { DiagnosticSeverity, SurfaceDiagnostic } from "./types.js";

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
  SourceTextNode | SourceInterpolationNode | SourceMarkdownNode | SourceElementNode;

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

type TagProbe = OpenTagProbe | CloseTagProbe | { kind: "incomplete" } | { kind: "none" };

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

const INLINE_TEXT_TAGS = new Set(["Text", "Badge", "Button"]);

function fenceDetectionEnabled(stack: OpenFrame[]): boolean {
  const top = stack[stack.length - 1];
  return !top || !INLINE_TEXT_TAGS.has(top.node.tag);
}

interface FenceAtLine {
  next: number;
  closed: boolean;
}

/** Consume a backtick fenced code block starting at lineStart. */
function consumeFenceAtLine(source: string, lineStart: number): FenceAtLine | null {
  const firstEnd = source.indexOf("\n", lineStart);
  const firstLine = source
    .slice(lineStart, firstEnd < 0 ? source.length : firstEnd)
    .replace(/\r$/, "");
  const opening = /^[ \t]*(`{3,})/.exec(firstLine);
  if (!opening?.[1]) return null;
  const run = opening[1].length;
  if (firstEnd < 0) return { next: source.length, closed: false };
  let cursor = firstEnd + 1;
  while (cursor < source.length) {
    const lineEnd = source.indexOf("\n", cursor);
    const line = source.slice(cursor, lineEnd < 0 ? source.length : lineEnd).replace(/\r$/, "");
    const closing = /^[ \t]*(`+)[ \t]*$/.exec(line);
    if (closing?.[1] && closing[1].length >= run) {
      return {
        next: lineEnd < 0 ? source.length : lineEnd + 1,
        closed: true,
      };
    }
    if (lineEnd < 0) break;
    cursor = lineEnd + 1;
  }
  return { next: source.length, closed: false };
}

function findClosingBacktickRun(source: string, from: number, runLength: number): number {
  let cursor = from;
  while (cursor < source.length) {
    const tick = source.indexOf("`", cursor);
    if (tick < 0) return -1;
    let end = tick;
    while (source[end] === "`") end += 1;
    if (end - tick === runLength) return tick;
    cursor = end;
  }
  return -1;
}

function findFrameIndex(stack: OpenFrame[], rawName: string): number {
  const wanted = rawName.toLowerCase();
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const frame = stack[index];
    if (frame && frame.node.tag.toLowerCase() === wanted) return index;
  }
  return -1;
}

interface SourceScanHandlers {
  stack: OpenFrame[];
  isLimitHit(): boolean;
  appendCurrentText(chunk: string): void;
  flushInterpolation(expr: SurfaceExpr, source: string): void;
  pushDiagnostic(diagnostic: SurfaceDiagnostic): void;
  handleClose(rawName: string, tagStart: number): void;
  handleOpen(
    rawName: string,
    attrs: Record<string, SourceAttr>,
    selfClosing: boolean,
    tagStart: number,
  ): void;
}

/** Scan tokens into the source tree, retaining incomplete trailing input. */
function scanSource(
  source: string,
  options: { final?: boolean },
  handlers: SourceScanHandlers,
): boolean {
  const {
    stack,
    isLimitHit,
    appendCurrentText,
    flushInterpolation,
    pushDiagnostic,
    handleClose,
    handleOpen,
  } = handlers;
  let cursor = 0;
  let pending = false;
  let pendingText = "";
  const appendPending = (chunk: string): void => {
    if (chunk) pendingText += chunk;
  };
  const flushPendingText = (): void => {
    if (!pendingText) return;
    const chunk = pendingText;
    pendingText = "";
    appendCurrentText(chunk);
  };

  while (cursor < source.length && !isLimitHit()) {
    const inRoot = stack.length === 0;
    if ((cursor === 0 || source[cursor - 1] === "\n") && fenceDetectionEnabled(stack)) {
      const fence = consumeFenceAtLine(source, cursor);
      if (fence) {
        appendPending(source.slice(cursor, fence.next));
        cursor = fence.next;
        if (!fence.closed && !options.final) pending = true;
        continue;
      }
    }

    if (source[cursor] === "`") {
      let runEnd = cursor;
      while (source[runEnd] === "`") runEnd += 1;
      const run = runEnd - cursor;
      const close = findClosingBacktickRun(source, runEnd, run);
      if (close >= 0) {
        const closeEnd = close + run;
        appendPending(source.slice(cursor, closeEnd));
        cursor = closeEnd;
        continue;
      }
      if (options.final) {
        appendPending(source.slice(cursor, runEnd));
        cursor = runEnd;
        continue;
      }
      appendPending(source.slice(cursor));
      cursor = source.length;
      pending = true;
      break;
    }

    const ch = source[cursor] ?? "";
    if (ch === "\n") {
      appendPending("\n");
      cursor += 1;
      continue;
    }

    const nextLt = source.indexOf("<", cursor);
    const nextBrace = inRoot ? -1 : source.indexOf("{", cursor);
    const nextTick = source.indexOf("`", cursor);
    const nextNewline = source.indexOf("\n", cursor);
    let next = source.length;
    for (const candidate of [nextLt, nextBrace, nextTick, nextNewline]) {
      if (candidate >= 0 && candidate < next) next = candidate;
    }
    if (next > cursor) {
      appendPending(source.slice(cursor, next));
      cursor = next;
      continue;
    }

    if (!inRoot && ch === "{") {
      const end = findMatchingBrace(source, cursor);
      if (end < 0) {
        pending = true;
        break;
      }
      flushPendingText();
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

    if (ch !== "<") {
      appendPending(ch);
      cursor += 1;
      continue;
    }

    const probe = probeTagStart(source, cursor);
    if (probe.kind === "none") {
      appendPending("<");
      cursor += 1;
      continue;
    }
    if (probe.kind === "incomplete") {
      flushPendingText();
      pending = true;
      break;
    }
    const tagStart = cursor;
    const parsed =
      probe.kind === "open"
        ? parseOpenTag(source, cursor, probe)
        : parseCloseTag(source, cursor, probe);
    if (parsed.status === "incomplete") {
      flushPendingText();
      pending = true;
      break;
    }
    if (parsed.diagnostics) {
      for (const diagnostic of parsed.diagnostics) pushDiagnostic(diagnostic);
    }
    flushPendingText();
    cursor = parsed.end ?? cursor + 1;
    if (probe.kind === "close") {
      handleClose(probe.rawName, tagStart);
      continue;
    }
    handleOpen(probe.rawName, parsed.attrs ?? {}, Boolean(parsed.selfClosing), tagStart);
  }
  flushPendingText();
  return pending;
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
  let nodeCount = 0;
  let limitHit = false;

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

  let pending = scanSource(source, options, {
    stack,
    isLimitHit: () => limitHit,
    appendCurrentText,
    flushInterpolation,
    pushDiagnostic,
    handleClose,
    handleOpen,
  });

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
