import "../styles/sdk.css";
import "../iui/components/index";

import { disposeLightboxes } from "../iui/components/lightbox";
import { Compiler } from "../iui/compiler";
import type {
  AnswerOp,
  EmptyStateResolver,
  HostCapabilityManifest,
  ProposedAction,
  RiskLevel,
} from "../iui/contracts";
import { createI18n } from "../iui/i18n";
import type { Op } from "../iui/protocol";
import {
  blockTypes,
  defineBlock,
  hasBlock,
  type Ctx,
  type Mount,
} from "../iui/registry";
import { ActionRuntime, ActionRuntimeError, createActionRuntime } from "../iui/action-machine";
import { BLOCK_CATALOG, BLOCK_TYPES, DEMOTED_BLOCK_TYPES, registerBlockSpec } from "./catalog";
import { connectSource, type ConnectOptions, type StreamSource } from "./transport";
import { isResolvedTheme, resolveTheme, type GUITheme, type ResolvedTheme } from "./theme.js";
import {
  VALIDATION_LIMITS,
  validateAnswerOps,
  validateOp,
  type ValidationIssue,
} from "./validate";

export const VERSION = "0.2.2";

export type ThemeMode = "light" | "dark" | "auto" | "inherit";

export type IuiEvent =
  | { type: "answer-start"; answerId: string }
  | { type: "answer-end"; answerId: string; ops: number; ms: number; legacy: boolean }
  | { type: "prompt"; answerId: string; prompt: string }
  | {
      type: "action";
      answerId: string;
      actionId: string;
      name: string;
      args?: Record<string, unknown>;
      riskHint?: RiskLevel;
    }
  | {
      type: "block";
      answerId: string;
      name: string;
      detail: Record<string, unknown>;
    }
  | { type: "unknown-block"; answerId: string; id: string; blockType: string }
  | { type: "validation"; answerId: string; issues: ValidationIssue[] }
  | { type: "error"; answerId: string | null; phase: "stream" | "mount" | "render"; error: Error };

export type IuiAnswerAction = Extract<IuiEvent, { type: "action" }>;

export type VisualDensity = "rich" | "simple" | "text";

export interface IntelligentUIOptions {
  container: HTMLElement;
  /** colour scheme: follow the host (`auto`), force light/dark, or inherit CSS */
  theme?: ThemeMode;
  /**
   * ancestor selector that marks a dark host when `theme` is `auto` or
   * `inherit` (default: `.dark, [data-theme='dark']`). Host adapters whose
   * shell uses another attribute, such as DSH's `[data-ds-dark-theme]`,
   * pass it here.
   */
  darkSelector?: string;
  /** CSS variable overrides, e.g. { "--iui-font": "Inter, sans-serif" } */
  tokens?: Record<string, string>;
  /** GDS host theme (colors, typography, shape, density, borders). Resolved under `tokens`. */
  guiTheme?: GUITheme | ResolvedTheme;
  /**
   * Embedded variant (P9-39): the host provides the outer surface, so inner
   * block shells drop their own borders and padding and group by whitespace.
   */
  embedded?: boolean;
  className?: string;
  /** auto-scroll the nearest scrollable ancestor (default), the window, or nothing */
  scroll?: "container" | "window" | "none";
  /** entry animation for blocks (default true; reduced-motion always disables) */
  animate?: boolean;
  /**
   * Visual density (P9-10): `rich` mounts every block, `simple` replaces
   * photo/media blocks with a text line and disables entry animation,
   * `text` replaces every block with a text fallback line. Default `rich`.
   */
  visualDensity?: VisualDensity;
  /** validate + sanitize model output at the compiler boundary (default true) */
  sanitize?: boolean;
  /** accessible label for the answer log */
  ariaLabel?: string;
  /** default locale context for legacy answers that have no `answer` op */
  locale?: string;
  /** default IANA time zone for legacy answers */
  timeZone?: string;
  /** default ISO 4217 currency for legacy answers */
  currency?: string;
  /** default display units for legacy answers */
  units?: "metric" | "imperial";
  /** host capability manifest; required to render or validate answer actions */
  capabilities?: HostCapabilityManifest;
  /**
   * Host-owned empty-state contract (P9-62). Returns a localized message
   * override and at most one action declared in the host manifest.
   */
  emptyState?: EmptyStateResolver;
  /** host-owned travel-pass trust and snapshot adapter (stage 1b) */
  passHost?: import("../iui/pass").PassHost;
  /** host-owned freshness per day plan task; stale marks row and conclusion */
  taskFreshness?: (taskId: string) => "live" | "stale" | "unknown" | undefined;
  /**
   * Storage disclosure shown on blocks (P9-13), e.g. "Saved on this
   * device until you sign out". Omit when nothing is persisted.
   */
  persistenceNote?: string;
  /** suggestion chip / form CTA clicked */
  onPrompt?: (prompt: string, ui: IntelligentUI) => void;
  /** an answer action button was activated after host-side confirmation */
  onAction?: (action: IuiAnswerAction, ui: IntelligentUI) => void;
  /** all SDK events (block interactions, lifecycle, validation) */
  onEvent?: (event: IuiEvent) => void;
  onError?: (error: Error, event: IuiEvent & { type: "error" }) => void;
}

