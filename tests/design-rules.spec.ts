import { expect, test, type Page } from "@playwright/test";
import { mountBlock } from "./block-samples.js";

// P9-58 design contract. The stylesheet audit counts declarations, this
// check measures the painted default: the primary action is the signal
// color, its shape is a pill, it confirms a press, it exposes a keyboard
// ring, and reduced motion removes the transition.

type Rgba = { r: number; g: number; b: number; a: number };

function parseColor(value: string): Rgba {
  const text = value.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const n = Number.parseInt(hex[1], 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (rgb) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
  }
  throw new Error(`cannot parse color ${value}`);
}

function luminance(c: Rgba): number {
  const channel = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

function contrast(a: Rgba, b: Rgba): number {
  const [la, lb] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (la + 0.05) / (lb + 0.05);
}

async function ctaMetrics(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector(".iui-theme") as HTMLElement;
    const cta = document.querySelector(".iui-form .iui-cta") as HTMLElement;
    const style = getComputedStyle(cta);
    return {
      accent: getComputedStyle(root).getPropertyValue("--iui-accent").trim(),
      background: style.backgroundColor,
      color: style.color,
      radius: Number.parseFloat(style.borderRadius),
      height: cta.getBoundingClientRect().height,
      transition: style.transitionDuration,
      transform: style.transform,
      scale: style.scale,
      outline: styles(cta),
    };
    function styles(el: HTMLElement) {
      const s = getComputedStyle(el);
      return { style: s.outlineStyle, width: Number.parseFloat(s.outlineWidth) };
    }
  });
}

test("design rules: signal action, pill shape, press and focus", async ({ page }) => {
  await mountBlock(page, "form", "light");
  const light = await ctaMetrics(page);
  const accent = parseColor(light.accent);
  const background = parseColor(light.background);
  const ink = parseColor(light.color);

  expect(light.radius).toBeGreaterThanOrEqual(20);
  expect(light.height).toBeGreaterThanOrEqual(44);
  expect(background).toEqual({ ...accent, a: 1 });
  expect(contrast(ink, background)).toBeGreaterThanOrEqual(4.5);
  expect(light.transition).not.toBe("0s");

  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  const { root } = await session.send("DOM.getDocument");
  const { nodeId } = await session.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: ".iui-form .iui-cta",
  });
  await session.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active", "focus-visible"] });
  await page.waitForTimeout(180);
  const forced = await ctaMetrics(page);
  expect(forced.scale).toBe("0.98");
  expect(forced.outline.style).not.toBe("none");
  expect(forced.outline.width).toBeGreaterThanOrEqual(2);

  await mountBlock(page, "tabs", "light");
  const selected = await page.evaluate(() => {
    const root = document.querySelector(".iui-theme") as HTMLElement;
    const tab = document.querySelector(".iui-tab[aria-selected='true']") as HTMLElement;
    return {
      accent: getComputedStyle(root).getPropertyValue("--iui-accent").trim(),
      background: getComputedStyle(tab).backgroundColor,
    };
  });
  expect(parseColor(selected.background)).toEqual({ ...parseColor(selected.accent), a: 1 });

  await page.emulateMedia({ reducedMotion: "reduce" });
  await mountBlock(page, "form", "light");
  const reduced = await ctaMetrics(page);
  expect(Number.parseFloat(reduced.transition)).toBeLessThan(0.001);
});
