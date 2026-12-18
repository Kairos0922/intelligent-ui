import { expect, test, type Page } from "@playwright/test";
import type { Op } from "../packages/core/dist-lib/index.js";

async function render(page: Page, ops: Op[]) {
  await page.goto("/");
  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({ container: document.body, theme: "light", animate: false });
    ui.apply(appliedOps);
  }, ops);
}

test("mixed markdown label and bullet list renders a real list", async ({ page }) => {
  await render(page, [
    { t: "p", lvl: 0, id: "summary" },
    { t: "md", v: "**Key numbers**" },
    { t: "md", v: "\n- Total budget: **¥3,000**\n- Trip length: **3 days 2 nights**" },
    { t: "done" },
  ]);
  const prose = page.locator(".iui-prose");
  await expect(prose.locator("p > strong").first()).toHaveText("Key numbers");
  await expect(prose.locator("p > ul > li")).toHaveText([
    "Total budget: ¥3,000",
    "Trip length: 3 days 2 nights",
  ]);
  await expect(prose.locator("li strong").first()).toHaveText("¥3,000");
  expect(await prose.textContent()).not.toContain("- Total budget");
});

test("mixed ordered list and trailing text keep their order", async ({ page }) => {
  await render(page, [
    { t: "p", lvl: 0 },
    { t: "md", v: "**Steps**\n1. Book the hotel\n2. Reserve tickets\nKeep both confirmations." },
    { t: "done" },
  ]);
  const prose = page.locator(".iui-prose");
  await expect(prose.locator("p > ol > li")).toHaveText([
    "Book the hotel",
    "Reserve tickets",
  ]);
  await expect(prose.locator("p")).toContainText("Keep both confirmations.");
  expect(await prose.textContent()).not.toContain("1. Book the hotel");
});

test("heading paragraphs with list lines render one heading and real lists", async ({ page }) => {
  await render(page, [
    {
      t: "answer",
      schemaVersion: "1.0",
      locale: "en-US",
      timeZone: "UTC",
      slots: { conclusion: { kind: "op", id: "why" } },
    },
    { t: "p", lvl: 2, id: "why" },
    { t: "md", v: "**Why it fills up**\n- First **reason**\n- Second reason" },
    { t: "md", v: "\n1. First step\n2. Second step\nClosing note." },
    { t: "done" },
  ]);
  const section = page.locator(".iui-prose > .iui-md-section");
  await expect(section).toHaveCount(1);
  await expect(section).toHaveAttribute("data-iui-slot", "conclusion");
  await expect(section).toHaveAttribute("data-iui-slot-id", "why");
  await expect(section.locator("> h2")).toHaveText("Why it fills up");
  await expect(section.locator("> ul > li")).toHaveText(["First reason", "Second reason"]);
  await expect(section.locator("> ol > li")).toHaveText(["First step", "Second step"]);
  await expect(section.locator("> p")).toHaveText("Closing note.");
  const text = await section.textContent();
  expect(text).not.toContain("- First reason");
  expect(text).not.toContain("1. First step");
});