export interface Answer {
  readonly id: string;
  readonly el: HTMLElement;
  readonly done: boolean;
  readonly opCount: number;
  /** validated Answer Envelope, or null in legacy mode */
  readonly envelope: AnswerOp | null;
  /** true when the answer had no valid `answer` op */
  readonly legacy: boolean;
  /** feed raw IUI-1 text (may split mid-line) */
  write(chunk: string | Uint8Array): void;
  /** flush the final partial line and finalize blocks */
  end(): void;
}

interface Budget {
  ops: number;
  bytes: number;
  blocked: boolean;
}

export interface IntelligentUI {
  readonly el: HTMLElement;
  readonly answers: readonly Answer[];
  /** start a new assistant answer region */
  begin(): Answer;
  /** write to the current answer (creates one on demand) */
  ingest(chunk: string | Uint8Array): void;
  /** finalize the current answer (no-op when none is open) */
  end(): void;
  /** apply one op or a list of ops (validated in sanitize mode) */
  apply(op: Op | Op[]): void;
  /** stream a URL / Response / ReadableStream / AsyncIterable into a new answer */
  connect(source: StreamSource, options?: ConnectOptions): Promise<Answer>;
  /** abort the in-flight connect(), if any */
  abort(): void;
  reset(): void;
  setTheme(mode: ThemeMode): void;
  /** replace all custom tokens when `replace` is true */
  setTokens(tokens: Record<string, string>, replace?: boolean): void;
  /** register a custom block type for this page (global registry) */
  registerBlock(type: string, mount: Mount): IntelligentUI;
  readonly catalog: typeof BLOCK_CATALOG;
  destroy(): void;
}

let answerSeq = 0;

class AnswerImpl implements Answer {
  readonly id: string;
  readonly el: HTMLElement;
  readonly startedAt = performance.now();
  private compiler: Compiler;
  private cleanups: Array<() => void> = [];
  private budget: Budget = { ops: 0, bytes: 0, blocked: false };
  private validatedOps: Op[] = [];
  private _done = false;
  private decoder = new TextDecoder();

  constructor(
    private ui: IntelligentUIInternal,
    host: HTMLElement,
    id: string,
  ) {
    this.id = id;
    this.el = host;
    const ctx = ui.makeCtx(id, this.cleanups);
    this.compiler = new Compiler(ctx, host, {
      beforeApply: (op) => {
        const kept = ui.validate(op, id, this.budget);
        if (kept) this.validatedOps.push(kept);
        return kept;
      },
      onUnknown: (opId, type) => ui.emit({ type: "unknown-block", answerId: id, id: opId, blockType: type }),
      onIssue: (path, message) =>
        ui.emit({ type: "validation", answerId: id, issues: [{ path, message }] }),
      onError: (error, phase) => ui.reportError(id, phase, error),
      capabilities: ui.capabilities(),
      visualDensity: ui.visualDensity(),
      onAction: (action, actionId) => ui.emitAnswerAction(id, action, actionId),
    });
    ui.emit({ type: "answer-start", answerId: id });
  }

  get done() {
    return this._done;
  }

  get opCount() {
    return this.compiler.opCount;
  }

  get envelope(): AnswerOp | null {
    return this.compiler.answer;
  }

  get legacy(): boolean {
    return this._done && !this.compiler.answer;
  }

  write(chunk: string | Uint8Array): void {
    if (this._done) return;
    const text = typeof chunk === "string" ? chunk : this.decoder.decode(chunk, { stream: true });
    if (!text) return;
    this.compiler.feed(text);
    if (this.compiler.done) this.finish();
  }

