import { expect, test } from "@playwright/test";
import type { IuiEvent } from "../packages/core/dist-lib/index.js";

declare global {
  interface Window {
    __emptyEvents?: IuiEvent[];
    __emptyContexts?: Array<{
      answerId: string;
      blockId?: string;
      blockType: string;
      reason: string;
    }>;
  }
}

type Rgba = { r: number; g: number; b: number; a: number };

function parseColor(value: string): Rgba {
  const text = value.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const n = Number.parseInt(hex[1], 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (rgb) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
  }
  throw new Error(`cannot parse color ${value}`);
}

function luminance(c: Rgba): number {
  const channel = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

function contrast(a: Rgba, b: Rgba): number {
  const [la, lb] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (la + 0.05) / (lb + 0.05);
}

const CAPABILITIES = {
  canNotify: false,
  canPersist: false,
  canOpenWallet: false,
  canVerifyPass: false,
  canWriteCalendar: false,
  canDeepLink: true,
};

test("empty-state action uses the host label, declared action, pill style and args", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async (capabilities) => {
    const mod = await import("/src/sdk/index.ts");
    const manifest = {
      schemaVersion: "1.0",
      hostId: "test-host",
      capabilities,
      actions: [
        {
          name: "refresh_data",
          description: "Reload chart data",
          risk: "read",
          requiresConfirmation: false,
          idempotent: true,
          compensation: "none",
          timeoutMs: 5000,
          argsSchema: {
            type: "object",
            properties: {
              source: { type: "string", enum: ["personal", "shared"] },
              window: { type: "string" },
            },
            required: ["source"],
            additionalProperties: false,
          },
        },
      ],
    };
    const events: IuiEvent[] = [];
    const contexts: Array<{
      answerId: string;
      blockId?: string;
      blockType: string;
      reason: string;
    }> = [];
    const ui = mod.createIntelligentUI({
      container: document.body,
      locale: "en-US",
      theme: "light",
      animate: false,
      capabilities: manifest,
      emptyState: (context) => {
        contexts.push(context);
        return {
          message: "No activity in this range",
          action: {
            name: "refresh_data",
            label: "Load activity",
            args: { source: "personal", window: "week" },
          },
        };
      },
      onEvent: (event: IuiEvent) => events.push(event),
    });
    ui.apply([
      {
        t: "comp",
        id: "empty-chart",
        type: "chart",
        props: { title: "Activity", labels: [], series: [] },
      },
      { t: "done" },
    ]);
    window.__emptyEvents = events;
    window.__emptyContexts = contexts;
  }, CAPABILITIES);

  const empty = page.locator('[data-block="chart"] [data-iui-empty="no-chart-data"]');
  await expect(empty).toBeVisible();
  await expect(empty.locator(".iui-empty-message")).toHaveText("No activity in this range");
  await expect(empty.getByRole("button", { name: "Load activity", exact: true })).toBeVisible();
  await expect(empty.locator("button")).toHaveCount(1);

  const context = await page.evaluate(() => window.__emptyContexts);
  expect(context).toHaveLength(1);
  expect(context?.[0]).toMatchObject({
    answerId: expect.any(String),
    blockId: "empty-chart",
    blockType: "chart",
    reason: "no-chart-data",
  });

  const metrics = await page.evaluate(() => {
    const root = document.querySelector(".iui-theme") as HTMLElement;
    const button = document.querySelector(".iui-empty-action") as HTMLElement;
    const style = getComputedStyle(button);
    return {
      accent: getComputedStyle(root).getPropertyValue("--iui-accent").trim(),
      background: style.backgroundColor,
      color: style.color,
      radius: Number.parseFloat(style.borderRadius),
      height: button.getBoundingClientRect().height,
      transition: style.transitionDuration,
      risk: button.dataset.risk ?? null,
      confirm: button.dataset.confirm ?? null,
    };
  });
  const accent = parseColor(metrics.accent);
  const background = parseColor(metrics.background);
  expect(metrics.radius).toBeGreaterThanOrEqual(20);
  expect(metrics.height).toBeGreaterThanOrEqual(44);
  expect(metrics.transition).not.toBe("0s");
  expect(metrics.risk).toBe("read");
  expect(metrics.confirm).toBeNull();
  expect(background).toEqual({ ...accent, a: 1 });
  expect(contrast(parseColor(metrics.color), background)).toBeGreaterThanOrEqual(4.5);

  await empty.getByRole("button", { name: "Load activity", exact: true }).click();
  const events = await page.evaluate(() => window.__emptyEvents ?? []);
  const blocks = events.filter((event) => event.type === "block");
  expect(blocks).toEqual([
    {
      type: "block",
      answerId: expect.any(String),
      name: "refresh_data",
      detail: {
        blockId: "empty-chart",
        blockType: "chart",
        source: "personal",
        window: "week",
      },
    },
  ]);
});

