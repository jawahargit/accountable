import { dayAndDate, dueLabel, fromCents, longDate, money, shortDate, shortMoney, toCents, when } from "./format";

const today = new Date(2026, 11, 2, 10, 30); // Wednesday 2 December 2026

describe("money", () => {
  it("shows the full amount with its currency", () => {
    expect(money(4_850_000)).toBe("$48,500");
    expect(money(103_350_000)).toBe("$1,033,500");
    expect(money(4_850_050)).toBe("$48,500.50");
    expect(money(0)).toBe("$0");
  });
  it("shows short amounts for tiles and axes", () => {
    expect(shortMoney(84_550_000)).toBe("$846K");
    expect(shortMoney(120_000_000)).toBe("$1.2M");
    expect(shortMoney(103_350_000)).toBe("$1.03M");
    expect(shortMoney(100_000_000)).toBe("$1M");
    expect(shortMoney(95_000)).toBe("$950");
  });
  it("converts typed dollars to cents and back", () => {
    expect(toCents("48,500")).toBe(4_850_000);
    expect(toCents("$48,500.5")).toBe(4_850_050);
    expect(toCents("0.1")).toBe(10);
    expect(fromCents(4_850_000)).toBe("48500");
    expect(fromCents(4_850_050)).toBe("48500.50");
  });
});

describe("dates", () => {
  it("drops the year for this year and shortens later years", () => {
    expect(shortDate("2026-12-11", today)).toBe("11 Dec");
    expect(shortDate("2027-01-15", today)).toBe("15 Jan '27");
    expect(shortDate("2025-03-04", today)).toBe("4 Mar '25");
    expect(longDate("2026-11-03")).toBe("3 Nov 2026");
  });
  it("reads dates as local calendar days, not UTC", () => {
    expect(shortDate("2026-01-01", new Date(2026, 0, 1))).toBe("1 Jan");
  });
  it("shows when something happened", () => {
    expect(when("2026-12-02T14:20:00", today)).toBe("Today, 14:20");
    expect(when("2026-12-01T16:30:00", today)).toBe("Yesterday, 16:30");
    expect(when("2026-11-30T15:00:00", today)).toBe("30 Nov, 15:00");
    expect(when("2025-11-03T15:00:00", today)).toBe("3 Nov 2025");
  });
  it("names the day", () => {
    expect(dayAndDate(today)).toBe("Wednesday 2 December");
  });
});

describe("relative timing", () => {
  it("says how late an overdue follow-up is", () => {
    expect(dueLabel("2026-11-26", today)).toBe("6 days");
    expect(dueLabel("2026-11-30", today)).toBe("2 days");
    expect(dueLabel("2026-12-01", today)).toBe("Yesterday");
  });
  it("says when an upcoming one is due", () => {
    expect(dueLabel("2026-12-02", today)).toBe("Today");
    expect(dueLabel("2026-12-03", today)).toBe("Tomorrow");
    expect(dueLabel("2026-12-08", today)).toBe("8 Dec");
  });
});