  end(): void {
    if (this._done) return;
    const tail = this.decoder.decode();
    if (tail) {
      this.compiler.feed(tail);
      if (this.compiler.done) {
        this.finish();
        return;
      }
    }
    this.compiler.end();
    this.finish();
  }

  private finish() {
    if (this._done) return;
    this._done = true;
    const envelope = this.compiler.answer;
    if (envelope) {
      const result = validateAnswerOps(this.validatedOps, {
        sanitize: false,
        blocks: new Set([...BLOCK_TYPES, ...blockTypes()]),
        capabilities: this.ui.capabilities() ?? null,
      });
      if (result.issues.length) {
        this.ui.emit({ type: "validation", answerId: this.id, issues: result.issues });
      }
      this.el.dataset.iuiLocale = envelope.locale;
      this.el.dataset.iuiTimeZone = envelope.timeZone;
      if (envelope.currency) this.el.dataset.iuiCurrency = envelope.currency;
      this.el.dataset.iuiLegacy = "false";
    } else {
      this.el.dataset.iuiLegacy = "true";
      this.el.dataset.iuiLocale = this.compiler.ctx.i18n?.locale ?? "en-US";
      this.el.dataset.iuiTimeZone = this.compiler.ctx.i18n?.timeZone ?? "UTC";
    }
    this.ui.emit({
      type: "answer-end",
      answerId: this.id,
      ops: this.compiler.opCount,
      ms: Math.round(performance.now() - this.startedAt),
      legacy: !envelope,
    });
  }

  /** @internal */
  dispose() {
    for (const fn of this.cleanups) {
      try {
        fn();
      } catch (err) {
        console.warn("[iui] cleanup failed", err);
      }
    }
    this.cleanups = [];
    for (const dialog of this.el.querySelectorAll("dialog")) {
      if (dialog.open) dialog.close();
    }
    this.el.remove();
  }
}

class IntelligentUIInternal implements IntelligentUI {
  readonly el: HTMLElement;
  private _answers: AnswerImpl[] = [];
  private current: AnswerImpl | null = null;
  private opts: IntelligentUIOptions;
  private themeMode: ThemeMode;
  private dark = false;
  private controller: AbortController | null = null;
  private mql: MediaQueryList | null = null;
  private mqlListener: ((e: MediaQueryListEvent) => void) | null = null;
  private tokenKeys = new Set<string>();
  private scrollQueued = false;
  private pinNext = false;
  private destroyed = false;

  constructor(options: IntelligentUIOptions) {
    if (!options?.container) throw new Error("[iui] createIntelligentUI requires a container element");
    this.opts = options;
    this.el = document.createElement("div");
    this.el.className = ["iui-theme", "iui-root", "gui-root", options.className ?? ""].filter(Boolean).join(" ");
    this.el.dataset.iuiVersion = VERSION;
    if (options.embedded) this.el.dataset.embedded = "true";
    this.el.setAttribute("role", "log");
    this.el.setAttribute("aria-live", "polite");
    this.el.setAttribute("aria-label", options.ariaLabel ?? "Assistant response");
    options.container.append(this.el);

    const guiVars = options.guiTheme
      ? isResolvedTheme(options.guiTheme)
        ? options.guiTheme.cssVariables
        : resolveTheme(options.guiTheme)
      : undefined;
    const guiMode = options.guiTheme && !isResolvedTheme(options.guiTheme) ? options.guiTheme.mode : undefined;
    this.themeMode = options.theme ?? guiMode ?? "auto";
    this.applyTheme(this.themeMode);
    const mergedTokens = { ...guiVars, ...(options.tokens ?? {}) };
    if (Object.keys(mergedTokens).length > 0) this.setTokens(mergedTokens);
  }

  get answers(): readonly Answer[] {
    return this._answers;
  }

  get catalog() {
    return BLOCK_CATALOG;
  }

  begin(): Answer {
    if (this.destroyed) throw new Error("[iui] cannot begin an answer on a destroyed instance");
    if (this.current && !this.current.done) this.current.end();
    const id = `a${++answerSeq}`;
    const host = document.createElement("div");
    host.className = "iui-answer";
    host.dataset.answerId = id;
    this.el.append(host);
    const answer = new AnswerImpl(this, host, id);
    this._answers.push(answer);
    this.current = answer;
    this.pinNext = true;
    return answer;
  }

