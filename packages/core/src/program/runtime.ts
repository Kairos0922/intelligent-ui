import { checkProgramAction } from "./actions";
import { ProgramCompiler } from "./compile";
import { buildDocumentNodes, type BuildContext } from "./components";
import { ProgramState } from "./state";
import {
  evaluateExpression,
  ProgramEvaluationError,
  type ProgramEvalScope,
  type ProgramExpr,
} from "./expression";
import { FORBIDDEN_STATE_NAMES } from "./state-names";
import type { HostCapabilityManifest } from "../iui/contracts";
import type {
  HElementNode,
  HNode,
  ProgramActionIntent,
  ProgramCompileResult,
  ProgramDiagnostic,
  ProgramDocument,
  ProgramEvent,
  ProgramEventHandler,
  ProgramRuntimeError,
  ProgramStateDeclaration,
  ProgramTheme,
} from "./types";

const EMPTY_DOCUMENT: ProgramDocument = {
  kind: "document",
  children: [],
  state: [],
};

const EVENT_META = new WeakMap<
  Element,
  {
    handlers: Record<string, ProgramEventHandler>;
    listeners: Map<string, EventListener>;
  }
>();

export interface ProgramSurfaceOptions {
  container: HTMLElement;
  theme?: ProgramTheme;
  locale?: string;
  capabilities?: HostCapabilityManifest | null;
  onAction?: (intent: ProgramActionIntent) => void;
  onError?: (error: ProgramRuntimeError) => void;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return value.map((item) => displayValue(item)).join(", ");
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
}

