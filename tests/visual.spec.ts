import { expect, test } from "@playwright/test";
import { BLOCK_CATALOG } from "../packages/core/dist-lib/agent.js";

// P9-37 visual regression: one screenshot baseline per catalog block in
// light and dark, plus a selected-state shot for interactive blocks.
// Baselines are generated on Linux (the CI platform) inside Docker:
//   docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.65.0-noble \
//     bash -c "npm ci && npm run build && npx playwright test tests/visual.spec.ts --update-snapshots"
// Pixel budget stays tight; font rendering is the main cross-tool variance.

const IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='200'%3E%3Crect width='320' height='200' fill='%23cfd8e3'/%3E%3C/svg%3E";

const SAMPLES: Record<string, unknown> = {
  collage: { images: [{ src: IMG, alt: "A" }, { src: IMG, alt: "B" }] },
  strip: { images: [{ src: IMG, alt: "A" }, { src: IMG, alt: "B" }, { src: IMG, alt: "C" }] },
  rtHero: { images: [{ src: IMG, alt: "Hero" }] },
  pair: { images: [{ src: IMG, alt: "A" }, { src: IMG, alt: "B" }] },
  figure: { img: IMG, alt: "Feature", caption: "A caption" },
  mediaRow: {
    items: [
      { img: IMG, title: "One", sub: "First" },
      { img: IMG, title: "Two", sub: "Second" },
    ],
  },
  chips: { items: ["Alpha", "Beta", "Gamma"] },
  card: { eyebrow: "NOTE", title: "Card title", body: "Body copy for the card." },
  chart: {
    title: "Weekly active agents",
    labels: ["Mon", "Tue", "Wed"],
    series: [{ name: "Agents", values: [12, 18, 15] }],
  },
  stats: {
    items: [
      { label: "Valid ops", value: "98.4%", change: "+2.1 pts", trend: "up" },
      { label: "Repair rate", value: "4.2%", change: "-1.3 pts", trend: "down" },
    ],
  },
  menu: { items: [{ img: IMG, title: "Dish one", body: "Tasty and quick." }] },
  outfitGrid: {
    items: [
      { img: IMG, title: "Look one", sub: "Casual" },
      { img: IMG, title: "Look two", sub: "Smart" },
    ],
  },
  dayList: {
    items: [
      { img: IMG, day: "Day 1", title: "Arrive", body: "Settle in and walk the old town.", sleep: "Sleep nearby" },
      { day: "Day 2", title: "Explore", body: "No photo this day." },
    ],
  },
  timeline: {
    title: "Roadmap",
    items: [
      { date: "2026-09-01", title: "MCP adapter", status: "done" },
      { date: "2026-10-25", title: "DSH adapter", status: "current", img: IMG },
    ],
  },
  pass: {
    pass: {
      kind: "boarding-pass",
      credentialId: "p1",
      issuer: { id: "test-issuer", name: "Test Air", keyId: "k1", algorithm: "Ed25519" },
      holder: { name: "Kairos" },
      bookingRef: "X7K2Q9",
      cabin: "Economy",
      flight: "MR 284",
      route: { from: { code: "AMS", city: "Amsterdam" }, to: { code: "LIS", city: "Lisbon" } },
      departAt: "2027-06-01T09:30:00+02:00",
      arriveAt: "2027-06-01T11:45:00+01:00",
      boardingAt: "2027-06-01T08:50:00+02:00",
      departTimeZone: "Europe/Amsterdam",
      arriveTimeZone: "Europe/Lisbon",
      terminal: "1",
      gate: "D7",
      seat: "14A",
      boardingGroup: "3",
      qr: { format: "iui-pass-v1", payload: "IUI1:p1:k1:D7" },
      validFrom: "2027-06-01T06:00:00+02:00",
      validUntil: "2027-06-01T17:00:00+01:00",
    },
  },
  taskList: {
    payload: {
      kind: "day-plan",
      version: "1.0",
      tasks: [
        { id: "t1", title: "Buy milk", status: "pending", deadlineAt: "2026-12-07T10:00:00.000Z" },
        { id: "t2", title: "Write report", status: "done", completedAt: "2026-12-07T09:00:00.000Z" },
      ],
    },
  },
  reminder: { reminder: { taskId: "t1", title: "Buy milk", reminderAt: "2026-12-07T09:00:00.000Z" } },
  calendar: {
    month: "2026-10",
    select: "2026-10-14",
    events: [{ date: "2026-10-14", title: "Design review", time: "09:30" }],
  },
  checklist: {
    title: "Prep",
    total: 2,
    items: [
      { time: "0:00", title: "One", detail: "first" },
      { time: "1:00", title: "Two", detail: "second" },
    ],
  },
  packing: {
    title: "Packing",
    total: 2,
    groups: [{ label: "Clothes", items: [{ text: "Shirt" }, { text: "Shoes", done: true }] }],
  },
  form: {
    fieldsets: [
      { legend: "Route · ¥80 · Scenic", options: ["Classic · ¥80 · Scenic", "Quiet · ¥40 · Local"] },
    ],
    cta: "Confirm",
  },
  calculator: {
    label: "People",
    unit: "people",
    value: 2,
    rows: [{ name: "Ticket", per: 30, unit: "EUR" }],
  },
  tabs: { items: ["One", "Two"], panels: { One: "First panel", Two: "Second panel" } },
  tiles: {
    title: "Options",
    tiles: [
      { bg: "#e8eef4", label: "Alpha", sub: "First" },
      { bg: "#eef4ea", label: "Beta", sub: "Second" },
    ],
  },
  map: {
    groups: [{ id: "all", label: "All" }],
    places: [{ id: "p1", name: "One", sub: "First", group: "all", x: 20, y: 30 }],
  },
  bike: {
    title: "Bike",
    tabs: ["All", "Frame"],
    panels: {
      All: { heading: "All systems", body: "Everything." },
      Frame: { heading: "Frame", body: "The frame." },
    },
  },
  steps: {
    title: "Setup",
    sub: "Three steps",
    caption: "Caption",
    steps: [
      {
        title: "Install",
        find: "npm",
        body: "Run the installer.",
        check: { title: "Installed", detail: "Binary present" },
      },
    ],
  },
  matrix: {
    title: "Comparison",
    columns: [{ label: "Cost" }, { label: "Speed" }],
    rows: [{ label: "Option A", values: [4, 9] }],
    caption: "Higher is better",
  },
  code: { title: "Code", path: "src/a.ts", lang: "ts", code: "const a = 1;" },
  diff: {
    path: "src/a.ts",
    lines: [
      { t: "ctx", text: "run();" },
      { t: "del", text: "old();" },
      { t: "add", text: "newCall();" },
    ],
  },
  fileTree: {
    root: "src/",
    items: [
      { path: "src/", type: "dir" },
      { path: "src/a.ts", status: "modified", note: "changed" },
    ],
  },
  formula: {
    title: "Annual",
    expression: "monthly × 12 = annual",
    vars: [{ symbol: "m", label: "Monthly", value: "$220" }],
    result: "$2,640",
  },
  flashcards: {
    title: "Recall",
    cards: [{ front: "What is IUI?", back: "A streamed UI protocol.", tag: "basics" }],
  },
};

