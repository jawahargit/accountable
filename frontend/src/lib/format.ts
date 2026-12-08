// Money, dates and relative timing, as the spec shows them.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const cents2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** $48,500, or $48,500.50 when there are cents. */
export function money(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return sign + "$" + (abs % 100 === 0 ? whole.format(abs / 100) : cents2.format(abs / 100));
}

/** $846K, $1.2M, $950. */
export function shortMoney(cents: number): string {
  const dollars = Math.round(cents / 100);
  const trim = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");
  if (dollars >= 1_000_000) return "$" + trim(dollars / 1_000_000) + "M";
  if (dollars >= 1000) return "$" + Math.round(dollars / 1000) + "K";
  return "$" + dollars;
}

/** Dollars typed in a form to whole cents. */
export function toCents(dollars: string | number): number {
  const n = typeof dollars === "number" ? dollars : Number(String(dollars).replace(/[$,\s]/g, ""));
  return Math.round(n * 100);
}

export function fromCents(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** "2026-12-11" as a local calendar date (not UTC midnight). */
export function parseDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** A date or date-time string from the API ("2026-12-02T14:20:00") as a local date and time. */
export function parseDateTime(value: string): Date {
  const [datePart, timePart = "00:00:00"] = value.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm, ss] = timePart.split(":").map((p) => parseInt(p, 10));
  return new Date(y, m - 1, d, hh || 0, mm || 0, ss || 0);
}

export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function isoDateTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${isoDate(d)}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayDiff = (a: Date, b: Date) => Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86_400_000);

/** "11 Dec" this year, "15 Jan '27" in other years. */
export function shortDate(value: string, today: Date = new Date()): string {
  const d = parseDate(value);
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === today.getFullYear() ? base : `${base} '${String(d.getFullYear()).slice(2)}`;
}

/** "3 Nov 2026". */
export function longDate(value: string): string {
  const d = parseDate(value);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Today, 14:20", "Yesterday, 16:30", "30 Nov, 15:00", or "3 Nov 2025" for other years. */
export function when(value: string, now: Date = new Date()): string {
  const d = parseDateTime(value);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const diff = dayDiff(now, d);
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return `Yesterday, ${time}`;
  if (diff === -1) return `Tomorrow, ${time}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${time}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** How late or when due a follow-up is: "6 days", "Yesterday", "Today", "Tomorrow", "3 Dec". */
export function dueLabel(value: string, today: Date = new Date()): string {
  const diff = dayDiff(today, parseDate(value));
  if (diff > 1) return `${diff} days`;
  if (diff === 1) return "Yesterday";
  if (diff === 0) return "Today";
  if (diff === -1) return "Tomorrow";
  return shortDate(value, today);
}

/** Days a follow-up is overdue (positive) or until it's due (negative). */
export function daysLate(value: string, today: Date = new Date()): number {
  return dayDiff(today, parseDate(value));
}

/** "Wednesday 2 December". */
export function dayAndDate(d: Date): string {
  return `${DAYS[d.getDay()]} ${d.getDate()} ${LONG_MONTHS[d.getMonth()]}`;
}

/** "Jan" from "2026-01", and "January 2026" for tooltips. */
export function monthShort(ym: string): string {
  return MONTHS[Number(ym.slice(5, 7)) - 1];
}
export function monthLong(ym: string): string {
  return `${LONG_MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
}

export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
