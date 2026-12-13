import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BLOCK_CATALOG } from "../packages/core/dist-lib/agent.js";
import { mountBlock } from "./block-samples.js";

// P9-57 rendered quality audit. The stylesheet audit (audit-visual.mjs) checks
// source declarations; this spec checks what the browser actually paints:
// every visible text run's real foreground/background contrast, interactive
// hit areas, and horizontal overflow, per block and per theme.
//
// Results are written to test-results/rendered-audit.json so a run produces
// reviewable data, and the assertions fail the suite when a class regresses.

type Violation = {
  kind: "contrast" | "target" | "overflow";
  block: string;
  theme: string;
  detail: string;
};

const MIN_TARGET = 40;

test("rendered quality audit: contrast, targets and overflow", async ({ page }) => {
  test.setTimeout(180_000);
  const violations: Violation[] = [];
  const summary: Record<string, { contrastRuns: number; minTarget: number | null; overflow: number }> = {};

  for (const block of BLOCK_CATALOG) {
    for (const theme of ["light", "dark"] as const) {
      await mountBlock(page, block.type, theme);
      const result = await page.evaluate(
        ({ blockType, minTarget }) => {
          type RGBA = { r: number; g: number; b: number; a: number };
          const out = {
            contrast: [] as Array<{ text: string; where: string; ratio: number; threshold: number; fg: string; bg: string }>,
            targets: [] as Array<{ where: string; w: number; h: number }>,
            overflow: 0,
            contrastRuns: 0,
            minTarget: 9999,
          };

          function parse(value: string): RGBA | null {
            const text = value.trim();
            if (text === "transparent" || text === "none") return { r: 0, g: 0, b: 0, a: 0 };
            let match = /^rgba?\(([^)]+)\)$/i.exec(text);
            if (match) {
              const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
              if (parts.length < 3) return null;
              return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
            }
            match = /^color\(srgb\s+([^)]+)\)$/i.exec(text);
            if (match) {
              const parts = match[1].split(/[\s/]+/).filter(Boolean).map(Number);
              if (parts.length < 3) return null;
              return {
                r: parts[0] * 255,
                g: parts[1] * 255,
                b: parts[2] * 255,
                a: parts.length > 3 ? parts[3] : 1,
              };
            }
            return null;
          }

          function over(top: RGBA, bottom: RGBA): RGBA {
            const a = top.a + bottom.a * (1 - top.a);
            if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
            return {
              r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a,
              g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a,
              b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a,
              a,
            };
          }

          function luminance(c: RGBA): number {
            const channel = (v: number) => {
              const x = v / 255;
              return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
            };
            return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
          }

          function ratio(a: RGBA, b: RGBA): number {
            const la = luminance(a);
            const lb = luminance(b);
            return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
          }

          function backgroundOf(el: Element): RGBA {
            const layers: RGBA[] = [];
            let node: Element | null = el;
            while (node) {
              const color = parse(getComputedStyle(node).backgroundColor);
              if (color && color.a > 0) {
                layers.push(color);
                if (color.a >= 1) break;
              }
              node = node.parentElement;
            }
            let result: RGBA = { r: 255, g: 255, b: 255, a: 1 };
            for (const layer of layers.reverse()) result = over(layer, result);
            return result;
          }

          function opacityOf(el: Element): number {
            let value = 1;
            let node: Element | null = el;
            while (node && node !== document.documentElement) {
              value *= Number(getComputedStyle(node).opacity ?? 1);
              node = node.parentElement;
            }
            return value;
          }

          const root = document.querySelector(`[data-block="${blockType}"]`);
          if (!root) return out;

          // Horizontal overflow of the block root, ignoring intentional
          // inner scroll containers.
          out.overflow = Math.max(0, root.scrollWidth - root.clientWidth);

          const skip = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "OPTION"]);
          const all = [...root.querySelectorAll("*")];
          for (const el of all) {
            if (skip.has(el.tagName)) continue;
            if (el.closest('[aria-hidden="true"], [hidden]')) continue;
            const hasText = [...el.childNodes].some(
              (node) => node.nodeType === 3 && (node.textContent ?? "").trim().length > 0,
            );
            if (!hasText) continue;
            const style = getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden") continue;
            const rect = el.getBoundingClientRect();
            if (rect.width <= 1 || rect.height <= 1) continue;
            const fg = parse(style.color);
            const bg = backgroundOf(el);
            if (!fg) continue;
            const size = Number.parseFloat(style.fontSize);
            const weight = Number.parseInt(style.fontWeight, 10) || 400;
            const large = size >= 24 || (size >= 18.66 && weight >= 700);
            const threshold = large ? 3 : 4.5;
            const alpha = fg.a * opacityOf(el);
            const painted = over({ ...fg, a: alpha }, bg);
            const value = ratio(painted, bg);
            out.contrastRuns++;
            if (value + 0.01 < threshold) {
              const label = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 50);
              out.contrast.push({
                text: label,
                where: `${el.tagName.toLowerCase()}.${String(el.className).split(" ").filter(Boolean).join(".")}`,
                ratio: Number(value.toFixed(2)),
                threshold,
                fg: style.color,
                bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
              });
            }
          }

          const controls = [
            ...root.querySelectorAll(
              'button, input, select, textarea, [role="button"], [role="tab"], [role="radio"], [role="checkbox"]',
            ),
          ];
          for (const control of controls) {
            if (control.matches(":disabled, [aria-disabled='true']")) continue;
            const type = control.getAttribute("type");
            if (type === "hidden") continue;
            let target: Element = control;
            if (control instanceof HTMLInputElement && (type === "checkbox" || type === "radio")) {
              const label =
                (control.id && root.querySelector(`label[for="${CSS.escape(control.id)}"]`)) ??
                control.closest("label");
              if (label) target = label;
              else continue;
            }
            const style = getComputedStyle(target);
            if (style.display === "none" || style.visibility === "hidden") continue;
            const rect = target.getBoundingClientRect();
            if (rect.width <= 1 || rect.height <= 1) continue;
            const size = Math.min(rect.width, rect.height);
            out.minTarget = Math.min(out.minTarget, Math.round(size));
            if (size + 0.5 < minTarget) {
              const label =
                (target.getAttribute("aria-label") ?? target.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
              out.targets.push({
                where: label || target.tagName.toLowerCase(),
                w: Math.round(rect.width),
                h: Math.round(rect.height),
              });
            }
          }

          return out;
        },
        { blockType: block.type, minTarget: MIN_TARGET },
      );

      for (const failure of result.contrast) {
        violations.push({
          kind: "contrast",
          block: block.type,
          theme,
          detail: `"${failure.text}" in ${failure.where}: ${failure.ratio}:1 (needs ${failure.threshold}:1, fg ${failure.fg} on ${failure.bg})`,
        });
      }
      for (const failure of result.targets) {
        violations.push({
          kind: "target",
          block: block.type,
          theme,
          detail: `"${failure.where}" is ${failure.w}x${failure.h} (needs ${MIN_TARGET}px)`,
        });
      }
      if (result.overflow > 0) {
        violations.push({ kind: "overflow", block: block.type, theme, detail: `${result.overflow}px horizontal overflow` });
      }
      summary[`${block.type}-${theme}`] = {
        contrastRuns: result.contrastRuns,
        minTarget: result.minTarget === 9999 ? null : result.minTarget,
        overflow: result.overflow,
      };
    }
  }

  mkdirSync("test-results", { recursive: true });
  writeFileSync(
    "test-results/rendered-audit.json",
    `${JSON.stringify({ minTarget: MIN_TARGET, summary, violations }, null, 2)}\n`,
  );

  const byKind = {
    contrast: violations.filter((item) => item.kind === "contrast").length,
    target: violations.filter((item) => item.kind === "target").length,
    overflow: violations.filter((item) => item.kind === "overflow").length,
  };
  console.log(
    `rendered audit: ${Object.keys(summary).length} block/theme pairs, ${byKind.contrast} contrast, ${byKind.target} target, ${byKind.overflow} overflow`,
  );
  expect({
    contrast: byKind.contrast,
    target: byKind.target,
    overflow: byKind.overflow,
  }).toEqual({ contrast: 0, target: 0, overflow: 0 });
});