  ingest(chunk: string | Uint8Array): void {
    const current = !this.current || this.current.done ? this.begin() : this.current;
    current.write(chunk);
  }

  end(): void {
    this.current?.end();
  }

  apply(op: Op | Op[]): void {
    const ops = Array.isArray(op) ? op : [op];
    this.ingest(ops.map((o) => JSON.stringify(o)).join("\n") + "\n");
  }

  async connect(source: StreamSource, options: ConnectOptions = {}): Promise<Answer> {
    this.abort();
    const controller = new AbortController();
    this.controller = controller;
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
    const answer = this.begin();
    try {
      await connectSource(source, (text) => answer.write(text), {
        ...options,
        signal: controller.signal,
      });
      if (!this.destroyed) answer.end();
    } catch (err) {
      if (!this.destroyed && !controller.signal.aborted) {
        const error = err instanceof Error ? err : new Error(String(err));
        this.emit({ type: "error", answerId: answer.id, phase: "stream", error });
        this.opts.onError?.(error, { type: "error", answerId: answer.id, phase: "stream", error });
      }
      if (!this.destroyed) answer.end();
    } finally {
      if (this.controller === controller) this.controller = null;
    }
    return answer;
  }

  abort(): void {
    this.controller?.abort();
    this.controller = null;
  }

  reset(): void {
    this.abort();
    for (const answer of this._answers) answer.dispose();
    disposeLightboxes(this.el);
    this._answers = [];
    this.current = null;
    this.pinNext = false;
  }

  destroy(): void {
    this.destroyed = true;
    this.reset();
    if (this.mql && this.mqlListener) {
      this.mql.removeEventListener("change", this.mqlListener);
      this.mql = null;
      this.mqlListener = null;
    }
    for (const key of this.tokenKeys) this.el.style.removeProperty(key);
    this.tokenKeys.clear();
    this.el.remove();
  }

  setTheme(mode: ThemeMode): void {
    this.themeMode = mode;
    this.applyTheme(mode);
  }

  private applyTheme(mode: ThemeMode) {
    this.dark = mode === "inherit"
      ? this.hostIsDark()
      : mode === "dark" || (mode === "auto" && this.detectDark());
    this.el.dataset.theme = this.dark ? "dark" : "light";

    if (mode === "auto") {
      if (!this.mql) {
        this.mql = window.matchMedia("(prefers-color-scheme: dark)");
        this.mqlListener = () => {
          this.dark = this.detectDark();
          if (this.themeMode === "auto") this.el.dataset.theme = this.dark ? "dark" : "light";
        };
        this.mql.addEventListener("change", this.mqlListener);
      }
    } else if (this.mql && this.mqlListener) {
      this.mql.removeEventListener("change", this.mqlListener);
      this.mql = null;
      this.mqlListener = null;
    }
  }

  private hostIsDark(): boolean {
    const selector = this.opts.darkSelector ?? ".dark, [data-theme='dark']";
    try {
      return !!this.el.parentElement?.closest(selector);
    } catch {
      console.warn(`[iui] invalid darkSelector: ${selector}`);
      return false;
    }
  }

  private detectDark(): boolean {
    if (this.hostIsDark()) return true;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  }

  setTokens(tokens: Record<string, string>, replace = false): void {
    if (replace) {
      for (const key of this.tokenKeys) this.el.style.removeProperty(key);
      this.tokenKeys.clear();
    }
    for (const [rawKey, value] of Object.entries(tokens)) {
      const key = rawKey.startsWith("--") ? rawKey : `--iui-${rawKey}`;
      this.el.style.setProperty(key, value);
      this.tokenKeys.add(key);
    }
  }

  registerBlock(type: string, mount: Mount): IntelligentUI {
    defineBlock(type, mount);
    return this;
  }

  /** @internal */
  capabilities(): HostCapabilityManifest | null {
    return this.opts.capabilities ?? null;
  }

  /** @internal */
  visualDensity(): VisualDensity {
    return this.opts.visualDensity ?? "rich";
  }

  /** @internal */
  emitAnswerAction(answerId: string, action: ProposedAction, actionId: string) {
    const event = {
      type: "action" as const,
      answerId,
      actionId,
      name: action.name,
      ...(action.args ? { args: action.args } : {}),
      ...(action.riskHint ? { riskHint: action.riskHint } : {}),
    };
    this.emit(event);
    this.opts.onAction?.(event, this);
  }

