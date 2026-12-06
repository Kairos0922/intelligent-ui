import { expect, test } from "@playwright/test";
import type { Op } from "../packages/core/dist-lib/index.js";

test("P9-07 text stands alone first and blocks reserve height while streaming", async ({ page }) => {
  await page.goto("/");
  const ops: Op[] = [
    { t: "p", lvl: 0 },
    { t: "md", v: "Standalone intro text that answers without any block." },
    {
      t: "comp",
      id: "c1",
      type: "chart",
      props: {
        title: "Trend",
        series: [{ name: "A", values: [1, 2, 3] }],
        labels: ["Jan", "Feb", "Mar"],
      },
    },
    { t: "done" },
  ];

  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({
      container: document.body,
      theme: "light",
      animate: false,
    });
    ui.apply(appliedOps);
  }, ops);

  await expect(page.getByText("Standalone intro text")).toBeVisible();
  const reserved = page.locator("[data-iui-reserve]");
  await expect(reserved).toHaveCount(1);
  await expect(reserved).toHaveAttribute("data-iui-reserve", "240");
  const minHeight = await reserved.evaluate((el) => (el as HTMLElement).style.minHeight);
  expect(minHeight).toBe("240px");
});
