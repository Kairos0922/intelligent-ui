import { h, frag, setText, fmtInt, svg } from "../dom";
import { renderInline } from "../md";
import { defineBlock, type Ctx } from "../registry";
import { safeColor, sanitizeSvgIcon } from "../security";
import { enlargeButton } from "./lightbox";
import { formCtaPrompt } from "../../sdk/form-prompt.js";

let blockSeq = 0;

/** Hostname for a remote http(s) image source, else null (P9-09). */
export function sourceHost(src: string): string | null {
  if (!/^https?:\/\//i.test(src)) return null;
  try {
    return new URL(src).hostname || null;
  } catch {
    return null;
  }
}

function imgEl(im: { src: string; alt?: string }): HTMLElement {
  const img = h("img", { src: im.src, alt: im.alt ?? "", loading: "lazy" });
  img.addEventListener("error", () => {
    const placeholder = h("span", { class: "iui-img-placeholder", text: im.alt ?? "" });
    img.replaceWith(placeholder);
  });
  const host = sourceHost(im.src);
  if (!host) return img;
  const wrap = h("span", { class: "iui-imgwrap", "data-iui-source": host });
  wrap.append(img, h("span", { class: "iui-source-chip", text: host }));
  return wrap;
}

function blockKey(el: HTMLElement): string {
  if (!el.dataset.blockId) el.dataset.blockId = `b${++blockSeq}`;
  return el.dataset.blockId;
}

defineBlock("collage", (el, props: { images: { src: string; alt?: string }[] }) => {
  const wrap = h("div", { class: "iui-hero-collage" });
  props.images.slice(0, 3).forEach((im) => {
    wrap.append(imgEl(im));
  });
  el.append(wrap);
});

defineBlock("strip", (el, props: { images: { src: string; alt?: string }[] }) => {
  const wrap = h("div", { class: "iui-image-strip" });
  props.images.slice(0, 3).forEach((im) => {
    wrap.append(imgEl(im));
  });
  el.append(wrap);
});

defineBlock(
  "mediaRow",
  (el, props: { items: { img: string; title: string; sub?: string }[] }) => {
    const row = h("div", { class: "iui-media-row" });
    for (const item of props.items) {
      const card = h("div", { class: "iui-media-card" });
      card.append(
        h("img", { src: item.img, alt: item.title, loading: "lazy" }),
        h("div", { class: "iui-media-title", text: item.title }),
      );
      if (item.sub) card.append(h("div", { class: "iui-media-sub", text: item.sub }));
      row.append(card);
    }
    el.append(row);
  },
);

defineBlock(
  "outfitGrid",
  (el, props: { items: { img: string; title: string; sub?: string }[] }) => {
    const row = h("div", { class: "iui-outfit-grid" });
    for (const item of props.items) {
      const card = h("div", { class: "iui-outfit" });
      const im = h("img", { src: item.img, alt: item.title, loading: "lazy" });
      card.append(
        enlargeButton(im as HTMLImageElement, item.title),
        h("div", { class: "t", text: item.title }),
      );
      if (item.sub) card.append(h("div", { class: "s", text: item.sub }));
      row.append(card);
    }
    el.append(row);
  },
);

defineBlock(
  "dayList",
  (
    el,
    props: {
      eyebrow?: string;
      variant?: "tall" | "square";
      items: {
        img?: string;
        day?: string;
        title: string;
        body: string;
        /** optional muted closing line */
        sleep?: string;
      }[];
    },
  ) => {
    const card = h("div", { class: "iui-days" });
    if (props.variant) card.dataset.variant = props.variant;
    for (const d of props.items) {
      const row = h("div", { class: "iui-day" });
      const imgUrl = typeof d.img === "string" && d.img.trim() ? d.img.trim() : "";
      if (imgUrl) {
        const media = h("div", { class: "m" });
        const im = h("img", { src: imgUrl, alt: d.title, loading: "lazy" });
        im.addEventListener("error", () => media.remove());
        media.append(
          props.variant === "square" ? im : enlargeButton(im as HTMLImageElement, d.title),
        );
        row.append(media);
      }
      const body = h("div", { class: "b" });
      if (d.day) body.append(h("div", { class: "iui-muted", text: d.day }));
      body.append(h("div", { class: "t", text: d.title }));
      body.append(h("div", { class: props.variant === "square" ? "bd" : "iui-muted", text: d.body }));
      if (d.sleep) body.append(h("div", { class: "iui-muted s", text: d.sleep }));
      row.append(body);
      card.append(row);
    }
    el.append(card);
  },
);

defineBlock("chips", (el, props: { items: string[] }) => {
  el.classList.add("iui-chips-row");
  const row = h("div", { class: "iui-chips" });
  for (const t of props.items) row.append(h("span", { class: "iui-chip", text: t }));
  el.append(row);
});

defineBlock(
  "figure",
  (el, props: { img: string; alt?: string; ratio?: string; caption?: string }) => {
    const fig = h("figure", { class: "iui-figure" });
    const im = imgEl({ src: props.img, alt: props.alt ?? "" });
    if (props.ratio) {
      fig.dataset.ratio = props.ratio;
      im.style.aspectRatio = props.ratio;
    }
    fig.append(im);
    if (props.caption) fig.append(h("figcaption", { class: "iui-muted", text: props.caption }));
    el.append(fig);
  },
);

defineBlock("rtHero", (el, props: { images: { src: string; alt?: string }[] }) => {
  const wrap = h("div", { class: "iui-rt-hero" });
  props.images.slice(0, 3).forEach((im) => {
    wrap.append(imgEl(im));
  });
  el.append(wrap);
});

defineBlock(
  "pair",
  (el, props: { images: { src: string; alt?: string }[]; ratio?: string }) => {
    const wrap = h("div", { class: "iui-pair" });
    for (const im of props.images.slice(0, 2)) {
      const f = h("div", { class: "f" });
      const img = h("img", { src: im.src, alt: im.alt ?? "", loading: "lazy" });
      if (props.ratio) img.style.aspectRatio = props.ratio;
      f.append(img);
      wrap.append(f);
    }
    el.append(wrap);
  },
);

defineBlock(
  "menu",
  (el, props: { items: { img: string; title: string; body: string }[] }) => {
    const menu = h("div", { class: "iui-menu" });
    for (const item of props.items) {
      const row = h("div", { class: "iui-menu-item" });
      const text = h("div");
      text.append(
        h("strong", { class: "iui-menu-name", text: item.title }),
        h("p", { text: item.body }),
      );
      row.append(h("img", { src: item.img, alt: item.title, loading: "lazy" }), text);
      menu.append(row);
    }
    el.append(menu);
  },
);

defineBlock(
  "card",
  (el, props: { eyebrow?: string; title?: string; list?: string[]; body?: string }) => {
    const card = h("div", { class: "iui-card" });
    if (props.eyebrow) card.append(h("div", { class: "iui-eyebrow", text: props.eyebrow }));
    if (props.title) card.append(h("h2", { text: props.title }));
    if (props.body) card.append(h("p", { text: props.body }));
    if (props.list) {
      const ul = h("ul");
      for (const li of props.list) {
        const item = h("li");
        item.append(renderInline(li));
        ul.append(item);
      }
      card.append(ul);
    }
    el.append(card);
  },
);

interface CheckItem {
  time: string;
  title: string;
  detail: string;
  done?: boolean;
}

defineBlock(
  "checklist",
  (el, props: { title: string; count?: number; items: (CheckItem | string)[]; total: number }, ctx: Ctx) => {
    const card = h("div", { class: "iui-checklist-card" });
    const head = h("div", { class: "iui-checklist-header" });
    const count = h("span");
    head.append(h("h4", { text: props.title }), count);
    const list = h("div");
    const items: CheckItem[] = props.items.map((i) => {
      if (typeof i === "string") return { time: "", title: i, detail: "" };
      const raw = i as CheckItem & { text?: string };
      return { ...raw, title: raw.title ?? raw.text ?? "" };
    });
    const refresh = () => {
      const n = items.filter((i) => i.done).length;
      setText(count, ctx.t?.("itemsDone", { n, total: props.total ?? items.length }) ?? `${n} of ${props.total ?? items.length}`);
      return n;
    };
    items.forEach((item) => {
      const label = h("label", { class: "iui-checklist-item" });
      const input = h("input", { type: "checkbox" }) as HTMLInputElement;
      input.checked = !!item.done;
      input.addEventListener("change", () => {
        item.done = input.checked;
        const n = refresh();
        ctx.emit?.("change", {
          item: item.title,
          done: input.checked,
          completed: n,
          total: props.total ?? items.length,
        });
      });
      const text = h("span");
      text.append(
        h("span", { class: "iui-time", text: item.time }),
        h("strong", { text: item.title }),
        h("span", { class: "iui-detail", text: item.detail }),
      );
      label.append(input, text);
      list.append(label);
    });
    card.append(head, list);
    el.append(card);
    refresh();
  },
);

defineBlock(
  "packing",
  (
    el,
    props: {
      title: string;
      total: number;
      groups: { label: string; items: ({ text: string; done?: boolean } | string)[] }[];
    },
    ctx: Ctx,
  ) => {
    const card = h("fieldset", { class: "iui-card iui-packing" });
    card.append(h("legend", { class: "sr-only", text: props.title }));
    const head = h("div", { class: "iui-pack-head" });
    const count = h("span", { class: "iui-muted" });
    head.append(h("span", { class: "iui-pack-title", text: props.title }), count);
    const bar = h("div", { class: "iui-progress" });
    const fill = h("span");
    bar.append(fill);
    card.append(head, bar);

    const all: { done: boolean }[] = [];
    const refresh = () => {
      const n = all.filter((i) => i.done).length;
      setText(count, ctx.t?.("itemsPacked", { n, total: props.total }) ?? `${n}/${props.total} packed`);
      fill.style.width = `${(n / props.total) * 100}%`;
      return n;
    };

    for (const group of props.groups) {
      const g = h("div");
      g.append(h("div", { class: "iui-pack-group", text: group.label }));
      for (const rawItem of group.items) {
        const item: { text: string; done?: boolean } =
          typeof rawItem === "string"
            ? { text: rawItem }
            : { text: (rawItem as { text?: string; label?: string }).text ?? (rawItem as { label?: string }).label ?? "", done: rawItem.done };
        const label = h("label", { class: "iui-pack-item" });
        const input = h("input", { type: "checkbox" }) as HTMLInputElement;
        input.checked = !!item.done;
        const state = { done: !!item.done };
        all.push(state);
        input.addEventListener("change", () => {
          state.done = input.checked;
          const n = refresh();
          ctx.emit?.("change", {
            item: item.text,
            group: group.label,
            done: input.checked,
            completed: n,
            total: props.total,
          });
        });
        label.append(input, h("span", { text: item.text }));
        g.append(label);
      }
      card.append(g);
    }
    el.append(card);
    refresh();
  },
);

defineBlock(
  "form",
  (
    el,
    props: {
      fieldsets: { legend: string; options: string[]; checked?: number }[];
      cta: string;
      ctaPrompt?: string;
    },
    ctx: Ctx,
  ) => {
    const form = h("div", { class: "iui-form" });
    const values: string[] = props.fieldsets.map(() => "");
    const checkedIdx: number[] = props.fieldsets.map(() => 0);
    let submitted = false;
    const labels: HTMLLabelElement[][] = [];
    // P9-33: the layout carries the state. The selected row is tinted, the
    // docked summary echoes every current pick, and the CTA shows a
    // confirmed state until the user changes a pick (the form itself stays
    // visible, per the 2026-12-08 decision).
    props.fieldsets.forEach((fs, i) => {
      const fieldset = h("fieldset");
      fieldset.append(h("legend", { text: fs.legend }));
      checkedIdx[i] = fs.checked ?? 0;
      values[i] = fs.options[checkedIdx[i]] ?? "";
      const row: HTMLLabelElement[] = [];
      fs.options.forEach((opt, j) => {
        const label = h("label") as HTMLLabelElement;
        const input = h("input", {
          type: "radio",
          name: `iui-form-${blockKey(el)}-${i}`,
        }) as HTMLInputElement;
        input.checked = j === checkedIdx[i];
        input.value = opt;
        input.addEventListener("change", () => {
          values[i] = opt;
          checkedIdx[i] = j;
          submitted = false;
          refresh();
        });
        const textEl = h("span", { class: "iui-form-option-text" });
        const sep = opt.indexOf(" · ");
        if (sep > 0) {
          textEl.append(
            h("span", { class: "iui-form-option-name", text: opt.slice(0, sep) }),
            h("span", { class: "iui-form-option-meta", text: opt.slice(sep + 3) }),
          );
        } else {
          textEl.append(h("span", { class: "iui-form-option-name", text: opt }));
        }
        label.append(input, textEl);
        row.push(label);
        fieldset.append(label);
      });
      labels.push(row);
      form.append(fieldset);
    });
    const footer = h("div", { class: "iui-form-footer" });
    const summary = h("span", { class: "iui-form-summary", "aria-live": "polite" });
    const cta = h("button", { class: "iui-cta", type: "button" }) as HTMLButtonElement;
    const arrow = svg(
      "svg",
      {
        width: "12",
        height: "12",
        fill: "none",
        viewBox: "0 0 12 12",
        "aria-hidden": "true",
      },
      svg("path", {
        d: "M2.5 6h7M6.5 3l3 3-3 3",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.5",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    );
    const refresh = () => {
      labels.forEach((row, i) => {
        row.forEach((label, j) => {
          if (j === checkedIdx[i]) label.dataset.selected = "true";
          else delete label.dataset.selected;
        });
      });
      const picked = values.filter(Boolean);
      summary.textContent =
        picked.length > 0
          ? `${ctx.t?.("formSelected") ?? "Selected"}: ${picked.join(" · ")}`
          : "";
      cta.disabled = submitted;
      if (submitted) {
        setText(cta, `${props.cta} ✓`);
        cta.dataset.confirmed = "true";
      } else {
        setText(cta, props.cta);
        delete cta.dataset.confirmed;
        cta.append(arrow);
      }
    };
    cta.addEventListener("click", () => {
      if (submitted) return;
      submitted = true;
      const prompt = formCtaPrompt(props.cta, props.ctaPrompt, [...values]);
      ctx.emit?.("submit", { values: [...values] });
      ctx.onPrompt(prompt);
      refresh();
    });
    footer.append(summary, cta);
    form.append(footer);
    el.append(form);
    refresh();
  },
);

defineBlock(
  "filterBar",
  (
    el,
    props: {
      searchLabel?: string;
      placeholder?: string;
      query?: string;
      filters?: { id?: string; label?: string; options?: unknown[]; value?: string }[];
      submitLabel?: string;
      clearLabel?: string;
    },
    ctx: Ctx,
  ) => {
    const form = h("form", { class: "iui-filterbar", role: "search" });
    form.setAttribute("aria-label", ctx.t?.("filterBarLabel") ?? "Search and filters");
    const fields = h("div", { class: "iui-filter-fields" });
    const key = blockKey(el);
    const initialQuery = typeof props.query === "string" ? props.query : "";
    const searchLabel =
      typeof props.searchLabel === "string" && props.searchLabel.trim()
        ? props.searchLabel.trim()
        : ctx.t?.("filterSearchLabel") ?? "Search";
    const placeholder =
      typeof props.placeholder === "string" && props.placeholder.trim()
        ? props.placeholder
        : ctx.t?.("filterSearchPlaceholder") ?? "Type to search";
    const search = h("input", {
      type: "search",
      class: "iui-filter-input",
      name: `iui-filter-${key}-query`,
      placeholder,
      autocomplete: "off",
      maxlength: "200",
    });
    search.value = initialQuery;
    fields.append(
      h(
        "label",
        { class: "iui-filter-field iui-filter-search" },
        h("span", { class: "iui-filter-label", text: searchLabel }),
        search,
      ),
    );

    const seen = new Set<string>();
    const controls: { id: string; select: HTMLSelectElement }[] = [];
    const rawFilters = Array.isArray(props.filters) ? props.filters.slice(0, 4) : [];
    rawFilters.forEach((raw, index) => {
      if (!raw || typeof raw !== "object") return;
      const id = typeof raw.id === "string" ? raw.id.trim() : "";
      const label = typeof raw.label === "string" ? raw.label.trim() : "";
      const options = Array.isArray(raw.options)
        ? raw.options
            .filter((option): option is string => typeof option === "string" && option.trim().length > 0)
            .map((option) => option.trim())
            .slice(0, 8)
        : [];
      if (!id || !label || !options.length || seen.has(id)) return;
      seen.add(id);
      const initial =
        typeof raw.value === "string" && options.includes(raw.value) ? raw.value : options[0]!;
      const select = h("select", {
        class: "iui-filter-select",
        name: `iui-filter-${key}-${index}`,
      });
      for (const option of options) select.append(h("option", { value: option, text: option }));
      select.value = initial;
      controls.push({ id, select });
      fields.append(
        h(
          "label",
          { class: "iui-filter-field" },
          h("span", { class: "iui-filter-label", text: label }),
          select,
        ),
      );
    });

    const actions = h("div", { class: "iui-filter-actions" });
    const clear = h("button", {
      type: "button",
      class: "iui-pill iui-filter-clear",
      text:
        typeof props.clearLabel === "string" && props.clearLabel.trim()
          ? props.clearLabel.trim()
          : ctx.t?.("filterClear") ?? "Clear",
      disabled: true,
    }) as HTMLButtonElement;
    const submit = h("button", {
      type: "submit",
      class: "iui-cta",
      text:
        typeof props.submitLabel === "string" && props.submitLabel.trim()
          ? props.submitLabel.trim()
          : ctx.t?.("filterSubmit") ?? "Search",
    }) as HTMLButtonElement;
    const defaultSelections = controls.map((control) => control.select.options[0]?.value ?? "");
    const refreshClear = () => {
      clear.disabled =
        search.value === "" &&
        controls.every((control, index) => control.select.value === defaultSelections[index]);
    };
    const emitFilter = () => {
      const filters: Record<string, string> = Object.fromEntries(
        controls.map((control) => [control.id, control.select.value]),
      );
      ctx.emit?.("filter", { query: search.value.trim(), filters });
    };

    search.addEventListener("input", refreshClear);
    for (const control of controls) control.select.addEventListener("change", refreshClear);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      emitFilter();
    });
    clear.addEventListener("click", () => {
      if (clear.disabled) return;
      search.value = "";
      for (const [index, control] of controls.entries()) {
        control.select.value = defaultSelections[index] ?? "";
      }
      refreshClear();
      emitFilter();
      search.focus();
    });

    actions.append(clear, submit);
    form.append(fields, actions);
    el.append(form);
    refreshClear();
  },
);

interface QtyRow {
  name: string;
  per: number;
  unit: string;
  decimals?: number;
}

defineBlock(
  "calculator",
  (
    el,
    props: {
      title?: string;
      label: string;
      unit: string;
      value: number;
      min?: number;
      max?: number;
      rows: QtyRow[];
      note?: string;
      copyLabel?: string;
    },
    ctx: Ctx,
  ) => {
    const card = h("div", { class: "iui-stepper-card" });
    if (props.label)
      card.append(h("div", { class: "iui-eyebrow", text: props.label }));

    let n = props.value;
    const min = props.min ?? 1;
    const max = props.max ?? 20;

    const stepper = h("div", { class: "iui-stepper" });
    const minus = h("button", { type: "button", "aria-label": ctx.t?.("fewerPeople") ?? "Fewer people", text: "−" });
    const readout = h("div", { "aria-live": "polite" });
    const strong = h("strong");
    const unitEl = h("span", { text: props.unit });
    readout.append(strong, unitEl);
    const plus = h("button", { type: "button", "aria-label": ctx.t?.("morePeople") ?? "More people", text: "+" });
    stepper.append(minus, readout, plus);

    const heading = h("h4", { text: props.title ?? "Your shopping quantities" });
    const dl = h("dl", { class: "iui-quantities" });
    const rowCells: { dd: HTMLElement; row: QtyRow }[] = [];
    for (const row of props.rows) {
      const div = h("div");
      const dd = h("dd");
      div.append(h("dt", { text: row.name }), dd);
      dl.append(div);
      rowCells.push({ dd, row });
    }

    const format = (row: QtyRow, guests: number) => {
      const v = row.per * guests;
      const dec = row.decimals ?? 0;
      const text = dec ? v.toFixed(dec) : String(Math.round(v));
      return `${text} ${row.unit}`.trim();
    };

    const refresh = () => {
      setText(strong, String(n));
      for (const { dd, row } of rowCells) setText(dd, format(row, n));
    };

    minus.addEventListener("click", () => {
      n = Math.max(min, n - 1);
      refresh();
      ctx.emit?.("change", { value: n });
    });
    plus.addEventListener("click", () => {
      n = Math.min(max, n + 1);
      refresh();
      ctx.emit?.("change", { value: n });
    });

    card.append(stepper, heading, dl);
    if (props.note) card.append(h("p", { class: "iui-muted", text: props.note }));

    if (props.copyLabel) {
      const copy = h("button", { type: "button", class: "iui-pill", text: props.copyLabel });
      const status = h("span", { class: "iui-muted", role: "status" });
      copy.addEventListener("click", async () => {
        const lines = rowCells.map(
          ({ row }) => `${row.name}: ${format(row, n)}`,
        );
        const text = `Shopping list (${n} ${props.unit.toLowerCase()})\n${lines.join("\n")}`;
        try {
          await navigator.clipboard.writeText(text);
          setText(status, "Copied");
          ctx.emit?.("copy", { text });
        } catch {
          setText(status, "Copy failed");
        }
        setTimeout(() => setText(status, ""), 1600);
      });
      card.append(copy, status);
    }
    el.append(card);
    refresh();
  },
);

defineBlock(
  "tabs",
  (el, props: { items: string[]; panels: Record<string, string>; select?: string }, ctx: Ctx) => {
    const items = Array.isArray(props.items) ? props.items : [];
    const panels = props.panels && typeof props.panels === "object" ? props.panels : {};
    const key = blockKey(el);
    const panelId = `iui-tabs-${key}-panel`;
    const wrap = h("div", { class: "iui-tabpanel" });
    const bar = h("div", { class: "iui-tabs", role: "tablist" });
    const body = h("div", {
      class: "iui-tab-body",
      id: panelId,
      role: "tabpanel",
      tabindex: "0",
    });
    const buttons: HTMLButtonElement[] = [];

    function selectIndex(index: number, focus = false, notify = true) {
      const name = items[index];
      if (name === undefined) return;
      buttons.forEach((btn, i) => {
        const on = i === index;
        btn.setAttribute("aria-selected", String(on));
        btn.tabIndex = on ? 0 : -1;
      });
      const selected = buttons[index];
      if (!selected) return;
      body.setAttribute("aria-labelledby", selected.id);
      const para = h("p");
      para.append(renderInline(typeof panels[name] === "string" ? panels[name] : ""));
      body.replaceChildren(para);
      if (focus) selected.focus();
      if (notify) ctx.emit?.("select", { value: name });
    }

    items.forEach((name, i) => {
      const btn = h("button", {
        class: "iui-tab",
        type: "button",
        role: "tab",
        id: `iui-tabs-${key}-tab-${i}`,
        text: name,
        "aria-selected": "false",
        "aria-controls": panelId,
        tabindex: "-1",
      }) as HTMLButtonElement;
      btn.addEventListener("click", () => selectIndex(i));
      btn.addEventListener("keydown", (event) => {
        let next = i;
        if (event.key === "ArrowRight") next = (i + 1) % items.length;
        else if (event.key === "ArrowLeft") next = (i - 1 + items.length) % items.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = items.length - 1;
        else return;
        event.preventDefault();
        selectIndex(next, true);
      });
      buttons.push(btn);
      bar.append(btn);
    });

    wrap.append(bar, body);
    el.append(wrap);
    const initial = props.select && items.includes(props.select) ? items.indexOf(props.select) : 0;
    selectIndex(initial, false, false);
  },
);

// Tiles take an arbitrary host/model background, so the ink cannot come
// from the active theme. Pick whichever fixed ink contrasts more with the
// actual color, measured through the browser's own color parser.
function inkForSurface(background: string): string {
  try {
    const probe = document.createElement("span");
    probe.style.color = background;
    probe.style.display = "none";
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    const match = /^rgba?\(([^)]+)\)$/.exec(resolved);
    if (!match) return "var(--iui-ink-on-light-surface)";
    const channels = (match[1] ?? "").split(/[\s,/]+/).filter(Boolean).map(Number);
    const [r = 0, g = 0, b = 0] = channels;
    const channel = (value: number) => {
      const x = value / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    const surface = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    const darkInk = 0.0116; // #17181b
    const lightInk = 0.949; // #f8f9fa
    const contrastWith = (ink: number) => (Math.max(surface, ink) + 0.05) / (Math.min(surface, ink) + 0.05);
    return contrastWith(darkInk) >= contrastWith(lightInk)
      ? "var(--iui-ink-on-light-surface)"
      : "var(--iui-ink-on-dark-surface)";
  } catch {
    return "var(--iui-ink-on-light-surface)";
  }
}

defineBlock(
  "tiles",
  (
    el,
    props: {
      title: string;
      sub?: string;
      cols?: number;
      tiles: { bg: string; icon?: string; label: string; sub?: string }[];
      footer?: string;
      arrow?: boolean;
    },
  ) => {
    const card = h("div", { class: "iui-plan" });
    card.append(h("div", { class: "iui-plan-title", text: props.title }));
    if (props.sub) card.append(h("div", { class: "iui-plan-sub", text: props.sub }));
    const grid = h("div", { class: "iui-tile-grid" });
    grid.style.gridTemplateColumns = `repeat(${props.cols ?? 2}, minmax(0,1fr))`;
    for (const t of props.tiles) {
      const tile = h("div", { class: "iui-tile2" });
      const background = safeColor(t.bg);
      tile.style.background = background;
      tile.style.color = inkForSurface(background);
      if (t.icon) tile.append(h("div", { class: "ic", html: sanitizeSvgIcon(t.icon) }));
      tile.append(h("div", { class: "t", text: t.label }));
      if (t.sub) tile.append(h("div", { class: "s", text: t.sub }));
      grid.append(tile);
    }
    card.append(grid);
    if (props.arrow) card.append(h("div", { class: "iui-plan-arrow", html: "&#8595;" }));
    if (props.footer) card.append(h("div", { class: "iui-plan-foot", text: props.footer }));
    el.append(card);
  },
);