  /** @internal */
  emit(event: IuiEvent) {
    try {
      this.opts.onEvent?.(event);
    } catch (err) {
      console.warn("[iui] onEvent listener failed", err);
    }
  }

  /** @internal */
  reportError(answerId: string | null, phase: "stream" | "mount" | "render", error: Error) {
    const event = { type: "error" as const, answerId, phase, error };
    this.emit(event);
    this.opts.onError?.(error, event);
  }

  /** @internal compiler gate */
  validate(op: Op, answerId: string, budget?: Budget): Op | null {
    if (this.opts.sanitize === false) return op;
    if (op.t === "comp" && !hasBlock(op.type) && !BLOCK_TYPES.has(op.type)) {
      this.emit({ type: "unknown-block", answerId, id: op.id, blockType: op.type });
      return null;
    }
    const blocks = new Set([...BLOCK_TYPES, ...blockTypes()]);
    const result = validateOp(op, {
      sanitize: true,
      blocks,
      capabilities: this.opts.capabilities ?? null,
    });
    if (result.issues.length) {
      this.emit({ type: "validation", answerId, issues: result.issues });
    }
    if (!result.op || !budget) return result.op;
    if (budget.ops >= VALIDATION_LIMITS.maxOps) {
      if (!budget.blocked) {
        budget.blocked = true;
        this.emit({
          type: "validation",
          answerId,
          issues: [{ path: "$", message: `op limit (${VALIDATION_LIMITS.maxOps}) reached` }],
        });
      }
      return null;
    }
    if (budget.bytes + result.bytes > VALIDATION_LIMITS.maxTotalBytes) {
      if (!budget.blocked) {
        budget.blocked = true;
        this.emit({
          type: "validation",
          answerId,
          issues: [{
            path: "$",
            message: `answer exceeds ${VALIDATION_LIMITS.maxTotalBytes} bytes`,
          }],
        });
      }
      return null;
    }
    budget.ops += 1;
    budget.bytes += result.bytes;
    return result.op;
  }

  /** @internal */
  makeCtx(answerId: string, cleanups: Array<() => void>): Ctx {
    const i18n = createI18n({
      locale: this.opts.locale,
      timeZone: this.opts.timeZone,
      currency: this.opts.currency,
      units: this.opts.units,
    });
    return {
      capabilities: this.opts.capabilities,
      resolveEmptyState: this.opts.emptyState
        ? (context) => this.opts.emptyState!({ answerId, ...context })
        : undefined,
      passHost: this.opts.passHost,
      taskFreshness: this.opts.taskFreshness,
      persistenceNote: this.opts.persistenceNote,
      scrollToBottom: () => this.scheduleScroll(),
      onPrompt: (prompt) => {
        this.emit({ type: "prompt", answerId, prompt });
        this.opts.onPrompt?.(prompt, this);
      },
      isDark: () => this.dark,
      registerCleanup: (fn) => cleanups.push(fn),
      animate:
        this.opts.animate !== false &&
        !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      emit: (name, detail) => this.emit({ type: "block", answerId, name, detail: detail ?? {} }),
      i18n,
      locale: i18n.locale,
      timeZone: i18n.timeZone,
      t: i18n.t,
    };
  }

  private scheduleScroll() {
    const mode = this.opts.scroll ?? "container";
    if (mode === "none" || this.scrollQueued) return;
    this.scrollQueued = true;
    requestAnimationFrame(() => {
      this.scrollQueued = false;
      if (mode === "window") {
        const doc = document.documentElement;
        const near = window.innerHeight + window.scrollY >= doc.scrollHeight - 240;
        if (near || this.pinNext) {
          window.scrollTo({ top: doc.scrollHeight, behavior: "auto" });
          this.pinNext = false;
        }
        return;
      }
      let node = this.el.parentElement;
      while (node) {
        const style = getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 2) {
          const near =
            node.scrollHeight - node.scrollTop - node.clientHeight < 240;
          if (near || this.pinNext) {
            node.scrollTop = node.scrollHeight;
            this.pinNext = false;
          }
          return;
        }
        node = node.parentElement;
      }
      this.pinNext = false;
    });
  }
}

/**
 * Mount an Intelligent UI answer surface.
 *
 * The returned object owns only the content inside `container`; the host keeps
 * its own composer, headers, user bubbles and routing. One instance can render
 * many consecutive answers (`begin()` / `ingest()` / `connect()`).
 */
