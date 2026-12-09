import { expect, test } from "@playwright/test";
import type { Op } from "../packages/core/dist-lib/index.js";

const OPS: Op[] = [
  { t: "md", v: "Intro text." },
  {
    t: "comp",
    id: "f1",
    type: "figure",
    props: { img: "https://cdn.example.com/bike.jpg", alt: "Bike", caption: "A bike" },
  },
  {
    t: "comp",
    id: "c1",
    type: "chart",
    props: { title: "Trend", series: [{ name: "A", values: [1, 2] }], labels: ["Jan", "Feb"] },
  },
  { t: "done" },
];

async function render(page: import("@playwright/test").Page, density: string) {
  await page.goto("/");
  await page.evaluate(
    async ([ops, d]) => {
      const mod = await import("/src/sdk/index.ts");
      const ui = mod.createIntelligentUI({
        container: document.body,
        theme: "light",
        animate: false,
        visualDensity: d,
      } as never);
      ui.apply(ops as never);
    },
    [OPS, density] as never,
  );
}

test("P9-10 rich density mounts media and chart", async ({ page }) => {
  await render(page, "rich");
  await expect(page.locator("figure img, figure .iui-img-placeholder")).toHaveCount(1);
  await expect(page.locator("[data-iui-density='rich']")).toHaveCount(1);
});

test("P9-10 simple density replaces media with text but keeps chart", async ({ page }) => {
  await render(page, "simple");
  await expect(page.locator("figure img")).toHaveCount(0);
  await expect(page.locator("[data-iui-density-fallback='figure']")).toBeVisible();
  await expect(page.locator("[data-iui-reserve='240']")).toHaveCount(1);
});

test("P9-10 text density replaces every block, intro text still complete", async ({ page }) => {
  await render(page, "text");
  await expect(page.getByText("Intro text.")).toBeVisible();
  await expect(page.locator("[data-iui-density-fallback]")).toHaveCount(2);
  await expect(page.locator("figure img")).toHaveCount(0);
});
