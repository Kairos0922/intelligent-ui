import { expect, test } from "@playwright/test";

test("P9-13 typed input survives a set-op remount", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({ container: document.body, theme: "light", animate: false });
    ui.registerBlock("notebox", (el: HTMLElement, props: { title?: string }) => {
      const h = document.createElement("h4");
      h.textContent = props.title ?? "";
      const input = document.createElement("input");
      input.setAttribute("aria-label", "note");
      el.append(h, input);
    });
    const answer = ui.begin() as unknown as { write: (s: string) => void; end: () => void };
    (window as unknown as { __a: typeof answer }).__a = answer;
    answer.write('{"t":"comp","id":"n1","type":"notebox","props":{"title":"Hello"}}\n');
  });

  await page.getByLabel("note").fill("my draft text");

  await page.evaluate(async () => {
    const answer = (window as unknown as { __a: { write: (s: string) => void; end: () => void } }).__a;
    answer.write('{"t":"set","id":"n1","path":"title","v":"Updated"}\n');
    answer.write('{"t":"done"}\n');
    answer.end();
  });

  await expect(page.getByText("Updated")).toBeVisible();
  await expect(page.getByLabel("note")).toHaveValue("my draft text");
});

test("P9-13 persistence disclosure renders when host supplies a note", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({
      container: document.body,
      theme: "light",
      animate: false,
      persistenceNote: "Saved on this device until you sign out",
    } as never);
    ui.apply([
      { t: "comp", id: "c1", type: "card", props: { title: "T", body: "B" } },
      { t: "done" },
    ] as never);
  });
  await expect(page.locator("[data-iui-persistence]")).toContainText("Saved on this device until you sign out");
});
