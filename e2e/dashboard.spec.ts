// Criterion 6: the dashboard's figures match the data, and follow a deal marked won or a new follow-up.
import { dollars, expect, test } from "./fixtures";

const short = (cents: number) => {
  const d = Math.round(cents / 100);
  if (d >= 1e6) return "$" + (d / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M";
  return d >= 1000 ? "$" + Math.round(d / 1000) + "K" : "$" + d;
};

test("the figures match the API", async ({ page, api }) => {
  const d = await (await api.get("/api/dashboard")).json();
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue")).toContainText(dollars(d.revenue_won_cents));
  await expect(page.getByTestId("tile-revenue")).toContainText(`${d.deals_won} deals won`);
  await expect(page.getByTestId("tile-pipeline")).toContainText(short(d.open_value_cents));
  await expect(page.getByTestId("tile-pipeline")).toContainText(`${d.open_deals} open deals`);
  await expect(page.getByTestId("tile-expected")).toContainText(short(d.open_expected_cents));
  await expect(page.getByTestId("tile-winrate")).toContainText(`${d.win_rate}%`);
  await expect(page.getByTestId("tile-winrate")).toContainText(`${d.deals_won} won, ${d.deals_lost} lost`);
  await expect(page.getByTestId("attention")).toContainText(`${d.overdue_count} follow-ups are overdue and ${d.late_deals} deals are running late.`);
  await expect(page.getByTestId("funnel-legend")).toContainText(`Late${d.late_deals}`);
  for (const band of d.funnel) {
    await expect(page.getByText(`${band.name} · ${dollars(band.value_cents)}`)).toBeVisible();
  }
  await expect(page.getByTestId("follow-up")).toHaveCount(d.follow_ups.length);
  await expect(page.getByTestId("recent")).toHaveCount(10);
  // Charts are drawn
  await expect(page.getByRole("img", { name: /Revenue won by month/ }).locator(".recharts-area")).toBeVisible();
  await expect(page.getByRole("img", { name: /Deals won by month/ }).locator(".recharts-bar-rectangle")).toHaveCount(12);
});

test("marking a deal won changes the figures", async ({ page, api }) => {
  const before = await (await api.get("/api/dashboard")).json();
  const deal = (await (await api.get("/api/deals?stage=negotiation&page_size=1")).json()).items[0];
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Won" }).click();
  await expect(page.getByText("Won is final.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByTestId("tile-revenue")).toContainText(dollars(before.revenue_won_cents + deal.value_cents));
  await expect(page.getByTestId("tile-revenue")).toContainText(`${before.deals_won + 1} deals won`);
  await expect(page.getByTestId("tile-pipeline")).toContainText(`${before.open_deals - 1} open deals`);
  const rate = Math.round((100 * (before.deals_won + 1)) / (before.deals_won + 1 + before.deals_lost));
  await expect(page.getByTestId("tile-winrate")).toContainText(`${rate}%`);
  await expect(page.getByTestId("recent").first()).toContainText("Moved from Negotiation to Won");
});

test("a new follow-up shows on the dashboard", async ({ page, api }) => {
  const contact = (await (await api.get("/api/contacts?page_size=1")).json()).items[0];
  const today = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  await api.post("/api/activities", {
    data: { type: "call", contact_id: contact.id, description: "Ring back today", follow_up_date: `${today.getFullYear()}-${p(today.getMonth() + 1)}-${p(today.getDate())}` },
  });
  await page.goto("/");
  const row = page.getByTestId("follow-up").filter({ hasText: "Ring back today" });
  await expect(row).toContainText("Today");
  await expect(row.getByRole("link", { name: contact.name })).toBeVisible();
});
