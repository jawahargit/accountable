import { displayUrl, safeUrl } from "./url";

describe("safeUrl", () => {
  it("keeps http and https links", () => {
    expect(safeUrl("https://acme.example")).toBe("https://acme.example/");
    expect(safeUrl("http://acme.example/path?q=1")).toBe("http://acme.example/path?q=1");
    expect(safeUrl("HTTPS://ACME.example")).toBe("https://acme.example/");
  });

  it("drops anything that isn't http or https", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "  javascript:alert(1)",
      "\tjavascript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "ftp://files.example",
      "acme.example",
      "//evil.example",
      "",
      null,
      undefined,
    ]) {
      expect(safeUrl(bad as string)).toBeNull();
    }
  });

  it("shows addresses without the scheme", () => {
    expect(displayUrl("https://acme.example/")).toBe("acme.example");
  });
});