test("empty blocks use localized defaults and host translation overrides", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async (capabilities) => {
    const mod = await import("/src/sdk/index.ts");
    const manifest = {
      schemaVersion: "1.0",
      hostId: "test-host",
      capabilities,
      actions: [
        {
          name: "refresh_data",
          description: "Reload data",
          risk: "read",
          requiresConfirmation: false,
          idempotent: true,
          compensation: "none",
          timeoutMs: 5000,
        },
      ],
    };
    const contexts: Array<{
      answerId: string;
      blockId?: string;
      blockType: string;
      reason: string;
    }> = [];
    const ui = mod.createIntelligentUI({
      container: document.body,
      locale: "zh-CN",
      theme: "light",
      animate: false,
      capabilities: manifest,
      emptyState: (context) => {
        contexts.push(context);
        if (context.blockType !== "chart") return undefined;
        return {
          message: "这里还没有数据",
          action: { name: "refresh_data", label: "加载数据", args: { source: "week" } },
        };
      },
    });
    const blocks = [
      { id: "empty-chart", type: "chart", props: { title: "趋势", labels: [], series: [] } },
      { id: "empty-stats", type: "stats", props: { title: "指标", items: [] } },
      { id: "empty-properties", type: "properties", props: { title: "详情", items: [] } },
      { id: "empty-timeline", type: "timeline", props: { title: "时间线", items: [] } },
      { id: "empty-calendar", type: "calendar", props: { month: "2026-10", events: [] } },
      { id: "empty-matrix", type: "matrix", props: { title: "对比", columns: [], rows: [] } },
      { id: "empty-code", type: "code", props: { title: "代码", code: "" } },
      { id: "empty-diff", type: "diff", props: { title: "差异", lines: [] } },
      { id: "empty-filetree", type: "fileTree", props: { title: "文件", items: [] } },
      { id: "empty-formula", type: "formula", props: { title: "公式", expression: "" } },
      { id: "empty-flashcards", type: "flashcards", props: { title: "卡片", cards: [] } },
      {
        id: "empty-tasks",
        type: "taskList",
        props: { payload: { kind: "day-plan", version: "1.0", tasks: [] } },
      },
    ];
    ui.apply([
      ...blocks.map((block) => ({
        t: "comp",
        id: block.id,
        type: block.type,
        props: block.props,
      })),
      { t: "done" },
    ] as never);
    window.__emptyContexts = contexts;
  }, CAPABILITIES);

  const cases = [
    ["chart", "no-chart-data", "这里还没有数据"],
    ["stats", "no-metrics", "暂无指标"],
    ["properties", "no-properties", "暂无详情"],
    ["timeline", "no-timeline-entries", "暂无时间线"],
    ["calendar", "no-calendar-events", "暂无日程"],
    ["matrix", "no-matrix-data", "暂无对比数据"],
    ["code", "no-code", "暂无代码"],
    ["diff", "no-diff-lines", "暂无差异"],
    ["fileTree", "no-files", "暂无文件"],
    ["formula", "no-formula", "暂无公式"],
    ["flashcards", "no-flashcards", "暂无卡片"],
    ["taskList", "no-tasks", "暂无任务。"],
  ] as const;

  for (const [type, reason, message] of cases) {
    const empty = page.locator(`[data-block="${type}"] [data-iui-empty="${reason}"]`);
    await expect(empty).toBeVisible();
    await expect(empty.locator(".iui-empty-message")).toHaveText(message);
    if (type === "chart") {
      await expect(empty.getByRole("button", { name: "加载数据", exact: true })).toBeVisible();
    } else {
      await expect(empty.locator("button")).toHaveCount(0);
    }
  }

  const contexts = await page.evaluate(() => window.__emptyContexts ?? []);
  const reasons = new Map(contexts.map((context) => [context.blockType, context.reason]));
  for (const [type, reason] of cases) {
    expect(reasons.get(type)).toBe(reason);
  }
  expect(contexts).toHaveLength(cases.length);
  expect(new Set(contexts.map((context) => context.answerId)).size).toBe(1);
});