const SELECTED_ACTIONS = new Set(["form", "tabs", "checklist", "packing", "calendar"]);

function applySelectedAction(page: import("@playwright/test").Page, kind: string) {
  return page.evaluate((actionKind) => {
    switch (actionKind) {
      case "form":
        document.querySelectorAll('.iui-form fieldset input[type="radio"]')[1]?.click();
        break;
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

async function render(page: import("@playwright/test").Page, type: string, theme: string) {
  // Pass freshness and calendar today-highlight depend on the wall clock;
  // freeze it so baselines stay deterministic across days and runners.
  if (type === "pass" || type === "calendar") {
    await page.clock.install({ time: new Date("2026-10-15T12:00:00Z") });
  }
  await page.goto("/");
  await page.evaluate(
    async ([blockType, props, mode]) => {
      document.body.innerHTML = "";
      document.body.style.margin = "0";
      const host = document.createElement("div");
      host.style.cssText = `width:720px;padding:16px;background:${mode === "dark" ? "#17181b" : "#ffffff"}`;
      document.body.append(host);
      const mod = await import("/src/sdk/index.ts");
      const ui = mod.createIntelligentUI({
        container: host,
        theme: mode,
        animate: false,
      } as never);
      ui.apply([
        { t: "comp", id: "v1", type: blockType, props },
        { t: "done" },
      ] as never);
      await (document as Document & { fonts?: FontFaceSet }).fonts?.ready;
      if (blockType === "calendar" || blockType === "formula") {
        const el = host.querySelector(`[data-block="${blockType}"]`) as HTMLElement | null;
        if (el) {
          el.style.height = blockType === "formula" ? "220px" : "400px";
          el.style.overflow = "hidden";
        }
      }
    },
    [type, SAMPLES[type], theme] as never,
  );
}

for (const block of BLOCK_CATALOG) {
  test(`visual ${block.type} light`, async ({ page }) => {
    await render(page, block.type, "light");
    const el = page.locator(`[data-block="${block.type}"]`).first();
    await expect(el).toBeVisible();
    await expect(el).toHaveScreenshot(`${block.type}-light.png`, {
      animations: "disabled",
      maxDiffPixelRatio: block.type === "pass" || block.type === "calendar" ? 0.05 : 0.02,
    });
  });
  test(`visual ${block.type} dark`, async ({ page }) => {
    await render(page, block.type, "dark");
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
      await render(page, block.type, "light");
      await applySelectedAction(page, block.type);
      await page.waitForTimeout(150);
      const el = page.locator(`[data-block="${block.type}"]`).first();
      await expect(el).toBeVisible();
      await expect(el).toHaveScreenshot(`${block.type}-selected.png`, {
        animations: "disabled",
        maxDiffPixelRatio: block.type === "calendar" ? 0.05 : 0.02,
      });
    });
  }
}
