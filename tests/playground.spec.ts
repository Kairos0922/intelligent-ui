import { expect, test } from "@playwright/test";

test("day plan playground completes a task and marks a stale task", async ({ page }) => {
  await page.goto("/day-plan-demo.html");
  await expect(page.getByRole("group", { name: "Buy milk" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Write report" })).toBeVisible();

  await page.getByTestId("complete-t1").click();
  await expect(page.locator("#last-event")).toHaveText("complete_task");

  await page.getByRole("button", { name: "Simulate calendar change" }).click();
  await expect(page.locator(".iui-day-plan-stale")).toBeVisible();
});
