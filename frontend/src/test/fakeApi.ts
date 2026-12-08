// A small in-memory stand-in for the backend, for page tests. It answers the GET endpoints from
// sample records and records every write, so a test can check what the page sent.
import type {
  Activity,
  Contact,
  Dashboard,
  Deal,
  DeleteImpact,
  Organization,
  Pipeline,
  PipelineColumn,
} from "../api/types";
import { STAGES } from "../lib/stages";
import { mockFetch } from "./render";

const STAMP = "2026-12-01T09:00:00";

export function organization(over: Partial<Organization> = {}): Organization {
  return {
    id: 1,
    name: "Acme",
    website: "https://acme.example",
    industry: "Software",
    notes: "Big account.",
    contact_count: 1,
    deal_count: 2,
    open_deal_count: 1,
    open_value_cents: 5_000_000,
    created_at: STAMP,
    updated_at: STAMP,
    ...over,
  };
}

export function contact(over: Partial<Contact> = {}): Contact {
  return {
    id: 11,
    first_name: "Jane",
    last_name: "Doe",
    name: "Jane Doe",
    email: "jane@acme.example",
    phone: "+1 555 100 2000",
    job_title: "Buyer",
    organization_id: 1,
    organization_name: "Acme",
    status: "lead",
    created_at: STAMP,
    updated_at: STAMP,
    ...over,
  };
}

export function deal(over: Partial<Deal> = {}): Deal {
  return {
    id: 21,
    name: "Acme renewal",
    organization_id: 1,
    organization_name: "Acme",
    main_contact_id: 11,
    main_contact_name: "Jane Doe",
    stage: "proposal",
    value_cents: 5_000_000,
    probability: 40,
    expected_cents: 2_000_000,
    close_date: "2026-12-20",
    late: false,
    position: 1024,
    created_at: STAMP,
    updated_at: STAMP,
    ...over,
  };
}

export function activity(over: Partial<Activity> = {}): Activity {
  return {
    id: 31,
    type: "call",
    contact_id: null,
    contact_name: null,
    deal_id: 21,
    deal_name: "Acme renewal",
    organization_name: "Acme",
    description: "Talked about pricing",
    occurred_at: "2026-12-05T10:00:00",
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    created_at: STAMP,
    updated_at: STAMP,
    ...over,
  };
}

export interface FakeData {
  organizations: Organization[];
  contacts: Contact[];
  deals: Deal[];
  activities: Activity[];
}

export function sampleData(): FakeData {
  return {
    organizations: [
      organization(),
      organization({ id: 2, name: "Globex", website: null, industry: null, notes: null }),
    ],
    contacts: [
      contact(),
      contact({
        id: 12,
        first_name: "Sam",
        last_name: null,
        name: "Sam",
        email: null,
        phone: null,
        job_title: null,
        organization_id: null,
        organization_name: null,
        status: "customer",
      }),
    ],
    deals: [
      deal(),
      deal({
        id: 22,
        name: "Globex pilot",
        organization_id: 2,
        organization_name: "Globex",
        main_contact_id: null,
        main_contact_name: null,
        stage: "new",
        probability: 10,
        late: true,
        close_date: "2026-11-30",
      }),
      deal({ id: 23, name: "Acme expansion", stage: "won", probability: 100, close_date: "2026-11-02" }),
    ],
    activities: [
      activity(),
      activity({
        id: 32,
        type: "stage_change",
        description: "Moved from New to Proposal",
      }),
      activity({
        id: 33,
        type: "email",
        deal_id: null,
        deal_name: null,
        contact_id: 11,
        contact_name: "Jane Doe",
        description: "Send the contract",
        follow_up_date: "2026-12-01",
        follow_up_state: "overdue",
      }),
    ],
  };
}

function pipeline(data: FakeData): Pipeline {
  const columns: PipelineColumn[] = STAGES.map((s) => {
    const cards = data.deals.filter((d) => d.stage === s.key);
    const total = cards.reduce((sum, d) => sum + d.value_cents, 0);
    return { stage: s.key, name: s.name, count: cards.length, total_cents: total, expected_cents: total / 2, cards };
  });
  return {
    columns,
    open_deals: 2,
    open_value_cents: 10_000_000,
    open_expected_cents: 2_500_000,
    closed_since: "2026-09-08",
  };
}

