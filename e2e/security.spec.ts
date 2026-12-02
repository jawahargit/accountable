// Criterion 8: harmful text is never run, another site can't read the API, and the app can't be framed.
import { API, expect, test } from "./fixtures";

test("a <script> in a name and notes is shown as typed and runs nothing", async ({ page }) => {
  let dialogs = 0;
  page.on("dialog", (d) => {
    dialogs++;
    void d.dismiss();
  });
  const evil = `<script>alert("x")</script><img src=x onerror="alert('y')">`;
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill(`Evil ${evil}`);
  await page.getByRole("dialog").getByLabel("Notes").fill(evil);
  await page.getByRole("dialog").getByRole("button", { name: "Add organization" }).click();
  await page.getByRole("searchbox", { name: "Search organizations" }).fill("evil");
  await expect(page.getByTestId("row")).toHaveCount(1);
  await expect(page.getByTestId("row")).toContainText(`Evil ${evil}`);
  await page.getByTestId("row").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Evil ${evil}`);
  await expect(page.locator(".notes")).toHaveText(evil);
  expect(await page.locator("main img[src=x]").count()).toBe(0);
  expect(dialogs).toBe(0);
});

test("a javascript: website is refused by the form", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Name").fill("Linky");
  await d.getByLabel("Website").fill("javascript:alert(document.cookie)");
  await d.getByRole("button", { name: "Add organization" }).click();
  await expect(d.getByText("Enter a web address starting with http:// or https://.")).toBeVisible();
});

test("another site's page can't read the API", async ({ page }) => {
  test.info().annotations.push({ type: "allow-foreign", description: "this test plays the other website" });
  // The browser logging the blocked requests is the point of this test.
  test.info().annotations.push({ type: "expect-console-errors", description: "blocked cross-site requests" });
  // A page served from a different origin (the API's own port stands in for "another site")
  await page.route("http://evil.localhost:5174/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>evil</body></html>" }),
  );
  await page.goto("http://evil.localhost:5174/");
  const result = await page.evaluate(async (api) => {
    try {
      const r = await fetch(`${api}/api/contacts`);
      return `read ${r.status}`;
    } catch (e) {
      return "blocked";
    }
  }, API);
  expect(result).toBe("blocked");
  const write = await page.evaluate(async (api) => {
    try {
      await fetch(`${api}/api/organizations`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "CSRF Ltd" }) });
      return "sent";
    } catch {
      return "blocked";
    }
  }, API);
  expect(write).toBe("blocked");
});

test("the app can't be framed", async ({ page, request }) => {
  const r = await request.get("/");
  expect(r.headers()["x-frame-options"]).toBe("DENY");
  expect(r.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  const api = await request.get(`${API}/api/health`);
  expect(api.headers()["x-frame-options"]).toBe("DENY");
  await page.goto("/");
  await expect(page.getByTestId("wordmark")).toBeVisible();
});
