import { h } from "../dom";
import { emptyStateNode } from "../empty-state";
import { renderInline } from "../md";
import { defineBlock, type Ctx } from "../registry";
import { safeText } from "../security";

type PropertyTone = "neutral" | "info" | "success" | "warning" | "danger";

interface PropertyItem {
  label?: unknown;
  value?: unknown;
  note?: unknown;
  tone?: unknown;
}

const TONES = new Set<PropertyTone>(["neutral", "info", "success", "warning", "danger"]);

function text(raw: unknown, max: number): string {
  return safeText(raw, max).trim();
}

defineBlock(
  "properties",
  (
    el,
    props: {
      eyebrow?: string;
      title?: string;
      sub?: string;
      items?: PropertyItem[];
      caption?: string;
    },
    ctx: Ctx,
  ) => {
    const section = h("section", { class: "iui-panel iui-properties" });
    const eyebrow = text(props.eyebrow, 80);
    const title = text(props.title, 240);
    const subtitle = text(props.sub, 500);
    if (eyebrow || title || subtitle) {
      const head = h("div", { class: "iui-panel-head iui-section-head" });
      if (eyebrow) head.append(h("div", { class: "iui-eyebrow", text: eyebrow }));
      if (title) head.append(h("div", { class: "iui-panel-title", text: title }));
      if (subtitle) head.append(h("div", { class: "iui-panel-sub", text: subtitle }));
      section.append(head);
    }

    const items = (Array.isArray(props.items) ? props.items.slice(0, 12) : [])
      .map((item) => {
        const label = text(item?.label, 120);
        const value = text(item?.value, 1200);
        const note = text(item?.note, 240);
        const tone =
          typeof item?.tone === "string" && TONES.has(item.tone as PropertyTone)
            ? (item.tone as PropertyTone)
            : null;
        return { label, value, note, tone };
      })
      .filter((item) => item.label && item.value);

    if (!items.length) {
      section.append(
        emptyStateNode(
          el,
          ctx,
          "no-properties",
          ctx.t?.("noProperties") ?? "No details",
        ),
      );
      el.append(section);
      return;
    }

    const list = h("dl", { class: "iui-property-list" });
    for (const item of items) {
      const row = h("div", { class: "iui-property-row" });
      if (item.tone) row.dataset.tone = item.tone;
      const label = h("dt", { class: "iui-property-label" });
      if (item.tone) {
        label.append(h("span", { class: "iui-property-dot", "aria-hidden": "true" }));
      }
      label.append(h("span", { text: item.label }));
      const value = h("dd", { class: "iui-property-value" });
      const valueText = h("span", { class: "iui-property-value-text" });
      valueText.append(renderInline(item.value));
      value.append(valueText);
      if (item.note) value.append(h("span", { class: "iui-property-note", text: item.note }));
      row.append(label, value);
      list.append(row);
    }
    section.append(list);

    const caption = text(props.caption, 500);
    if (caption) section.append(h("p", { class: "iui-panel-footnote", text: caption }));
    el.append(section);
  },
);
