// Criterion 2 for organizations: add, search, sort, edit, delete; changes survive a reload;
// duplicates are refused; deleting asks first and follows the rules.
import { expect, test } from "./fixtures";

test("add, search, sort, edit and delete an organization", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Zephyr Analytics");
  await dialog.getByLabel("Website").fill("https://zephyr.example");
  await dialog.getByLabel("Industry").selectOption("Software");
  await dialog.getByLabel("Notes").fill("Met at the spring expo.");
  await dialog.getByRole("button", { name: "Add organization" }).click();
  await expect(page.getByText("Organization added")).toBeVisible();
  await expect(page.getByTestId("showing")).toHaveText("Showing 1-25 of 26");

  // Search, after a pause
  await page.getByRole("searchbox", { name: "Search organizations" }).fill("ZEPHYR");
  await expect(page.getByTestId("row")).toHaveCount(1);
  await expect(page.getByTestId("row")).toContainText("zephyr.example");

  // Survives a reload (the search is in the address too)
  await page.reload();
  await expect(page.getByTestId("row")).toHaveCount(1);

  // Edit
  await page.getByRole("button", { name: "Edit Zephyr Analytics" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Zephyr Data");
  await page.getByRole("dialog").getByRole("button", { name: "Save organization" }).click();
  await expect(page.getByTestId("row")).toContainText("Zephyr Data");
  await page.reload();
  await expect(page.getByTestId("row")).toContainText("Zephyr Data");

  // Delete, after confirming
  await page.getByRole("button", { name: "Delete Zephyr Data" }).click();
  await expect(page.getByTestId("delete-message")).toHaveText("Delete Zephyr Data? Nothing else is linked to it.");
  await page.getByRole("button", { name: "Delete organization" }).click();
  await expect(page.getByText("Nothing matches “ZEPHYR”.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Nothing matches “ZEPHYR”.")).toBeVisible();
});

test("search, sort and edit survive a reload", async ({ page }) => {
  await page.goto("/organizations");
  // Sort by name, both ways
  const firstName = () => page.getByTestId("row").first().locator("td").first().textContent();
  await expect(page.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "ascending");
  const asc = await firstName();
  await page.getByRole("button", { name: /^Name/ }).click();
  await expect(page.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
  await expect.poll(firstName).not.toBe(asc);
  // Sort by open pipeline value, largest first
  await page.getByRole("button", { name: /Open pipeline value/ }).click();
  await page.getByRole("button", { name: /Open pipeline value/ }).click();
  await expect
    .poll(async () => {
      const cents = (await page.getByTestId("row").locator("td:nth-child(6)").allTextContents()).map((v) => Number(v.replace(/[$,]/g, "")));
      return cents.join() === [...cents].sort((a, b) => b - a).join();
    })
    .toBe(true);

  // Edit, then reload
  await page.goto("/organizations?q=harbor");
  await page.getByRole("button", { name: "Edit Harbor Logistics" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Harbor Logistics Group");
  await page.getByRole("dialog").getByRole("button", { name: "Save organization" }).click();
  await expect(page.getByText("Organization saved")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("row").first()).toContainText("Harbor Logistics Group");
});

test("a duplicate name is refused, ignoring capitals and spaces", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("  meridian HEALTH ");
  await page.getByRole("dialog").getByRole("button", { name: "Add organization" }).click();
  await expect(page.getByRole("dialog").getByText("Another organization already has this name: Meridian Health.")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("deleting asks first: blocked with deals, contacts kept otherwise", async ({ page, api }) => {
  await page.goto("/organizations?q=harbor");
  await page.getByRole("button", { name: "Delete Harbor Logistics" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("delete-message")).toHaveText(/Harbor Logistics has \d+ deals?\. Move or delete them first\./);
  await expect(dialog.getByRole("button", { name: /^Delete/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();

  // An organization with contacts but no deals
  const org = await (await api.post("/api/organizations", { data: { name: "Short-lived Ltd" } })).json();
  await api.post("/api/contacts", { data: { first_name: "Kim", last_name: "Stays", organization_id: org.id } });
  await page.goto("/organizations?q=short-lived");
  await page.getByRole("button", { name: "Delete Short-lived Ltd" }).click();
  await expect(dialog.getByTestId("delete-message")).toHaveText("Delete Short-lived Ltd? Its 1 contact will be kept with no organization.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("row")).toHaveCount(1); // cancel keeps it
  await page.getByRole("button", { name: "Delete Short-lived Ltd" }).click();
  await dialog.getByRole("button", { name: "Delete organization" }).click();
  await expect(page.getByText("Organization deleted")).toBeVisible();
  await expect(page.getByTestId("row")).toHaveCount(0);
  await page.goto("/contacts?q=kim stays");
  await expect(page.getByTestId("row")).toHaveCount(1);
  await expect(page.getByTestId("row").locator("td").nth(1)).toHaveText("—");
});
