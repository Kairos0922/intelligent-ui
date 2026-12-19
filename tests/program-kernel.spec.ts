import { expect, test, type Page } from "@playwright/test";
import { PROGRAM_SCENES } from "./fixtures/program-scenes.mjs";

interface SurfaceDiagnostic {
  code: string;
  message: string;
  path?: string;
}

interface ProgramSurfaceHandle {
  write(chunk: string): ProgramSurfaceHandle;
  finish(): SurfaceDiagnostic[];
  getState(): Record<string, unknown>;
  setState(name: string, value: unknown): ProgramSurfaceHandle;
  destroy(): void;
  readonly diagnostics: SurfaceDiagnostic[];
  readonly isPending: boolean;
  readonly root: HTMLElement;
}

interface ProgramTestWindow extends Window {
  __surface?: ProgramSurfaceHandle;
  __actions?: Array<{ name: string; args: Record<string, unknown> }>;
  __errors?: Array<{ code: string; message: string; path?: string }>;
  __finishDiagnostics?: SurfaceDiagnostic[];
  __firstInput?: HTMLInputElement | null;
  __firstCallout?: HTMLElement | null;
  __xss?: unknown;
  __xss2?: unknown;
}

interface CapabilityManifest {
  schemaVersion: "1.0";
  hostId: string;
  capabilities: {
    canNotify: boolean;
    canPersist: boolean;
    canOpenWallet: boolean;
    canVerifyPass: boolean;
    canWriteCalendar: boolean;
    canDeepLink: boolean;
  };
  actions: Array<Record<string, unknown>>;
}

const CAPABILITIES: CapabilityManifest = {
  schemaVersion: "1.0",
  hostId: "program-test-host",
  capabilities: {
    canNotify: false,
    canPersist: false,
    canOpenWallet: false,
    canVerifyPass: false,
    canWriteCalendar: false,
    canDeepLink: false,
  },
  actions: [
    {
      name: "copy_plan",
      description: "Copy the selected plan name.",
      risk: "read",
      requiresConfirmation: false,
      idempotent: true,
      compensation: "none",
      timeoutMs: 5000,
      argsSchema: {
        type: "object",
        properties: { category: { type: "string" } },
        required: ["category"],
        additionalProperties: false,
      },
    },
    {
      name: "delete_all",
      description: "Delete all records.",
      risk: "irreversible",
      requiresConfirmation: true,
      idempotent: false,
      compensation: "none",
      timeoutMs: 5000,
    },
  ],
};

function trackPage(page: Page): { errors: string[]; external: string[] } {
  const errors: string[] = [];
  const external: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    const url = request.url();
    if (/^https?:/i.test(url) && !url.startsWith("http://127.0.0.1:5173")) {
      external.push(url);
    }
  });
  return { errors, external };
}

async function mountProgram(
  page: Page,
  source: string,
  options: { capabilities?: CapabilityManifest; finish?: boolean; theme?: string } = {},
): Promise<SurfaceDiagnostic[]> {
  await page.setViewportSize({ width: 900, height: 1100 });
  await page.goto("/");
  return page.evaluate(
    async ({ source, options }) => {
      const win = window as unknown as ProgramTestWindow;
      document.body.innerHTML = "";
      document.body.style.margin = "0";
      document.body.style.padding = "0";
      document.body.style.maxWidth = "none";
      document.body.style.background = "#f7f4ed";
      const host = document.createElement("div");
      host.id = "program-host";
      host.style.boxSizing = "border-box";
      host.style.width = "680px";
      host.style.maxWidth = "calc(100vw - 32px)";
      host.style.margin = "24px auto";
      host.style.padding = "24px";
      host.style.background = "#fffdf8";
      host.style.border = "1px solid #ddd5c7";
      host.style.borderRadius = "16px";
      host.style.boxShadow = "0 12px 32px rgb(27 25 22 / 0.08)";
      document.body.append(host);
      const actions: Array<{ name: string; args: Record<string, unknown> }> = [];
      const errors: Array<{ code: string; message: string; path?: string }> = [];
      win.__actions = actions;
      win.__errors = errors;
      const mod = await import("/src/program/index.ts");
      const surface = mod.mountProgram({
        container: host,
        theme: options.theme ?? "light",
        locale: "en-US",
        capabilities: options.capabilities,
        onAction: (intent: { name: string; args: Record<string, unknown> }) => {
          actions.push(intent);
        },
        onError: (error: { code: string; message: string; path?: string }) => {
          errors.push(error);
        },
      });
      win.__surface = surface as unknown as ProgramSurfaceHandle;
      if (source) surface.write(source);
      if (options.finish !== false) {
        const diagnostics = surface.finish() as SurfaceDiagnostic[];
        win.__finishDiagnostics = diagnostics;
        return diagnostics;
      }
      return [];
    },
    { source, options },
  );
}

