import { SurfaceCompiler } from "./compiler";
import {
  evaluateExpression,
  SurfaceEvaluationError,
  type SurfaceEvalScope,
  type SurfaceExpr,
} from "./expression";
import {
  allowedSandboxProfiles,
  checkSurfaceAction,
  findExtensionCapability,
  isPlainRecord,
  resolveHostImageSource,
  resolveHostLinkPolicy,
  resolveMessages,
} from "./host";
import { isValidStateName } from "./state-names";
import { SurfaceState } from "./state";
import {
  SURFACE_IR_VERSION,
  type IRStateDeclaration,
  type IRValue,
  type SandboxProfile,
  type SurfaceActionIntent,
  type SurfaceCompileResult,
  type SurfaceDiagnostic,
  type SurfaceEvent,
  type SurfaceHost,
  type SurfaceIR,
  type SurfaceMessages,
  type SurfaceMetrics,
  type SurfaceRenderer,
  type SurfaceRuntimeOptions,
  type SurfaceView,
} from "./types";
import { validateSurfaceIR } from "./validate-ir";
import {
  buildSurfaceView,
  countIRNodes,
  type ViewBuildContext,
  type ViewEvalResult,
} from "./view";

const EMPTY_IR: SurfaceIR = {
  kind: "surface-ir",
  version: SURFACE_IR_VERSION,
  state: [],
  nodes: [],
};

let surfaceInstanceCounter = 0;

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

