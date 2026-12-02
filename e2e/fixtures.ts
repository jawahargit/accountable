// Every test starts from fresh sample data, and fails if the browser console shows an error or the
// page asks another host for anything.
import { test as base, expect, request as playwrightRequest, type APIRequestContext } from "@playwright/test";

export const API = "http://127.0.0.1:8100";
const APP_HOSTS = new Set(["localhost:5174"]);

// The server refusing a duplicate or a bad value is expected behaviour, and Chrome logs every 4xx
// response as a console error. Those are allowed; anything else, including 5xx, fails the test.
const EXPECTED = /Failed to load resource: the server responded with a status of 4\d\d/;

type Fixtures = { api: APIRequestContext; guard: void };

export const test = base.extend<Fixtures>({
  api: async ({}, use) => {
    const ctx = await playwrightRequest.newContext({
      baseURL: API,
      extraHTTPHeaders: { "Content-Type": "application/json" },
    });
    await use(ctx);
    await ctx.dispose();
  },
  guard: [
    async ({ page, api }, use, testInfo) => {
      const reset = await api.post("/api/test/reset", { data: {} });
      expect(reset.ok(), "reset the test database").toBeTruthy();

      const errors: string[] = [];
      const foreign: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error" && !EXPECTED.test(msg.text())) errors.push(msg.text());
      });
      page.on("pageerror", (err) => errors.push(err.message));
      page.on("request", (req) => {
        const url = new URL(req.url());
        if (url.protocol === "data:" || url.protocol === "blob:") return;
        if (!APP_HOSTS.has(url.host)) foreign.push(req.url());
      });

      await use();

      if (!testInfo.annotations.some((a) => a.type === "allow-foreign")) {
        expect(foreign, "requests to other hosts").toEqual([]);
      }
      if (!testInfo.annotations.some((a) => a.type === "expect-console-errors")) {
        expect(errors, "browser console errors").toEqual([]);
      }
    },
    { auto: true },
  ],
});

export { expect };

/** Today's date as the app writes it, for comparisons. */
export function isoToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const dollars = (cents: number) =>
  "$" + (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: cents % 100 ? 2 : 0 });