async function writeChunk(page: Page, chunk: string): Promise<void> {
  await page.evaluate((value) => {
    const win = window as unknown as ProgramTestWindow;
    win.__surface?.write(value);
  }, chunk);
}

async function finishSurface(page: Page): Promise<SurfaceDiagnostic[]> {
  return page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return (win.__surface?.finish() ?? []) as SurfaceDiagnostic[];
  });
}

async function surfaceState(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return win.__surface?.getState() ?? {};
  });
}

async function programErrors(page: Page): Promise<Array<{ code: string; message: string }>> {
  return page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return win.__errors ?? [];
  });
}

async function programActions(
  page: Page,
): Promise<Array<{ name: string; args: Record<string, unknown> }>> {
  return page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return win.__actions ?? [];
  });
}

test("streaming preserves local state, DOM focus, and input identity across chunks", async ({
  page,
}) => {
  const tracked = trackPage(page);
  await mountProgram(page, "", { finish: false });
  await writeChunk(
    page,
    `<State count={2} name={""} />\n<Stack><Button onClick={set("count", count + 1)}>Add {count}</Button>`,
  );
  const button = page.locator(".iui-p-button");
  await expect(button).toHaveText("Add 2");
  await button.click();
  await expect(button).toHaveText("Add 3");
  await button.click();
  await expect(button).toHaveText("Add 4");

  await writeChunk(
    page,
    `\n<TextInput label="Name" value={name} placeholder="Your name" onInput={set("name", event.value)} />`,
  );
  const input = page.getByLabel("Name");
  await input.fill("Ada");
  await input.evaluate((element) => {
    const win = window as unknown as ProgramTestWindow;
    const field = element as HTMLInputElement;
    win.__firstInput = field;
    field.focus();
    field.setSelectionRange(2, 2);
  });

  await writeChunk(page, `\n<Text>Hello {name}, count {count}</Text></Stack>`);
  await expect(page.locator(".iui-p-text")).toHaveText("Hello Ada, count 4");
  const preserved = await page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    const input = win.__firstInput;
    return {
      sameNode: document.querySelector("input") === input,
      focused: document.activeElement === input,
      value: input?.value ?? "",
      selection: input ? [input.selectionStart, input.selectionEnd] : null,
    };
  });
  expect(preserved).toEqual({ sameNode: true, focused: true, value: "Ada", selection: [2, 2] });

  const diagnostics = await finishSurface(page);
  expect(diagnostics).toEqual([]);
  expect(await programErrors(page)).toEqual([]);
  expect(await surfaceState(page)).toMatchObject({ count: 4, name: "Ada" });
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("partial markup auto-closes and later chunks patch without replacing nodes", async ({ page }) => {
  await mountProgram(
    page,
    `<State n={1} />\n# Draft\n\nFirst line\n\n<Stack><Callout tone="warning" title="Timer">Wait`,
    { finish: false },
  );
  await expect(page.locator(".iui-p-md-heading")).toHaveText("Draft");
  await expect(page.locator(".iui-p-md-p").first()).toHaveText("First line");
  await expect(page.locator(".iui-p-callout-title")).toHaveText("Timer");
  await expect(page.locator(".iui-p-callout")).toContainText("Wait");
  await page.locator(".iui-p-callout").evaluate((element) => {
    const win = window as unknown as ProgramTestWindow;
    win.__firstCallout = element as HTMLElement;
  });

  await writeChunk(
    page,
    ` for 30 seconds.</Callout><Button variant="secondary" onClick={set("n", n + 1)}>Step {n}</Button></Stack>`,
  );
  await expect(page.locator(".iui-p-callout")).toContainText("for 30 seconds");
  const keptCallout = await page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return document.querySelector(".iui-p-callout") === win.__firstCallout;
  });
  expect(keptCallout).toBe(true);
  await expect(page.locator(".iui-p-button")).toHaveText("Step 1");
  await page.locator(".iui-p-button").click();
  await expect(page.locator(".iui-p-button")).toHaveText("Step 2");
  expect(await finishSurface(page)).toEqual([]);

  await mountProgram(page, "", { finish: false });
  await writeChunk(page, "# Title\n\n<Sta");
  await expect(page.locator(".iui-p-md-heading")).toHaveText("Title");
  const pendingWhileOpen = await page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return win.__surface?.isPending ?? false;
  });
  expect(pendingWhileOpen).toBe(true);
  await writeChunk(page, "ck><Text>Restored</Text></Stack>");
  await expect(page.locator(".iui-p-text")).toHaveText("Restored");
  const pendingAfterClose = await page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return win.__surface?.isPending ?? false;
  });
  expect(pendingAfterClose).toBe(false);
  expect(await finishSurface(page)).toEqual([]);
});