function fallbackSurfaceView(message: string): SurfaceView {
  return {
    kind: "surface-view",
    children: [
      {
        kind: "element",
        key: "r/0",
        tag: "div",
        classes: ["iui-p-md", "iui-p-fallback", "iui-p-fallback--error"],
        attrs: { role: "status", "data-fallback": "error" },
        children: [{ kind: "text", text: message }],
      },
    ],
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Host-neutral runtime. It owns state, expression evaluation, action
 * validation, lifecycle and view construction. Renderers receive a plain
 * ViewNode tree and never receive source or raw HTML from the model.
 */
export class SurfaceRuntime {
  private readonly renderer: SurfaceRenderer;
  private readonly host: SurfaceHost;
  private readonly messages: SurfaceMessages;
  private readonly state: SurfaceState;
  private readonly compiler = new SurfaceCompiler();
  private readonly locale: string;
  private readonly idPrefix: string;
  private readonly onDiagnostic?: (diagnostic: SurfaceDiagnostic) => void;
  private readonly reported = new Set<string>();
  private readonly notified = new Set<string>();

  private ir: SurfaceIR = EMPTY_IR;
  private compileDiagnostics: SurfaceDiagnostic[] = [];
  private runtimeDiagnostics: SurfaceDiagnostic[] = [];
  private pending = false;
  private destroyed = false;

  private compileCount = 0;
  private renderCount = 0;
  private revision = 0;
  private eventCount = 0;
  private actionIntentCount = 0;
  private actionRejectionCount = 0;
  private renderErrorCount = 0;
  private irBytes = 0;
  private irNodeCount = 0;

  constructor(options: SurfaceRuntimeOptions) {
    if (!options.renderer) throw new Error("SurfaceRuntime requires a renderer");
    this.renderer = options.renderer;
    this.host = options.host ?? {};
    this.messages = resolveMessages(this.host);
    this.locale =
      options.locale?.trim() || this.host.locale?.trim() || "en-US";
    this.state = new SurfaceState(options.initialState ?? {});
    this.onDiagnostic = options.onDiagnostic;
    surfaceInstanceCounter += 1;
    this.idPrefix = `iui-surface-${surfaceInstanceCounter}`;
  }

  get diagnostics(): SurfaceDiagnostic[] {
    return [...this.compileDiagnostics, ...this.runtimeDiagnostics];
  }

  get isPending(): boolean {
    return this.pending;
  }

  get currentIR(): SurfaceIR {
    return this.ir;
  }

  get isDestroyed(): boolean {
    return this.destroyed;
  }

  push(chunk: string): this {
    this.assertAlive();
    const result = this.compiler.push(chunk);
    this.compileCount += 1;
    this.applyCompile(result);
    return this;
  }

  finish(): SurfaceDiagnostic[] {
    this.assertAlive();
    const result = this.compiler.finish();
    this.compileCount += 1;
    this.applyCompile(result);
    return this.diagnostics;
  }

  /** Compile a complete source string at once. */
  setSource(source: string): SurfaceDiagnostic[] {
    this.assertAlive();
    this.compiler.reset(source);
    this.clearRuntimeDiagnostics();
    this.notified.clear();
    const result = this.compiler.finish();
    this.compileCount += 1;
    this.applyCompile(result);
    return this.diagnostics;
  }

  /**
   * Replace the surface with serialized IR from a host or peer. Invalid IR is
   * rejected and the last good view remains mounted.
   */
  updateIR(value: unknown): boolean {
    this.assertAlive();
    const validation = validateSurfaceIR(value);
    if (!validation.ok) {
      for (const diagnostic of validation.diagnostics) this.report(diagnostic);
      return false;
    }
    this.clearRuntimeDiagnostics();
    this.notified.clear();
    for (const diagnostic of validation.diagnostics) this.notify(diagnostic);
    this.compileDiagnostics = validation.diagnostics;
    this.pending = false;
    this.ir = value as SurfaceIR;
    this.updateIRMetrics(this.ir);
    this.syncStateAndRender(this.ir);
    return true;
  }

  /** Clear state and diagnostics, then mount an empty or new complete source. */
  reset(source = ""): this {
    this.assertAlive();
    this.compiler.reset("");
    this.ir = EMPTY_IR;
    this.compileDiagnostics = [];
    this.clearRuntimeDiagnostics();
    this.notified.clear();
    this.pending = false;
    this.state.clear();
    this.updateIRMetrics(EMPTY_IR);
    if (source.length > 0) {
      this.setSource(source);
      return this;
    }
    this.render();
    return this;
  }

  private clearRuntimeDiagnostics(): void {
    this.runtimeDiagnostics = [];
    this.reported.clear();
  }

  getState(): Record<string, unknown> {
    return this.state.snapshot();
  }

  /** Host-side state update. Only declared state is writable. */
  setState(name: string, value: unknown): boolean {
    this.assertAlive();
    if (!this.state.set(name, value)) {
      this.report({
        code: "invalid-state",
        message: `State "${name}" is not declared or not allowed`,
      });
      return false;
    }
    this.render();
    return true;
  }

  getMetrics(): SurfaceMetrics {
    return {
      inputBytes: this.compiler.length,
      irBytes: this.irBytes,
      irNodes: this.irNodeCount,
      stateCount: Object.keys(this.state.snapshot()).length,
      compileCount: this.compileCount,
      renderCount: this.renderCount,
      eventCount: this.eventCount,
      actionIntents: this.actionIntentCount,
      actionRejections: this.actionRejectionCount,
      diagnostics: this.compileDiagnostics.length + this.runtimeDiagnostics.length,
      renderErrors: this.renderErrorCount,
      revision: this.revision,
    };
  }

  /** Remove the rendered surface and all local state. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    try {
      this.renderer.destroy?.();
    } catch {
      // Host teardown must not throw back into the caller.
    }
    this.state.clear();
    this.ir = EMPTY_IR;
    this.compileDiagnostics = [];
    this.clearRuntimeDiagnostics();
    this.notified.clear();
    this.pending = false;
  }

  private assertAlive(): void {
    if (this.destroyed) throw new Error("SurfaceRuntime is destroyed");
  }

  private updateIRMetrics(ir: SurfaceIR): void {
    try {
      const serialized = JSON.stringify(ir);
      this.irBytes =
        typeof TextEncoder !== "undefined"
          ? new TextEncoder().encode(serialized).length
          : serialized.length;
    } catch {
      this.irBytes = 0;
    }
    this.irNodeCount = countIRNodes(ir);
  }

  private applyCompile(result: SurfaceCompileResult): void {
    this.compileDiagnostics = result.diagnostics;
    this.pending = result.pending;
    for (const diagnostic of result.diagnostics) this.notify(diagnostic);
    this.ir = result.ir;
    this.updateIRMetrics(result.ir);
    this.syncStateAndRender(result.ir);
  }

  private notify(diagnostic: SurfaceDiagnostic): void {
    const key = `${diagnostic.code}|${diagnostic.path ?? ""}|${diagnostic.message}`;
    if (this.notified.has(key)) return;
    this.notified.add(key);
    try {
      this.onDiagnostic?.(diagnostic);
    } catch {
      // Diagnostic listeners must not break rendering.
    }
  }

  private syncStateAndRender(ir: SurfaceIR): void {
    const errors = this.state.sync(ir.state, (declaration: IRStateDeclaration) =>
      evaluateExpression(declaration.expr, this.renderScope()),
    );
    for (const { name, error } of errors) {
      this.report({
        code: "expression",
        message: `State "${name}" initializer failed: ${errorMessage(error, "Unknown error")}`,
        path: `state.${name}`,
      });
    }
    this.render();
  }

  private baseHelpers(): Record<string, (...args: unknown[]) => unknown> {
    return {
      format: (...args: unknown[]) => this.formatHelper(args),
      round: (...args: unknown[]) => this.roundHelper(args),
      clamp: (...args: unknown[]) => this.clampHelper(args),
    };
  }

  private renderScope(locals: Record<string, unknown> = {}): SurfaceEvalScope {
    return {
      values: { ...this.state.snapshot(), ...locals },
      helpers: this.baseHelpers(),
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
    if (typeof name !== "string" || !isValidStateName(name)) {
      throw new SurfaceEvaluationError("set(name, value) requires a valid state name");
    }
    if (!this.state.isDeclared(name)) {
      throw new SurfaceEvaluationError(`State "${name}" is not declared`);
    }
    const value = args.length > 1 ? args[1] : undefined;
    this.state.set(name, value);
    return value;
  }

  private actionHelper(args: unknown[]): unknown {
    const name = args[0];
    if (typeof name !== "string" || !name.trim()) {
      throw new SurfaceEvaluationError("action(name, args) requires an action name");
    }
    const rawArgs = args.length > 1 ? args[1] : {};
    if (!isPlainRecord(rawArgs)) {
      throw new SurfaceEvaluationError("action(name, args) requires an object of arguments");
    }
    const check = checkSurfaceAction({
      name,
      args: rawArgs,
      host: this.host,
      hasHandler: Boolean(this.host.onAction),
    });
    if (!check.ok) {
      this.actionRejectionCount += 1;
      this.report({ code: "action-rejected", message: check.message });
      return false;
    }
    const handler = this.host.onAction;
    if (!handler) {
      this.actionRejectionCount += 1;
      this.report({
        code: "action-rejected",
        message: `Action "${name}" was not proposed because no host handler is set.`,
      });
      return false;
    }
    this.actionIntentCount += 1;
    try {
      const result = handler(check.intent);
      if (
        result &&
        typeof (result as PromiseLike<void>).then === "function"
      ) {
        void Promise.resolve(result).catch((error: unknown) => {
          if (this.destroyed) return;
          this.report({
            code: "action-error",
            message: errorMessage(error, "Host action handler failed"),
          });
        });
      }
      return true;
    } catch (error) {
      this.report({
        code: "action-error",
        message: errorMessage(error, "Host action handler failed"),
      });
      return false;
    }
  }

  private evaluate(
    value: IRValue,
    locals: Record<string, unknown>,
    path: string,
  ): ViewEvalResult {
    if (value.kind === "static") return { ok: true, value: value.value };
    try {
      return {
        ok: true,
        value: evaluateExpression(value.expr, this.renderScope(locals)),
      };
    } catch (error) {
      this.report({
        code: "expression",
        message: `${errorMessage(error, "Expression failed")} in ${value.source}`,
        path,
      });
      return { ok: false };
    }
  }

  private dispatch(
    expr: SurfaceExpr,
    source: string,
    path: string,
    event: SurfaceEvent,
    locals: Record<string, unknown>,
  ): void {
    if (this.destroyed) return;
    this.eventCount += 1;
    const scope: SurfaceEvalScope = {
      values: { ...this.state.snapshot(), ...locals, event },
      helpers: {
        ...this.baseHelpers(),
        set: (...args: unknown[]) => this.setHelper(args),
        action: (...args: unknown[]) => this.actionHelper(args),
      },
    };
    try {
      evaluateExpression(expr, scope);
    } catch (error) {
      this.report({
        code: "expression",
        message: `${errorMessage(error, "Event failed")} in ${source}`,
        path,
      });
    }
    if (!this.destroyed) this.render();
  }

  private report(diagnostic: SurfaceDiagnostic): void {
    const key = `${diagnostic.code}|${diagnostic.path ?? ""}|${diagnostic.message}`;
    if (this.reported.has(key)) return;
    this.reported.add(key);
    const normalized: SurfaceDiagnostic = {
      ...diagnostic,
      severity: diagnostic.severity ?? "error",
    };
    this.runtimeDiagnostics.push(normalized);
    if (
      normalized.code === "render-error" ||
      normalized.code === "renderer-error" ||
      normalized.code === "extension-error"
    ) {
      this.renderErrorCount += 1;
    }
    try {
      this.onDiagnostic?.(normalized);
    } catch {
      // Diagnostic listeners must not break rendering.
    }
  }

  private render(): void {
    if (this.destroyed) return;
    this.renderCount += 1;
    this.revision += 1;
    const linkPolicy = resolveHostLinkPolicy(this.host);
    const context: ViewBuildContext = {
      locale: this.locale,
      idPrefix: this.idPrefix,
      messages: this.messages,
      evaluate: (value, locals, path) => this.evaluate(value, locals, path),
      dispatch: (expr, source, path, event, locals) =>
        this.dispatch(expr, source, path, event, locals),
      report: (diagnostic) => this.report(diagnostic),
      hostExtension: (name) => findExtensionCapability(this.host, name),
      rendererSupportsExtension: (name) =>
        typeof this.renderer.supportsExtension === "function" &&
        this.renderer.supportsExtension(name),
      sandboxAllowed: (profile: SandboxProfile) =>
        allowedSandboxProfiles(this.host).includes(profile),
      rendererSupportsSandbox: () => this.renderer.supportsSandbox?.() === true,
      resolveImage: (raw) => resolveHostImageSource(this.host, raw),
      linkAllowed: (url) => linkPolicy.allow(url),
      openLink: linkPolicy.open,
    };
    let view: SurfaceView;
    try {
      view = buildSurfaceView(this.ir, context);
    } catch (error) {
      this.report({
        code: "render-error",
        message: errorMessage(error, "View construction failed"),
      });
      view = fallbackSurfaceView(this.messages.fallbackUnavailable);
    }
    const renderContext = { report: (diagnostic: SurfaceDiagnostic) => this.report(diagnostic) };
    try {
      this.renderer.render(view, renderContext);
    } catch (error) {
      this.report({
        code: "renderer-error",
        message: errorMessage(error, "Renderer failed"),
      });
      try {
        this.renderer.render(fallbackSurfaceView(this.messages.fallbackUnavailable), renderContext);
      } catch {
        // A renderer that fails twice cannot show a fallback safely.
      }
    }
  }
}

export type { SurfaceActionIntent };
