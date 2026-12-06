import type { Op } from "../iui/protocol";
import { BLOCK_CATALOG } from "./catalog";

/**
 * Compact line-format compiler (P9-04, mainline item 4).
 * Models emit one assignment per line (`x = Comp(args)`, `$/path = value`);
 * this compiler resolves references and lowers components to IUI ops
 * (which the A2UI exporter then carries). Positional arguments map to
 * catalog property names in schema order; `_` skips a position.
 */

export interface ExpressComponent {
  id: string;
  component: string;
  args: unknown[];
}

export interface ExpressProgram {
  components: ExpressComponent[];
  dataModel: Record<string, unknown>;
  issues: Array<{ path: string; message: string }>;
}

type Value =
  | { kind: "literal"; value: unknown }
  | { kind: "ref"; name: string }
  | { kind: "path"; path: string }
  | { kind: "array"; items: Value[] }
  | { kind: "call"; name: string; args: Value[] }
  | { kind: "skip" };

class Parser {
  private pos = 0;
  constructor(private readonly src: string) {}
  private peek(): string {
    return this.src[this.pos] ?? "";
  }
  private skipWs() {
    while (this.pos < this.src.length && /\s/.test(this.peek())) this.pos++;
  }
  parseValue(): Value {
    this.skipWs();
    const ch = this.peek();
    if (ch === '"') return { kind: "literal", value: this.parseString() };
    if (ch === "[") return this.parseArray();
    if (ch === "$") return this.parsePath();
    if (ch === "_") {
      this.pos++;
      return { kind: "skip" };
    }
    if (/[0-9-]/.test(ch)) return { kind: "literal", value: this.parseNumber() };
    return this.parseIdentOrCall();
  }
  private parseString(): string {
    this.pos++; // opening quote
    let out = "";
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos++];
      if (ch === '"') break;
      if (ch === "\\" && this.pos < this.src.length) {
        const esc = this.src[this.pos++];
        out += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
      } else out += ch;
    }
    return out;
  }
  private parseNumber(): number {
    const start = this.pos;
    while (this.pos < this.src.length && /[0-9.eE+-]/.test(this.peek())) this.pos++;
    const n = Number(this.src.slice(start, this.pos).replace(/_/g, ""));
    return Number.isFinite(n) ? n : 0;
  }
  private parsePath(): Value {
    const start = this.pos;
    while (this.pos < this.src.length && /[A-Za-z0-9_$\/.]/.test(this.peek())) this.pos++;
    return { kind: "path", path: this.src.slice(start, this.pos) };
  }
  private parseArray(): Value {
    this.pos++; // [
    const items: Value[] = [];
    for (;;) {
      this.skipWs();
      if (this.peek() === "]") {
        this.pos++;
        break;
      }
      items.push(this.parseValue());
      this.skipWs();
      if (this.peek() === ",") this.pos++;
    }
    return { kind: "array", items };
  }
  private parseIdentOrCall(): Value {
    const start = this.pos;
    while (this.pos < this.src.length && /[A-Za-z0-9_]/.test(this.peek())) this.pos++;
    const name = this.src.slice(start, this.pos);
    this.skipWs();
    if (this.peek() !== "(") {
      if (name === "true") return { kind: "literal", value: true };
      if (name === "false") return { kind: "literal", value: false };
      if (name === "null") return { kind: "literal", value: null };
      return { kind: "ref", name };
    }
    this.pos++; // (
    const args: Value[] = [];
    for (;;) {
      this.skipWs();
      if (this.peek() === ")") {
        this.pos++;
        break;
      }
      args.push(this.parseValue());
      this.skipWs();
      if (this.peek() === ",") this.pos++;
    }
    return { kind: "call", name, args };
  }
  expectEnd(): boolean {
    this.skipWs();
    return this.pos >= this.src.length;
  }
}

function resolve(v: Value, dataModel: Record<string, unknown>, issues: ExpressProgram["issues"], where: string): unknown {
  switch (v.kind) {
    case "literal":
      return v.value;
    case "skip":
      return undefined;
    case "ref":
      return { "@ref": v.name };
    case "path": {
      const key = v.path.replace(/^\$\/?/, "");
      if (key in dataModel) return dataModel[key];
      issues.push({ path: where, message: `unresolved data path ${v.path}` });
      return undefined;
    }
    case "array":
      return v.items.map((item) => resolve(item, dataModel, issues, where));
    case "call":
      return {
        component: v.name,
        args: v.args.map((a) => resolve(a, dataModel, issues, where)).filter((a) => a !== undefined || true),
      };
    default:
      return undefined;
  }
}

