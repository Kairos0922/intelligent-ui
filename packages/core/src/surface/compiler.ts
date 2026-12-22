import { componentSpec, type ComponentSpec } from "./components.js";
import type { SurfaceExpr } from "./expression.js";
import { isValidLocalName, isValidStateName } from "./state-names.js";
import {
  parseSurfaceSource,
  type SourceAttr,
  type SourceChild,
  type SourceElementNode,
} from "./syntax.js";
import { isExtensionTagName, type KnownTag, type PrimitiveTag } from "./tags.js";
import {
  SURFACE_IR_VERSION,
  type IREachNode,
  type IRElementChildNode,
  type IRElementNode,
  type IREventBinding,
  type IRExtensionNode,
  type IRMarkdownNode,
  type IRNode,
  type IRSandboxNode,
  type IRSegment,
  type IRShowNode,
  type IRStateDeclaration,
  type IRTextNode,
  type IRValue,
  type JsonValue,
  type SandboxProfile,
  type SurfaceCompileResult,
  type SurfaceDiagnostic,
  type SurfaceIR,
} from "./types.js";

export const MAX_IR_DEPTH = 64;
export const MAX_SANDBOX_HTML = 80_000;
export const MAX_EXTENSION_NAME = 64;

function toIRValue(attr: SourceAttr): IRValue {
  if (attr.kind === "expression") {
    return { kind: "expr", expr: attr.expr, source: attr.source };
  }
  return { kind: "static", value: (attr.value ?? null) as JsonValue };
}

function staticValue(attr: SourceAttr): { ok: boolean; value?: unknown } {
  if (attr.kind === "static") return { ok: true, value: attr.value };
  if (attr.expr.kind === "literal") return { ok: true, value: attr.expr.value };
  return { ok: false };
}

function isWhitespaceChildren(children: SourceChild[]): boolean {
  for (const child of children) {
    if (child.kind === "text" && child.value.trim()) return false;
    if (child.kind !== "text") return false;
  }
  return true;
}

function trimSegments(segments: IRSegment[]): IRSegment[] {
  const out = [...segments];
  while (out.length > 0) {
    const first = out[0];
    if (!first) break;
    if (first.kind !== "text") break;
    const trimmed = first.value.trimStart();
    if (!trimmed) {
      out.shift();
      continue;
    }
    if (trimmed !== first.value) out[0] = { kind: "text", value: trimmed };
    break;
  }
  while (out.length > 0) {
    const last = out[out.length - 1];
    if (!last) break;
    if (last.kind !== "text") break;
    const trimmed = last.value.trimEnd();
    if (!trimmed) {
      out.pop();
      continue;
    }
    if (trimmed !== last.value) out[out.length - 1] = { kind: "text", value: trimmed };
    break;
  }
  return out;
}

function hasSegments(segments: IRSegment[]): boolean {
  return segments.some((segment) => segment.kind === "expr" || segment.value.length > 0);
}

class IRBuilder {
  readonly diagnostics: SurfaceDiagnostic[] = [];

  private report(
    code: string,
    message: string,
    path: string,
    severity: "error" | "warning" = "error",
  ): void {
    this.diagnostics.push({ code, message, path, severity });
  }

  buildState(
    declarations: { name: string; expr: SurfaceExpr; source: string }[],
  ): IRStateDeclaration[] {
    const out: IRStateDeclaration[] = [];
    const seen = new Set<string>();
    declarations.forEach((declaration, index) => {
      const path = `state.${index}`;
      if (!isValidStateName(declaration.name)) {
        this.report("invalid-state", `State name "${declaration.name}" is not allowed`, path);
        return;
      }
      if (seen.has(declaration.name)) {
        this.report(
          "duplicate-state",
          `Duplicate state declaration "${declaration.name}" was ignored`,
          path,
          "warning",
        );
        return;
      }
      seen.add(declaration.name);
      out.push({ name: declaration.name, expr: declaration.expr, source: declaration.source });
    });
    return out;
  }

  buildBlocks(children: SourceChild[], path: string, depth: number): IRNode[] {
    if (depth > MAX_IR_DEPTH) {
      this.report("limit", `Surface tree exceeds depth ${MAX_IR_DEPTH}`, path);
      return [];
    }
    const out: IRNode[] = [];
    let run: IRSegment[] = [];
    const flush = (): void => {
      const segments = trimSegments(run);
      run = [];
      if (!hasSegments(segments)) return;
      const node: IRMarkdownNode = { kind: "markdown", segments };
      out.push(node);
    };
    children.forEach((child, index) => {
      const childPath = `${path}.${index}`;
      if (child.kind === "text") {
        run.push({ kind: "text", value: child.value });
        return;
      }
      if (child.kind === "markdown") {
        run.push({ kind: "text", value: child.source });
        return;
      }
      if (child.kind === "interpolation") {
        run.push({ kind: "expr", expr: child.expr, source: child.source });
        return;
      }
      flush();
      const node = this.buildElement(child, childPath, depth + 1);
      if (node) out.push(node);
    });
    flush();
    return out;
  }

