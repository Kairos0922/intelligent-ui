import { expect, test } from "@playwright/test";
import type { IuiEvent } from "../packages/core/dist-lib/index.js";

test("filterBar submits query and filters on Enter and Search, and Clear resets", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    const events: IuiEvent[] = [];
    const ui = mod.createIntelligentUI({
      container: document.body,
      locale: "en-US",
      theme: "light",
      onEvent: (event: IuiEvent) => events.push(event),
    });
    ui.apply([
      {
        t: "comp",
        id: "filters",
        type: "filterBar",
        props: {
          searchLabel: "Search stays",
          placeholder: "City or stay",
          filters: [
            { id: "area", label: "Area", options: ["Old town", "Lakeside"] },
            { id: "budget", label: "Budget", options: ["Under €120", "€120–240"] },
          ],
          submitLabel: "Search",
          clearLabel: "Clear",
        },
      },
      { t: "done" },
    ] as never);
    (window as unknown as { __filterEvents: IuiEvent[] }).__filterEvents = events;
  });

  const search = page.getByRole("searchbox", { name: "Search stays" });
  const area = page.getByRole("combobox", { name: "Area" });
  const budget = page.getByRole("combobox", { name: "Budget" });
  const clear = page.getByRole("button", { name: "Clear", exact: true });
  const submit = page.getByRole("button", { name: "Search", exact: true });

  await expect(page.getByRole("search", { name: "Search and filters" })).toBeVisible();
  await expect(search).toHaveAttribute("placeholder", "City or stay");
  await expect(area).toHaveValue("Old town");
  await expect(budget).toHaveValue("Under €120");
  await expect(clear).toBeDisabled();

  await search.fill("West Lake");
  await area.selectOption("Lakeside");
  await expect(clear).toBeEnabled();
  await search.press("Enter");

  const afterEnter = await page.evaluate(() =>
    (window as unknown as { __filterEvents: IuiEvent[] }).__filterEvents,
  );
  expect(afterEnter.filter((event) => event.type === "block")).toEqual([
    {
      type: "block",
      answerId: expect.any(String),
      name: "filter",
      detail: {
        blockId: "filters",
        blockType: "filterBar",
        query: "West Lake",
        filters: { area: "Lakeside", budget: "Under €120" },
      },
    },
  ]);

  await submit.click();
  const afterSubmit = await page.evaluate(() =>
    (window as unknown as { __filterEvents: IuiEvent[] }).__filterEvents,
  );
  expect(afterSubmit.filter((event) => event.type === "block")).toHaveLength(2);

  await clear.click();
  await expect(search).toHaveValue("");
  await expect(area).toHaveValue("Old town");
  await expect(budget).toHaveValue("Under €120");
  await expect(clear).toBeDisabled();
  await expect(search).toBeFocused();
  const afterClear = await page.evaluate(() =>
    (window as unknown as { __filterEvents: IuiEvent[] }).__filterEvents,
  );
  expect(afterClear.filter((event) => event.type === "block").at(-1)).toMatchObject({
    name: "filter",
    detail: {
      blockId: "filters",
      blockType: "filterBar",
      query: "",
      filters: { area: "Old town", budget: "Under €120" },
    },
  });
});

test("filterBar uses localized chrome defaults", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({
      container: document.body,
      locale: "zh-CN",
      theme: "light",
    });
    ui.apply([
      {
        t: "comp",
        id: "filters",
        type: "filterBar",
        props: {
          filters: [{ id: "area", label: "区域", options: ["全部", "西湖"] }],
        },
      },
      { t: "done" },
    ] as never);
  });

  await expect(page.getByRole("search", { name: "搜索与筛选" })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "搜索" });
  await expect(search).toHaveAttribute("placeholder", "输入关键词");
  await expect(page.getByRole("button", { name: "搜索", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "清除", exact: true })).toBeDisabled();
});

test("filterBar Clear clears active initial values", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    const events: IuiEvent[] = [];
    const ui = mod.createIntelligentUI({
      container: document.body,
      locale: "en-US",
      theme: "light",
      onEvent: (event: IuiEvent) => events.push(event),
    });
    ui.apply([
      {
        t: "comp",
        id: "filters",
        type: "filterBar",
        props: {
          searchLabel: "Search stays",
          query: "West Lake",
          filters: [
            { id: "area", label: "Area", options: ["Old town", "Lakeside"], value: "Lakeside" },
          ],
        },
      },
      { t: "done" },
    ] as never);
    (window as unknown as { __filterEvents: IuiEvent[] }).__filterEvents = events;
  });

  const search = page.getByRole("searchbox", { name: "Search stays" });
  const area = page.getByRole("combobox", { name: "Area" });
  const clear = page.getByRole("button", { name: "Clear", exact: true });
  await expect(search).toHaveValue("West Lake");
  await expect(area).toHaveValue("Lakeside");
  await expect(clear).toBeEnabled();

  await clear.click();
  await expect(search).toHaveValue("");
  await expect(area).toHaveValue("Old town");
  await expect(clear).toBeDisabled();
  await expect(search).toBeFocused();
  const afterClear = await page.evaluate(() =>
    (window as unknown as { __filterEvents: IuiEvent[] }).__filterEvents,
  );
  expect(afterClear.filter((event) => event.type === "block").at(-1)).toMatchObject({
    name: "filter",
    detail: {
      blockId: "filters",
      blockType: "filterBar",
      query: "",
      filters: { area: "Old town" },
    },
  });
});
