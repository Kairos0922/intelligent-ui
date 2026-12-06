import type { Op } from "../iui/protocol";

/**
 * A2UI 1.0 message exporter (P9-03, mainline item 2), aligned to the
 * upstream v1.0 wire shape verified against @a2ui/react:
 *  - createSurface carries only { surfaceId, catalogId, metadata? }
 *  - updateComponents carries the flat component adjacency list
 *    (props are top-level fields, text binds via `{ "@path": "/key" }`)
 *  - updateDataModel carries a single { path, value } per message
 *  - deleteSurface removes a whole surface
 * Block components keep our catalog names in the extension catalog;
 * basic-catalog blocks (Card, Tabs, Text, Button, Row, Column) use the
 * standard names and shapes. The P9-01 mapping records each target.
 */
export interface A2uiMessage {
  version: "1.0";
  createSurface?: Record<string, unknown>;
  updateComponents?: Record<string, unknown>;
  updateDataModel?: Record<string, unknown>;
  deleteSurface?: Record<string, unknown>;
}

export interface A2uiExportOptions {
  surfaceId: string;
  catalogId?: string;
  /** named surface target (chat bubble vs page region); carried as metadata */
  target?: string;
}

const BASIC_NAMES: Record<string, string> = {
  card: "Card",
  tabs: "Tabs",
  figure: "Image",
  form: "ChoicePicker",
};

/** Upstream payload validation requires UAX #31 ids; strip unsafe chars. */
function safeId(id: string): string {
  const cleaned = id.replace(/[^A-Za-z0-9_$]/g, "");
  if (!cleaned) return "c0";
  return /^[0-9]/.test(cleaned) ? `c${cleaned}` : cleaned;
}

function componentName(type: string): string {
  if (BASIC_NAMES[type]) return BASIC_NAMES[type];
  return type.charAt(0).toUpperCase() + type.slice(1);
}

export function opsToA2uiMessages(ops: Op[], options: A2uiExportOptions): A2uiMessage[] {
  const { surfaceId } = options;
  const children: string[] = [];
  const components: Array<Record<string, unknown>> = [];
  const dataModel: Record<string, unknown> = {};
  const updates: A2uiMessage[] = [];
  let envelope: Record<string, unknown> | undefined;
  let textSeq = 0;

  const addBoundText = (text: string): string => {
    const id = `t${textSeq++}`;
    const key = id;
    dataModel[key] = text;
    components.push({ id, component: "Text", text: { "@path": `/${key}` } });
    return id;
  };

  // Initial snapshot is frozen at the first set/del so later mutations
  // never rewrite the surface the host first rendered.
  let initialMessages: A2uiMessage[] | null = null;
  const snapshotInitial = () => {
    if (initialMessages) return;
    const metadata: Record<string, unknown> = {};
    if (options.target) metadata.target = options.target;
    if (envelope) metadata.envelope = envelope;
    initialMessages = [
      {
        version: "1.0",
        createSurface: {
          surfaceId,
          catalogId: options.catalogId ?? "intelligent-ui/catalog@1",
          ...(Object.keys(metadata).length ? { metadata } : {}),
        },
      },
      {
        version: "1.0",
        updateComponents: {
          surfaceId,
          components: [{ id: "root", component: "Column", children: [...children] }, ...components],
        },
      },
      { version: "1.0", updateDataModel: { surfaceId, path: "/", value: { ...dataModel } } },
    ];
  };

  for (const op of ops) {
    if (op.t === "answer") {
      const { t: _t, ...rest } = op as unknown as Record<string, unknown>;
      envelope = rest;
    } else if (op.t === "p" || op.t === "md") {
      if (op.t === "md") {
        const id = addBoundText(op.v);
        children.push(id);
      }
    } else if (op.t === "table") {
      const id = safeId(op.id ?? `tbl${children.length}`);
      children.push(id);
      components.push({ id, component: "Table", columns: op.head, rows: op.rows });
    } else if (op.t === "comp") {
      if (op.type === "card") {
        // Basic Card takes a single `child`; title/body stack in a Column.
        const props = (op.props ?? {}) as Record<string, unknown>;
        const childIds: string[] = [];
        if (typeof props.title === "string" && props.title) childIds.push(addBoundText(props.title));
        if (typeof props.body === "string" && props.body) childIds.push(addBoundText(props.body));
        children.push(safeId(op.id));
        if (childIds.length === 1) {
          components.push({ id: safeId(op.id), component: "Card", child: childIds[0] });
        } else if (childIds.length > 1) {
          const colId = safeId(`${op.id}Col`);
          components.push({ id: colId, component: "Column", children: childIds });
          components.push({ id: safeId(op.id), component: "Card", child: colId });
        } else {
          components.push({ id: safeId(op.id), component: "Card", child: addBoundText("") });
        }
      } else {
        children.push(safeId(op.id));
        components.push({ id: safeId(op.id), component: componentName(op.type), ...(op.props ?? {}) });
      }
    } else if (op.t === "del") {
      snapshotInitial();
      const childIdx = children.indexOf(safeId(op.id));
      if (childIdx >= 0) children.splice(childIdx, 1);
      for (let i = components.length - 1; i >= 0; i--) {
        if (components[i]?.id === safeId(op.id)) components.splice(i, 1);
      }
      updates.push({
        version: "1.0",
        updateComponents: {
          surfaceId,
          components: [{ id: "root", component: "Column", children: [...children] }, ...components],
        },
      });
    } else if (op.t === "set") {
      snapshotInitial();
      updates.push({
        version: "1.0",
        updateDataModel: {
          surfaceId,
          path: `/${safeId(op.id)}/${op.path.split(".").join("/")}`,
          value: op.v,
        },
      });
    } else if (op.t === "ask") {
      const rowId = `ask${children.length}`;
      const buttonIds: string[] = [];
      op.v.forEach((label, i) => {
        const buttonId = safeId(`${rowId}b${i}`);
        const textId = addBoundText(label);
        buttonIds.push(buttonId);
        components.push({
          id: buttonId,
          component: "Button",
          child: textId,
          action: { event: { name: "suggestion", context: { text: label } } },
        });
      });
      children.push(rowId);
      components.push({ id: rowId, component: "Row", children: buttonIds });
    }
  }

  snapshotInitial();
  const initial = initialMessages;
  if (!initial) throw new Error("a2ui initial snapshot missing");
  return [...initial, ...updates];
}

/**
 * Domain catalog packs (P9-19): installable component sets a host can
 * advertise as one A2UI catalogId. Depth over count: each pack bundles
 * the stateful domain blocks with the standard pieces they compose with.
 */
export const A2UI_CATALOG_PACKS = {
  dayPlan: {
    id: "intelligent-ui/day-plan@1",
    components: ["TaskList", "Reminder", "Calendar", "Checklist", "Card", "Tabs", "Text"],
  },
  dataAnalysis: {
    id: "intelligent-ui/data-analysis@1",
    components: ["Chart", "Stats", "Matrix", "Table", "Formula", "Card", "Tabs", "Text"],
  },
  travel: {
    id: "intelligent-ui/travel@1",
    components: ["DayList", "Map", "Calendar", "Matrix", "Card", "Tabs", "Text"],
  },
} as const;

export type A2uiCatalogPackName = keyof typeof A2UI_CATALOG_PACKS;

export function packCatalogId(name: A2uiCatalogPackName): string {
  return A2UI_CATALOG_PACKS[name].id;
}

export function a2uiDeleteSurface(surfaceId: string): A2uiMessage {
  return { version: "1.0", deleteSurface: { surfaceId } };
}
