import { expect, test } from "@playwright/test";
import type { Op } from "../packages/core/dist-lib/index.js";

test("P9-14 del op removes a mounted block from the page", async ({ page }) => {
  await page.goto("/");
  const ops: Op[] = [
    { t: "comp", id: "keep", type: "card", props: { title: "Keep me", body: "stay" } },
    { t: "comp", id: "gone", type: "card", props: { title: "Delete me", body: "bye" } },
  ];
  await page.evaluate(async (appliedOps) => {
    const mod = await import("/src/sdk/index.ts");
    const ui = mod.createIntelligentUI({ container: document.body, theme: "light", animate: false });
    const answer = ui.begin() as unknown as { write: (s: string) => void; end: () => void };
    (window as unknown as { __ans: typeof answer }).__ans = answer;
    for (const op of appliedOps as Array<Record<string, unknown>>) {
      answer.write(JSON.stringify(op) + "\n");
    }
  }, ops as never);

  await expect(page.getByText("Delete me")).toBeVisible();
  await page.evaluate(async () => {
    const answer = (window as unknown as { __ans: { write: (s: string) => void; end: () => void } }).__ans;
    answer.write('{"t":"del","id":"gone"}\n');
    answer.write('{"t":"done"}\n');
    answer.end();
  });
  await expect(page.getByText("Delete me")).toHaveCount(0);
  await expect(page.getByText("Keep me")).toBeVisible();
});
