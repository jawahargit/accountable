// Criterion 4: the board.
import type { APIRequestContext, Page } from "@playwright/test";

import { drag, shownOrder } from "./drag";
import { dollars, expect, test } from "./fixtures";

type Card = { id: number; name: string; stage: string; probability: number; value_cents: number; expected_cents: number };

async function board(api: APIRequestContext) {
  return (await api.get("/api/pipeline")).json();
}
async function order(api: APIRequestContext, stage: string): Promise<number[]> {
  return (await board(api)).columns.find((c: { stage: string }) => c.stage === stage).cards.map((d: Card) => d.id);
}
const column = (page: Page, stage: string) => page.getByTestId(`column-${stage}`);
const cardEl = (page: Page, id: number) => page.locator(`[data-deal-id="${id}"]`);

test("drag a card to another column: stage, probability and figures change", async ({ page, api }) => {
  await page.goto("/pipeline");
  const b = await board(api);
  const card: Card = b.columns[0].cards[0];
  const target = b.columns[2]; // Proposal
  await drag(page, cardEl(page, card.id), column(page, "proposal").getByTestId("deal-card").first(), "above");

  // The figures change as the card lands
  const newTotal = b.columns[0].total_cents - card.value_cents;
  await expect(column(page, "new").getByTestId("total")).toHaveText(dollars(newTotal));
  await expect(column(page, "new").getByTestId("count")).toHaveText(String(b.columns[0].count - 1));
  await expect(column(page, "proposal").getByTestId("total")).toHaveText(dollars(target.total_cents + card.value_cents));
  const expectedNow = b.open_expected_cents - card.expected_cents + Math.round(card.value_cents * 0.4);
  await expect(page.getByTestId("board-expected")).toHaveText(dollars(expectedNow));
  await expect(page.getByTestId("board-total")).toHaveText(dollars(b.open_value_cents));
  await expect(page.getByTestId("sidebar-expected")).toContainText(dollars(expectedNow));
  await expect(cardEl(page, card.id).getByTestId("probability")).toHaveText("40%");

  // The server agrees, and the deals list shows the stage and probability
  await expect.poll(() => order(api, "proposal")).toEqual([card.id, ...target.cards.map((c: Card) => c.id)]);
  await page.goto(`/deals?q=${encodeURIComponent(card.name)}`);
  const row = page.getByTestId("row").filter({ hasText: "Proposal" }).filter({ hasText: "40%" });
  await expect(row.first()).toBeVisible();
});

test("drag within a column, to the top and the bottom, and it stays after a reload", async ({ page, api }) => {
  await page.goto("/pipeline");
  const start = await order(api, "qualified");
  const cards = () => column(page, "qualified").getByTestId("deal-card");

  // Bottom card to the top
  const last = start[start.length - 1];
  await drag(page, cardEl(page, last), cards().first(), "above");
  await expect.poll(() => order(api, "qualified")).toEqual([last, ...start.slice(0, -1)]);

  // Top card to the bottom
  await drag(page, cardEl(page, last), cards().last(), "below");
  await expect.poll(() => order(api, "qualified")).toEqual(start);

  // Second card to the middle: it stays exactly where the drop slot showed it
  const mid = start[1];
  let expected: number[] = [];
  await drag(page, cardEl(page, mid), cardEl(page, start[3]), "center", async () => {
    expected = await shownOrder(column(page, "qualified"));
  });
  const at = expected.indexOf(mid);
  expect(at).toBeGreaterThan(1);
  expect(at).toBeLessThan(expected.length - 1);
  await expect.poll(() => order(api, "qualified")).toEqual(expected);

  await page.reload();
  const shown = await cards().evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-deal-id"))));
  expect(shown).toEqual(expected);
});

test("a Won card can be reordered but not moved to another stage", async ({ page, api }) => {
  await page.goto("/pipeline");
  const won = await order(api, "won");
  await drag(page, cardEl(page, won[0]), column(page, "negotiation").getByTestId("deal-card").first(), "above");
  await page.waitForTimeout(500);
  expect(await order(api, "won")).toEqual(won);
  await expect(column(page, "won").locator(`[data-deal-id="${won[0]}"]`)).toBeVisible();

  let shown: number[] = [];
  await drag(page, cardEl(page, won[0]), cardEl(page, won[2]), "below", async () => {
    shown = await shownOrder(column(page, "won"));
  });
  expect(shown.indexOf(won[0])).toBeGreaterThan(0);
  await expect.poll(() => order(api, "won")).toEqual(shown);
  await page.reload();
  expect(await shownOrder(column(page, "won"))).toEqual(shown);
});

test("a failed move puts the card back with a message", async ({ page, api }) => {
  await page.goto("/pipeline");
  const first = (await order(api, "new"))[0];
  await page.route("**/api/deals/*/move", (route) =>
    route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ detail: "The server said no.", field: null }) }),
  );
  await drag(page, cardEl(page, first), column(page, "negotiation").getByTestId("deal-card").first(), "above");
  await expect(page.getByText(/couldn't be moved\. The server said no\./)).toBeVisible();
  await expect(column(page, "new").locator(`[data-deal-id="${first}"]`)).toBeVisible();
  expect((await order(api, "new"))[0]).toBe(first);
});

test("a deal added in a column starts at that stage, at the foot", async ({ page, api }) => {
  await page.goto("/pipeline");
  await column(page, "negotiation").getByRole("button", { name: "Add deal" }).click();
  const d = page.getByRole("dialog");
  await expect(d.getByRole("heading", { name: "Add deal in Negotiation" })).toBeVisible();
  await d.getByLabel("Name").fill("Board-born deal");
  await d.getByLabel("Organization").selectOption({ label: "Summit Bank" });
  await d.getByLabel("Value, US dollars").fill("12000");
  await d.getByRole("button", { name: "Add deal" }).click();
  await expect(column(page, "negotiation").getByTestId("deal-card").last()).toContainText("Board-born deal");
  await expect(column(page, "negotiation").getByTestId("deal-card").last()).toContainText("60%");
  const deals = (await (await api.get("/api/deals?q=board-born")).json()).items;
  expect(deals[0].stage).toBe("negotiation");
});

test("late cards stand out", async ({ page, api }) => {
  await page.goto("/pipeline");
  const late = (await board(api)).columns.flatMap((c: { cards: (Card & { late: boolean })[] }) => c.cards).filter((c: { late: boolean }) => c.late);
  await expect(page.getByTestId("late")).toHaveCount(late.length);
  const one = cardEl(page, late[0].id).getByTestId("late");
  await expect(one).toHaveText(/^Late, \d+ \w{3}/);
  expect(await one.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(217, 19, 66)");
});

test("the board works with the keyboard", async ({ page, api }) => {
  await page.goto("/pipeline");
  const start = await order(api, "new");
  const card = cardEl(page, start[0]);
  await card.focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("drag-overlay")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(column(page, "qualified").getByTestId("drop-slot")).toBeVisible();
  await page.keyboard.press("Space");
  await expect.poll(async () => (await order(api, "qualified")).includes(start[0])).toBe(true);
  const deal = (await (await api.get(`/api/deals/${start[0]}`)).json());
  expect(deal.stage).toBe("qualified");
  expect(deal.probability).toBe(20);

  // Enter opens the deal
  await cardEl(page, start[1]).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/deals/${start[1]}$`));
});

test("clicking a card opens the deal", async ({ page, api }) => {
  await page.goto("/pipeline");
  const id = (await order(api, "proposal"))[0];
  await cardEl(page, id).click();
  await expect(page).toHaveURL(new RegExp(`/deals/${id}$`));
});
