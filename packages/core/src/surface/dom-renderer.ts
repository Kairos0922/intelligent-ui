import type {
  DomExtensionRenderContext,
  DomExtensionRenderer,
  DomRendererOptions,
  MountSurfaceOptions,
  RenderContext,
  SandboxProfile,
  SurfaceDiagnostic,
  SurfaceRenderer,
  SurfaceTheme,
  SurfaceView,
  ViewElementNode,
  ViewEventHandler,
  ViewExtensionNode,
  ViewNode,
  ViewSandboxNode,
} from "./types.js";
import { SurfaceRuntime } from "./runtime.js";

interface EventMeta {
  handlers: Record<string, ViewEventHandler>;
  listeners: Map<string, EventListener>;
}

interface ExtensionMeta {
  view: ViewExtensionNode;
  ok: boolean;
}

interface FocusSnapshot {
  element: HTMLElement;
  selectionStart?: number;
  selectionEnd?: number;
  selectionDirection?: "forward" | "backward" | "none";
}

const EVENT_META = new WeakMap<Element, EventMeta>();

function isDomNode(value: unknown): value is Node {
  return Boolean(value) && typeof value === "object" && "nodeType" in (value as object);
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Unknown error";
}

function prefersReducedMotionCss(): string {
  return `@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:0.001ms !important;animation-iteration-count:1 !important;transition-duration:0.001ms !important;scroll-behavior:auto !important}}`;
}

function sandboxCsp(profile: SandboxProfile): string {
  const script = profile === "interactive" ? "script-src 'unsafe-inline';" : "script-src 'none';";
  return [
    "default-src 'none'",
    "img-src data: blob:",
    "media-src data: blob:",
    "style-src 'unsafe-inline'",
    "font-src data:",
    script,
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "navigate-to 'none'",
  ].join("; ");
}

function stripMetaRefresh(html: string): string {
  return html.replace(/<meta\b[^>]*>/gi, (tag) => {
    const refresh =
      /\bhttp-equiv\s*=\s*(?:"\s*refresh\s*"|'\s*refresh\s*'|refresh(?=[\s/>]))/i.test(tag);
    return refresh ? "" : tag;
  });
}

export interface SandboxDocumentOptions {
  /** Trusted host CSS appended after the base sandbox styles. */
  themeCSS?: string;
}

/**
 * Build an isolated srcdoc. The CSP meta comes first in head. The sandbox
 * iframe has an opaque origin and never receives allow-same-origin, forms,
 * popups, or top navigation. L3 is defense-in-depth; hosts MUST add their own
 * network/egress isolation when enabling it.
 */
export function buildSandboxDocument(
  view: Pick<ViewSandboxNode, "html" | "profile">,
  options: SandboxDocumentOptions = {},
): string {
  const body = stripMetaRefresh(view.html.replace(/^\s*<!doctype[^>]*>/i, ""));
  const csp = sandboxCsp(view.profile);
  const themeCSS = options.themeCSS?.trim();
  const themeStyle = themeCSS
    ? `<style>${themeCSS.replace(/<\/style/gi, "<\\/style")}</style>`
    : "";
  return [
    "<!doctype html><html><head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    "<style>",
    "html{color-scheme:light dark}",
    ":root{--iui-sandbox-text:#1c1a17;--iui-sandbox-bg:transparent;--iui-sandbox-font:ui-sans-serif,system-ui,-apple-system,sans-serif}",
    "@media (prefers-color-scheme: dark){:root{--iui-sandbox-text:#f6f1e7}}",
    "body{margin:0;padding:12px;font:14px/1.45 var(--iui-font,var(--iui-sandbox-font));color:var(--iui-text,var(--iui-sandbox-text));background:var(--iui-bg,var(--iui-sandbox-bg))}",
    prefersReducedMotionCss(),
    "</style>",
    themeStyle,
    "</head><body>",
    body,
    "</body></html>",
  ].join("");
}

function sandboxAttribute(profile: SandboxProfile): string {
  return profile === "interactive" ? "allow-scripts" : "";
}

function applyProps(element: Element, props: Record<string, unknown> | undefined): void {
  if (!props || !("value" in props)) return;
  const raw = props.value;
  const next = raw === null || raw === undefined ? "" : String(raw);
  const tag = element.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
    const control = element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (control.value !== next) control.value = next;
  }
}