test("unsafe markup, URLs, and prototype expressions are rejected", async ({ page }) => {
  const tracked = trackPage(page);
  const diagnostics = await mountProgram(
    page,
    `# Safe title
Hello **bold** and [good](https://example.com) and [bad](javascript:alert(1)).

Fake tag: <script>window.__xss = 1</script>

<Image src="javascript:alert(2)" alt="bad" />
<Image src="data:image/svg+xml,<svg/>" alt="svg" />
<Text>{constructor.constructor("return 1")()}</Text>
<Stack><script>window.__xss2 = 1</script></Stack>`,
  );
  await expect(page.locator(".iui-p-md-heading")).toHaveText("Safe title");
  await expect(page.locator(".iui-p-md strong")).toHaveText("bold");
  const goodLink = page.locator(".iui-p-md a");
  await expect(goodLink).toHaveCount(1);
  await expect(goodLink).toHaveAttribute("href", "https://example.com");
  const safety = await page.evaluate(() => {
    const win = window as unknown as ProgramTestWindow;
    return {
      scripts: document.querySelectorAll("#program-host script").length,
      images: document.querySelectorAll("#program-host img").length,
      badLinks: document.querySelectorAll('#program-host a[href^="javascript"]').length,
      xss: win.__xss,
      xss2: win.__xss2,
      stackText: document.querySelector(".iui-p-stack")?.textContent ?? "",
    };
  });
  expect(safety.scripts).toBe(0);
  expect(safety.images).toBe(0);
  expect(safety.badLinks).toBe(0);
  expect(safety.xss).toBeUndefined();
  expect(safety.xss2).toBeUndefined();
  expect(safety.stackText).toContain("<script>window.__xss2 = 1</script>");
  const codes = diagnostics.map((item) => item.code);
  expect(codes.filter((code) => code === "unsafe-url").length).toBeGreaterThanOrEqual(2);
  expect(codes).toContain("expression");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("action proposals require a declared capability, risk check, and valid arguments", async ({
  page,
}) => {
  await mountProgram(
    page,
    `<Button onClick={action("copy_plan", { category: "travel" })}>Valid</Button>
<Button variant="secondary" onClick={action("delete_all", {})}>Delete</Button>
<Button variant="secondary" onClick={action("unknown_action", {})}>Unknown</Button>
<Button variant="secondary" onClick={action("copy_plan", { category: 7 })}>Invalid</Button>`,
    { capabilities: CAPABILITIES },
  );
  await page.getByRole("button", { name: "Valid", exact: true }).click();
  expect(await programActions(page)).toEqual([
    { name: "copy_plan", args: { category: "travel" } },
  ]);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Unknown", exact: true }).click();
  await page.getByRole("button", { name: "Invalid", exact: true }).click();
  expect(await programActions(page)).toEqual([
    { name: "copy_plan", args: { category: "travel" } },
  ]);
  const errors = await programErrors(page);
  expect(errors.length).toBe(3);
  expect(errors.some((item) => item.message.includes("irreversible"))).toBe(true);
  expect(errors.some((item) => item.message.includes("not declared"))).toBe(true);
  expect(errors.some((item) => item.code === "action-rejected")).toBe(true);

  await mountProgram(
    page,
    `<Button onClick={action("copy_plan", { category: "work" })}>No host</Button>`,
  );
  await page.getByRole("button", { name: "No host" }).click();
  expect(await programActions(page)).toEqual([]);
  const noHostErrors = await programErrors(page);
  expect(noHostErrors.some((item) => item.message.includes("no capability manifest"))).toBe(true);
});

test.describe("benchmark scenes", () => {
  test("weather comparison updates metrics, table, and callout from the city select", async ({
    page,
  }) => {
    const tracked = trackPage(page);
    const scene = PROGRAM_SCENES.find((item) => item.id === "weather");
    expect(scene).toBeDefined();
    const diagnostics = await mountProgram(page, scene?.source ?? "", {
      capabilities: CAPABILITIES,
    });
    expect(diagnostics).toEqual([]);
    expect(await programErrors(page)).toEqual([]);
    const rootStyle = await page.locator("#program-host .iui-program").evaluate((element) => {
      const style = getComputedStyle(element);
      return { font: style.fontFamily, display: style.display, gap: style.gap };
    });
    expect(rootStyle.font).toContain("system-ui");
    expect(rootStyle.display).toBe("flex");
    expect(rootStyle.gap).toBe("16px");
    await expect(page.locator(".iui-p-text--title")).toHaveText("Mild and dry");
    const high = page.locator(".iui-p-metric", { hasText: "High" }).locator(".iui-p-metric-value");
    await expect(high).toHaveText("24°C");
    const rows = page.locator(".iui-p-table tbody tr");
    await expect(rows).toHaveCount(3);
    await expect(rows.first().locator("td")).toHaveText(["Mon", "24", "15", "Sunny"]);
    await page.getByLabel("City").selectOption("Oslo");
    await expect(page.locator(".iui-p-text--title")).toHaveText("Cold with showers");
    await expect(high).toHaveText("8°C");
    await expect(page.locator(".iui-p-table-caption")).toHaveText("Three-day outlook for Oslo");
    await expect(rows.first().locator("td")).toHaveText(["Mon", "7", "0", "Snow"]);
    await expect(page.locator(".iui-p-callout")).toHaveClass(/iui-p-callout--warning/);
    expect((await surfaceState(page)).city).toBe("Oslo");
    expect(tracked.errors).toEqual([]);
    expect(tracked.external).toEqual([]);
  });

  test("recipe scaling recalculates metrics and table locally", async ({ page }) => {
    const tracked = trackPage(page);
    const scene = PROGRAM_SCENES.find((item) => item.id === "recipe");
    expect(scene).toBeDefined();
    const diagnostics = await mountProgram(page, scene?.source ?? "");
    expect(diagnostics).toEqual([]);
    const servings = page.getByLabel("Servings");
    await expect(servings).toHaveValue("4");
    const flour = page.locator(".iui-p-metric", { hasText: "Flour" });
    const yogurt = page.locator(".iui-p-metric", { hasText: "Yogurt" });
    await expect(flour.locator(".iui-p-metric-value")).toHaveText("240 g");
    await expect(yogurt.locator(".iui-p-metric-value")).toHaveText("160 g");
    await servings.fill("8");
    await expect(flour.locator(".iui-p-metric-value")).toHaveText("480 g");
    await expect(yogurt.locator(".iui-p-metric-value")).toHaveText("320 g");
    const rows = page.locator(".iui-p-table tbody tr");
    await expect(rows).toHaveCount(4);
    await expect(rows.first().locator("td")).toHaveText(["Flour", "480 g"]);
    await expect(servings).toHaveValue("8");
    await expect(page.locator(".iui-p-callout-title")).toHaveText("Method");
    expect((await surfaceState(page)).servings).toBe(8);
    expect(tracked.errors).toEqual([]);
    expect(tracked.external).toEqual([]);
  });

  test("sunset slider and preset buttons update derived values and callout tone", async ({
    page,
  }) => {
    const tracked = trackPage(page);
    const scene = PROGRAM_SCENES.find((item) => item.id === "sunset");
    expect(scene).toBeDefined();
    const diagnostics = await mountProgram(page, scene?.source ?? "");
    expect(diagnostics).toEqual([]);
    const sunset = page
      .locator(".iui-p-metric", { hasText: "Approximate sunset" })
      .locator(".iui-p-metric-value");
    await expect(sunset).toHaveText("21:30");
    const slider = page.locator(".iui-p-range");
    await slider.evaluate((element) => {
      const input = element as HTMLInputElement;
      input.value = "12";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(sunset).toHaveText("16:40");
    await expect(page.locator(".iui-p-field-output")).toHaveText("12");
    await expect(page.locator(".iui-p-callout")).toHaveClass(/iui-p-callout--info/);
    await expect(
      page.locator(".iui-p-metric", { hasText: "Daylight" }).locator(".iui-p-metric-value"),
    ).toHaveText("Early dusk");
    await page.getByRole("button", { name: "Jump to June" }).click();
    await expect(sunset).toHaveText("21:30");
    await expect(page.locator(".iui-p-field-output")).toHaveText("6");
    await expect(page.locator(".iui-p-callout")).toHaveClass(/iui-p-callout--success/);
    expect((await surfaceState(page)).month).toBe(6);
    expect(tracked.errors).toEqual([]);
    expect(tracked.external).toEqual([]);
  });

  test("watch explainer shows captioned media, selection state, and derived note", async ({
    page,
  }) => {
    const tracked = trackPage(page);
    const scene = PROGRAM_SCENES.find((item) => item.id === "watch");
    expect(scene).toBeDefined();
    const diagnostics = await mountProgram(page, scene?.source ?? "");
    expect(diagnostics).toEqual([]);
    await expect(page.locator("h2")).toHaveText("How a mechanical watch keeps time");
    await expect(page.locator(".iui-p-badge")).toHaveText("Automatic movement");
    const image = page.locator(".iui-p-image");
    await expect(image).toHaveAttribute("alt", /watch movement/);
    await expect(image).toHaveAttribute("src", /^data:image\/png;base64,/);
    await expect
      .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
    await expect
      .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalHeight))
      .toBeGreaterThan(0);
    await expect(page.locator(".iui-p-figure-caption")).toHaveText(
      "Mainspring barrel, gear train, and balance wheel",
    );
    const note = page.locator(".iui-p-text.iui-p-tone-muted");
    await expect(note).toHaveText("The mainspring stores the winding energy.");
    await page.getByLabel("Focus part").selectOption("balance");
    await expect(note).toHaveText("The balance wheel sets the beat.");
    expect((await surfaceState(page)).note).toBe("balance");
    expect(tracked.errors).toEqual([]);
    expect(tracked.external).toEqual([]);
  });

  test("filter-linked data updates the table and proposes a declared host action", async ({
    page,
  }) => {
    const tracked = trackPage(page);
    const scene = PROGRAM_SCENES.find((item) => item.id === "filter");
    expect(scene).toBeDefined();
    const diagnostics = await mountProgram(page, scene?.source ?? "", {
      capabilities: CAPABILITIES,
    });
    expect(diagnostics).toEqual([]);
    const shown = page
      .locator(".iui-p-metric", { hasText: "Plans shown" })
      .locator(".iui-p-metric-value");
    await expect(shown).toHaveText("3");
    await page.getByLabel("Show plans for").selectOption("work");
    await expect(shown).toHaveText("2");
    const rows = page.locator(".iui-p-table tbody tr");
    await expect(rows).toHaveCount(2);
    await expect(rows.first().locator("td")).toHaveText(["Team", "29", "Shared"]);
    await page.getByRole("button", { name: "Copy current filter" }).click();
    expect(await programActions(page)).toEqual([
      { name: "copy_plan", args: { category: "work" } },
    ]);
    const primaryStyle = await page
      .getByRole("button", { name: "Show all" })
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          color: style.color,
          background: style.backgroundColor,
          height: element.getBoundingClientRect().height,
        };
      });
    expect(primaryStyle).toEqual({
      color: "rgb(255, 255, 255)",
      background: "rgb(29, 78, 216)",
      height: 44,
    });
    await page.getByRole("button", { name: "Show all" }).click();
    await expect(shown).toHaveText("3");
    await expect(rows).toHaveCount(3);
    expect(await programErrors(page)).toEqual([]);
    expect(tracked.errors).toEqual([]);
    expect(tracked.external).toEqual([]);
  });
});

