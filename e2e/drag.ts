// Drags with the real mouse in small steps: press, move past dnd-kit's activation distance, move to
// the target, release. Playwright's one-step dragTo doesn't trigger dnd-kit's pointer sensor reliably.
import type { Locator, Page } from "@playwright/test";

export type Where = "above" | "below" | "center";

export async function drag(
  page: Page,
  source: Locator,
  target: Locator,
  where: Where = "center",
  beforeRelease?: () => Promise<void>,
): Promise<void> {
  await source.scrollIntoViewIfNeeded();
  const s = await source.boundingBox();
  if (!s) throw new Error("drag: the card to drag isn't visible");
  const sx = s.x + s.width / 2;
  const sy = s.y + Math.min(s.height / 2, 30);

  await page.mouse.move(sx, sy);
  await page.mouse.down();
  // Past the 6px activation distance, in a few steps, so the pointer sensor starts the drag.
  await page.mouse.move(sx + 4, sy + 4, { steps: 3 });
  await page.mouse.move(sx + 10, sy + 10, { steps: 3 });

  // The target may be below the fold: bring it into view mid-drag (dnd-kit follows scrolling), then measure.
  await target.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
  await page.mouse.move(sx + 10, sy + 12, { steps: 2 });
  const t = await target.boundingBox();
  if (!t) throw new Error("drag: the drop target isn't visible");
  const tx = t.x + t.width / 2;
  const ty = where === "above" ? t.y + Math.min(8, t.height / 4) : where === "below" ? t.y + t.height - Math.min(8, t.height / 4) : t.y + t.height / 2;

  await page.mouse.move(tx, ty, { steps: 25 });
  // A last nudge lets collision detection settle on the final target.
  await page.mouse.move(tx, ty + (where === "above" ? -2 : 2), { steps: 3 });
  await page.mouse.move(tx, ty, { steps: 2 });
  if (beforeRelease) await beforeRelease();
  await page.mouse.up();
}

/**
 * The ids in a column in the order they appear on screen, counting the drop slot as the card being
 * dragged. Within a column dnd-kit moves cards with transforms, so on-screen order isn't DOM order.
 */
export async function shownOrder(column: Locator): Promise<number[]> {
  return column
    .getByTestId("cards")
    .locator("[data-deal-id], [data-slot-id]")
    .evaluateAll((els) =>
      els
        .map((e) => ({ top: e.getBoundingClientRect().top, id: Number(e.getAttribute("data-deal-id") ?? e.getAttribute("data-slot-id")) }))
        .sort((a, b) => a.top - b.top)
        .map((x) => x.id),
    );
}
