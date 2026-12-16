import { expect, test } from "@playwright/test";
import { BLOCK_CATALOG } from "../packages/core/dist-lib/agent.js";
import { mountBlock } from "./block-samples.js";

// P9-37 visual regression: one screenshot baseline per catalog block in
// light and dark, plus a selected-state shot for interactive blocks.
// Baselines are generated on Linux (the CI platform) inside Docker:
//   docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.65.0-noble \
//     bash -c "npm ci && npm run build && npx playwright test tests/visual.spec.ts --update-snapshots"
// Pixel budget stays tight; font rendering is the main cross-tool variance.

const SELECTED_ACTIONS = new Set(["form", "filterBar", "tabs", "checklist", "packing", "calendar"]);

async function applySelectedAction(page: import("@playwright/test").Page, kind: string) {
  // Selected snapshots capture the settled state. Disable transitions so a
  // loaded CI runner cannot catch a control between its old and new paint.
  await page.addStyleTag({
    content: "*, *::before, *::after { transition: none !important; animation: none !important; }",
  });
  return page.evaluate((actionKind) => {
    switch (actionKind) {
      case "form":
        document.querySelectorAll('.iui-form fieldset input[type="radio"]')[1]?.click();
        break;
      case "filterBar": {
        const input = document.querySelector<HTMLInputElement>(".iui-filterbar input");
        if (input) {
          input.value = "West Lake";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        const select = document.querySelector<HTMLSelectElement>(".iui-filterbar select");
        if (select && select.options.length > 1) {
          select.selectedIndex = 1;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
        break;
      }
      case "tabs":
        document.querySelectorAll(".iui-tab")[1]?.click();
        break;
      case "checklist":
        document.querySelector<HTMLInputElement>(".iui-checklist-item input")?.click();
        break;
      case "packing":
        document.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
        break;
      case "calendar":
        document.querySelector('[data-date="2026-10-20"]')?.click();
        break;
    }
  }, kind);
}



for (const block of BLOCK_CATALOG) {
  test(`visual ${block.type} light`, async ({ page }) => {
    await mountBlock(page, block.type, "light");
    const el = page.locator(`[data-block="${block.type}"]`).first();
    await expect(el).toBeVisible();
    await expect(el).toHaveScreenshot(`${block.type}-light.png`, {
      animations: "disabled",
      maxDiffPixelRatio: block.type === "pass" || block.type === "calendar" ? 0.05 : 0.02,
    });
  });
  test(`visual ${block.type} dark`, async ({ page }) => {
    await mountBlock(page, block.type, "dark");
    const el = page.locator(`[data-block="${block.type}"]`).first();
    await expect(el).toBeVisible();
    await expect(el).toHaveScreenshot(`${block.type}-dark.png`, {
      animations: "disabled",
      maxDiffPixelRatio: block.type === "pass" || block.type === "calendar" ? 0.05 : 0.02,
    });
  });
  const selected = SELECTED_ACTIONS.has(block.type);
  if (selected) {
    test(`visual ${block.type} selected`, async ({ page }) => {
      await mountBlock(page, block.type, "light");
      await applySelectedAction(page, block.type);
      if (block.type === "filterBar") {
        const form = page.locator(".iui-filterbar");
        await expect(form.locator("input")).toHaveValue("West Lake");
        await expect(form.locator("select").first()).toHaveValue("Lakeside");
        await expect(form.locator(".iui-filter-clear")).toBeEnabled();
      }
      await page.waitForTimeout(150);
      const el = page.locator(`[data-block="${block.type}"]`).first();
      await expect(el).toBeVisible();
      // Cross-architecture font raster differs most on this dense selected row.
      // Keep a tight budget while the DOM assertions above check the state.
      const ratio = block.type === "calendar" ? 0.05 : block.type === "filterBar" ? 0.03 : 0.02;
      await expect(el).toHaveScreenshot(`${block.type}-selected.png`, {
        animations: "disabled",
        maxDiffPixelRatio: ratio,
      });
    });
  }
}
