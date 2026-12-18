import { expect, test } from "@playwright/test";
import type { IuiEvent } from "../packages/core/dist-lib/index.js";

declare global {
  interface Window {
    __composeEvents?: IuiEvent[];
  }
}

const CAPABILITIES = {
  canNotify: false,
  canPersist: false,
  canOpenWallet: false,
  canVerifyPass: false,
  canWriteCalendar: false,
  canDeepLink: true,
};

test("claim-proof-action renders in order and emits the host-declared action", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async (capabilities) => {
    const { createIntelligentUI } = await import("/src/sdk/index.ts");
    const { composeClaimProofAction } = await import("/src/sdk/compose.ts");
    const manifest = {
      schemaVersion: "1.0",
      hostId: "compose-browser-test",
      capabilities,
      actions: [
        {
          name: "start_day",
          description: "Start the day",
          risk: "read",
          requiresConfirmation: false,
          idempotent: true,
          compensation: "none",
          timeoutMs: 5000,
          argsSchema: {
            type: "object",
            properties: { source: { type: "string", enum: ["today"] } },
            required: ["source"],
            additionalProperties: false,
          },
        },
      ],
    };
    const events: IuiEvent[] = [];
    const ui = createIntelligentUI({
      container: document.body,
      locale: "en-US",
      theme: "light",
      animate: false,
      capabilities: manifest,
      onEvent: (event: IuiEvent) => events.push(event),
    });
    const ops = composeClaimProofAction({
      claim: "Plan the day once",
      claimLevel: 2,
      proof: {
        type: "properties",
        props: {
          title: "This week",
          items: [{ label: "Focus time", value: "6h 20m" }],
        },
      },
      explanation: "The host measured focus time from saved tasks.",
      provenanceNote: "Source: host task records.",
      action: { name: "start_day", label: "Start the day", args: { source: "today" } },
      capabilities: manifest,
      locale: "en-US",
      timeZone: "UTC",
    });
    ui.apply(ops);
    window.__composeEvents = events;
  }, CAPABILITIES);

  const prose = page.locator(".iui-prose").first();
  await expect(prose.locator("h2")).toHaveText("Plan the day once");
  await expect(prose.locator('[data-block="properties"]')).toBeVisible();
  const action = prose.getByRole("button", { name: "Start the day", exact: true });
  await expect(action).toBeVisible();
  const painted = await action.evaluate((el) => {
    const style = getComputedStyle(el);
    const host = el.closest(".iui-theme") ?? document.body;
    const probe = document.createElement("span");
    probe.style.backgroundColor = "var(--iui-button-primary-bg)";
    host.append(probe);
    const expected = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return {
      background: style.backgroundColor,
      expected,
      height: el.getBoundingClientRect().height,
      radius: Number.parseFloat(style.borderRadius),
    };
  });
  expect(painted.background).toBe(painted.expected);
  expect(painted.height).toBeGreaterThanOrEqual(44);
  expect(painted.radius).toBeGreaterThanOrEqual(20);

  const order = await page.evaluate(() =>
    [...document.querySelectorAll(".iui-prose")[0].children].map((node) => {
      if (node.getAttribute("data-block")) return node.getAttribute("data-block");
      if (node.classList.contains("iui-answer-actions")) return "actions";
      return node.tagName.toLowerCase();
    }),
  );
  expect(order).toEqual(["h2", "properties", "p", "p", "actions"]);

  await action.click();
  await expect
    .poll(async () => page.evaluate(() => window.__composeEvents ?? []))
    .toContainEqual({
      type: "action",
      answerId: expect.any(String),
      actionId: "landing-action",
      name: "start_day",
      args: { source: "today" },
    });
});

test("an omitted action leaves no answer action or primary action slot", async ({ page }) => {
  await page.goto("/");
  const slots = await page.evaluate(async () => {
    const { createIntelligentUI } = await import("/src/sdk/index.ts");
    const { composeClaimProofAction } = await import("/src/sdk/compose.ts");
    const ui = createIntelligentUI({
      container: document.body,
      locale: "en-US",
      theme: "light",
      animate: false,
    });
    ui.apply(
      composeClaimProofAction({
        claim: "## One decision",
        proof: { type: "card", props: { title: "Proof" } },
        locale: "en-US",
        timeZone: "UTC",
      }),
    );
    return ui.answers[0]?.envelope?.slots;
  });
  expect(slots?.primaryAction).toBeUndefined();
  await expect(page.locator(".iui-answer-actions")).toHaveCount(0);
  await expect(page.locator(".iui-answer-action")).toHaveCount(0);
});
