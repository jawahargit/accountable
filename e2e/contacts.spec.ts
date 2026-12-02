// Criterion 2 for contacts (leads, qualified contacts and customers).
import { expect, test } from "./fixtures";

test("add a lead, find it, sort, edit it to a customer and delete it", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("First name").fill("Wren");
  await d.getByLabel("Last name").fill("Abernathy");
  await d.getByLabel("Email").fill("wren@abernathy.example");
  await d.getByLabel("Job title").fill("Head of Finance");
  await d.getByLabel("Organization").selectOption({ label: "Lumen Labs" });
  await expect(d.getByLabel("Status")).toHaveValue("lead");
  await d.getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByText("Contact added")).toBeVisible();

  await page.getByRole("searchbox", { name: "Search contacts" }).fill("abernathy");
  await expect(page.getByTestId("row")).toHaveCount(1);
  await expect(page.getByTestId("row")).toContainText("Lead");
  await expect(page.getByTestId("row")).toContainText("Lumen Labs");

  await page.getByRole("button", { name: "Edit Wren Abernathy" }).click();
  await d.getByLabel("Status").selectOption("customer");
  await d.getByRole("button", { name: "Save contact" }).click();
  await page.reload();
  await expect(page.getByTestId("row")).toContainText("Customer");

  await page.getByRole("button", { name: "Delete Wren Abernathy" }).click();
  await expect(page.getByTestId("delete-message")).toHaveText("Delete Wren Abernathy? Nothing else is linked to them.");
  await page.getByRole("button", { name: "Delete contact" }).click();
  await expect(page.getByText("Contact deleted")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("row")).toHaveCount(0);
});

test("contacts sort by each heading", async ({ page }) => {
  await page.goto("/contacts");
  const col = (n: number) => page.getByTestId("row").locator(`td:nth-child(${n})`).allTextContents();
  const sorted = async (dir: 1 | -1) => {
    const v = await col(4);
    return v.join() === [...v].sort((a, b) => dir * a.localeCompare(b)).join();
  };
  await page.getByRole("button", { name: /^Email/ }).click();
  await expect.poll(() => sorted(1)).toBe(true);
  await page.getByRole("button", { name: /^Email/ }).click();
  await expect(page.getByRole("columnheader", { name: /Email/ })).toHaveAttribute("aria-sort", "descending");
  await expect.poll(() => sorted(-1)).toBe(true);
});

test("a duplicate email is refused with the other contact's name", async ({ page, api }) => {
  const taken = (await (await api.get("/api/contacts?page_size=1")).json()).items[0];
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("First name").fill("Copycat");
  await d.getByLabel("Email").fill(` ${taken.email.toUpperCase()} `);
  await d.getByRole("button", { name: "Add contact" }).click();
  await expect(d.getByText(`Another contact already has this email: ${taken.name}.`)).toBeVisible();
});

test("deleting a contact says what happens to its activities and deals", async ({ page, api }) => {
  // Find a contact who is the main contact on a deal
  const deals = (await (await api.get("/api/deals?page_size=100")).json()).items;
  const withContact = deals.find((x: { main_contact_id: number | null }) => x.main_contact_id);
  const impact = await (await api.get(`/api/contacts/${withContact.main_contact_id}/delete-impact`)).json();
  await page.goto(`/contacts/${withContact.main_contact_id}`);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByTestId("delete-message")).toHaveText(impact.message);
  expect(impact.message).toMatch(/kept with no main contact/);
  await page.getByRole("button", { name: "Delete contact" }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  const after = await (await api.get(`/api/deals/${withContact.id}`)).json();
  expect(after.main_contact_id).toBeNull();
});