  private inlineSegments(children: SourceChild[], path: string, tag: string): IRSegment[] {
    const segments: IRSegment[] = [];
    children.forEach((child, index) => {
      if (child.kind === "text") {
        segments.push({ kind: "text", value: child.value });
      } else if (child.kind === "interpolation") {
        segments.push({ kind: "expr", expr: child.expr, source: child.source });
      } else if (child.kind === "markdown") {
        segments.push({ kind: "text", value: child.source });
      } else {
        this.report(
          "invalid-children",
          `<${tag}> accepts inline text, not <${child.tag}>`,
          `${path}.${index}`,
        );
      }
    });
    return segments;
  }

  private buildTextChildren(
    children: SourceChild[],
    path: string,
    tag: string,
  ): IRElementChildNode[] {
    const segments = this.inlineSegments(children, path, tag);
    if (!hasSegments(trimSegments(segments))) return [];
    const text: IRTextNode = { kind: "text", segments };
    return [text];
  }

  private buildChildrenForSpec(
    node: SourceElementNode,
    spec: ComponentSpec,
    path: string,
    depth: number,
  ): { children: IRElementChildNode[]; fallback?: IRValue } {
    switch (spec.childMode) {
      case "blocks":
        return {
          children: this.buildBlocks(node.children, path, depth) as IRElementNode["children"],
        };
      case "inline":
      case "markdown":
        return { children: this.buildTextChildren(node.children, path, spec.tag) };
      case "none": {
        if (!isWhitespaceChildren(node.children)) {
          this.report("invalid-children", `<${spec.tag}> does not accept children`, path);
        }
        return { children: [] };
      }
    }
  }

  private validateStaticProp(
    spec: ComponentSpec,
    name: string,
    attr: SourceAttr,
    path: string,
  ): void {
    const prop = spec.props[name];
    if (!prop || attr.kind !== "static") return;
    if (prop.type === "enum" && prop.values && typeof attr.value === "string") {
      if (!prop.values.includes(attr.value)) {
        this.report(
          "invalid-prop",
          `Prop "${name}" on <${spec.tag}> must be one of ${prop.values.join(", ")}`,
          path,
          "warning",
        );
      }
    }
    if (prop.type === "number" && typeof attr.value !== "number") {
      this.report(
        "invalid-prop",
        `Prop "${name}" on <${spec.tag}> must be a number`,
        path,
        "warning",
      );
    }
    if (prop.type === "boolean" && typeof attr.value !== "boolean") {
      this.report(
        "invalid-prop",
        `Prop "${name}" on <${spec.tag}> must be a boolean`,
        path,
        "warning",
      );
    }
  }

  private buildPrimitive(
    node: SourceElementNode,
    spec: ComponentSpec,
    path: string,
    depth: number,
  ): IRElementNode {
    const props: Record<string, IRValue> = {};
    const events: Record<string, IREventBinding> = {};
    let fallback: IRValue | undefined;
    for (const [name, attr] of Object.entries(node.attrs)) {
      if (name === "fallback") {
        fallback = toIRValue(attr);
        continue;
      }
      const prop = Object.hasOwn(spec.props, name) ? spec.props[name] : undefined;
      if (!prop) {
        this.report(
          name.startsWith("on") ? "invalid-event" : "unknown-prop",
          `Unknown prop "${name}" on <${spec.tag}> was ignored`,
          path,
          "warning",
        );
        continue;
      }
      if (prop.type === "event") {
        if (attr.kind !== "expression") {
          this.report(
            "invalid-event",
            `Event prop "${name}" on <${spec.tag}> must use an expression`,
            path,
          );
          continue;
        }
        events[name] = { expr: attr.expr, source: attr.source };
        continue;
      }
      if (prop.type === "number" && attr.kind === "static" && typeof attr.value === "string") {
        const num = Number(attr.value);
        if (attr.value.trim() !== "" && Number.isFinite(num)) {
          props[name] = { kind: "static", value: num };
          continue;
        }
      }
      this.validateStaticProp(spec, name, attr, path);
      props[name] = toIRValue(attr);
    }
    for (const [name, prop] of Object.entries(spec.props)) {
      if (prop.required && !(name in node.attrs)) {
        this.report("missing-prop", `Missing required prop "${name}" on <${spec.tag}>`, path);
      }
    }
    for (const name of Object.keys(events)) {
      if (!Object.hasOwn(spec.props, name)) delete events[name];
    }
    const { children } = this.buildChildrenForSpec(node, spec, path, depth);
    const ir: IRElementNode = {
      kind: "element",
      tag: spec.tag as PrimitiveTag,
      props,
      events,
      children,
    };
    if (fallback) ir.fallback = fallback;
    return ir;
  }

