import { expect, test, type Page } from "@playwright/test";

const IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'/%3E";

async function mountTheme(
  page: Page,
  theme: { artDirection: string; mode?: "light" | "dark" | "auto"; dark?: boolean },
) {
  await page.goto("/");
  await page.evaluate(
    async ([image, input]) => {
      const mod = await import("/src/sdk/index.ts");
      const resolved = mod.createTheme(
        { artDirection: input.artDirection, mode: input.mode ?? "light" } as never,
        { dark: input.dark },
      );
      const ui = mod.createIntelligentUI({
        container: document.body,
        theme: resolved.mode,
        guiTheme: resolved,
        animate: false,
      } as never);
      ui.apply([
        {
          t: "comp",
          id: "fig",
          type: "figure",
          props: { img: image, alt: "Warm room", caption: "A quiet room" },
        },
        { t: "comp", id: "card", type: "card", props: { title: "Card", body: "Body" } },
        { t: "done" },
      ] as never);
    },
    [IMAGE, theme] as never,
  );
}

test("gallery art direction applies warm precision and tracked captions", async ({ page }) => {
  await mountTheme(page, { artDirection: "gallery" });
  const caption = page.locator("figcaption");
  await expect(caption).toHaveCSS("font-size", "12px");
  await expect(caption).toHaveCSS("letter-spacing", "0.96px");
  await expect(caption).toHaveCSS("text-transform", "uppercase");
  await expect(caption).toHaveCSS("color", "rgb(101, 94, 84)");
  const card = page.locator(".iui-card");
  await expect(card).toHaveCSS("background-color", "rgb(255, 253, 248)");
  await expect(card).toHaveCSS("border-radius", "4px");
});

test("technical dark art direction keeps cool surfaces and caption hierarchy", async ({ page }) => {
  await mountTheme(page, { artDirection: "technical", mode: "dark", dark: true });
  const caption = page.locator("figcaption");
  await expect(caption).toHaveCSS("font-size", "12px");
  await expect(caption).toHaveCSS("letter-spacing", "0.48px");
  await expect(caption).toHaveCSS("text-transform", "uppercase");
  await expect(caption).toHaveCSS("color", "rgb(184, 192, 204)");
  const card = page.locator(".iui-card");
  await expect(card).toHaveCSS("background-color", "rgb(24, 27, 33)");
  await expect(card).toHaveCSS("border-radius", "8px");
});
