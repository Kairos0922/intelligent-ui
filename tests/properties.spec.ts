import { expect, test } from "@playwright/test";

test("property rows render label and value pairs with tone dots and inline markdown", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({
      container: document.body,
      theme: "light",
      animate: false,
    });
    ui.apply([
      {
        t: "comp",
        id: "trip-details",
        type: "properties",
        props: {
          eyebrow: "BOOKING",
          title: "Trip details",
          sub: "Host-confirmed facts",
          items: [
            { label: "Status", value: "Confirmed", tone: "success", note: "Paid on 2 May" },
            { label: "Reference", value: "`X7K2Q9`" },
            { label: "Total", value: "**€840**" },
            { label: "Link", value: "[Itinerary](https://example.com/trip)" },
            { label: "Unsafe", value: "[Bad](javascript:alert(1))" },
            { label: "Escape", value: "<img src=x onerror=alert(1)>" },
            { label: "Ignored", value: "", tone: "danger" },
          ],
          caption: "Updated from host data.",
        },
      },
      { t: "set", id: "trip-details", path: "title", v: "Updated details" },
      { t: "done" },
    ] as never);
  });

  const block = page.locator('[data-block="properties"]');
  await expect(block.locator(".iui-panel-title")).toHaveText("Updated details");
  const rows = block.locator(".iui-property-row");
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0).locator("dt")).toHaveText("Status");
  await expect(rows.nth(0).locator("dd")).toContainText("Confirmed");
  await expect(rows.nth(0).locator(".iui-property-note")).toHaveText("Paid on 2 May");
  await expect(rows.nth(0)).toHaveAttribute("data-tone", "success");
  await expect(rows.nth(0).locator(".iui-property-dot")).toHaveCount(1);
  await expect(rows.nth(1).locator("code")).toHaveText("X7K2Q9");
  await expect(rows.nth(2).locator("strong")).toHaveText("€840");
  await expect(rows.nth(3).locator("a")).toHaveAttribute("href", "https://example.com/trip");
  await expect(rows.nth(4).locator("a")).toHaveCount(0);
  await expect(rows.nth(5).locator("img")).toHaveCount(0);
  await expect(block.locator(".iui-panel-footnote")).toHaveText("Updated from host data.");
  await expect(block.locator("button")).toHaveCount(0);
});
