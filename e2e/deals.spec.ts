// Criterion 2 for deals, and late deals standing out in the table.
import { expect, test } from "./fixtures";

test("add, search, sort, edit and delete a deal", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Name").fill("Quantum ledger pilot");
  await d.getByLabel("Organization").selectOption({ label: "Atlas Financial" });
  await d.getByLabel("Value, US dollars").fill("48,500");
  await d.getByLabel("Stage").selectOption("proposal");
  await expect(d.getByLabel(/Probability/)).toHaveValue("40");
  await d.getByLabel(/close date/i).fill("2030-06-15");
  await d.getByRole("button", { name: "Add deal" }).click();
  await expect(page.getByText("Deal added")).toBeVisible();

  await page.getByRole("searchbox", { name: "Search deals" }).fill("quantum");
  const row = page.getByTestId("row");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("$48,500");
  await expect(row).toContainText("40%");
  await expect(row).toContainText("$19,400");
  await expect(row).toContainText("Proposal");

  await page.getByRole("button", { name: "Edit Quantum ledger pilot" }).click();
  await d.getByLabel(/Probability/).fill("55");
  await d.getByRole("button", { name: "Save deal" }).click();
  await page.reload();
  await expect(row).toContainText("55%");
  await expect(row).toContainText("Proposal");

  await page.getByRole("button", { name: "Delete Quantum ledger pilot" }).click();
  await expect(page.getByTestId("delete-message")).toHaveText("Delete Quantum ledger pilot? Nothing else is linked to it.");
  await page.getByRole("button", { name: "Delete deal" }).click();
  await expect(page.getByText("Deal deleted")).toBeVisible();
  await page.reload();
  await expect(row).toHaveCount(0);
});

test("deals sort by value both ways", async ({ page }) => {
  await page.goto("/deals");
  const values = async () =>
    (await page.getByTestId("row").locator("td:nth-child(5)").allTextContents()).map((v) => Number(v.replace(/[$,]/g, "")));
  await page.getByRole("button", { name: /^Value/ }).click();
  await expect.poll(async () => { const v = await values(); return v.join() === [...v].sort((a, b) => a - b).join(); }).toBe(true);
  await page.getByRole("button", { name: /^Value/ }).click();
  await expect.poll(async () => { const v = await values(); return v.join() === [...v].sort((a, b) => b - a).join(); }).toBe(true);
});

test("late deals stand out in the table", async ({ page, api }) => {
  const board = await (await api.get("/api/pipeline")).json();
  const lateCards = board.columns.flatMap((c: { cards: { late: boolean; name: string }[] }) => c.cards).filter((c: { late: boolean }) => c.late);
  expect(lateCards).toHaveLength(5);
  await page.goto(`/deals?q=${encodeURIComponent(lateCards[0].name)}`);
  const lateRow = page.getByTestId("row").filter({ has: page.locator("[data-late]") });
  await expect(lateRow).toHaveCount(1);
  await expect(lateRow.getByText("Late", { exact: true })).toBeVisible();
  const color = await lateRow.locator("td.late-date").evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe("rgb(217, 19, 66)");
});

test("the deal form keeps the main contact to the organization's people", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Organization").selectOption({ label: "Meridian Health" });
  const options = await d.getByLabel("Main contact").locator("option").allTextContents();
  await d.getByLabel("Main contact").selectOption({ index: 1 });
  await d.getByLabel("Organization").selectOption({ label: "Summit Bank" });
  await expect(d.getByLabel("Main contact")).toHaveValue("");
  const other = await d.getByLabel("Main contact").locator("option").allTextContents();
  expect(other.slice(1).some((o) => options.includes(o))).toBe(false);
});

test("deleting a deal removes its timeline entries", async ({ page, api }) => {
  const deal = (await (await api.get("/api/deals?stage=won&page_size=1")).json()).items[0];
  const impact = await (await api.get(`/api/deals/${deal.id}/delete-impact`)).json();
  expect(impact.counts.activities).toBeGreaterThan(0);
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByTestId("delete-message")).toHaveText(impact.message);
  await page.getByRole("button", { name: "Delete deal" }).click();
  await expect(page).toHaveURL(/\/deals$/);
  expect((await api.get(`/api/deals/${deal.id}`)).status()).toBe(404);
});
