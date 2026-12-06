import { expect, test } from "@playwright/test";
import type { Op } from "../packages/core/dist-lib/index.js";

async function render(page: import("@playwright/test").Page, ops: Op[]) {
  await page.goto("/");
  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({ container: document.body, theme: "light", animate: false });
    ui.apply(appliedOps);
  }, ops);
}

test("P9-09 remote figure image carries source domain chip", async ({ page }) => {
  await render(page, [
    {
      t: "comp",
      id: "f1",
      type: "figure",
      props: { img: "https://cdn.example.com/photos/bike.jpg", alt: "Bike", caption: "A bike" },
    },
    { t: "done" },
  ]);
  await expect(page.locator("[data-iui-source='cdn.example.com']")).toBeVisible();
  await expect(page.locator(".iui-source-chip")).toContainText("cdn.example.com");
});

test("P9-09 inline data image gets no source chip", async ({ page }) => {
  await render(page, [
    {
      t: "comp",
      id: "f2",
      type: "figure",
      props: { img: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", alt: "dot" },
    },
    { t: "done" },
  ]);
  await expect(page.locator(".iui-source-chip")).toHaveCount(0);
  await expect(page.locator("[data-iui-source]")).toHaveCount(0);
});