test("empty-state action requires a declared action and valid host arguments", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async (capabilities) => {
    const mod = await import("/src/sdk/index.ts");
    const manifest = {
      schemaVersion: "1.0",
      hostId: "test-host",
      capabilities,
      actions: [
        {
          name: "refresh_data",
          description: "Reload data",
          risk: "read",
          requiresConfirmation: false,
          idempotent: true,
          compensation: "none",
          timeoutMs: 5000,
          argsSchema: {
            type: "object",
            properties: { source: { type: "string" } },
            required: ["source"],
          },
        },
        {
          name: "clear_cache",
          description: "Clear saved cache",
          risk: "reversible",
          requiresConfirmation: true,
          idempotent: false,
          compensation: "none",
          timeoutMs: 5000,
        },
      ],
    };
    const events: IuiEvent[] = [];
    const ui = mod.createIntelligentUI({
      container: document.body,
      locale: "en-US",
      theme: "light",
      animate: false,
      capabilities: manifest,
      emptyState: (context) => {
        switch (context.blockType) {
          case "chart":
            return { action: { name: "missing_action", label: "Missing" } };
          case "stats":
            return { action: { name: "refresh_data", label: "Refresh" } };
          case "timeline":
            return { action: { name: "refresh_data", label: "  ", args: { source: "week" } } };
          case "matrix":
            return {
              action: {
                name: "refresh_data",
                label: "Refresh",
                args: ["week"] as unknown as Record<string, unknown>,
              },
            };
          case "code":
            return { action: { name: "clear_cache", label: "Clear cache" } };
          default:
            return undefined;
        }
      },
      onEvent: (event: IuiEvent) => events.push(event),
    });
    ui.apply([
      { t: "comp", id: "empty-chart", type: "chart", props: { title: "Chart", labels: [], series: [] } },
      { t: "comp", id: "empty-stats", type: "stats", props: { title: "Stats", items: [] } },
      { t: "comp", id: "empty-timeline", type: "timeline", props: { title: "Timeline", items: [] } },
      { t: "comp", id: "empty-matrix", type: "matrix", props: { title: "Matrix", columns: [], rows: [] } },
      { t: "comp", id: "empty-code", type: "code", props: { title: "Code", code: "" } },
      { t: "done" },
    ] as never);
    window.__emptyEvents = events;
  }, CAPABILITIES);

  for (const [type, reason, message] of [
    ["chart", "no-chart-data", "No chart data"],
    ["stats", "no-metrics", "No metrics"],
    ["timeline", "no-timeline-entries", "No timeline entries"],
    ["matrix", "no-matrix-data", "No matrix data"],
  ] as const) {
    const empty = page.locator(`[data-block="${type}"] [data-iui-empty="${reason}"]`);
    await expect(empty.locator(".iui-empty-message")).toHaveText(message);
    await expect(empty.locator("button")).toHaveCount(0);
  }

  const codeEmpty = page.locator('[data-block="code"] [data-iui-empty="no-code"]');
  const confirmButton = codeEmpty.getByRole("button", { name: "Clear cache", exact: true });
  await expect(confirmButton).toBeVisible();
  await expect(confirmButton).toHaveAttribute("data-risk", "reversible");
  await expect(confirmButton).toHaveAttribute("data-confirm", "true");
  await expect(page.locator(".iui-empty-action")).toHaveCount(1);

  await confirmButton.click();
  const events = await page.evaluate(() => window.__emptyEvents ?? []);
  expect(events.filter((event) => event.type === "block")).toEqual([
    {
      type: "block",
      answerId: expect.any(String),
      name: "clear_cache",
      detail: { blockId: "empty-code", blockType: "code" },
    },
  ]);
});
