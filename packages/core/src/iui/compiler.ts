import type { AnswerOp, HostCapabilityManifest, ProposedAction } from "./contracts";
import { findAction, isP0Risk } from "./contracts";
import { h, append } from "./dom";
import { createI18n, type I18n } from "./i18n";
import { renderBlock, renderInline } from "./md";
import type { PassFreshness, PassIntegrity } from "./pass";
import { decode, type Op } from "./protocol";
import { mountBlock, type BlockApi, type Ctx } from "./registry";

interface ArtifactFreshness {
  credentialId: string;
  integrity: PassIntegrity;
  freshness: PassFreshness;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

/** Reserved minimum heights (P9-07): blocks stream in without pushing
 *  already-read text when imagery/charts settle. Falls back per type. */
const RESERVE_PX: Record<string, number> = {
  chart: 240,
  map: 260,
  calendar: 300,
  collage: 210,
  rtHero: 210,
  strip: 180,
  pair: 190,
  figure: 220,
  mediaRow: 180,
  pass: 190,
  taskList: 180,
  dayList: 200,
  bike: 280,
  matrix: 220,
};
const RESERVE_DEFAULT_PX = 140;

/** Media-kind blocks replaced by text in `simple` density (P9-10). */
const MEDIA_BLOCK_TYPES = new Set(["collage", "strip", "rtHero", "pair", "figure", "mediaRow"]);

const NUMERIC_CELL =
  /^(?:[+-]?\d[\d,]*(?:\.\d+)?(?:\s*(?:%|x|×|B|KB|MB|GB|TB|KiB|MiB|GiB|TiB|ms|s|sec|min|h|hr|d|day|days|k|M|G|T|pts?))?|[¥$€£]\s?[+-]?\d[\d,]*(?:\.\d+)?)$/i;

/** Plain text length is enough to choose the responsive table shape. */
function cellText(md: string): string {
  return md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tableAlignments(head: string[], rows: string[][]): ("start" | "end")[] {
  return head.map((_, column) => {
    const values = rows
      .map((row) => cellText(row[column] ?? ""))
      .filter((value) => value && !/^[-–—]$/.test(value));
    return values.length > 0 && values.every((value) => NUMERIC_CELL.test(value))
      ? "end"
      : "start";
  });
}

function isLongTable(head: string[], rows: string[][]): boolean {
  if (head.length < 3 || rows.length === 0) return false;
  const cells = rows.flatMap((row) => row.map(cellText));
  const longest = cells.reduce((max, value) => Math.max(max, value.length), 0);
  const average = cells.reduce((sum, value) => sum + value.length, 0) / cells.length;
  return longest >= 48 || (head.length >= 4 && average >= 18);
}

function slotNames(envelope: AnswerOp | null, id: string, kind: "op" | "comp" | "action"): string[] {
  if (!envelope) return [];
  const slots = envelope.slots;
  const names: string[] = [];
  const matches = (ref: { kind: string; id: string } | undefined) =>
    !!ref && ref.kind === kind && ref.id === id;
  if (matches(slots.conclusion)) names.push("conclusion");
  if (matches(slots.primaryArtifact)) names.push("primaryArtifact");
  if (matches(slots.primaryAction)) names.push("primaryAction");
  if ((slots.explanation ?? []).some((ref) => matches(ref))) names.push("explanation");
  if ((slots.provenance ?? []).some((ref) => matches(ref))) names.push("provenance");
  return names;
}

export class Compiler {
  readonly prose: HTMLElement;
  private buf = "";
  private bufPos = 0;
  private openBlock: HTMLElement | null = null;
  private openBlockId: string | null = null;
  private openMd = "";
  private blocks = new Map<string, { el: HTMLElement; api: BlockApi }>();
  private _done = false;
  private _ops = 0;
  private _seen = 0;
  private envelope: AnswerOp | null = null;
  private actionsRendered = false;
  private i18n: I18n = createI18n();
  private artifactFreshness = new Map<string, ArtifactFreshness>();
  private conclusionNotice: HTMLElement | null = null;
  /** wall-clock ms since the answer started (for diagnostics) */
  startedAt = performance.now();

  constructor(
    readonly ctx: Ctx,
    host: HTMLElement,
    private opts: {
      className?: string;
      /** last line of defence: validate/sanitize (or drop) each decoded op */
      beforeApply?: (op: Op) => Op | null;
      /** a `comp` op named a block type that is not registered */
      onUnknown?: (id: string, type: string) => void;
      onIssue?: (path: string, message: string) => void;
      onError?: (error: Error, phase: "mount" | "render") => void;
      /** answer actions are shown only when the host declares them */
      capabilities?: HostCapabilityManifest | null;
      /** visual density: rich mounts all blocks, simple drops media, text drops all (P9-10) */
      visualDensity?: "rich" | "simple" | "text";
      onAction?: (action: ProposedAction, actionId: string) => void;
    } = {},
  ) {
    this.prose = h("div", {
      class: `iui-prose ${opts.className ?? ""}`.trim(),
    });
    this.prose.setAttribute("data-iui-density", opts.visualDensity ?? "rich");
    host.append(this.prose);
    // The pass block reports only host-owned trust state. The compiler never
    // accepts freshness from model props, so a stale snapshot can mark or
    // remove the model prose's claim without trusting that prose.
    this.ctx.reportArtifactFreshness = (state) => {
      this.artifactFreshness.set(state.credentialId, state);
      this.renderConclusionFreshness();
    };
  }

  get done() {
    return this._done;
  }

  get opCount() {
    return this._ops;
  }

  get answer(): AnswerOp | null {
    return this.envelope;
  }

  /** Feed a raw chunk of the wire format. */
  feed(chunk: string) {
    this.buf += chunk;
    let applied = false;
    let nl = this.buf.indexOf("\n", this.bufPos);
    while (!this._done && nl >= 0) {
      const line = this.buf.slice(this.bufPos, nl);
      this.bufPos = nl + 1;
      if (line.trim()) {
        const op = decode(line);
        if (op) {
          this.apply(op);
          applied = true;
        }
      }
      nl = this.buf.indexOf("\n", this.bufPos);
    }
    if (
      this.bufPos > 0 &&
      (this.bufPos === this.buf.length || this.bufPos >= 65536)
    ) {
      this.buf = this.buf.slice(this.bufPos);
      this.bufPos = 0;
    }
    if (applied) this.ctx.scrollToBottom();
  }

  /** Flush: if a partial line is stuck in the buffer, apply it. */
  end() {
    if (this._done) return;
    const rest = this.buf.slice(this.bufPos).trim();
    this.buf = "";
    this.bufPos = 0;
    if (rest) {
      const op = decode(rest);
      if (op) this.apply(op);
    }
    this.renderActions();
    this.closeOpen();
    for (const b of this.blocks.values()) {
      try {
        b.api?.finalize?.();
      } catch (error) {
        this.opts.onError?.(toError(error), "render");
      }
    }
    this._done = true;
    this.ctx.scrollToBottom();
  }

  private closeOpen() {
    this.openBlock = null;
    this.openBlockId = null;
    this.openMd = "";
  }

  private renderConclusionFreshness() {
    const conclusion = this.prose.querySelector<HTMLElement>(
      '[data-iui-slot~="conclusion"]',
    );
    if (!conclusion) return;
    const states = [...this.artifactFreshness.values()];
    const danger = states.some(
      (state) =>
        state.integrity === "invalid" ||
        state.integrity === "revoked" ||
        state.freshness === "expired",
    );
    const warning = states.some(
      (state) =>
        state.integrity === "unverified" ||
        state.freshness === "stale" ||
        state.freshness === "unknown",
    );
    if (!danger && !warning) {
      delete conclusion.dataset.iuiFreshness;
      delete conclusion.dataset.iuiIntegrity;
      this.conclusionNotice?.remove();
      this.conclusionNotice = null;
      return;
    }
    const level = danger ? "danger" : "warning";
    let notice = this.conclusionNotice;
    if (!notice || !notice.isConnected) {
      notice = h("div", {
        class: `iui-conclusion-freshness iui-conclusion-freshness--${level}`,
        "data-testid": "conclusion-freshness",
        "data-level": level,
        role: "status",
      });
      conclusion.before(notice);
      this.conclusionNotice = notice;
    }
    notice.className = `iui-conclusion-freshness iui-conclusion-freshness--${level}`;
    notice.dataset.level = level;
    notice.textContent = danger
      ? this.ctx.t?.("conclusionInvalid") ??
        "This conclusion relies on a pass that is no longer valid. Do not use it for travel."
      : this.ctx.t?.("conclusionStale") ??
        "This conclusion may rely on a saved pass. Check the latest gate and boarding time with the issuer.";
    conclusion.dataset.iuiFreshness = danger ? "danger" : "warning";
    conclusion.dataset.iuiIntegrity = danger ? "invalid" : "unverified";
  }

  private markSlot(el: HTMLElement, id: string | undefined, kind: "op" | "comp" | "action") {
    if (!id) return;
    const names = slotNames(this.envelope, id, kind);
    if (!names.length) return;
    el.dataset.iuiSlot = names.join(" ");
    el.dataset.iuiSlotKind = kind;
    el.dataset.iuiSlotId = id;
  }

  private open(lvl: 0 | 2 | 3 | 4, id?: string) {
    this.closeOpen();
    const tag = lvl ? (`h${lvl}` as const) : "p";
    const el = document.createElement(tag);
    this.prose.append(el);
    this.openBlock = el;
    this.openBlockId = id ?? null;
    this.openMd = "";
    this.markSlot(el, id, "op");
    this.renderConclusionFreshness();
    return el;
  }

  private apply(raw: Op) {
    if (this._done) return;
    this._seen++;
    const gated = this.opts.beforeApply ? this.opts.beforeApply(raw) : raw;
    if (!gated) return;
    this._ops++;
    try {
      this.dispatch(gated);
    } catch (error) {
      this.opts.onError?.(toError(error), "render");
    }
  }

  private dispatch(op: Op) {
    switch (op.t) {
      case "answer": {
        if (this._seen !== 1 || this.envelope) {
          this.opts.onIssue?.("t", "answer must be the first op and may appear only once");
          break;
        }
        this.envelope = op;
        this.i18n = createI18n({
          locale: op.locale,
          timeZone: op.timeZone,
          currency: op.currency,
          units: op.units,
        });
        this.ctx.i18n = this.i18n;
        this.ctx.locale = this.i18n.locale;
        this.ctx.timeZone = this.i18n.timeZone;
        this.ctx.t = this.i18n.t;
        break;
      }
      case "model": {
        const el = h("div", { class: "iui-model-note", text: op.v });
        el.style.display = "none";
        this.prose.append(el);
        break;
      }
      case "p": {
        this.open(op.lvl ?? 0, op.id);
        break;
      }
      case "md": {
        if (op.id && (!this.openBlock || this.openBlockId !== op.id)) {
          this.open(0, op.id);
        } else if (!this.openBlock) {
          this.open(0);
        }
        this.openMd += op.v;
        this.openBlock = renderBlock(this.openBlock!, this.openMd, {
          allowList: true,
        });
        this.renderConclusionFreshness();
        break;
      }
      case "table": {
        this.closeOpen();
        const aligns = tableAlignments(op.head, op.rows);
        const table = h("table");
        const thead = h("thead");
        const trh = h("tr");
        for (const [column, cell] of op.head.entries())
          trh.append(
            h("th", {
              scope: "col",
              text: cell,
              ...(aligns[column] === "end" ? { "data-align": "end" } : {}),
            }),
          );
        thead.append(trh);
        const tbody = h("tbody");
        for (const row of op.rows) {
          const tr = h("tr");
          for (const [column, cell] of row.entries()) {
            const td = h("td", {
              "data-label": op.head[column] ?? "",
              ...(aligns[column] === "end" ? { "data-align": "end" } : {}),
            });
            append(td, [renderInline(cell)]);
            tr.append(td);
          }
          tbody.append(tr);
        }
        table.append(thead, tbody);
        const wrap = h("div", {
          class: "iui-table-wrap",
          "data-cols": String(op.head.length),
          ...(isLongTable(op.head, op.rows) ? { "data-long": "true" } : {}),
        });
        wrap.append(table);
        this.markSlot(table, op.id, "op");
        this.prose.append(wrap);
        this.renderConclusionFreshness();
        break;
      }
      case "comp": {
        this.closeOpen();
        if (this.blocks.has(op.id)) {
          this.opts.onIssue?.("id", `duplicate component id "${op.id}"`);
          break;
        }
        const density = this.opts.visualDensity ?? "rich";
        const isMediaBlock = MEDIA_BLOCK_TYPES.has(op.type);
        if (density === "text" || (density === "simple" && isMediaBlock)) {
          const title =
            (typeof op.props?.title === "string" && op.props.title) ||
            (typeof op.props?.heading === "string" && op.props.heading) ||
            "";
          const fallback = h("p", {
            class: "iui-density-fallback iui-muted",
            "data-iui-density-fallback": op.type,
            text: `[Interactive ${op.type}${title ? `: ${title}` : ""}]`,
          });
          this.markSlot(fallback, op.id, "comp");
          this.prose.append(fallback);
          break;
        }
        let mounted: ReturnType<typeof mountBlock>;
        try {
          mounted = mountBlock(op.type, op.props ?? {}, this.ctx, op.id);
        } catch (error) {
          this.opts.onError?.(toError(error), "mount");
          break;
        }
        if (!mounted) {
          this.opts.onUnknown?.(op.id, op.type);
          break;
        }
        this.markSlot(mounted.el, op.id, "comp");
        const reservePx = RESERVE_PX[op.type] ?? RESERVE_DEFAULT_PX;
        mounted.el.style.minHeight = `${reservePx}px`;
        mounted.el.setAttribute("data-iui-reserve", String(reservePx));
        this.prose.append(mounted.el);
        this.blocks.set(op.id, mounted);
        if (this.ctx.animate !== false && density === "rich") {
          mounted.el.animate?.(
            [
              { opacity: 0, transform: "translateY(4px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 240, easing: "cubic-bezier(.16,1,.3,1)" },
          );
        }
        break;
      }
      case "set": {
        const b = this.blocks.get(op.id);
        if (!b) {
          this.opts.onIssue?.("id", `set targets unknown component "${op.id}"`);
          break;
        }
        b.api?.set?.(op.path, op.v);
        break;
      }
      case "del": {
        const b = this.blocks.get(op.id);
        if (!b) {
          this.opts.onIssue?.("id", `del targets unknown component "${op.id}"`);
          break;
        }
        b.api?.finalize?.();
        b.el.remove();
        this.blocks.delete(op.id);
        break;
      }
      case "ask": {
        this.closeOpen();
        const wrap = h("div", { class: "iui-actions" });
        for (const label of op.v) {
          const btn = h("button", {
            class: "iui-action",
            type: "button",
            text: label,
            onclick: () => this.ctx.onPrompt(label),
          });
          wrap.append(btn);
        }
        this.prose.append(wrap);
        break;
      }
      case "done": {
        this.end();
        break;
      }
    }
  }

  /**
   * Answer actions are proposals. They render only when the host manifest
   * declares the action; execution stays in the host action runtime.
   */
  private renderActions() {
    if (this.actionsRendered || !this.envelope?.actions?.length) return;
    this.actionsRendered = true;
    const wrap = h("div", { class: "iui-answer-actions" });
    for (const action of this.envelope.actions) {
      const descriptor = findAction(this.opts.capabilities, action.name);
      if (!descriptor || !isP0Risk(descriptor.risk)) continue;
      const label = action.confirmHint?.trim() || descriptor.description || action.name;
      const button = h("button", {
        class: "iui-answer-action",
        type: "button",
        text: label,
        "data-action-name": action.name,
        "data-risk": descriptor.risk,
        ...(descriptor.requiresConfirmation ? { "data-confirm": "true" } : {}),
      }) as HTMLButtonElement;
      if (slotNames(this.envelope, action.id, "action").includes("primaryAction")) {
        this.markSlot(button, action.id, "action");
      }
      button.addEventListener("click", () => {
        if (descriptor.requiresConfirmation) {
          this.openConfirmation(action, descriptor.description || label, () => {
            this.opts.onAction?.(action, action.id);
          });
        } else {
          this.opts.onAction?.(action, action.id);
        }
      });
      wrap.append(button);
    }
    if (!wrap.childElementCount) return;
    // One action row (P9-46): when the answer ends in a form, proposed
    // actions join the form footer before the primary CTA instead of
    // dropping to a stray row below it.
    const footers = this.prose.querySelectorAll(".iui-form-footer");
    const footer = footers[footers.length - 1];
    const cta = footer?.querySelector(".iui-cta");
    if (footer && cta) {
      for (const button of [...wrap.children]) footer.insertBefore(button, cta);
    } else {
      this.prose.append(wrap);
    }
  }

  private openConfirmation(action: ProposedAction, description: string, onConfirm: () => void) {
    const dialog = h("dialog", { class: "iui-confirm-dialog" }) as HTMLDialogElement;
    const title = h("h4", { text: this.i18n.t("confirmAction") });
    const body = h("p", { text: description });
    const buttons = h("div", { class: "iui-confirm-actions" });
    const cancel = h("button", {
      type: "button",
      class: "iui-action",
      text: this.i18n.t("cancel"),
    });
    const confirm = h("button", {
      type: "button",
      class: "iui-answer-action",
      text: this.i18n.t("confirm"),
      "data-action-name": action.name,
      "data-risk": "reversible",
    });
    buttons.append(cancel, confirm);
    dialog.append(title, body, buttons);
    cancel.addEventListener("click", () => dialog.close());
    confirm.addEventListener("click", () => {
      dialog.close();
      onConfirm();
    });
    dialog.addEventListener("close", () => dialog.remove());
    this.prose.append(dialog);
    dialog.showModal();
    confirm.focus();
  }
}