function syncEvents(element: Element, events: Record<string, ViewEventHandler> | undefined): void {
  const next = events ?? {};
  let meta = EVENT_META.get(element);
  if (!meta) {
    meta = { handlers: {}, listeners: new Map() };
    EVENT_META.set(element, meta);
  }
  meta.handlers = next;
  const wanted = new Set(Object.keys(next));
  for (const [type, listener] of [...meta.listeners]) {
    if (!wanted.has(type)) {
      element.removeEventListener(type, listener);
      meta.listeners.delete(type);
    }
  }
  for (const type of wanted) {
    if (meta.listeners.has(type)) continue;
    const listener: EventListener = (event) => {
      const current = EVENT_META.get(element);
      const handler = current?.handlers[type];
      if (!handler) return;
      const tag = element.tagName.toUpperCase();
      const value =
        (type === "input" || type === "change") &&
        (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA")
          ? (element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value
          : undefined;
      handler({ type: event.type, value, preventDefault: () => event.preventDefault() });
    };
    element.addEventListener(type, listener);
    meta.listeners.set(type, listener);
  }
}

function syncAttrs(
  element: Element,
  previous: Record<string, string | number | boolean | null | undefined> | undefined,
  next: Record<string, string | number | boolean | null | undefined> | undefined,
): void {
  const old = previous ?? {};
  const wanted = next ?? {};
  for (const name of Object.keys(old)) {
    if (!(name in wanted)) element.removeAttribute(name);
  }
  for (const [name, value] of Object.entries(wanted)) {
    if (
      name === "class" ||
      name === "className" ||
      name === "srcdoc" ||
      name === "style" ||
      /^on/i.test(name)
    ) {
      continue;
    }
    if (value === undefined || value === null || value === false) {
      element.removeAttribute(name);
      continue;
    }
    const text = value === true ? "" : String(value);
    if (element.getAttribute(name) !== text) element.setAttribute(name, text);
  }
}

/**
 * Reference DOM renderer. It owns its root element inside the host container
 * and patches children by stable key so focus, selection, and input values
 * survive streaming updates, state changes, and keyed list reorders.
 */
export class DomRenderer implements SurfaceRenderer {
  readonly root: HTMLElement;

  private readonly doc: Document;
  private readonly extensions: Record<string, DomExtensionRenderer>;
  private readonly sandboxThemeCSS?: string;
  private readonly viewDom = new WeakMap<ViewNode, Node>();
  private readonly extMeta = new WeakMap<Node, ExtensionMeta>();
  private previous: SurfaceView | null = null;
  private reportFn?: (diagnostic: SurfaceDiagnostic) => void;

  constructor(options: DomRendererOptions) {
    const doc = options.document ?? options.container.ownerDocument;
    if (!doc) throw new Error("DomRenderer requires a document");
    this.doc = doc;
    this.extensions = { ...(options.extensions ?? {}) };
    this.sandboxThemeCSS = options.sandboxThemeCSS;
    this.root = doc.createElement("div");
    this.root.className = "iui-surface";
    this.root.setAttribute("data-iui-version", "2");
    this.root.setAttribute("data-theme", options.theme ?? "auto");
    if (options.locale?.trim()) this.root.lang = options.locale.trim();
    options.container.appendChild(this.root);
  }

  supportsExtension(name: string): boolean {
    return typeof this.extensions[name] === "function";
  }

  supportsSandbox(): boolean {
    return true;
  }

  render(view: SurfaceView, context: RenderContext): void {
    const focus = this.captureFocus();
    this.reportFn = context.report;
    try {
      const previousChildren = this.previous?.children ?? [];
      this.patchChildren(this.root, previousChildren, view.children);
      this.previous = view;
    } finally {
      this.restoreFocus(focus);
    }
  }

  private captureFocus(): FocusSnapshot | null {
    const doc = this.root.ownerDocument;
    const active = doc.activeElement;
    if (!active || active === doc.body || !this.root.contains(active)) return null;
    const snapshot: FocusSnapshot = { element: active as HTMLElement };
    const tag = active.tagName.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA") {
      try {
        const control = active as HTMLInputElement | HTMLTextAreaElement;
        const start = control.selectionStart;
        const end = control.selectionEnd;
        if (typeof start === "number" && typeof end === "number") {
          snapshot.selectionStart = start;
          snapshot.selectionEnd = end;
          const direction = control.selectionDirection;
          if (direction) snapshot.selectionDirection = direction;
        }
      } catch {
        // Some input types do not expose selection state.
      }
    }
    return snapshot;
  }

  private restoreFocus(snapshot: FocusSnapshot | null): void {
    if (!snapshot) return;
    const element = snapshot.element;
    if (!element.isConnected || !this.root.contains(element)) return;
    const doc = this.root.ownerDocument;
    if (doc.activeElement === element) return;
    try {
      element.focus({ preventScroll: true });
    } catch {
      try {
        element.focus();
      } catch {
        return;
      }
    }
    if (snapshot.selectionStart !== undefined && snapshot.selectionEnd !== undefined) {
      try {
        const control = element as HTMLInputElement | HTMLTextAreaElement;
        control.setSelectionRange(
          snapshot.selectionStart,
          Math.min(snapshot.selectionEnd, control.value.length),
          snapshot.selectionDirection,
        );
      } catch {
        // Selection restore is best-effort for non-text controls.
      }
    }
  }

  setTheme(theme: SurfaceTheme): void {
    this.root.setAttribute("data-theme", theme);
  }

  destroy(): void {
    this.previous = null;
    this.root.remove();
    this.reportFn = undefined;
  }

  private report(diagnostic: SurfaceDiagnostic): void {
    try {
      this.reportFn?.(diagnostic);
    } catch {
      // Host diagnostic callbacks must not break the renderer.
    }
  }

  private createNode(view: ViewNode): Node {
    if (view.kind === "text") {
      const node = this.doc.createTextNode(view.text);
      this.viewDom.set(view, node);
      return node;
    }
    if (view.kind === "element") {
      const element = this.doc.createElement(view.tag);
      this.viewDom.set(view, element);
      this.syncElement(element, null, view);
      return element;
    }
    if (view.kind === "sandbox") {
      const frame = this.doc.createElement("iframe");
      this.viewDom.set(view, frame);
      this.syncSandbox(frame, null, view);
      return frame;
    }
    return this.createExtension(view);
  }

  private createSubtree(view: ViewNode): Node {
    return this.createNode(view);
  }

  private patchChildren(parent: Element, previous: ViewNode[], next: ViewNode[]): void {
    const entries = previous
      .map((node) => ({ node, dom: this.viewDom.get(node) }))
      .filter((entry): entry is { node: ViewNode; dom: Node } => Boolean(entry.dom));
    const used = new Set<ViewNode>();
    const byKey = new Map<string, { node: ViewNode; dom: Node }>();
    for (const entry of entries) {
      if (entry.node.key !== undefined && !byKey.has(entry.node.key)) {
        byKey.set(entry.node.key, entry);
      }
    }
    const nextDoms: Node[] = [];
    for (let index = 0; index < next.length; index += 1) {
      const nextNode = next[index];
      if (!nextNode) continue;
      let match: { node: ViewNode; dom: Node } | undefined;
      if (nextNode.key !== undefined) {
        const candidate = byKey.get(nextNode.key);
        if (candidate && !used.has(candidate.node)) match = candidate;
      } else {
        const positional = entries[index];
        if (
          positional &&
          !used.has(positional.node) &&
          positional.node.key === undefined &&
          compatible(positional.node, nextNode)
        ) {
          match = positional;
        }
      }
      let dom: Node;
      if (match) {
        used.add(match.node);
        dom = this.patchNode(match.node, match.dom, nextNode);
      } else {
        dom = this.createNode(nextNode);
      }
      nextDoms.push(dom);
    }
    for (const entry of entries) {
      if (!used.has(entry.node) && entry.dom.parentNode === parent) {
        parent.removeChild(entry.dom);
      }
    }
    let cursor = parent.firstChild;
    for (const dom of nextDoms) {
      if (dom === cursor) {
        cursor = cursor.nextSibling;
        continue;
      }
      parent.insertBefore(dom, cursor);
    }
  }

  private patchNode(previous: ViewNode, dom: Node, next: ViewNode): Node {
    if (previous.kind !== next.kind) {
      this.removeDom(dom);
      return this.createNode(next);
    }
    if (previous.kind === "text" && next.kind === "text") {
      if (dom.nodeType !== 3) {
        this.removeDom(dom);
        return this.createNode(next);
      }
      if ((dom as Text).data !== next.text) (dom as Text).data = next.text;
      this.viewDom.set(next, dom);
      return dom;
    }
    if (previous.kind === "element" && next.kind === "element") {
      if (
        dom.nodeType !== 1 ||
        (dom as Element).localName.toLowerCase() !== next.tag.toLowerCase()
      ) {
        this.removeDom(dom);
        return this.createNode(next);
      }
      this.syncElement(dom as HTMLElement, previous, next);
      return dom;
    }
    if (previous.kind === "sandbox" && next.kind === "sandbox") {
      if (dom.nodeType !== 1 || (dom as Element).localName.toLowerCase() !== "iframe") {
        this.removeDom(dom);
        return this.createNode(next);
      }
      this.syncSandbox(dom as HTMLIFrameElement, previous, next);
      return dom;
    }
    if (previous.kind === "extension" && next.kind === "extension") {
      return this.patchExtension(previous, dom, next);
    }
    this.removeDom(dom);
    return this.createNode(next);
  }

  private removeDom(dom: Node): void {
    const parent = dom.parentNode;
    if (parent) parent.removeChild(dom);
  }

  private syncElement(
    element: HTMLElement,
    previous: ViewElementNode | null,
    next: ViewElementNode,
  ): void {
    const className = next.classes?.join(" ") ?? "";
    if (element.className !== className) element.className = className;
    syncAttrs(element, previous?.attrs, next.attrs);
    this.patchChildren(element, previous?.children ?? [], next.children);
    syncEvents(element, next.events);
    applyProps(element, next.props);
    this.viewDom.set(next, element);
  }

  private syncSandbox(
    frame: HTMLIFrameElement,
    previous: ViewSandboxNode | null,
    next: ViewSandboxNode,
  ): void {
    frame.className = "iui-p-sandbox";
    frame.setAttribute("title", next.title);
    frame.setAttribute("sandbox", sandboxAttribute(next.profile));
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.setAttribute("loading", "lazy");
    const height = `${next.height}px`;
    if (frame.style.height !== height) frame.style.height = height;
    if (
      !previous ||
      previous.html !== next.html ||
      previous.profile !== next.profile ||
      !frame.hasAttribute("srcdoc")
    ) {
      frame.setAttribute("srcdoc", buildSandboxDocument(next, { themeCSS: this.sandboxThemeCSS }));
    }
    this.viewDom.set(next, frame);
  }

  private patchExtension(previous: ViewExtensionNode, dom: Node, next: ViewExtensionNode): Node {
    const meta = this.extMeta.get(dom);
    if (meta && previous.name === next.name && previous.signature === next.signature) {
      meta.view = next;
      this.viewDom.set(next, dom);
      return dom;
    }
    this.removeDom(dom);
    return this.createExtension(next);
  }

  private createExtension(view: ViewExtensionNode): Node {
    const renderer = this.extensions[view.name];
    if (typeof renderer !== "function") {
      this.report({
        code: "extension-unavailable",
        message: `Extension <${view.name}> has no DOM renderer`,
        path: view.path,
        severity: "warning",
      });
      const fallback = this.createExtensionFallback(view, false);
      this.viewDom.set(view, fallback);
      return fallback;
    }
    let domNode: Node | null = null;
    const dispatch = (eventName: string, value?: unknown): void => {
      if (!domNode) return;
      const meta = this.extMeta.get(domNode);
      meta?.view.events[eventName]?.(value);
    };
    try {
      const context: DomExtensionRenderContext = {
        name: view.name,
        props: { ...view.props },
        children: view.children.map((child) => this.createSubtree(child)),
        dispatch,
        document: this.doc,
      };
      const result = renderer(context);
      if (!isDomNode(result)) {
        throw new Error(`Extension <${view.name}> renderer did not return a DOM node`);
      }
      if (result.nodeType === 11) {
        const wrapper = this.doc.createElement("div");
        wrapper.className = "iui-p-extension-root";
        wrapper.appendChild(result);
        domNode = wrapper;
      } else {
        domNode = result;
      }
      this.extMeta.set(domNode, { view, ok: true });
      this.viewDom.set(view, domNode);
      return domNode;
    } catch (error) {
      this.report({
        code: "extension-error",
        message: `Extension <${view.name}> failed: ${errorMessage(error)}`,
        path: view.path,
      });
      return this.createExtensionFallback(view, true);
    }
  }

  private createExtensionFallback(view: ViewExtensionNode, reuseForSignature: boolean): Node {
    const nodes = view.fallback.map((child) => this.createNode(child));
    let root: Node;
    if (nodes.length === 1 && nodes[0]) {
      root = nodes[0];
    } else {
      const wrapper = this.doc.createElement("div");
      wrapper.className = "iui-p-extension-root";
      for (const node of nodes) wrapper.appendChild(node);
      root = wrapper;
    }
    if (reuseForSignature) {
      this.extMeta.set(root, { view, ok: false });
      this.viewDom.set(view, root);
    }
    return root;
  }
}

function compatible(previous: ViewNode, next: ViewNode): boolean {
  if (previous.kind !== next.kind) return false;
  if (previous.kind === "element" && next.kind === "element") {
    return previous.tag.toLowerCase() === next.tag.toLowerCase();
  }
  return true;
}

/** Convenience binder: creates a DOM adapter and a host-neutral runtime. */
export function mountSurface(options: MountSurfaceOptions): SurfaceRuntime {
  const { container, theme, extensions, sandboxThemeCSS, ...runtimeOptions } = options;
  const doc = container.ownerDocument;
  const resolvedLocale =
    runtimeOptions.locale?.trim() ||
    runtimeOptions.host?.locale?.trim() ||
    doc?.documentElement.lang.trim() ||
    "en-US";
  const renderer = new DomRenderer({
    container,
    theme,
    extensions,
    sandboxThemeCSS,
    document: doc ?? undefined,
    locale: resolvedLocale,
  });
  return new SurfaceRuntime({
    ...runtimeOptions,
    locale: resolvedLocale,
    renderer,
  });
}