  private buildShow(node: SourceElementNode, path: string, depth: number): IRShowNode {
    let when: IRValue = { kind: "static", value: false };
    let fallback: IRValue | undefined;
    let hasWhen = false;
    for (const [name, attr] of Object.entries(node.attrs)) {
      if (name === "when") {
        when = toIRValue(attr);
        hasWhen = true;
      } else if (name === "fallback") {
        fallback = toIRValue(attr);
      } else {
        this.report(
          "unknown-prop",
          `Unknown prop "${name}" on <Show> was ignored`,
          path,
          "warning",
        );
      }
    }
    if (!hasWhen) this.report("missing-prop", 'Missing required prop "when" on <Show>', path);
    const ir: IRShowNode = {
      kind: "show",
      when,
      children: this.buildBlocks(node.children, path, depth),
    };
    if (fallback) ir.fallback = fallback;
    return ir;
  }

  private buildEach(node: SourceElementNode, path: string, depth: number): IREachNode {
    let items: IRValue = { kind: "static", value: [] };
    let hasItems = false;
    let asName = "item";
    let key: IRValue | undefined;
    let fallback: IRValue | undefined;
    for (const [name, attr] of Object.entries(node.attrs)) {
      if (name === "items") {
        items = toIRValue(attr);
        hasItems = true;
      } else if (name === "as") {
        const staticAttr = staticValue(attr);
        if (!staticAttr.ok || typeof staticAttr.value !== "string") {
          this.report("invalid-prop", 'Prop "as" on <Each> must be a static identifier', path);
          continue;
        }
        if (!isValidLocalName(staticAttr.value)) {
          this.report("invalid-prop", `Each item name "${staticAttr.value}" is not allowed`, path);
          continue;
        }
        asName = staticAttr.value;
      } else if (name === "key") {
        key = toIRValue(attr);
      } else if (name === "fallback") {
        fallback = toIRValue(attr);
      } else {
        this.report(
          "unknown-prop",
          `Unknown prop "${name}" on <Each> was ignored`,
          path,
          "warning",
        );
      }
    }
    if (!hasItems) this.report("missing-prop", 'Missing required prop "items" on <Each>', path);
    const ir: IREachNode = {
      kind: "each",
      items,
      as: asName,
      children: this.buildBlocks(node.children, path, depth),
    };
    if (key) ir.key = key;
    if (fallback) ir.fallback = fallback;
    return ir;
  }

  private buildSandbox(node: SourceElementNode, path: string): IRSandboxNode {
    let html: IRValue = { kind: "static", value: "" };
    let title: IRValue = { kind: "static", value: "" };
    let hasHtml = false;
    let hasTitle = false;
    let profile: SandboxProfile = "visual";
    let height: number | undefined;
    let fallback: IRValue | undefined;
    for (const [name, attr] of Object.entries(node.attrs)) {
      if (name === "html") {
        html = toIRValue(attr);
        hasHtml = true;
      } else if (name === "title") {
        title = toIRValue(attr);
        hasTitle = true;
      } else if (name === "profile") {
        const staticAttr = staticValue(attr);
        if (
          !staticAttr.ok ||
          (staticAttr.value !== "visual" && staticAttr.value !== "interactive")
        ) {
          this.report(
            "invalid-prop",
            'Prop "profile" on <Sandbox> must be "visual" or "interactive"',
            path,
          );
        } else {
          profile = staticAttr.value;
        }
      } else if (name === "height") {
        const staticAttr = staticValue(attr);
        const raw = staticAttr.value;
        const num =
          typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : Number.NaN;
        if (!staticAttr.ok || !Number.isFinite(num)) {
          this.report(
            "invalid-prop",
            'Prop "height" on <Sandbox> must be a number',
            path,
            "warning",
          );
        } else {
          height = Math.max(120, Math.min(640, Math.round(num)));
        }
      } else if (name === "fallback") {
        fallback = toIRValue(attr);
      } else {
        this.report(
          "unknown-prop",
          `Unknown prop "${name}" on <Sandbox> was ignored`,
          path,
          "warning",
        );
      }
    }
    if (!hasHtml) this.report("missing-prop", 'Missing required prop "html" on <Sandbox>', path);
    if (!hasTitle) this.report("missing-prop", 'Missing required prop "title" on <Sandbox>', path);
    if (!isWhitespaceChildren(node.children)) {
      this.report("invalid-children", "<Sandbox> does not accept children", path);
    }
    if (html.kind === "static") {
      if (typeof html.value !== "string") {
        this.report("invalid-prop", 'Prop "html" on <Sandbox> must evaluate to a string', path);
        html = { kind: "static", value: "" };
      } else if (html.value.length > MAX_SANDBOX_HTML) {
        this.report("limit", `Sandbox html exceeds ${MAX_SANDBOX_HTML} characters`, path);
        html = { kind: "static", value: "" };
      }
    }
    const ir: IRSandboxNode = { kind: "sandbox", html, title, profile };
    if (height !== undefined) ir.height = height;
    if (fallback) ir.fallback = fallback;
    return ir;
  }

