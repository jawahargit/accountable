// Criterion 5: activities and follow-ups on contacts and deals, newest first, on the dashboard until done.
import { expect, isoToday, test } from "./fixtures";

function shift(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function log(page: import("@playwright/test").Page, type: string, text: string, followUp?: string) {
  await page.getByRole("button", { name: "Log activity" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Type").selectOption(type);
  await d.getByLabel("Description").fill(text);
  if (followUp) await d.getByLabel("Follow-up date").fill(followUp);
  await d.getByRole("button", { name: "Log activity" }).click();
  await expect(d).toBeHidden();
  await expect(page.getByTestId("timeline-entry").filter({ hasText: text })).toBeVisible();
}

test("log a note, call, email and meeting on a contact, newest first", async ({ page, api }) => {
  const contact = (await (await api.get("/api/contacts?page_size=1")).json()).items[0];
  await page.goto(`/contacts/${contact.id}`);
  await log(page, "note", "E2E note");
  await log(page, "call", "E2E call");
  await log(page, "email", "E2E email", shift(3));
  await log(page, "meeting", "E2E meeting");
  const texts = await page.getByTestId("timeline-entry").locator(".t").allTextContents();
  expect(texts.slice(0, 4)).toEqual(["E2E meeting", "E2E email", "E2E call", "E2E note"]);
  const types = await page.getByTestId("timeline-entry").evaluateAll((els) => els.slice(0, 4).map((e) => e.getAttribute("data-type")));
  expect(types).toEqual(["meeting", "email", "call", "note"]);
});

test("log on a deal, with stage changes in the timeline", async ({ page, api }) => {
  const deal = (await (await api.get("/api/deals?stage=new&page_size=1")).json()).items[0];
  await page.goto(`/deals/${deal.id}`);
  await log(page, "call", "Discussed pricing on the deal");
  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Proposal" }).click();
  await expect(page.getByText("Moved to Proposal")).toBeVisible();
  const first = page.getByTestId("timeline-entry").first();
  await expect(first).toHaveAttribute("data-type", "stage_change");
  await expect(first).toContainText("Moved from New to Proposal");
  await expect(first.getByRole("button")).toHaveCount(0);
  await expect(page.getByTestId("deal-probability")).toHaveText("40%");
  await expect(page.getByTestId("timeline-entry").nth(1)).toContainText("Discussed pricing on the deal");
});

test("edit and delete an activity", async ({ page, api }) => {
  const contact = (await (await api.get("/api/contacts?page_size=1")).json()).items[0];
  await page.goto(`/contacts/${contact.id}`);
  await log(page, "note", "Typo in this");
  await page.getByRole("button", { name: 'Edit "Typo in this"' }).click();
  await page.getByRole("dialog").getByLabel("Description").fill("Fixed the typo");
  await page.getByRole("dialog").getByRole("button", { name: "Save activity" }).click();
  await expect(page.getByTestId("timeline-entry").first()).toContainText("Fixed the typo");
  await page.getByRole("button", { name: 'Delete "Fixed the typo"' }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete activity" }).click();
  await expect(page.getByText("Fixed the typo")).toHaveCount(0);
});

test("follow-ups show on the dashboard as upcoming or overdue until marked done", async ({ page, api }) => {
  const deal = (await (await api.get("/api/deals?stage=proposal&page_size=1")).json()).items[0];
  await page.goto(`/deals/${deal.id}`);
  await log(page, "email", "Send the signed order form", shift(2));
  await log(page, "call", "Chase the late invoice", shift(-30));

  await page.getByRole("link", { name: "Dashboard" }).click();
  const upcoming = page.getByTestId("follow-up").filter({ hasText: "Send the signed order form" });
  const overdue = page.getByTestId("follow-up").filter({ hasText: "Chase the late invoice" });
  await expect(upcoming).toHaveAttribute("data-state", "upcoming");
  await expect(overdue).toHaveAttribute("data-state", "overdue");
  await expect(overdue).toContainText("30 days");
  await expect(page.getByTestId("follow-up").first()).toContainText("Chase the late invoice"); // oldest overdue first
  await expect(page.getByTestId("overdue-count")).toHaveText("7 overdue");

  await overdue.getByRole("checkbox").click();
  await expect(overdue).toHaveCount(0);
  await expect(page.getByTestId("overdue-count")).toHaveText("6 overdue");
  await page.reload();
  await expect(page.getByTestId("follow-up").filter({ hasText: "Chase the late invoice" })).toHaveCount(0);

  // Done can also be ticked on the timeline
  await page.goto(`/deals/${deal.id}`);
  const entry = page.getByTestId("timeline-entry").filter({ hasText: "Send the signed order form" });
  await entry.getByRole("checkbox").click();
  await expect(entry.getByRole("checkbox")).toBeChecked();
  await page.goto("/");
  await expect(page.getByTestId("follow-up").filter({ hasText: "Send the signed order form" })).toHaveCount(0);
  expect(isoToday()).toMatch(/\d{4}-\d{2}-\d{2}/);
});

test("log an activity from the dashboard by choosing what it's about", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Log activity" }).click();
  const d = page.getByRole("dialog");
  await d.getByRole("button", { name: "Log activity" }).click();
  await expect(d.getByText("Choose the deal or contact this is about.")).toBeVisible();
  await d.getByLabel("Relates to").selectOption({ index: 1 });
  await d.getByLabel("Description").fill("Logged from the dashboard");
  await d.getByRole("button", { name: "Log activity" }).click();
  await expect(page.getByTestId("recent").first()).toContainText("Logged from the dashboard");
});
