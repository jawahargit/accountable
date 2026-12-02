// Criterion 1: the app opens on the dashboard, with sample data on every screen.
import { expect, test } from "./fixtures";

test("the app opens on the dashboard with sample data on every screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("wordmark")).toHaveText("Accountable.");
  await expect(page.getByRole("link", { name: "Dashboard" })).toHaveClass(/active/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Good (morning|afternoon|evening)\./);
  await expect(page.getByTestId("tile-revenue")).toContainText("$");
  await expect(page.getByTestId("follow-up").first()).toBeVisible();
  await expect(page.getByTestId("recent")).toHaveCount(10);

  await page.getByRole("link", { name: "Pipeline" }).click();
  await expect(page).toHaveURL(/\/pipeline$/);
  await expect(page.getByTestId("deal-card").first()).toBeVisible();

  for (const [section, total] of [["Deals", "60"], ["Contacts", "80"], ["Organizations", "25"]]) {
    await page.getByRole("link", { name: section, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: section })).toBeVisible();
    await expect(page.getByTestId("showing")).toHaveText(`Showing 1-25 of ${total}`);
  }
});

test("each section has its own address, so back and refresh work", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByTestId("row").first().click();
  await expect(page).toHaveURL(/\/contacts\/\d+$/);
  const name = await page.getByRole("heading", { level: 1 }).textContent();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name!);
  await page.goBack();
  await expect(page).toHaveURL(/\/contacts$/);
  await page.goto("/nowhere");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
