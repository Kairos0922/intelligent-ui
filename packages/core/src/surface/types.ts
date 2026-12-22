import type { SurfaceExpr } from "./expression.js";
import type { PrimitiveTag } from "./tags.js";

export type { SurfaceExpr } from "./expression.js";

export const SURFACE_IR_VERSION = "0.1.0" as const;
export const SURFACE_PROTOCOL = "IUI-2" as const;
export const SURFACE_LAYER = "v2" as const;

export type SurfaceIRVersion = typeof SURFACE_IR_VERSION;
export type SandboxProfile = "visual" | "interactive";
export type SurfaceTheme = "light" | "dark" | "auto" | "inherit";
export type RiskLevel = "read" | "reversible" | "irreversible";

export type DiagnosticSeverity = "error" | "warning" | "info";

export interface SurfaceDiagnostic {
  code: string;
  message: string;
  path?: string;
  offset?: number;
  severity?: DiagnosticSeverity;
}

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

/** One value slot in the versioned IR. It is always JSON data. */
export type IRValue =
  { kind: "static"; value: JsonValue } | { kind: "expr"; expr: SurfaceExpr; source: string };

export type IRSegment =
  { kind: "text"; value: string } | { kind: "expr"; expr: SurfaceExpr; source: string };

export interface IREventBinding {
  expr: SurfaceExpr;
  source: string;
}

export interface IRStateDeclaration {
  name: string;
  expr: SurfaceExpr;
  source: string;
}

export interface IRMarkdownNode {
  kind: "markdown";
  segments: IRSegment[];
}

export interface IRTextNode {
  kind: "text";
  segments: IRSegment[];
}

export interface IRElementNode {
  kind: "element";
  tag: PrimitiveTag;
  props: Record<string, IRValue>;
  events: Record<string, IREventBinding>;
  children: IRElementChildNode[];
  fallback?: IRValue;
}

export interface IRShowNode {
  kind: "show";
  when: IRValue;
  children: IRNode[];
  fallback?: IRValue;
}

export interface IREachNode {
  kind: "each";
  items: IRValue;
  as: string;
  key?: IRValue;
  children: IRNode[];
  fallback?: IRValue;
}

export interface IRSandboxNode {
  kind: "sandbox";
  html: IRValue;
  title: IRValue;
  profile: SandboxProfile;
  height?: number;
  fallback?: IRValue;
}

export interface IRExtensionNode {
  kind: "extension";
  name: string;
  props: Record<string, IRValue>;
  events: Record<string, IREventBinding>;
  children: IRNode[];
  fallback?: IRValue;
}

export type IRElementChildNode = IRTextNode | IRNode;
export type IRNode =
  | IRMarkdownNode
  | IRTextNode
  | IRElementNode
  | IRShowNode
  | IREachNode
  | IRSandboxNode
  | IRExtensionNode;

/**
 * The stable, serializable contract between compiler, host tools and
 * renderers. It contains AST data and values only: no functions, DOM or
 * classes. The version field is mandatory for every payload.
 */
export interface SurfaceIR {
  kind: "surface-ir";
  version: SurfaceIRVersion;
  state: IRStateDeclaration[];
  nodes: IRNode[];
}

export interface SurfaceCompileResult {
  ir: SurfaceIR;
  pending: boolean;
  diagnostics: SurfaceDiagnostic[];
}

export interface SurfaceIRValidation {
  ok: boolean;
  diagnostics: SurfaceDiagnostic[];
}

/** Event payload offered to event expressions. Never a raw DOM Event. */
export interface SurfaceEvent {
  type: string;
  value?: unknown;
}

/** A renderer's normalized interaction. Control values use their displayed text. */
export interface ViewEvent {
  type: string;
  value?: string;
  /** Cancel the renderer's native default when one exists. */
  preventDefault(): void;
}

export type ViewEventHandler = (event: ViewEvent) => void;

export interface ViewTextNode {
  kind: "text";
  key?: string;
  text: string;
}

export interface ViewElementNode {
  kind: "element";
  key?: string;
  tag: string;
  classes?: string[];
  attrs?: Record<string, string | number | boolean | null | undefined>;
  props?: Record<string, unknown>;
  events?: Record<string, ViewEventHandler>;
  children: ViewNode[];
}

export interface ViewExtensionNode {
  kind: "extension";
  key?: string;
  name: string;
  path: string;
  props: Record<string, unknown>;
  events: Record<string, (value: unknown) => void>;
  children: ViewNode[];
  fallback: ViewNode[];
  signature: string;
}

export interface ViewSandboxNode {
  kind: "sandbox";
  key?: string;
  path: string;
  html: string;
  title: string;
  profile: SandboxProfile;
  height: number;
  fallback: ViewNode[];
  signature: string;
}

export type ViewNode = ViewTextNode | ViewElementNode | ViewExtensionNode | ViewSandboxNode;

