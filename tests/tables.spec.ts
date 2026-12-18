import { expect, test, type Page } from "@playwright/test";
import type { Op } from "../packages/core/dist-lib/index.js";

const OPS: Op[] = [
  { t: "p", lvl: 0 },
  { t: "md", v: "The disk is mostly build caches. The largest recoverable item is the VM image." },
  {
    t: "table",
    head: ["Path", "Size", "What is inside", "Action"],
    rows: [
      [
        "~/.colima/_lima/_disks/colima/datadisk",
        "72 GB",
        "Colima VM disk image. The VM uses 30.4 GB; ClickHouse data 18.7 GB, logs 1.9 GB, unused Playwright images 7.3 GB, other images about 2.2 GB. About 42 GB was deleted but the sparse file has not returned to macOS.",
        "Delete Playwright images; rebuild the VM to recover tens of GB.",
      ],
      [
        "~/Library/Application Support",
        "15 GB",
        "KairosWorkbench 6.0 GB (46 service copies 3.1 GB + 15 daily backups 1.4 GB + venv 1.3 GB); Quark 5.1 GB (video cache 2 GB + update package 1 GB + agent 1.1 GB); Google 0.8 GB; Vimpo 0.7 GB.",
        "Delete old backups and service copies; keep Quark's own cache.",
      ],
      [
        "~/WorkBuddy/2026-12-02-07-06-28/render",
        "12 GB",
        "Render intermediates from December 2: v4-frames 4.1 GB, v3-frames 4.1 GB, frames 1.3 GB, frames-v2 1.3 GB, v2-frames 0.7 GB; final output only about 72 MB.",
        "Delete intermediates; about 11.4 GB.",
      ],
    ],
  },
  {
    t: "table",
    head: ["Item", "Cost"],
    rows: [
      ["Rent", "$2,000"],
      ["Food", "$800"],
    ],
  },
  { t: "done" },
];

async function render(page: Page) {
  await page.goto("/");
  await page.addStyleTag({ content: "body { max-width: none; padding: 0; }" });
  await page.evaluate(async (ops) => {
    const { createIntelligentUI } = await import("/src/sdk/index.ts");
    const ui = createIntelligentUI({ container: document.body, theme: "light", animate: false });
    ui.apply(ops);
  }, OPS);
}

async function overflow(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
}

test("long tables keep words intact, align only numeric columns and stack in a narrow host", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 1000 });
  await render(page);

  const wrappers = page.locator(".iui-table-wrap");
  await expect(wrappers).toHaveCount(2);
  const long = wrappers.nth(0);
  const short = wrappers.nth(1);
  await expect(long).toHaveAttribute("data-long", "true");
  await expect(short).not.toHaveAttribute("data-long", "true");

  const wideDisplay = await long.locator("table").evaluate((el) => getComputedStyle(el).display);
  expect(wideDisplay).toBe("table");

  const alignments = await long
    .locator("tbody tr")
    .first()
    .locator("td")
    .evaluateAll((cells) => cells.map((cell) => getComputedStyle(cell).textAlign));
  expect(alignments).toEqual(["left", "right", "left", "left"]);

  const headAlignments = await long
    .locator("thead th")
    .evaluateAll((cells) => cells.map((cell) => getComputedStyle(cell).textAlign));
  expect(headAlignments).toEqual(["left", "right", "left", "left"]);

  const wraps = await long
    .locator("tbody tr")
    .first()
    .locator("td")
    .evaluateAll((cells) => cells.map((cell) => getComputedStyle(cell).overflowWrap));
  expect(wraps).toEqual(["break-word", "break-word", "break-word", "break-word"]);

  const wideOverflow = await overflow(page, ".iui-table-wrap");
  expect(wideOverflow.scrollWidth).toBeLessThanOrEqual(wideOverflow.clientWidth + 1);

  await page.setViewportSize({ width: 640, height: 1000 });
  await page.waitForTimeout(80);

  const narrowDisplay = await long.locator("table").evaluate((el) => getComputedStyle(el).display);
  expect(narrowDisplay).toBe("block");
  const cellDisplay = await long
    .locator("tbody td")
    .first()
    .evaluate((el) => getComputedStyle(el).display);
  expect(cellDisplay).toBe("grid");
  await expect(long.locator("tbody td").first()).toHaveAttribute("data-label", "Path");
  const label = await long
    .locator("tbody td")
    .first()
    .evaluate((el) => getComputedStyle(el, "::before").content);
  expect(label).toContain("Path");
  const narrowAlign = await long
    .locator("tbody td")
    .nth(1)
    .evaluate((el) => getComputedStyle(el).textAlign);
  expect(narrowAlign).toBe("left");

  expect(await short.locator("table").evaluate((el) => getComputedStyle(el).display)).toBe(
    "table",
  );
  const narrowOverflow = await overflow(page, ".iui-table-wrap");
  expect(narrowOverflow.scrollWidth).toBeLessThanOrEqual(narrowOverflow.clientWidth + 1);
});