function splitStatements(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let inString = false;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] ?? "";
    current += ch;
    if (ch === '"' && text[i - 1] !== "\\") inString = !inString;
    if (!inString) {
      if (ch === "(" || ch === "[") depth++;
      if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
    }
    if (ch === "\n" && depth === 0 && !inString) {
      const line = current.trim();
      if (line) out.push(line);
      current = "";
    }
  }
  const rest = current.trim();
  if (rest) out.push(rest);
  return out;
}

export function compileExpressLines(text: string): ExpressProgram {
  const issues: ExpressProgram["issues"] = [];
  const dataModel: Record<string, unknown> = {};
  const components: ExpressComponent[] = [];
  const statements = splitStatements(text);

  statements.forEach((stmt, idx) => {
    const where = `line[${idx + 1}]`;
    if (/^surface\s*\(/.test(stmt)) return;
    const assign = stmt.match(/^(\S+)\s*=\s*([\s\S]+)$/);
    if (!assign) {
      issues.push({ path: where, message: `cannot parse statement: ${stmt.slice(0, 60)}` });
      return;
    }
    const [, lhs, rhs] = assign as unknown as [string, string, string];
    const parser = new Parser(rhs);
    let value: Value;
    try {
      value = parser.parseValue();
    } catch {
      issues.push({ path: where, message: "parse error" });
      return;
    }
    if (!parser.expectEnd()) {
      issues.push({ path: where, message: "trailing characters after value" });
    }
    if (lhs.startsWith("$")) {
      const key = lhs.replace(/^\$\/?/, "");
      dataModel[key] = resolve(value, dataModel, issues, where);
      return;
    }
    if (value.kind !== "call") {
      issues.push({ path: where, message: `assignment ${lhs} is not a component call` });
      return;
    }
    components.push({
      id: lhs,
      component: value.name,
      args: value.args.map((a) => resolve(a, dataModel, issues, where)),
    });
  });

  return { components, dataModel, issues };
}

const LAYOUT = new Set(["Column", "Row", "Box", "Grid"]);

function propNamesFor(component: string): string[] | null {
  const type = component.charAt(0).toLowerCase() + component.slice(1);
  const spec = BLOCK_CATALOG.find((b) => b.type === type);
  const props = spec?.props as { properties?: Record<string, unknown> } | undefined;
  return props?.properties ? Object.keys(props.properties) : null;
}

/** Lower a compiled program to validated-shaped IUI ops. */
export function expressToOps(text: string): { ops: Op[]; issues: ExpressProgram["issues"] } {
  const program = compileExpressLines(text);
  const ops: Op[] = [];
  for (const comp of program.components) {
    if (LAYOUT.has(comp.component)) continue;
    const cleanArgs = comp.args;
    if (comp.component === "Heading") {
      ops.push({ t: "p", lvl: 2, id: comp.id });
      ops.push({ t: "md", v: String(cleanArgs[0] ?? ""), id: comp.id });
      continue;
    }
    if (comp.component === "Text") {
      const value = cleanArgs[0];
      if (typeof value === "string") ops.push({ t: "md", v: value, id: comp.id });
      continue;
    }
    if (comp.component === "Table") {
      const head = Array.isArray(cleanArgs[0]) ? (cleanArgs[0] as unknown[][]).flat().map(String) : [];
      const rows = Array.isArray(cleanArgs[1])
        ? (cleanArgs[1] as unknown[][]).map((r) => (Array.isArray(r) ? r : [r]).map(String))
        : [];
      ops.push({ t: "table", id: comp.id, head, rows });
      continue;
    }
    const type = comp.component.charAt(0).toLowerCase() + comp.component.slice(1);
    const names = propNamesFor(comp.component);
    const props: Record<string, unknown> = {};
    cleanArgs.forEach((arg, i) => {
      if (arg === undefined) return; // `_` skip resolved to undefined
      const key = names?.[i] ?? `arg${i}`;
      props[key] = arg;
    });
    ops.push({ t: "comp", id: comp.id, type: type as never, props: props as never });
  }
  ops.push({ t: "done" });
  return { ops, issues: program.issues };
}
