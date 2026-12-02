// Criterion 2: the reset brings back the sample data. (npm run seed uses the same reset as this endpoint.)
import { expect, test } from "./fixtures";

test("after changes, the reset brings back the sample data", async ({ page, api }) => {
  await api.post("/api/organizations", { data: { name: "Temporary Co" } });
  const deal = (await (await api.get("/api/deals?page_size=1")).json()).items[0];
  await api.delete(`/api/deals/${deal.id}`);
  await page.goto("/organizations");
  await expect(page.getByTestId("showing")).toHaveText("Showing 1-25 of 26");

  await api.post("/api/test/reset", { data: {} });
  await page.reload();
  await expect(page.getByTestId("showing")).toHaveText("Showing 1-25 of 25");
  await page.goto("/deals");
  await expect(page.getByTestId("showing")).toHaveText("Showing 1-25 of 60");
});
