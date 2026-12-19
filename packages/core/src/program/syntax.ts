import {
  findMatchingBrace,
  parseExpression,
  ProgramExpressionError,
  type ProgramExpr,
} from "./expression";
import {
  canonicalTagName,
  isKnownTagName,
  PROGRAM_STATE_TAG,
  PROGRAM_TAGS,
  VOID_PROGRAM_TAGS,
} from "./tags";
import type {
  ProgramAttr,
  ProgramChild,
  ProgramCompileResult,
  ProgramDiagnostic,
  ProgramDocument,
  ProgramElementNode,
  ProgramStateDeclaration,
} from "./types";

export const MAX_PROGRAM_LENGTH = 200_000;
export const MAX_PROGRAM_NODES = 2_000;

interface OpenFrame {
  node: ProgramElementNode;
  text: string;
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

const KNOWN_LOWER = PROGRAM_TAGS.map((tag) => tag.toLowerCase());

function couldBeTagPrefix(rawName: string): boolean {
  if (rawName.length === 0) return true;
  if (/^[A-Z]/.test(rawName)) return true;
  const lower = rawName.toLowerCase();
  if (PROGRAM_STATE_TAG.toLowerCase().startsWith(lower)) return true;
  return KNOWN_LOWER.some((tag) => tag.startsWith(lower));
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
  const maybeCustom = /^[A-Z]/.test(rawName);
  if (cursor >= source.length) {
    return couldBeTagPrefix(rawName) ? { kind: "incomplete" } : { kind: "none" };
  }
  const next = source[cursor] ?? "";
  const boundary = next === ">" || next === "/" || /\s/.test(next);
  if (!boundary) return { kind: "none" };
  if (!known && !maybeCustom) return { kind: "none" };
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
  attrs?: Record<string, ProgramAttr>;
  selfClosing?: boolean;
  end?: number;
  diagnostics?: ProgramDiagnostic[];
}

function parseOpenTag(
  source: string,
  start: number,
  probe: OpenTagProbe,
): TagParseResult {
  let cursor = probe.nameEnd;
  const attrs: Record<string, ProgramAttr> = {};
  const diagnostics: ProgramDiagnostic[] = [];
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
    if (ch === "/") {
      diagnostics.push({
        code: "syntax",
        message: "Unexpected '/' in start tag",
        offset: start + cursor,
      });
      cursor += 1;
      continue;
    }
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
        if (error instanceof ProgramExpressionError) {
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

function parseCloseTag(
  source: string,
  start: number,
  probe: CloseTagProbe,
): TagParseResult {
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

function makeLiteralExpr(value: unknown): { expr: ProgramExpr; source: string } {
  if (typeof value === "string") {
    return {
      expr: { kind: "literal", value },
      source: JSON.stringify(value),
    };
  }
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null ||
    value === undefined
  ) {
    return {
      expr: { kind: "literal", value },
      source: String(value),
    };
  }
  return { expr: { kind: "literal", value }, source: String(value) };
}

/**
 * Incremental-friendly parser. It re-reads the full buffered source and
 * tolerates a token that is still incomplete at the end of the buffer.
 */
export function parseProgram(
  rawSource: string,
  options: { final?: boolean } = {},
): ProgramCompileResult {
  const diagnostics: ProgramDiagnostic[] = [];
  let source = rawSource;
  if (source.length > MAX_PROGRAM_LENGTH) {
    diagnostics.push({
      code: "limit",
      message: `Program exceeds ${MAX_PROGRAM_LENGTH} characters and was clipped`,
      offset: MAX_PROGRAM_LENGTH,
    });
    source = source.slice(0, MAX_PROGRAM_LENGTH);
  }

  const rootChildren: ProgramChild[] = [];
  const stateDeclarations: ProgramStateDeclaration[] = [];
  const stack: OpenFrame[] = [];
  let rootText = "";
  let pending = false;
  let nodeCount = 0;
  let limitHit = false;
  let cursor = 0;

  const currentText = (): string => (stack.length === 0 ? rootText : (stack[stack.length - 1]?.text ?? ""));
  const setCurrentText = (value: string): void => {
    if (stack.length === 0) rootText = value;
    else {
      const top = stack[stack.length - 1];
      if (top) top.text = value;
    }
  };
  const appendCurrentText = (chunk: string): void => {
    if (!chunk) return;
    setCurrentText(currentText() + chunk);
  };

  const addChild = (node: ProgramChild): boolean => {
    if (node.kind !== "text") {
      nodeCount += 1;
      if (nodeCount > MAX_PROGRAM_NODES) {
        if (!limitHit) {
          diagnostics.push({
            code: "limit",
            message: `Program exceeds ${MAX_PROGRAM_NODES} nodes`,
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
    const node: ProgramChild = { kind: "markdown", source: rootText };
    rootText = "";
    addChild(node);
  };

  const flushFrameText = (frame: OpenFrame): void => {
    if (frame.text.length === 0) return;
    const node: ProgramChild = { kind: "text", value: frame.text };
    frame.text = "";
    nodeCount += 1;
    if (nodeCount > MAX_PROGRAM_NODES) {
      if (!limitHit) {
        diagnostics.push({
          code: "limit",
          message: `Program exceeds ${MAX_PROGRAM_NODES} nodes`,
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

  const flushInterpolation = (expr: ProgramExpr, exprSource: string): void => {
    flushCurrentText();
    const node: ProgramChild = {
      kind: "interpolation",
      expr,
      source: exprSource,
    };
    addChild(node);
  };

  const handleStateTag = (
    attrs: Record<string, ProgramAttr>,
    tagStart: number,
  ): void => {
    for (const [name, attr] of Object.entries(attrs)) {
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
        diagnostics.push({
          code: "invalid-prop",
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

  while (cursor < source.length && !limitHit) {
    if (stack.length === 0) {
      const nextLt = source.indexOf("<", cursor);
      if (nextLt < 0) {
        appendCurrentText(source.slice(cursor));
        break;
      }
      if (nextLt > cursor) {
        appendCurrentText(source.slice(cursor, nextLt));
        cursor = nextLt;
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
        const canonical = canonicalTagName(probe.rawName);
        if (canonical === PROGRAM_STATE_TAG || VOID_PROGRAM_TAGS.has(canonical)) {
          continue;
        }
        const matchIndex = findFrameIndex(stack, probe.rawName);
        if (matchIndex < 0) {
          diagnostics.push({
            code: "syntax",
            message: `Unexpected closing tag </${probe.rawName}>`,
            offset: tagStart,
          });
          continue;
        }
        while (stack.length - 1 > matchIndex) {
          const inner = stack.pop();
          if (inner) flushFrameText(inner);
        }
        const target = stack.pop();
        if (target) flushFrameText(target);
        continue;
      }
      const canonical = canonicalTagName(probe.rawName);
      if (canonical === PROGRAM_STATE_TAG) {
        handleStateTag(parsed.attrs ?? {}, tagStart);
        continue;
      }
      flushCurrentText();
      const node: ProgramElementNode = {
        kind: "element",
        tag: canonical,
        attrs: parsed.attrs ?? {},
        children: [],
        selfClosing: Boolean(parsed.selfClosing) || VOID_PROGRAM_TAGS.has(canonical),
      };
      if (!addChild(node)) break;
      if (!node.selfClosing) stack.push({ node, text: "" });
      continue;
    }

    // Inside an element: scan until the next tag or interpolation.
    const nextLt = source.indexOf("<", cursor);
    const nextBrace = source.indexOf("{", cursor);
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
        const expr = parseExpression(exprSource);
        flushInterpolation(expr, exprSource);
      } catch (error) {
        diagnostics.push({
          code: "expression",
          message: error instanceof Error ? error.message : "Invalid expression",
          offset: cursor + 1,
        });
      }
      cursor = end + 1;
      continue;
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
      const canonical = canonicalTagName(probe.rawName);
      if (canonical === PROGRAM_STATE_TAG || VOID_PROGRAM_TAGS.has(canonical)) {
        continue;
      }
      const matchIndex = findFrameIndex(stack, probe.rawName);
      if (matchIndex < 0) {
        diagnostics.push({
          code: "syntax",
          message: `Unexpected closing tag </${probe.rawName}>`,
          offset: tagStart,
        });
        continue;
      }
      const hadInner = stack.length - 1 > matchIndex;
      while (stack.length - 1 > matchIndex) {
        const inner = stack.pop();
        if (inner) {
          flushFrameText(inner);
          if (hadInner) {
            diagnostics.push({
              code: "syntax",
              message: `Implicitly closed <${inner.node.tag}> before </${probe.rawName}>`,
              offset: tagStart,
              severity: "warning",
            });
          }
        }
      }
      const target = stack.pop();
      if (target) flushFrameText(target);
      continue;
    }
    const canonical = canonicalTagName(probe.rawName);
    if (canonical === PROGRAM_STATE_TAG) {
      flushCurrentText();
      handleStateTag(parsed.attrs ?? {}, tagStart);
      continue;
    }
    flushCurrentText();
    const node: ProgramElementNode = {
      kind: "element",
      tag: canonical,
      attrs: parsed.attrs ?? {},
      children: [],
      selfClosing: Boolean(parsed.selfClosing) || VOID_PROGRAM_TAGS.has(canonical),
    };
    if (!addChild(node)) break;
    if (!node.selfClosing) stack.push({ node, text: "" });
  }

  // Close any open elements implicitly. This is the streaming auto-close rule.
  while (stack.length > 0) {
    const frame = stack.pop();
    if (frame) flushFrameText(frame);
  }
  flushRootText();

  if (options.final && pending) {
    diagnostics.push({
      code: "syntax",
      message: "Incomplete input at end of program",
      severity: "warning",
    });
  }

  const document: ProgramDocument = {
    kind: "document",
    children: rootChildren,
    state: stateDeclarations,
  };
  return { document, pending, diagnostics };
}

function findFrameIndex(stack: OpenFrame[], rawName: string): number {
  const wanted = rawName.toLowerCase();
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const frame = stack[index];
    if (frame && frame.node.tag.toLowerCase() === wanted) return index;
  }
  return -1;
}