function dashboard(data: FakeData): Dashboard {
  return {
    today: "2026-12-07",
    revenue_won_cents: 5_000_000,
    deals_won: 1,
    deals_lost: 0,
    win_rate: 100,
    open_deals: 2,
    open_value_cents: 10_000_000,
    open_expected_cents: 2_500_000,
    late_deals: 1,
    overdue_count: 1,
    upcoming_count: 0,
    months: Array.from({ length: 12 }, (_, i) => ({
      month: `2026-${String(i + 1).padStart(2, "0")}`,
      revenue_cents: i * 100_000,
      deals_won: i % 3,
      current: i === 11,
    })),
    funnel: STAGES.slice(0, 4).map((s, i) => ({
      stage: s.key,
      name: s.name,
      count: 4 - i,
      value_cents: (4 - i) * 1_000_000,
      expected_cents: (4 - i) * 500_000,
    })),
    follow_ups: data.activities.filter((a) => a.follow_up_state),
    recent: data.activities,
  };
}

const page = <T>(items: T[]) => ({ items, total: items.length, page: 1, page_size: 25 });

function filterBy<T extends object>(items: T[], params: URLSearchParams, fields: (keyof T & string)[]): T[] {
  return items.filter((item) => fields.every((f) => !params.get(f) || String(item[f] as unknown) === params.get(f)));
}

export interface Write {
  method: string;
  path: string;
  body: unknown;
}

/**
 * Serves the sample data. `overrides` answers a request first when it returns anything,
 * for errors and special cases.
 */
export function fakeApi(
  data: FakeData = sampleData(),
  overrides: (method: string, path: string, body: unknown) => unknown | Response = () => undefined,
) {
  const writes: Write[] = [];
  const fn = mockFetch((method, url, body) => {
    const special = overrides(method, url, body);
    if (special !== undefined) return special;
    const [path, search = ""] = url.split("?");
    const params = new URLSearchParams(search);
    if (method !== "GET") {
      writes.push({ method, path, body });
      return method === "DELETE" ? new Response(null, { status: 204 }) : answerWrite(data, path, body);
    }
    return answerRead(data, path, params);
  });
  return { fetch: fn, writes, data };
}

function answerWrite(data: FakeData, path: string, body: unknown): unknown {
  const fields = (body ?? {}) as Record<string, unknown>;
  if (path.startsWith("/api/organizations")) return { ...organization(), ...fields };
  if (path.startsWith("/api/contacts")) return { ...contact(), ...fields };
  if (path.startsWith("/api/activities")) return { ...activity(), ...fields };
  const id = Number(path.split("/")[3]);
  return { ...(data.deals.find((d) => d.id === id) ?? deal()), ...fields };
}

const READS: [RegExp, (data: FakeData, params: URLSearchParams, id: number) => unknown][] = [
  [/^\/api\/dashboard$/, (d) => dashboard(d)],
  [/^\/api\/pipeline$/, (d) => pipeline(d)],
  [/^\/api\/summary$/, () => ({ open_deals: 2, open_value_cents: 10_000_000, open_expected_cents: 2_500_000 })],
  [/^\/api\/organizations\/options$/, (d) => d.organizations.map(({ id, name }) => ({ id, name }))],
  [/^\/api\/contacts\/options$/, (d) => d.contacts.map(({ id, name }) => ({ id, name }))],
  [/^\/api\/deals\/options$/, (d) => d.deals.map(({ id, name }) => ({ id, name }))],
  [/^\/api\/organizations$/, (d) => page(d.organizations)],
  [/^\/api\/contacts$/, (d, p) => page(filterBy(d.contacts, p, ["organization_id", "status"]))],
  [/^\/api\/deals$/, (d, p) => page(filterBy(d.deals, p, ["organization_id", "main_contact_id", "stage"]))],
  [/^\/api\/organizations\/(\d+)$/, (d, _, id) => d.organizations.find((o) => o.id === id)],
  [/^\/api\/contacts\/(\d+)$/, (d, _, id) => d.contacts.find((c) => c.id === id)],
  [/^\/api\/deals\/(\d+)$/, (d, _, id) => d.deals.find((x) => x.id === id)],
  [/^\/api\/contacts\/(\d+)\/timeline$/, (d, _, id) => d.activities.filter((a) => a.contact_id === id)],
  [/^\/api\/deals\/(\d+)\/timeline$/, (d, _, id) => d.activities.filter((a) => a.deal_id === id)],
  [/^\/api\/\w+\/(\d+)\/delete-impact$/, () => impact()],
];

function impact(): DeleteImpact {
  return { name: "Acme", blocked: false, message: "This can't be undone.", counts: {} };
}

function answerRead(data: FakeData, path: string, params: URLSearchParams): unknown {
  for (const [pattern, answer] of READS) {
    const m = path.match(pattern);
    if (!m) continue;
    const found = answer(data, params, Number(m[1]));
    return found === undefined ? notFound() : found;
  }
  return notFound();
}

function notFound(): Response {
  return new Response(JSON.stringify({ detail: "This record doesn't exist.", field: null }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