export interface SurfaceView {
  kind: "surface-view";
  children: ViewNode[];
}

export interface RenderContext {
  report: (diagnostic: SurfaceDiagnostic) => void;
}

/** Renderer adapter contract. Core runtime never touches the DOM. */
export interface SurfaceRenderer {
  render(view: SurfaceView, context: RenderContext): void;
  supportsExtension?(name: string): boolean;
  supportsSandbox?(): boolean;
  destroy?(): void;
}

export interface SurfaceActionIntent {
  name: string;
  args: Record<string, unknown>;
}

export interface SurfaceRuntimeError {
  code: string;
  message: string;
  path?: string;
}

export interface JsonSchema {
  type?: JsonSchemaType | JsonSchemaType[];
  description?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
}

export type JsonSchemaType =
  "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";

export interface ActionCapability {
  name: string;
  description?: string;
  /** Defaults to "reversible". Irreversible actions are never suggested. */
  risk?: RiskLevel;
  argsSchema?: JsonSchema;
}

export interface ExtensionCapability {
  name: string;
  description?: string;
  propsSchema?: JsonSchema;
  acceptsChildren?: boolean;
  allowedEvents?: readonly string[];
}

export interface SandboxCapability {
  profiles?: readonly SandboxProfile[];
}

export interface ImageCapability {
  /**
   * Resolve a model-authored Image src to a trusted host URL, or return null
   * to reject it. Omit to allow inline data:image URLs only.
   */
  resolve?: (source: string) => string | null;
}

export interface LinkCapability {
  /** Return false to render a Markdown link as plain label text. */
  allow?: (url: string) => boolean;
  /** Host-owned activation for Markdown links. Return void; exceptions are contained. */
  open?: (url: string) => void;
}

export interface HostCapabilities {
  actions?: readonly ActionCapability[];
  extensions?: readonly ExtensionCapability[];
  sandbox?: SandboxCapability | boolean;
  /** false disables images; true or omitted allows inline data:image URLs only. */
  images?: ImageCapability | boolean;
  /** false disables Markdown links; true or omitted allows safe links with browser navigation. */
  links?: LinkCapability | boolean;
}

export interface SurfaceMessages {
  fallbackUnavailable: string;
  fallbackEmpty: string;
  sandboxUnavailable: string;
  extensionUnavailable: string;
  actionRejected: string;
  tableLabel: string;
  buttonLabel: string;
}

export const DEFAULT_SURFACE_MESSAGES: SurfaceMessages = {
  fallbackUnavailable: "This content is unavailable.",
  fallbackEmpty: "No items to show.",
  sandboxUnavailable: "Interactive content is not available in this host.",
  extensionUnavailable: "This feature is not available in this host.",
  actionRejected: "The action was not proposed.",
  tableLabel: "Data table",
  buttonLabel: "Button",
};

/**
 * Host contract. The host owns capabilities, action execution, extension
 * rendering, personal data and trust decisions. The surface only proposes.
 */
export interface SurfaceHost {
  locale?: string;
  capabilities?: HostCapabilities;
  messages?: Partial<SurfaceMessages>;
  /** Emits one validated intent. The host decides whether to run it. */
  onAction?: (intent: SurfaceActionIntent) => void | Promise<void>;
}

export interface SurfaceMetrics {
  inputBytes: number;
  irBytes: number;
  irNodes: number;
  stateCount: number;
  compileCount: number;
  renderCount: number;
  eventCount: number;
  actionIntents: number;
  actionRejections: number;
  diagnostics: number;
  renderErrors: number;
  revision: number;
}

export interface SurfaceRuntimeOptions {
  renderer: SurfaceRenderer;
  host?: SurfaceHost;
  locale?: string;
  initialState?: Record<string, unknown>;
  onDiagnostic?: (diagnostic: SurfaceDiagnostic) => void;
}

export interface DomExtensionRenderContext {
  name: string;
  props: Record<string, unknown>;
  children: Node[];
  dispatch: (eventName: string, value?: unknown) => void;
  document: Document;
}

export type DomExtensionRenderer = (context: DomExtensionRenderContext) => Node | null;

export interface DomRendererOptions {
  container: HTMLElement;
  theme?: SurfaceTheme;
  locale?: string;
  document?: Document;
  extensions?: Record<string, DomExtensionRenderer>;
  /** Trusted host CSS inserted into L3 sandbox documents for theme continuity. */
  sandboxThemeCSS?: string;
}

export interface MountSurfaceOptions extends Omit<SurfaceRuntimeOptions, "renderer"> {
  container: HTMLElement;
  theme?: SurfaceTheme;
  extensions?: Record<string, DomExtensionRenderer>;
  /** Trusted host CSS inserted into L3 sandbox documents for theme continuity. */
  sandboxThemeCSS?: string;
}

export interface SurfaceRuntimeStateOptions {
  initialState?: Record<string, unknown>;
}