test("scenes stay inside a narrow viewport without page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  const scene = PROGRAM_SCENES.find((item) => item.id === "filter");
  expect(scene).toBeDefined();
  await page.goto("/");
  await page.evaluate(async (source) => {
    document.body.innerHTML = "";
    document.body.style.margin = "16px";
    document.body.style.padding = "0";
    document.body.style.maxWidth = "none";
    const host = document.createElement("div");
    host.id = "program-host";
    host.style.width = "328px";
    host.style.padding = "16px";
    host.style.boxSizing = "border-box";
    document.body.append(host);
    const mod = await import("/src/program/index.ts");
    const surface = mod.mountProgram({ container: host, theme: "light", locale: "en-US" });
    surface.write(source);
    surface.finish();
  }, scene?.source ?? "");
  await expect(page.locator(".iui-p-table tbody tr")).toHaveCount(3);
  const overflow = await page.evaluate(() => {
    const root = document.querySelector(".iui-program") as HTMLElement;
    const wrapper = document.querySelector(".iui-p-table-wrap") as HTMLElement;
    return {
      root: root.scrollWidth - root.clientWidth,
      page: document.documentElement.scrollWidth - window.innerWidth,
      table: wrapper.scrollWidth - wrapper.clientWidth,
      columns: getComputedStyle(
        document.querySelector(".iui-p-grid") as HTMLElement,
      ).gridTemplateColumns,
    };
  });
  expect(overflow.root).toBeLessThanOrEqual(1);
  expect(overflow.page).toBeLessThanOrEqual(1);
  expect(overflow.table).toBeLessThanOrEqual(1);
  expect(overflow.columns.split(" ").length).toBe(1);
});