function numberValue(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function sameNodeKind(previous: HNode, next: HNode): boolean {
  if (previous.kind !== next.kind) return false;
  if (previous.kind === "element" && next.kind === "element") {
    return previous.tag === next.tag;
  }
  return true;
}

function applyClasses(element: Element, node: HElementNode): void {
  const value = (node.classes ?? []).filter(Boolean).join(" ");
  if (value) element.setAttribute("class", value);
  else element.removeAttribute("class");
}

function applyAttrs(
  element: Element,
  previous: HElementNode["attrs"],
  next: HElementNode["attrs"],
): void {
  const oldAttrs = previous ?? {};
  const newAttrs = next ?? {};
  for (const key of Object.keys(oldAttrs)) {
    if (!(key in newAttrs)) element.removeAttribute(key);
  }
  for (const [key, value] of Object.entries(newAttrs)) {
    if (value === null || value === undefined || value === false) {
      element.removeAttribute(key);
      continue;
    }
    const text = value === true ? "" : String(value);
    if (element.getAttribute(key) !== text) element.setAttribute(key, text);
  }
}

function applyProps(
  element: Element,
  previous: HElementNode["props"],
  next: HElementNode["props"],
): void {
  const oldProps = previous ?? {};
  const newProps = next ?? {};
  const input = element as HTMLInputElement;
  if ("value" in newProps) {
    const value = newProps.value === null || newProps.value === undefined
      ? ""
      : String(newProps.value);
    if (input.value !== value) input.value = value;
  } else if ("value" in oldProps) {
    input.value = "";
  }
  if ("checked" in newProps) {
    const checked = Boolean(newProps.checked);
    if (input.checked !== checked) input.checked = checked;
  } else if ("checked" in oldProps) {
    input.checked = false;
  }
}

function syncEvents(
  element: Element,
  previous: HElementNode["events"],
  next: HElementNode["events"],
): void {
  const oldEvents = previous ?? {};
  const newEvents = next ?? {};
  let meta = EVENT_META.get(element);
  if (!meta) {
    meta = { handlers: {}, listeners: new Map() };
    EVENT_META.set(element, meta);
  }
  meta.handlers = newEvents;
  for (const key of Object.keys(oldEvents)) {
    if (!(key in newEvents)) {
      const listener = meta.listeners.get(key);
      if (listener) {
        element.removeEventListener(key, listener);
        meta.listeners.delete(key);
      }
    }
  }
  for (const key of Object.keys(newEvents)) {
    if (!meta.listeners.has(key)) {
      const listener: EventListener = (event) => {
        meta?.handlers[key]?.(event);
      };
      element.addEventListener(key, listener);
      meta.listeners.set(key, listener);
    }
  }
}

function createNode(
  node: HNode,
  map: WeakMap<HNode, Node>,
): Node {
  if (node.kind === "text") {
    const dom = document.createTextNode(node.text);
    map.set(node, dom);
    return dom;
  }
  const element = document.createElement(node.tag);
  map.set(node, element);
  applyClasses(element, node);
  applyAttrs(element, undefined, node.attrs);
  syncEvents(element, undefined, node.events);
  for (const child of node.children) {
    element.appendChild(createNode(child, map));
  }
  applyProps(element, undefined, node.props);
  return element;
}

function patchNode(
  previous: HNode | undefined,
  next: HNode | undefined,
  oldDom: Node | undefined,
  map: WeakMap<HNode, Node>,
): Node | undefined {
  if (!next) {
    if (oldDom?.parentNode) oldDom.parentNode.removeChild(oldDom);
    return undefined;
  }
  if (previous && oldDom && sameNodeKind(previous, next)) {
    if (previous.kind === "text" && next.kind === "text") {
      if (oldDom.nodeType === Node.TEXT_NODE) {
        const text = oldDom as Text;
        if (text.data !== next.text) text.data = next.text;
      }
      map.set(next, oldDom);
      return oldDom;
    }
    if (previous.kind === "element" && next.kind === "element" && oldDom instanceof Element) {
      applyClasses(oldDom, next);
      applyAttrs(oldDom, previous.attrs, next.attrs);
      syncEvents(oldDom, previous.events, next.events);
      patchChildren(oldDom, previous.children, next.children, map);
      applyProps(oldDom, previous.props, next.props);
      map.set(next, oldDom);
      return oldDom;
    }
  }
  const created = createNode(next, map);
  if (oldDom?.parentNode) oldDom.parentNode.replaceChild(created, oldDom);
  return created;
}

function patchChildren(
  parent: Element,
  previous: HNode[],
  next: HNode[],
  map: WeakMap<HNode, Node>,
): void {
  const max = Math.max(previous.length, next.length);
  const desired: Node[] = [];
  for (let index = 0; index < max; index += 1) {
    const previousChild = previous[index];
    const nextChild = next[index];
    const oldDom = previousChild ? map.get(previousChild) : undefined;
    const dom = patchNode(previousChild, nextChild, oldDom, map);
    if (dom && nextChild) desired.push(dom);
  }
  for (let index = 0; index < desired.length; index += 1) {
    const target = desired[index];
    if (!target) continue;
    const current = parent.childNodes[index] ?? null;
    if (current !== target) parent.insertBefore(target, current);
  }
  while (parent.childNodes.length > desired.length) {
    const last = parent.lastChild;
    if (!last) break;
    parent.removeChild(last);
  }
}

export class ProgramSurface {
  readonly root: HTMLElement;
  private readonly options: ProgramSurfaceOptions;
  private readonly locale: string;
  private readonly compiler = new ProgramCompiler();
  private readonly state = new ProgramState();
  private readonly runtimeErrors: ProgramDiagnostic[] = [];
  private readonly reported = new Set<string>();
  private readonly nodeMap = new WeakMap<HNode, Node>();
  private document: ProgramDocument = EMPTY_DOCUMENT;
  private rootNodes: HNode[] = [];
  private compileDiagnostics: ProgramDiagnostic[] = [];
  private pending = false;
  private destroyed = false;

  constructor(options: ProgramSurfaceOptions) {
    if (!options.container) {
      throw new Error("ProgramSurface requires a container element");
    }
    this.options = options;
    this.locale =
      options.locale?.trim() ||
      (typeof document !== "undefined" && document.documentElement.lang) ||
      "en-US";
    this.root = document.createElement("div");
    this.root.className = "iui-program";
    this.root.dataset.theme = options.theme ?? "inherit";
    if (this.locale) this.root.lang = this.locale;
    options.container.appendChild(this.root);
  }

  get diagnostics(): ProgramDiagnostic[] {
    return [...this.compileDiagnostics, ...this.runtimeErrors];
  }

  get isPending(): boolean {
    return this.pending;
  }

  write(chunk: string): this {
    if (this.destroyed) throw new Error("ProgramSurface is destroyed");
    this.applyCompile(this.compiler.push(chunk));
    return this;
  }

  finish(): ProgramDiagnostic[] {
    if (this.destroyed) throw new Error("ProgramSurface is destroyed");
    this.applyCompile(this.compiler.finish());
    return [...this.diagnostics];
  }

  getState(): Record<string, unknown> {
    return this.state.snapshot();
  }

  setState(name: string, value: unknown): this {
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) || FORBIDDEN_STATE_NAMES.has(name)) {
      this.report({
        code: "invalid-state",
        message: `State name "${name}" is not allowed`,
      });
      return this;
    }
    this.state.set(name, value);
    this.render();
    return this;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.root.remove();
    this.rootNodes = [];
  }

  private applyCompile(compiled: ProgramCompileResult): void {
    this.compileDiagnostics = compiled.diagnostics;
    this.pending = compiled.pending;
    this.document = compiled.document;
    this.initializeState(compiled.document.state);
    this.render();
  }

  private initializeState(declarations: ProgramStateDeclaration[]): void {
    for (const declaration of declarations) {
      if (!this.state.claimDeclaration(declaration.name)) continue;
      try {
        this.state.assignDeclaration(
          declaration.name,
          evaluateExpression(declaration.expr, this.renderScope()),
        );
      } catch (error) {
        this.report({
          code: "expression",
          message: error instanceof Error ? error.message : "State initializer failed",
          path: `state.${declaration.name}`,
        });
      }
    }
  }

  private baseHelpers(): Record<string, (...args: unknown[]) => unknown> {
    return {
      format: (...args: unknown[]) => this.formatHelper(args),
      round: (...args: unknown[]) => this.roundHelper(args),
      clamp: (...args: unknown[]) => this.clampHelper(args),
    };
  }

  private renderScope(): ProgramEvalScope {
    return {
      values: this.state.snapshot(),
      helpers: this.baseHelpers(),
    };
  }

  private eventScope(event: ProgramEvent): ProgramEvalScope {
    return {
      values: { ...this.state.snapshot(), event },
      helpers: {
        ...this.baseHelpers(),
        set: (...args: unknown[]) => this.setHelper(args),
        action: (...args: unknown[]) => this.actionHelper(args),
      },
    };
  }

  private formatHelper(args: unknown[]): unknown {
    const value = args[0];
    if (typeof value !== "number" || !Number.isFinite(value)) return displayValue(value);
    const digits = Math.max(0, Math.min(20, Math.trunc(numberValue(args[1], 0))));
    try {
      return new Intl.NumberFormat(this.locale, {
        maximumFractionDigits: digits,
        minimumFractionDigits: 0,
      }).format(value);
    } catch {
      return String(value);
    }
  }

  private roundHelper(args: unknown[]): unknown {
    const value = numberValue(args[0], 0);
    const digits = Math.max(0, Math.min(20, Math.trunc(numberValue(args[1], 0))));
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  }

  private clampHelper(args: unknown[]): unknown {
    const value = numberValue(args[0], 0);
    const min = numberValue(args[1], 0);
    const max = numberValue(args[2], 1);
    return Math.min(Math.max(value, min), max);
  }

  private setHelper(args: unknown[]): unknown {
    const name = args[0];
    if (typeof name !== "string" || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
      throw new ProgramEvaluationError("set(name, value) requires an identifier name");
    }
    if (FORBIDDEN_STATE_NAMES.has(name)) {
      throw new ProgramEvaluationError(`State name "${name}" is not allowed`);
    }
    return this.state.set(name, args[1]);
  }

  private actionHelper(args: unknown[]): unknown {
    const name = args[0];
    if (typeof name !== "string" || !name.trim()) {
      throw new ProgramEvaluationError("action(name, args) requires an action name");
    }
    const rawArgs = args.length > 1 ? args[1] : {};
    if (!isPlainRecord(rawArgs)) {
      throw new ProgramEvaluationError("action(name, args) requires an object of arguments");
    }
    const check = checkProgramAction({
      name,
      args: rawArgs,
      capabilities: this.options.capabilities,
      hasHandler: Boolean(this.options.onAction),
    });
    if (!check.ok) {
      this.report(check.diagnostic);
      return false;
    }
    try {
      this.options.onAction?.(check.intent);
      return true;
    } catch (error) {
      this.report({
        code: "action-error",
        message: error instanceof Error ? error.message : "Host action handler failed",
      });
      return false;
    }
  }

  private evalValue(expr: ProgramExpr, source: string, path: string): unknown {
    try {
      return evaluateExpression(expr, this.renderScope());
    } catch (error) {
      this.report({
        code: "expression",
        message: `${error instanceof Error ? error.message : "Expression failed"} in ${source}`,
        path,
      });
      return undefined;
    }
  }

  private dispatch(
    expr: ProgramExpr,
    source: string,
    path: string,
    event: ProgramEvent,
  ): void {
    try {
      evaluateExpression(expr, this.eventScope(event));
    } catch (error) {
      this.report({
        code: "expression",
        message: `${error instanceof Error ? error.message : "Event failed"} in ${source}`,
        path,
      });
    }
    if (!this.destroyed) this.render();
  }

  private report(error: ProgramRuntimeError): void {
    const key = `${error.code}|${error.path ?? ""}|${error.message}`;
    if (this.reported.has(key)) return;
    this.reported.add(key);
    const diagnostic: ProgramDiagnostic = {
      code: error.code,
      message: error.message,
      path: error.path,
      severity: "error",
    };
    this.runtimeErrors.push(diagnostic);
    try {
      this.options.onError?.(error);
    } catch {
      // Host error handlers must not break the surface.
    }
  }

  private render(): void {
    const ctx: BuildContext = {
      evalValue: (expr, source, path) => this.evalValue(expr, source, path),
      dispatch: (expr, source, path, event) => this.dispatch(expr, source, path, event),
      idFor: (path) => `iui-program-${path.replace(/[^A-Za-z0-9_-]/g, "-")}`,
      report: (diagnostic) => {
        this.report({
          code: diagnostic.code,
          message: diagnostic.message,
          path: diagnostic.path,
        });
      },
      locale: this.locale,
    };
    const next = buildDocumentNodes(this.document, ctx);
    patchChildren(this.root, this.rootNodes, next, this.nodeMap);
    this.rootNodes = next;
  }
}

export function mountProgram(options: ProgramSurfaceOptions): ProgramSurface {
  return new ProgramSurface(options);
}
