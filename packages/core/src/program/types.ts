import type { ProgramExpr } from "./expression";

export interface ProgramDiagnostic {
  code: string;
  message: string;
  path?: string;
  offset?: number;
  severity?: "error" | "warning";
}

export interface ProgramStaticAttr {
  kind: "static";
  value: unknown;
}

export interface ProgramExpressionAttr {
  kind: "expression";
  expr: ProgramExpr;
  source: string;
}

export type ProgramAttr = ProgramStaticAttr | ProgramExpressionAttr;

export interface ProgramTextNode {
  kind: "text";
  value: string;
}

export interface ProgramInterpolationNode {
  kind: "interpolation";
  expr: ProgramExpr;
  source: string;
}

export interface ProgramMarkdownNode {
  kind: "markdown";
  source: string;
}

export interface ProgramElementNode {
  kind: "element";
  tag: string;
  attrs: Record<string, ProgramAttr>;
  children: ProgramChild[];
  selfClosing: boolean;
}

export type ProgramChild =
  | ProgramTextNode
  | ProgramInterpolationNode
  | ProgramMarkdownNode
  | ProgramElementNode;

export interface ProgramStateDeclaration {
  name: string;
  expr: ProgramExpr;
  source: string;
}

export interface ProgramDocument {
  kind: "document";
  children: ProgramChild[];
  state: ProgramStateDeclaration[];
}

export interface ProgramCompileResult {
  document: ProgramDocument;
  pending: boolean;
  diagnostics: ProgramDiagnostic[];
}

export interface ProgramEvent {
  type: string;
  value?: unknown;
}

export type ProgramEventHandler = (event: Event) => void;

export interface HTextNode {
  kind: "text";
  text: string;
}

export interface HElementNode {
  kind: "element";
  tag: string;
  classes?: string[];
  attrs?: Record<string, string | number | boolean | null | undefined>;
  props?: Record<string, unknown>;
  events?: Record<string, ProgramEventHandler>;
  children: HNode[];
}

export type HNode = HTextNode | HElementNode;

export type ProgramTheme = "light" | "dark" | "auto" | "inherit";

export interface ProgramRuntimeError {
  code: string;
  message: string;
  path?: string;
}

export interface ProgramActionIntent {
  name: string;
  args: Record<string, unknown>;
}
