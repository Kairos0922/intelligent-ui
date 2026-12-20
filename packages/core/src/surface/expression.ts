/**
 * Safe, bounded expression language for IUI-2 programs.
 *
 * The parser is a small recursive-descent parser. The evaluator reads only
 * own properties on plain values, blocks prototype keys, and permits calls to
 * an explicit helper table plus a short list of primitive methods. It never
 * uses eval, Function, or dynamic imports.
 */

export const MAX_EXPRESSION_LENGTH = 4000;
export const MAX_EXPRESSION_DEPTH = 32;

export type SurfaceExpr =
  | { kind: "literal"; value: unknown }
  | { kind: "identifier"; name: string }
  | { kind: "array"; items: SurfaceExpr[] }
  | { kind: "object"; entries: Array<{ key: string; value: SurfaceExpr }> }
  | { kind: "template"; parts: Array<string | SurfaceExpr> }
  | { kind: "unary"; op: "!" | "-" | "+"; arg: SurfaceExpr }
  | { kind: "binary"; op: string; left: SurfaceExpr; right: SurfaceExpr }
  | {
      kind: "conditional";
      test: SurfaceExpr;
      consequent: SurfaceExpr;
      alternate: SurfaceExpr;
    }
  | {
      kind: "member";
      object: SurfaceExpr;
      property: SurfaceExpr;
      computed: boolean;
      optional: boolean;
    }
  | { kind: "call"; callee: SurfaceExpr; args: SurfaceExpr[] };

export interface SurfaceEvalScope {
  values: Record<string, unknown>;
  helpers: Record<string, (...args: unknown[]) => unknown>;
}

export class SurfaceExpressionError extends Error {
  readonly incomplete: boolean;
  readonly offset: number;

  constructor(message: string, offset: number, incomplete = false) {
    super(message);
    this.name = "SurfaceExpressionError";
    this.offset = offset;
    this.incomplete = incomplete;
  }
}

export class SurfaceEvaluationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SurfaceEvaluationError";
  }
}

const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_$]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_$]/.test(ch);
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function decodeEscape(esc: string, parser: Parser): string {
  switch (esc) {
    case "n":
      return "\n";
    case "r":
      return "\r";
    case "t":
      return "\t";
    case "b":
      return "\b";
    case "f":
      return "\f";
    case "v":
      return "\v";
    case "0":
      return "\0";
    case "\\":
      return "\\";
    case "'":
      return "'";
    case '"':
      return '"';
    case "`":
      return "`";
    case "$":
      return "$";
    case "u": {
      const hex = parser.readHex(4);
      return hex === null ? "u" : String.fromCharCode(Number.parseInt(hex, 16));
    }
    case "x": {
      const hex = parser.readHex(2);
      return hex === null ? "x" : String.fromCharCode(Number.parseInt(hex, 16));
    }
    default:
      return esc;
  }
}

class Parser {
  private readonly source: string;
  private pos = 0;
  private depth = 0;

  constructor(source: string) {
    if (source.length > MAX_EXPRESSION_LENGTH) {
      throw new SurfaceExpressionError(
        `Expression exceeds ${MAX_EXPRESSION_LENGTH} characters`,
        0,
        false,
      );
    }
    this.source = source;
  }

  readHex(count: number): string | null {
    const slice = this.source.slice(this.pos, this.pos + count);
    if (slice.length < count) {
      this.pos = this.source.length;
      return null;
    }
    if (!new RegExp(`^[0-9a-fA-F]{${count}}$`).test(slice)) return null;
    this.pos += count;
    return slice;
  }

  parse(): SurfaceExpr {
    const expr = this.parseConditional();
    this.skipSpace();
    if (this.pos < this.source.length) {
      this.fail(`Unexpected token "${this.peek() ?? ""}"`, false);
    }
    return expr;
  }

  private peek(offset = 0): string | undefined {
    return this.source[this.pos + offset];
  }