  private buildExtension(
    node: SourceElementNode,
    path: string,
    depth: number,
  ): IRExtensionNode | null {
    const name = node.tag;
    if (!isExtensionTagName(name)) {
      this.report("unknown-tag", `Unknown tag <${name}> was ignored`, path);
      return null;
    }
    if (name.length > MAX_EXTENSION_NAME) {
      this.report("limit", `Extension name exceeds ${MAX_EXTENSION_NAME} characters`, path);
      return null;
    }
    const props: Record<string, IRValue> = {};
    const events: Record<string, IREventBinding> = {};
    let fallback: IRValue | undefined;
    for (const [propName, attr] of Object.entries(node.attrs)) {
      if (propName === "fallback") {
        fallback = toIRValue(attr);
        continue;
      }
      if (/^on[A-Z]/.test(propName)) {
        if (attr.kind !== "expression") {
          this.report(
            "invalid-event",
            `Event prop "${propName}" on <${name}> must use an expression`,
            path,
          );
          continue;
        }
        events[propName] = { expr: attr.expr, source: attr.source };
        continue;
      }
      if (!/^[A-Za-z_$][A-Za-z0-9_$-]*$/.test(propName)) {
        this.report("invalid-prop", `Invalid prop name "${propName}" on <${name}>`, path);
        continue;
      }
      if (propName === "__proto__" || propName === "prototype" || propName === "constructor") {
        this.report(
          "invalid-prop",
          `Reserved prop name "${propName}" on <${name}> was ignored`,
          path,
        );
        continue;
      }
      props[propName] = toIRValue(attr);
    }
    const ir: IRExtensionNode = {
      kind: "extension",
      name,
      props,
      events,
      children: this.buildBlocks(node.children, path, depth),
    };
    if (fallback) ir.fallback = fallback;
    return ir;
  }

  private buildElement(node: SourceElementNode, path: string, depth: number): IRNode | null {
    if (depth > MAX_IR_DEPTH) {
      this.report("limit", `Surface tree exceeds depth ${MAX_IR_DEPTH}`, path);
      return null;
    }
    if (node.tag === "Show") return this.buildShow(node, path, depth);
    if (node.tag === "Each") return this.buildEach(node, path, depth);
    if (node.tag === "Sandbox") return this.buildSandbox(node, path);
    const spec = componentSpec(node.tag);
    if (spec) return this.buildPrimitive(node, spec, path, depth);
    return this.buildExtension(node, path, depth);
  }
}

/**
 * Compile source to versioned Surface IR. This is a pure function: it does
 * not evaluate expressions, run actions, or touch a renderer.
 */
export function compileSurface(
  source: string,
  options: { final?: boolean } = {},
): SurfaceCompileResult {
  const parsed = parseSurfaceSource(source, { final: options.final });
  const builder = new IRBuilder();
  const state = builder.buildState(parsed.document.state);
  const nodes = builder.buildBlocks(parsed.document.children, "root", 1);
  const ir: SurfaceIR = {
    kind: "surface-ir",
    version: SURFACE_IR_VERSION,
    state,
    nodes,
  };
  return {
    ir,
    pending: parsed.pending,
    diagnostics: [...parsed.diagnostics, ...builder.diagnostics],
  };
}

/** Incremental compiler for streamed source. It buffers and recompiles. */
export class SurfaceCompiler {
  private buffer = "";

  get source(): string {
    return this.buffer;
  }

  get length(): number {
    return this.buffer.length;
  }

  push(chunk: string): SurfaceCompileResult {
    this.buffer += chunk;
    return compileSurface(this.buffer, { final: false });
  }

  finish(): SurfaceCompileResult {
    return compileSurface(this.buffer, { final: true });
  }

  reset(source = ""): void {
    this.buffer = source;
  }
}

export function isCoreTag(tag: string): tag is KnownTag {
  return tag === "Show" || tag === "Each" || tag === "Sandbox" || Boolean(componentSpec(tag));
}