export function createIntelligentUI(options: IntelligentUIOptions): IntelligentUI {
  return new IntelligentUIInternal(options);
}

/** Serialize ops to the IUI-1 NDJSON wire format. */
export function encodeOps(ops: Op[]): string {
  return ops.map((op) => JSON.stringify(op)).join("\n") + "\n";
}

export { defineBlock, BLOCK_CATALOG, DEMOTED_BLOCK_TYPES, registerBlockSpec };
export {
  ART_DIRECTION_PRESETS,
  createTheme,
  DENSITY_PRESETS,
  isResolvedTheme,
  resolveTheme,
  validateTheme,
} from "./theme.js";
export type {
  ArtDirectionName,
  ArtDirectionPreset,
  DensityPreset,
  GUITheme,
  GuiDensity,
  GuiMode,
  ResolvedTheme,
  ThemeDensity,
} from "./theme.js";
export type { Op, Mount, ValidationIssue };
export type { ConnectOptions, StreamSource } from "./transport";
export {
  ANSWER_SCHEMA_VERSION,
  canonicalJson,
  confirmationRequirement,
  dataAnalysisManifest,
  findAction,
  findConfirmationRequirement,
  idempotencyKeyFor,
  isP0Risk,
  isSurfaceId,
  isTerminalActionState,
  parseSurfaceLink,
  personalAgentManifest,
  sha256Hex,
  surfaceLinkFor,
  travelManifest,
  validateCapabilityManifest,
  validateJsonSchema,
} from "../iui/contracts";
export type {
  ActionDescriptor,
  ActionError,
  ActionErrorCode,
  ActionEvent,
  ActionEventType,
  ActionIntent,
  ActionState,
  ActionStatus,
  AnswerOp,
  AnswerSlots,
  AuditEvent,
  AuthorizationDecision,
  CompensationRecord,
  ContractIssue,
  EmptyStateAction,
  EmptyStateContext,
  EmptyStateReason,
  EmptyStateResolution,
  EmptyStateResolver,
  HostCapabilityManifest,
  JsonSchema,
  ProposedAction,
  ProvenanceRecord,
  ProvenanceSummary,
  ReconciliationRecord,
  RiskLevel,
  SlotRef,
  SurfaceRef,
  Verification,
} from "../iui/contracts";
export { ActionRuntime, ActionRuntimeError, createActionRuntime, errorFor } from "../iui/action-machine";
export type { ActionRuntimeOptions, AuditVerification, ProposalResult } from "../iui/action-machine";
export { createI18n, formatCurrency, formatDate, formatNumber, resolveLocaleContext, translate } from "../iui/i18n";
export type { I18n, LocaleContext, ResolvedLocaleContext } from "../iui/i18n";
export { validateAnswerOps };
export type { AnswerValidationResult } from "./validate";
export {
  PASS_SIGNATURE_ALGORITHM,
  createSnapshotMetadataSeal,
  evaluatePass,
  freshnessForPass,
  isPassSnapshot,
  passPayloadHash,
  validatePassPayload,
  validatePassSnapshot,
  verifyPassSignature,
  verifySnapshotCredential,
  verifySnapshotMetadata,
} from "../iui/pass";
export type {
  PassAttestation,
  PassFreshness,
  PassHost,
  PassIntegrity,
  PassIssuer,
  PassLatestKnown,
  PassPayload,
  PassPresentability,
  PassSignature,
  PassSnapshot,
} from "../iui/pass";
export {
  validateDayListPayload,
  validateDayReminderPayload,
  redactDayPlanPii,
  clearExpiredDayPlanPii,
  reconcileDayPlanTask,
  reconcileDayPlanTasks,
} from "../iui/day-plan";
export type {
  DayPlanPii,
  DayPlanTask,
  DayPlanTaskStatus,
  DayPlanRecurrence,
  DayReminder,
  DayPlanHost,
  DayPlanTaskFilter,
  TaskListPayload,
} from "../iui/day-plan";
export { dayPlanTaskFreshnessBadge, filterDayPlanTasks } from "../iui/day-plan";
export type { DayPlanTaskFreshness } from "../iui/day-plan";
export {
  createDayPlanTaskStorage,
  createJsonStorageAdapter,
  createMemoryStorageAdapter,
} from "../iui/storage";
export type { StorageAdapter, StorageBackend } from "../iui/storage";
