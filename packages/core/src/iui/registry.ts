export interface Ctx {
  /** host capability manifest; blocks use it to avoid rendering undeclared actions */
  capabilities?: import("./contracts").HostCapabilityManifest;
  /** host-owned empty-state resolver, prefilled with the answer identity */
  resolveEmptyState?: (
    context: Omit<import("./contracts").EmptyStateContext, "answerId">,
  ) => import("./contracts").EmptyStateResolution | null | undefined;
  /** host-owned pass trust store; absent in hosts that cannot verify passes */
  passHost?: import("./pass").PassHost;
  /**
   * Host-owned freshness per day plan task. Hosts return "stale"
   * after a calendar change makes rendered task data outdated.
   */
  taskFreshness?: (
    taskId: string,
  ) => "live" | "stale" | "unknown" | undefined;
  /**
   * Host storage disclosure (P9-13). When set, each mounted block shows a
   * one-line note with this text, e.g. "Saved on this device until you
   * sign out", so saved state is never silent.
   */
  persistenceNote?: string;
  /** keep the conversation pinned to the newest content */
  scrollToBottom(): void;
  /** a follow-up suggestion was clicked (or a form CTA submitted) */
  onPrompt(prompt: string): void;
  /** chat surface is in dark mode */
  isDark(): boolean;
  /** register a cleanup for pending work */
  registerCleanup(fn: () => void): void;
  /** mount blocks with the fade/rise entry animation (off for instant replay) */
  animate?: boolean;
  /** report an interaction inside a block to the host (SDK event bridge) */
  emit?(name: string, detail?: Record<string, unknown>): void;
  /**
   * Report the host-owned freshness of an artifact so the answer's conclusion
   * slot can be marked when the artifact is stale or invalid. This must never
   * be populated from model output.
   */
  reportArtifactFreshness?(state: {
    credentialId: string;
    integrity: import("./pass").PassIntegrity;
    freshness: import("./pass").PassFreshness;
  }): void;
  /**
   * Answer-level locale context. Optional so existing custom blocks keep
   * compiling; the core runtime always supplies it.
   */
  i18n?: import("./i18n").I18n;
  /** short alias for `i18n.locale` (BCP 47) */
  locale?: string;
  /** short alias for `i18n.timeZone` (IANA) */
  timeZone?: string;
  /** short alias for `i18n.t` */
  t?: import("./i18n").I18n["t"];
}

export interface BlockApi {
  /** apply a `set` op coming from the stream */
  set?(path: string, v: unknown): void;
  /** stream finished for this block */
  finalize?(): void;
}

export type Mount = (
  el: HTMLElement,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: any,
  ctx: Ctx,
) => BlockApi | void;

const registry = new Map<string, Mount>();

export function defineBlock(type: string, mount: Mount) {
  registry.set(type, mount);
}

export function hasBlock(type: string): boolean {
  return registry.has(type);
}

export function blockTypes(): ReadonlySet<string> {
  return new Set(registry.keys());
}

const UNSAFE_PATH = new Set(["__proto__", "constructor", "prototype"]);

function clonePlain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clonePlain);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (!UNSAFE_PATH.has(key)) out[key] = clonePlain(child);
    }
    return out;
  }
  return value;
}

function patchPath(target: Record<string, unknown>, path: string, value: unknown): boolean {
  const clean = path.replace(/^props\./, "");
  const parts = clean.split(".").filter(Boolean);
  if (!parts.length || parts.some((part) => UNSAFE_PATH.has(part))) return false;
  let node: unknown = target;
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (part === undefined) return false;
    const last = index === parts.length - 1;
    if (Array.isArray(node)) {
      const position = /^\d+$/.test(part) ? Number(part) : -1;
      if (position < 0 || position > node.length) return false;
      if (last) node[position] = clonePlain(value);
      else {
        if (!node[position] || typeof node[position] !== "object") {
          node[position] = /^\d+$/.test(parts[index + 1] ?? "") ? [] : {};
        }
        node = node[position];
      }
      continue;
    }
    if (!node || typeof node !== "object") return false;
    const record = node as Record<string, unknown>;
    if (last) record[part] = clonePlain(value);
    else {
      if (!record[part] || typeof record[part] !== "object") {
        record[part] = /^\d+$/.test(parts[index + 1] ?? "") ? [] : {};
      }
      node = record[part];
    }
  }
  return true;
}

interface InputSnapshot {
  value: string;
  checked: boolean;
}

/** Snapshot live form controls inside a block before a remount (P9-13). */
function captureInputs(root: HTMLElement): Map<string, InputSnapshot> {
  const saved = new Map<string, InputSnapshot>();
  const controls = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select",
  );
  controls.forEach((control, index) => {
    const key =
      control.name ||
      control.getAttribute("data-iui-preserve") ||
      `idx-${index}`;
    const input = control as HTMLInputElement;
    saved.set(`${key}#${index}`, {
      value: control.value,
      checked: Boolean(input.checked),
    });
  });
  return saved;
}

function restoreInputs(root: HTMLElement, saved: Map<string, InputSnapshot>) {
  if (!saved.size) return;
  const controls = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select",
  );
  controls.forEach((control, index) => {
    const key =
      control.name ||
      control.getAttribute("data-iui-preserve") ||
      `idx-${index}`;
    const snapshot = saved.get(`${key}#${index}`);
    if (!snapshot) return;
    control.value = snapshot.value;
    const input = control as HTMLInputElement;
    if (input.type === "checkbox" || input.type === "radio") input.checked = snapshot.checked;
  });
}

export function mountBlock(
  type: string,
  props: Record<string, any>,
  ctx: Ctx,
  id?: string,
): { el: HTMLElement; api: BlockApi } | null {
  const mount = registry.get(type);
  if (!mount) {
    console.warn(`[iui] unknown block type: ${type}`);
    return null;
  }
  const el = document.createElement("div");
  el.className = "iui-block";
  el.dataset.block = type;
  if (id) el.dataset.blockId = id;
  const scoped: Ctx = ctx.emit
    ? {
        ...ctx,
        emit: (name, detail) =>
          ctx.emit!(name, { blockId: id, blockType: type, ...detail }),
      }
    : ctx;

  const appendDisclosure = () => {
    const note = scoped.persistenceNote;
    if (!note) return;
    const div = document.createElement("div");
    div.className = "iui-persistence-note iui-muted";
    div.setAttribute("data-iui-persistence", "true");
    div.textContent = note;
    el.append(div);
  };

  let currentProps = (clonePlain(props ?? {}) ?? {}) as Record<string, unknown>;
  let current = mount(el, currentProps, scoped) || {};
  appendDisclosure();
  const api: BlockApi = {
    set(path, value) {
      if (current.set) {
        current.set(path, value);
        return;
      }
      const next = clonePlain(currentProps) as Record<string, unknown>;
      if (!patchPath(next, path, value)) return;
      // P9-13: a remount must not destroy what the user already typed.
      const saved = captureInputs(el);
      current.finalize?.();
      currentProps = next;
      el.replaceChildren();
      current = mount(el, currentProps, scoped) || {};
      restoreInputs(el, saved);
      appendDisclosure();
    },
    finalize() {
      current.finalize?.();
    },
  };
  return { el, api };
}
