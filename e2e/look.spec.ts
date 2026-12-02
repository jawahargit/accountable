// The brand fonts load, page titles use Instrument Sans, token colors are used; and screenshots of the
// dashboard and pipeline at 1440 pixels are saved beside the mockup's, for a person to compare.
import { expect, test } from "./fixtures";

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

test("the brand fonts are loaded and used as the brand says", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() =>
    ["Instrument Sans", "Instrument Serif", "JetBrains Mono"].map((f) => document.fonts.check(`16px "${f}"`)),
  );
  expect(loaded).toEqual([true, true, true]);
  const font = (sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).fontFamily);
  expect(await font(".greeting")).toContain("Instrument Serif"); // the greeting is an accent
  expect(await font(".wordmark")).toContain("Instrument Serif");
  expect(await font(".tile .f")).toContain("JetBrains Mono");
  for (const path of ["/pipeline", "/deals", "/contacts", "/organizations"]) {
    await page.goto(path);
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
    expect(await h1.evaluate((el) => getComputedStyle(el).fontFamily)).not.toContain("Instrument Serif");
    expect(await h1.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Instrument Sans");
  }
});

test("the sidebar, tiles and column headers use the token colors", async ({ page }) => {
  await page.goto("/");
  const bg = (loc: ReturnType<typeof page.locator>) => loc.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await bg(page.locator(".side"))).toBe(rgb("#073B4C"));
  expect(await bg(page.locator(".nav a.active"))).toBe(rgb("#06D6A0"));
  expect(await bg(page.getByTestId("tile-revenue"))).toBe(rgb("#06D6A0"));
  expect(await bg(page.getByTestId("tile-pipeline"))).toBe(rgb("#FFC145"));
  expect(await bg(page.getByTestId("tile-expected"))).toBe(rgb("#F78C6B"));
  expect(await bg(page.locator("body"))).toBe(rgb("#F0F4F5"));
  await page.goto("/pipeline");
  const expected = { new: "#06D6A0", qualified: "#FFC145", proposal: "#F78C6B", negotiation: "#0F789B", won: "#073B4C", lost: "#A3B4BA" };
  for (const [stage, color] of Object.entries(expected)) {
    expect(await bg(page.getByTestId(`column-${stage}`).locator("header"))).toBe(rgb(color));
  }
});

test("screenshots of the dashboard and pipeline at 1440 pixels, beside the mockup's", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "test-results/look/app-dashboard.png", fullPage: true });
  await page.goto("/pipeline");
  await expect(page.getByTestId("deal-card").first()).toBeVisible();
  await page.screenshot({ path: "test-results/look/app-pipeline.png", fullPage: true });
  await info.attach("note", { body: "Compare with docs/mockups/c-midnight-dashboard.png and c-midnight-pipeline.png" });
});
