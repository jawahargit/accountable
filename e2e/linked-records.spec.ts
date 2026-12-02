// Criterion 3: status filter, linked records on each page, and a contact's timeline with its deals' activities.
import { expect, test } from "./fixtures";

test("contacts filter by status", async ({ page, api }) => {
  await page.goto("/contacts");
  for (const [label, status] of [["Lead", "lead"], ["Qualified", "qualified"], ["Customer", "customer"]]) {
    const total = (await (await api.get(`/api/contacts?status=${status}`)).json()).total;
    await page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: label }).click();
    await expect(page.getByTestId("showing")).toHaveText(`Showing 1-${Math.min(25, total)} of ${total}`);
    await expect
      .poll(async () => [...new Set(await page.getByTestId("row").locator("td:nth-child(6)").allTextContents())])
      .toEqual([label]);
  }
  await page.reload();
  await expect(page.getByRole("button", { name: "Customer" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "All" }).click();
  await expect(page.getByTestId("showing")).toHaveText("Showing 1-25 of 80");
});

test("an organization's page shows its contacts and deals", async ({ page, api }) => {
  const org = (await (await api.get("/api/organizations?q=meridian")).json()).items[0];
  const contacts = (await (await api.get(`/api/contacts?organization_id=${org.id}`)).json()).items;
  const deals = (await (await api.get(`/api/deals?organization_id=${org.id}`)).json()).items;
  await page.goto("/organizations");
  await page.getByRole("searchbox", { name: "Search organizations" }).fill("meridian");
  await page.getByTestId("row").filter({ hasText: "Meridian Health" }).locator("td").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meridian Health");
  await expect(page.getByTestId("org-contacts").locator("a")).toHaveCount(contacts.length);
  await expect(page.getByTestId("org-deals").locator("a")).toHaveCount(deals.length);
  await page.getByTestId("org-contacts").locator("a").first().click();
  await expect(page).toHaveURL(/\/contacts\/\d+$/);
  await expect(page.getByRole("link", { name: "Meridian Health" })).toBeVisible();
});

test("adding a contact from an organization fills it in", async ({ page, api }) => {
  const org = (await (await api.get("/api/organizations?q=lumen")).json()).items[0];
  await page.goto(`/organizations/${org.id}`);
  await page.getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByRole("dialog").getByLabel("Organization")).toHaveValue(String(org.id));
  await page.getByRole("dialog").getByLabel("First name").fill("Nova");
  await page.getByRole("dialog").getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByTestId("org-contacts")).toContainText("Nova");
});

test("a deal's page links its organization and main contact", async ({ page, api }) => {
  const deal = (await (await api.get("/api/deals?page_size=100")).json()).items.find((d: { main_contact_id: number | null }) => d.main_contact_id);
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("link", { name: deal.organization_name })).toHaveAttribute("href", `/organizations/${deal.organization_id}`);
  await expect(page.getByRole("link", { name: deal.main_contact_name })).toHaveAttribute("href", `/contacts/${deal.main_contact_id}`);
});

test("a contact's timeline includes the activities on its deals", async ({ page, api }) => {
  const deal = (await (await api.get("/api/deals?page_size=100")).json()).items.find((d: { main_contact_id: number | null }) => d.main_contact_id);
  await api.post("/api/activities", { data: { type: "meeting", deal_id: deal.id, description: "Workshop on the deal itself" } });
  await page.goto(`/contacts/${deal.main_contact_id}`);
  const entry = page.getByTestId("timeline-entry").filter({ hasText: "Workshop on the deal itself" });
  await expect(entry).toBeVisible();
  await expect(entry.getByRole("link", { name: deal.name })).toBeVisible();
  await expect(page.getByTestId("contact-deals")).toContainText(deal.name);
});