  private skipSpace(): void {
    while (this.pos < this.source.length) {
      const ch = this.source[this.pos];
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
        this.pos += 1;
      } else {
        break;
      }
    }
  }

  private fail(message: string, incomplete: boolean, offset = this.pos): never {
    throw new SurfaceExpressionError(
      `${message} at offset ${offset}`,
      offset,
      incomplete,
    );
  }

  private enter(): void {
    this.depth += 1;
    if (this.depth > MAX_EXPRESSION_DEPTH) {
      this.fail(`Expression nesting exceeds ${MAX_EXPRESSION_DEPTH}`, false);
    }
  }

  private leave(): void {
    this.depth -= 1;
  }

  private expect(ch: string): void {
    this.skipSpace();
    if (this.pos >= this.source.length) {
      this.fail(`Expected "${ch}"`, true);
    }
    if (this.source[this.pos] !== ch) {
      this.fail(`Expected "${ch}" but found "${this.source[this.pos] ?? ""}"`, false);
    }
    this.pos += 1;
  }

  private parseConditional(): SurfaceExpr {
    this.enter();
    try {
      const test = this.parseLogicalOr();
      this.skipSpace();
      if (this.peek() === "?") {
        this.pos += 1;
        const consequent = this.parseConditional();
        this.expect(":");
        const alternate = this.parseConditional();
        return { kind: "conditional", test, consequent, alternate };
      }
      return test;
    } finally {
      this.leave();
    }
  }

  private parseLogicalOr(): SurfaceExpr {
    let left = this.parseLogicalAnd();
    while (true) {
      this.skipSpace();
      if (!this.source.startsWith("||", this.pos)) break;
      this.pos += 2;
      const right = this.parseLogicalAnd();
      left = { kind: "binary", op: "||", left, right };
    }
    return left;
  }

  private parseLogicalAnd(): SurfaceExpr {
    let left = this.parseEquality();
    while (true) {
      this.skipSpace();
      if (!this.source.startsWith("&&", this.pos)) break;
      this.pos += 2;
      const right = this.parseEquality();
      left = { kind: "binary", op: "&&", left, right };
    }
    return left;
  }

  private parseEquality(): SurfaceExpr {
    let left = this.parseComparison();
    while (true) {
      this.skipSpace();
      let op: string | null = null;
      for (const candidate of ["===", "!==", "==", "!="]) {
        if (this.source.startsWith(candidate, this.pos)) {
          op = candidate;
          break;
        }
      }
      if (!op) break;
      this.pos += op.length;
      const right = this.parseComparison();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  private parseComparison(): SurfaceExpr {
    let left = this.parseAdditive();
    while (true) {
      this.skipSpace();
      let op: string | null = null;
      for (const candidate of ["<=", ">=", "<", ">"]) {
        if (this.source.startsWith(candidate, this.pos)) {
          op = candidate;
          break;
        }
      }
      if (!op) break;
      this.pos += op.length;
      const right = this.parseAdditive();
      left = { kind: "binary", op, left, right };
    }
    return left;
  }

  private parseAdditive(): SurfaceExpr {
    let left = this.parseMultiplicative();
    while (true) {
      this.skipSpace();
      const ch = this.peek();
      if (ch !== "+" && ch !== "-") break;
      this.pos += 1;
      const right = this.parseMultiplicative();
      left = { kind: "binary", op: ch, left, right };
    }
    return left;
  }

  private parseMultiplicative(): SurfaceExpr {
    let left = this.parseUnary();
    while (true) {
      this.skipSpace();
      const ch = this.peek();
      if (ch !== "*" && ch !== "/" && ch !== "%") break;
      this.pos += 1;
      const right = this.parseUnary();
      left = { kind: "binary", op: ch, left, right };
    }
    return left;
  }

  private parseUnary(): SurfaceExpr {
    this.skipSpace();
    const operators: Array<"!" | "-" | "+"> = [];
    while (true) {
      const ch = this.peek();
      if (ch === "!" || ch === "-" || ch === "+") {
        operators.push(ch);
        this.pos += 1;
        this.skipSpace();
      } else {
        break;
      }
    }
    let expr = this.parsePostfix();
    for (let index = operators.length - 1; index >= 0; index -= 1) {
      const op = operators[index];
      if (op) expr = { kind: "unary", op, arg: expr };
    }
    return expr;
  }

  private parsePostfix(): SurfaceExpr {
    let node = this.parsePrimary();
    while (true) {
      this.skipSpace();
      const ch = this.peek();
      if (ch === "?" && this.peek(1) === ".") {
        this.pos += 2;
        this.skipSpace();
        if (this.peek() === "[") {
          this.pos += 1;
          const property = this.parseConditional();
          this.expect("]");
          node = { kind: "member", object: node, property, computed: true, optional: true };
          continue;
        }
        const name = this.parsePropertyName();
        node = {
          kind: "member",
          object: node,
          property: { kind: "literal", value: name },
          computed: false,
          optional: true,
        };
        continue;
      }
      if (ch === ".") {
        this.pos += 1;
        const name = this.parsePropertyName();
        node = {
          kind: "member",
          object: node,
          property: { kind: "literal", value: name },
          computed: false,
          optional: false,
        };
        continue;
      }
      if (ch === "[") {
        this.pos += 1;
        const property = this.parseConditional();
        this.expect("]");
        node = { kind: "member", object: node, property, computed: true, optional: false };
        continue;
      }
      if (ch === "(") {
        const args = this.parseArguments();
        node = { kind: "call", callee: node, args };
        continue;
      }
      break;
    }
    return node;
  }

  private parsePropertyName(): string {
    this.skipSpace();
    if (this.pos >= this.source.length) {
      this.fail("Expected property name", true);
    }
    const ch = this.peek() ?? "";
    if (!isIdentStart(ch)) {
      this.fail(`Expected property name but found "${ch}"`, false);
    }
    const start = this.pos;
    while (this.pos < this.source.length) {
      const current = this.peek() ?? "";
      if (!isIdentPart(current)) break;
      this.pos += 1;
    }
    return this.source.slice(start, this.pos);
  }

  private parseArguments(): SurfaceExpr[] {
    this.pos += 1;
    const args: SurfaceExpr[] = [];
    this.skipSpace();
    if (this.peek() === ")") {
      this.pos += 1;
      return args;
    }
    while (true) {
      args.push(this.parseConditional());
      this.skipSpace();
      const ch = this.peek();
      if (ch === ",") {
        this.pos += 1;
        this.skipSpace();
        if (this.peek() === ")") {
          this.pos += 1;
          return args;
        }
        continue;
      }
      if (ch === ")") {
        this.pos += 1;
        return args;
      }
      if (this.pos >= this.source.length) {
        this.fail("Unterminated function call", true);
      }
      this.fail(`Expected "," or ")" but found "${ch ?? ""}"`, false);
    }
  }

  private parsePrimary(): SurfaceExpr {
    this.skipSpace();
    if (this.pos >= this.source.length) {
      this.fail("Expected expression", true);
    }
    const ch = this.peek() ?? "";
    if (ch === '"' || ch === "'") {
      return { kind: "literal", value: this.parseString(ch) };
    }
    if (ch === "`") {
      return this.parseTemplate();
    }
    if (ch === "(") {
      this.pos += 1;
      const expr = this.parseConditional();
      this.expect(")");
      return expr;
    }
    if (ch === "[") {
      return this.parseArray();
    }
    if (ch === "{") {
      return this.parseObject();
    }
    if (isDigit(ch) || (ch === "." && isDigit(this.peek(1) ?? ""))) {
      return this.parseNumber();
    }
    if (isIdentStart(ch)) {
      const name = this.parsePropertyName();
      if (name === "true") return { kind: "literal", value: true };
      if (name === "false") return { kind: "literal", value: false };
      if (name === "null") return { kind: "literal", value: null };
      // `undefined` stays an identifier so the AST remains JSON-serializable.
      return { kind: "identifier", name };
    }
    this.fail(`Unexpected character "${ch}"`, false);
  }

  private parseNumber(): SurfaceExpr {
    const rest = this.source.slice(this.pos);
    const match = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
    if (!match) {
      this.fail("Invalid number", false);
    }
    const token = match[0];
    this.pos += token.length;
    const next = this.peek();
    if (next && isIdentPart(next)) {
      this.fail("Invalid number suffix", false);
    }
    const value = Number(token);
    if (!Number.isFinite(value)) {
      this.fail("Number is out of range", false);
    }
    return { kind: "literal", value };
  }

  private parseString(quote: string): string {
    this.pos += 1;
    let out = "";
    while (this.pos < this.source.length) {
      const ch = this.source[this.pos] ?? "";
      if (ch === quote) {
        this.pos += 1;
        return out;
      }
      if (ch === "\\") {
        this.pos += 1;
        if (this.pos >= this.source.length) {
          this.fail("Unterminated string escape", true);
        }
        const esc = this.source[this.pos] ?? "";
        this.pos += 1;
        out += decodeEscape(esc, this);
        continue;
      }
      out += ch;
      this.pos += 1;
    }
    this.fail("Unterminated string", true);
  }

  private parseTemplate(): SurfaceExpr {
    this.pos += 1;
    const parts: Array<string | SurfaceExpr> = [];
    let buffer = "";
    while (this.pos < this.source.length) {
      const ch = this.source[this.pos] ?? "";
      if (ch === "`") {
        this.pos += 1;
        parts.push(buffer);
        return { kind: "template", parts };
      }
      if (ch === "\\") {
        this.pos += 1;
        if (this.pos >= this.source.length) {
          this.fail("Unterminated template escape", true);
        }
        const esc = this.source[this.pos] ?? "";
        this.pos += 1;
        buffer += decodeEscape(esc, this);
        continue;
      }
      if (ch === "$" && this.peek(1) === "{") {
        parts.push(buffer);
        buffer = "";
        this.pos += 2;
        const expr = this.parseConditional();
        this.expect("}");
        parts.push(expr);
        continue;
      }
      buffer += ch;
      this.pos += 1;
    }
    this.fail("Unterminated template literal", true);
  }

  private parseArray(): SurfaceExpr {
    this.pos += 1;
    const items: SurfaceExpr[] = [];
    this.skipSpace();
    if (this.peek() === "]") {
      this.pos += 1;
      return { kind: "array", items };
    }
    while (true) {
      items.push(this.parseConditional());
      this.skipSpace();
      const ch = this.peek();
      if (ch === ",") {
        this.pos += 1;
        this.skipSpace();
        if (this.peek() === "]") {
          this.pos += 1;
          return { kind: "array", items };
        }
        continue;
      }
      if (ch === "]") {
        this.pos += 1;
        return { kind: "array", items };
      }
      if (this.pos >= this.source.length) {
        this.fail("Unterminated array", true);
      }
      this.fail(`Expected "," or "]" but found "${ch ?? ""}"`, false);
    }
  }

  private parseObject(): SurfaceExpr {
    this.pos += 1;
    const entries: Array<{ key: string; value: SurfaceExpr }> = [];
    this.skipSpace();
    if (this.peek() === "}") {
      this.pos += 1;
      return { kind: "object", entries };
    }
    while (true) {
      this.skipSpace();
      if (this.pos >= this.source.length) {
        this.fail("Unterminated object", true);
      }
      const ch = this.peek() ?? "";
      let key: string;
      let shorthand = false;
      if (ch === '"' || ch === "'") {
        key = this.parseString(ch);
      } else if (isIdentStart(ch)) {
        key = this.parsePropertyName();
        shorthand = true;
      } else if (isDigit(ch)) {
        const rest = this.source.slice(this.pos);
        const match = rest.match(/^\d+/);
        if (!match) this.fail("Invalid object key", false);
        key = match[0];
        this.pos += key.length;
      } else {
        this.fail(`Expected object key but found "${ch}"`, false);
      }
      if (FORBIDDEN_KEYS.has(key)) {
        this.fail(`Object key "${key}" is not allowed`, false);
      }
      this.skipSpace();
      if (this.peek() === ":") {
        this.pos += 1;
        const value = this.parseConditional();
        entries.push({ key, value });
      } else if (shorthand) {
        entries.push({ key, value: { kind: "identifier", name: key } });
      } else {
        this.fail(`Expected ":" after object key "${key}"`, false);
      }
      this.skipSpace();
      const next = this.peek();
      if (next === ",") {
        this.pos += 1;
        this.skipSpace();
        if (this.peek() === "}") {
          this.pos += 1;
          return { kind: "object", entries };
        }
        continue;
      }
      if (next === "}") {
        this.pos += 1;
        return { kind: "object", entries };
      }
      if (this.pos >= this.source.length) {
        this.fail("Unterminated object", true);
      }
      this.fail(`Expected "," or "}" but found "${next ?? ""}"`, false);
    }
  }
}

export function parseExpression(source: string): SurfaceExpr {
  return new Parser(source).parse();
}

/**
 * Find the matching closing brace for an expression that starts at openIndex.
 * Returns -1 when the source ends before the brace closes.
 */
export function findMatchingBrace(source: string, openIndex: number): number {
  if (source[openIndex] !== "{") return -1;
  type Context =
    | { kind: "brace" }
    | { kind: "template" }
    | { kind: "string"; quote: string };
  const stack: Context[] = [{ kind: "brace" }];
  let index = openIndex + 1;
  while (index < source.length) {
    const top = stack[stack.length - 1];
    if (!top) return -1;
    const ch = source[index] ?? "";
    if (top.kind === "string") {
      if (ch === "\\") {
        index += 2;
        continue;
      }
      if (ch === top.quote) stack.pop();
      index += 1;
      continue;
    }
    if (top.kind === "template") {
      if (ch === "\\") {
        index += 2;
        continue;
      }
      if (ch === "`") {
        stack.pop();
        index += 1;
        continue;
      }
      if (ch === "$" && source[index + 1] === "{") {
        stack.push({ kind: "brace" });
        index += 2;
        continue;
      }
      index += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      stack.push({ kind: "string", quote: ch });
      index += 1;
      continue;
    }
    if (ch === "`") {
      stack.push({ kind: "template" });
      index += 1;
      continue;
    }
    if (ch === "{") {
      stack.push({ kind: "brace" });
      index += 1;
      continue;
    }
    if (ch === "}") {
      stack.pop();
      if (stack.length === 0) return index;
    }
    index += 1;
  }
  return -1;
}

function readProperty(object: unknown, key: string): unknown {
  if (FORBIDDEN_KEYS.has(key)) {
    throw new SurfaceEvaluationError(`Property "${key}" is not allowed`);
  }
  if (object === null || object === undefined) return undefined;
  if (typeof object === "string") {
    if (key === "length") return object.length;
    if (/^(?:0|[1-9]\d*)$/.test(key)) {
      return object[Number(key)];
    }
    return undefined;
  }
  if (typeof object === "number" || typeof object === "boolean") {
    return undefined;
  }
  if (Array.isArray(object)) {
    if (key === "length") return object.length;
    if (/^(?:0|[1-9]\d*)$/.test(key)) {
      const index = Number(key);
      return index < object.length ? object[index] : undefined;
    }
    return undefined;
  }
  if (typeof object === "object") {
    if (!Object.hasOwn(object, key)) return undefined;
    return (object as Record<string, unknown>)[key];
  }
  return undefined;
}

function numberArg(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function stringArg(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  return String(value);
}

function callMethod(object: unknown, method: string, args: unknown[]): unknown {
  if (typeof object === "string") {
    switch (method) {
      case "toUpperCase":
        return object.toUpperCase();
      case "toLowerCase":
        return object.toLowerCase();
      case "trim":
        return object.trim();
      case "slice":
        return object.slice(
          numberArg(args[0], 0),
          args.length > 1 ? numberArg(args[1], object.length) : undefined,
        );
      case "includes":
        return object.includes(stringArg(args[0]));
      case "startsWith":
        return object.startsWith(stringArg(args[0]));
      case "endsWith":
        return object.endsWith(stringArg(args[0]));
      case "replaceAll":
        return object.replaceAll(stringArg(args[0]), stringArg(args[1]));
      case "toString":
        return object;
      default:
        throw new SurfaceEvaluationError(`String method "${method}" is not available`);
    }
  }
  if (typeof object === "number") {
    if (method === "toFixed") {
      const digits = Math.max(0, Math.min(20, Math.trunc(numberArg(args[0], 0))));
      return object.toFixed(digits);
    }
    if (method === "toString") return object.toString();
    throw new SurfaceEvaluationError(`Number method "${method}" is not available`);
  }
  if (Array.isArray(object)) {
    if (method === "join") {
      const separator = args.length > 0 ? stringArg(args[0]) : ",";
      return object.map((item) => stringArg(item)).join(separator);
    }
    if (method === "includes") {
      return object.some((item) => item === args[0]);
    }
    throw new SurfaceEvaluationError(`Array method "${method}" is not available`);
  }
  if (typeof object === "boolean" && method === "toString") {
    return object.toString();
  }
  throw new SurfaceEvaluationError(`Method "${method}" is not available`);
}

function callMath(method: string, args: unknown[]): number {
  const values = args.map((arg) => Number(arg));
  switch (method) {
    case "round":
      return Math.round(values[0] ?? 0);
    case "floor":
      return Math.floor(values[0] ?? 0);
    case "ceil":
      return Math.ceil(values[0] ?? 0);
    case "trunc":
      return Math.trunc(values[0] ?? 0);
    case "abs":
      return Math.abs(values[0] ?? 0);
    case "min":
      return Math.min(...values);
    case "max":
      return Math.max(...values);
    default:
      throw new SurfaceEvaluationError(`Math.${method} is not available`);
  }
}

function evaluate(expr: SurfaceExpr, scope: SurfaceEvalScope): unknown {
  switch (expr.kind) {
    case "literal":
      return expr.value;
    case "identifier": {
      if (FORBIDDEN_KEYS.has(expr.name)) {
        throw new SurfaceEvaluationError(`Identifier "${expr.name}" is not allowed`);
      }
      if (expr.name === "undefined") return undefined;
      return Object.hasOwn(scope.values, expr.name)
        ? scope.values[expr.name]
        : undefined;
    }
    case "array":
      return expr.items.map((item) => evaluate(item, scope));
    case "object": {
      const result: Record<string, unknown> = {};
      for (const entry of expr.entries) {
        if (FORBIDDEN_KEYS.has(entry.key)) {
          throw new SurfaceEvaluationError(`Object key "${entry.key}" is not allowed`);
        }
        result[entry.key] = evaluate(entry.value, scope);
      }
      return result;
    }
    case "template": {
      let out = "";
      for (const part of expr.parts) {
        if (typeof part === "string") {
          out += part;
        } else {
          const value = evaluate(part, scope);
          if (value !== null && value !== undefined) out += String(value);
        }
      }
      return out;
    }
    case "unary": {
      const arg = evaluate(expr.arg, scope);
      if (expr.op === "!") return !arg;
      if (expr.op === "-") return -(typeof arg === "number" ? arg : Number(arg));
      return +(typeof arg === "number" ? arg : Number(arg));
    }
    case "binary": {
      if (expr.op === "&&") {
        const left = evaluate(expr.left, scope);
        return left ? evaluate(expr.right, scope) : left;
      }
      if (expr.op === "||") {
        const left = evaluate(expr.left, scope);
        return left ? left : evaluate(expr.right, scope);
      }
      const left = evaluate(expr.left, scope);
      const right = evaluate(expr.right, scope);
      const l = left as never;
      const r = right as never;
      switch (expr.op) {
        case "+":
          return (left as number) + (right as number);
        case "-":
          return (left as number) - (right as number);
        case "*":
          return (left as number) * (right as number);
        case "/":
          return (left as number) / (right as number);
        case "%":
          return (left as number) % (right as number);
        case "==":
          // biome-ignore lint/suspicious/noDoubleEquals: loose equality follows the expression language contract
          return l == r;
        case "!=":
          // biome-ignore lint/suspicious/noDoubleEquals: loose inequality follows the expression language contract
          return l != r;
        case "===":
          return left === right;
        case "!==":
          return left !== right;
        case "<":
          return (left as number) < (right as number);
        case "<=":
          return (left as number) <= (right as number);
        case ">":
          return (left as number) > (right as number);
        case ">=":
          return (left as number) >= (right as number);
        default:
          throw new SurfaceEvaluationError(`Operator "${expr.op}" is not available`);
      }
    }
    case "conditional":
      return evaluate(expr.test, scope)
        ? evaluate(expr.consequent, scope)
        : evaluate(expr.alternate, scope);
    case "member": {
      const object = evaluate(expr.object, scope);
      if (expr.optional && (object === null || object === undefined)) return undefined;
      const keyValue = evaluate(expr.property, scope);
      const key = String(keyValue);
      return readProperty(object, key);
    }
    case "call": {
      const args = expr.args.map((arg) => evaluate(arg, scope));
      const callee = expr.callee;
      if (callee.kind === "identifier") {
        if (FORBIDDEN_KEYS.has(callee.name)) {
          throw new SurfaceEvaluationError(`Function "${callee.name}" is not allowed`);
        }
        const helper = Object.hasOwn(scope.helpers, callee.name)
          ? scope.helpers[callee.name]
          : undefined;
        if (!helper) {
          throw new SurfaceEvaluationError(`Function "${callee.name}" is not available`);
        }
        return helper(...args);
      }
      if (callee.kind === "member") {
        if (
          callee.object.kind === "identifier" &&
          callee.object.name === "Math" &&
          !callee.computed
        ) {
          const method = String(evaluate(callee.property, scope));
          return callMath(method, args);
        }
        const object = evaluate(callee.object, scope);
        if (callee.optional && (object === null || object === undefined)) return undefined;
        const method = String(evaluate(callee.property, scope));
        return callMethod(object, method, args);
      }
      throw new SurfaceEvaluationError("Unsupported call target");
    }
  }
}

export function evaluateExpression(expr: SurfaceExpr, scope: SurfaceEvalScope): unknown {
  return evaluate(expr, scope);
}

export function evaluateExpressionSource(source: string, scope: SurfaceEvalScope): unknown {
  return evaluate(parseExpression(source), scope);
}
