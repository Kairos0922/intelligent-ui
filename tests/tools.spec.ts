import { expect, test } from "@playwright/test";
import type { Op } from "../packages/core/dist-lib/index.js";

test("P9-08 formula shows assumptions with the result", async ({ page }) => {
  await page.goto("/");
  const ops: Op[] = [
    {
      t: "comp",
      id: "f1",
      type: "formula",
      props: {
        title: "Savings",
        expression: "200 × 12 × 20 at 5%",
        result: "€82,207",
        assumptions: ["5% annual return, before tax", "€200 every month for 20 years"],
      },
    },
    { t: "done" },
  ];
  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({ container: document.body, theme: "light", animate: false });
    ui.apply(appliedOps);
  }, ops);
  await expect(page.locator("[data-iui-assumptions]")).toBeVisible();
  await expect(page.getByText("5% annual return, before tax")).toBeVisible();
  await expect(page.getByText("€82,207")).toBeVisible();
});

test("P9-08 calculator recomputes quantities by code, not by model text", async ({ page }) => {
  await page.goto("/");
  const ops: Op[] = [
    {
      t: "comp",
      id: "c1",
      type: "calculator",
      props: {
        label: "Guests",
        unit: "people",
        value: 2,
        rows: [{ name: "Milk", per: 0.5, unit: "L", decimals: 1 }],
      },
    },
    { t: "done" },
  ];
  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({ container: document.body, theme: "light", animate: false });
    ui.apply(appliedOps);
  }, ops);
  await expect(page.getByText("1.0 L")).toBeVisible();
  await page.getByRole("button", { name: "More people" }).click();
  await expect(page.getByText("1.5 L")).toBeVisible();
});
