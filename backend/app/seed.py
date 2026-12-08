"""Sample data, generated relative to today from a fixed random seed, so it has the same shape every time.

Run as `python -m backend.app.seed --reset` to empty the tables and refill them inside the existing
file (so it works while the app is running, including on Windows).
"""

from __future__ import annotations

import argparse
import random
from calendar import monthrange
from datetime import date, datetime, time, timedelta

from sqlalchemy.engine import Connection

from . import db, rules
from .config import Settings
from .db import activities, contacts, deals, insert_id, organizations

SEED = 20261202

ORGANIZATIONS = [
    ("Harbor Logistics", "Logistics"),
    ("Pinecrest Dental", "Healthcare"),
    ("Alder & Moss", "Professional services"),
    ("Brightline Schools", "Education"),
    ("Copperfield Foods", "Retail"),
    ("Tessaro Build", "Construction"),
    ("Quayside Hotels", "Hospitality"),
    ("Meridian Health", "Healthcare"),
    ("Oakridge Manufacturing", "Manufacturing"),
    ("Solace Insurance", "Financial services"),
    ("Fenwick Retail", "Retail"),
    ("Lumen Labs", "Software"),
    ("Granite Peak Construction", "Construction"),
    ("Atlas Financial", "Financial services"),
    ("Bluewater Logistics", "Logistics"),
    ("Kestrel Software", "Software"),
    ("Verdant Clinics", "Healthcare"),
    ("Orchard Retail Group", "Retail"),
    ("Summit Bank", "Financial services"),
    ("Riverside Hospital", "Healthcare"),
    ("Northwind Freight", "Logistics"),
    ("Elm Street Partners", "Professional services"),
    ("Corvid Analytics", "Software"),
    ("Saltmarsh Brewing", "Manufacturing"),
    ("Hollis Learning Trust", "Education"),
]

NOTES = [
    "Prefers calls in the morning. Budget year starts in April.",
    "Long-standing customer. Renewal usually agreed in the autumn.",
    "Introduced by a partner at a trade show.",
    "Procurement needs three quotes for anything over $50,000.",
    "Expanding into two new regions next year.",
    None,
    None,
]

FIRST = [
    "Dana",
    "Marcus",
    "Priya",
    "Anika",
    "Tom",
    "Grace",
    "Oliver",
    "Sofia",
    "Daniel",
    "Leah",
    "Samuel",
    "Nadia",
    "Ethan",
    "Chloe",
    "Rafael",
    "Hannah",
    "Isaac",
    "Mei",
    "Jonah",
    "Amara",
    "Lucas",
    "Zoe",
    "Victor",
    "Elena",
    "Noah",
    "Ruth",
    "Felix",
    "Ines",
    "Owen",
    "Maya",
    "Kofi",
    "Clara",
    "Theo",
    "Yara",
    "Ben",
    "Lena",
    "Arjun",
    "Freya",
    "Mateo",
    "Iris",
]
LAST = [
    "Whitfield",
    "Lee",
    "Natarajan",
    "Shah",
    "Brennan",
    "Okafor",
    "Lindqvist",
    "Moreau",
    "Kowalski",
    "Haddad",
    "Turner",
    "Castillo",
    "Fischer",
    "Nakamura",
    "Adeyemi",
    "Byrne",
    "Duarte",
    "Novak",
    "Price",
    "Sato",
    "Hughes",
    "Mensah",
    "Ortega",
    "Walsh",
    "Cho",
    "Patel",
    "Romano",
    "Keller",
    "Ibrahim",
    "Quinn",
]
TITLES = [
    "Chief Financial Officer",
    "Operations Director",
    "Head of IT",
    "Procurement Manager",
    "Office Manager",
    "Managing Director",
    "Finance Manager",
    "Practice Manager",
    "Head of Operations",
    "IT Manager",
    "Commercial Director",
    "Project Lead",
    "Founder",
    "Purchasing Lead",
    "Facilities Manager",
]

DEAL_NAMES = [
    "Fleet tracking rollout",
    "Practice software",
    "Website rebuild",
    "LMS licences",
    "POS upgrade",
    "Site safety audit",
    "Booking integration",
    "Patient portal",
    "MES pilot",
    "Claims dashboard",
    "Loyalty programme",
    "Annual support",
    "Project tracking",
    "Data warehouse",
    "Route optimisation",
    "Partner reseller deal",
    "Telehealth add-on",
    "Store analytics",
    "Compliance reporting",
    "Scheduling suite",
    "Warehouse scanners",
    "Advisory retainer",
    "Inventory sync",
    "Audit module",
    "Staff training",
    "Driver app",
    "API integration",
    "Pilot programme",
    "Guest wifi portal",
    "Discovery workshop",
    "Gift cards",
    "Hardware refresh",
    "Drone survey",
    "Billing migration",
    "Reporting upgrade",
    "Customer portal",
    "Payroll integration",
    "Security review",
    "Cloud migration",
    "Mobile app",
]

DESCRIPTIONS = {
    "note": [
        "Budget confirmed for the next quarter",
        "Decision maker is the finance director",
        "They are comparing us with two other suppliers",
        "Interested in the reporting add-on",
        "Wants a phased rollout across sites",
        "Renewal date moved to the end of the month",
    ],
    "call": [
        "Talked through pricing and payment terms",
        "Agreed reseller terms, paperwork on Friday",
        "Answered questions about data security",
        "Call back about budget sign-off",
        "Checked in after the trial",
        "Discussed the timeline for rollout",
    ],
    "email": [
        "Sent the proposal and pricing sheet",
        "Sent case studies from similar customers",
        "Shared the onboarding plan",
        "Sent revised proposal",
        "Followed up on the contract questions",
        "Sent the security questionnaire answers",
    ],
    "meeting": [
        "Walked the CFO through the scope",
        "Demo for the operations team",
        "Kick-off workshop with the project team",
        "Quarterly review of the account",
        "On-site visit to see the current setup",
        "Contract review with their legal team",
    ],
}
FOLLOW_UPS = [
    "Send revised proposal",
    "Call back about budget sign-off",
    "Chase signed contract",
    "Demo for the operations team",
    "Check in after the trial",
    "Send case studies",
    "Confirm the start date",
    "Book the kick-off meeting",
    "Send the renewal quote",
    "Ask for a reference customer",
    "Share the pricing options",
    "Follow up on the security review",
    "Arrange a call with their IT lead",
    "Send the onboarding checklist",
]

TOTAL_ACTIVITIES = 250
OVERDUE = 6
UPCOMING = 8
LATE = 5
OPEN_COUNTS = {"new": 8, "qualified": 7, "proposal": 7, "negotiation": 6}
WON = 22
LOST = 10


def _domain(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum()) + ".com"


def _value(rng: random.Random) -> int:
    dollars = rng.choice(
        [2, 3, 5, 8, 12, 15, 18, 22, 25, 28, 31, 35, 38, 42, 48, 54, 58, 64, 72, 86, 92, 120, 180, 250]
    )
    extra = rng.choice([0, 0, 0, 500])
    return min(dollars * 1000 + extra, 250_000) * 100


def _at(day: date, rng: random.Random, now: datetime) -> datetime:
    moment = datetime.combine(day, time(rng.randint(8, 17), rng.choice([0, 5, 15, 20, 30, 42, 45, 50])))
    if moment > now:
        moment = now - timedelta(minutes=rng.randint(5, 90))
    return moment


def _days_in(month_start: date, today: date) -> tuple[date, date]:
    last = date(month_start.year, month_start.month, monthrange(month_start.year, month_start.month)[1])
    return month_start, min(last, today)


def seed(conn: Connection, today: date, now: datetime) -> None:
    rng = random.Random(SEED)
    stamp = datetime.combine(today - timedelta(days=400), time(9, 0))
    org_ids = _insert_organizations(conn, rng, stamp)
    contact_ids, contacts_by_org = _insert_contacts(conn, rng, stamp, org_ids)
    plans = _plan_open_deals(rng, today) + _plan_closed_deals(rng, today)
    deal_rows = _fill_in_deals(rng, plans, org_ids, contacts_by_org)
    stage_entries = _plan_stage_history(rng, deal_rows, today, now)
    _set_positions(deal_rows)
    _insert_deals(conn, deal_rows)
    rows = _stage_change_rows(stage_entries, now)
    rows += _activity_rows(rng, TOTAL_ACTIVITIES - len(rows), deal_rows, contact_ids, today, now)
    for r in rows:
        r["created_at"] = r["occurred_at"]
        r["updated_at"] = r["occurred_at"]
    conn.execute(activities.insert(), rows)


def _insert_organizations(conn: Connection, rng: random.Random, stamp: datetime) -> list[int]:
    return [
        insert_id(
            conn,
            organizations.insert().values(
                name=name,
                name_key=rules.normalise(name),
                website=f"https://{_domain(name)}",
                industry=industry,
                notes=rng.choice(NOTES),
                created_at=stamp,
                updated_at=stamp,
            ),
        )
        for name, industry in ORGANIZATIONS
    ]


def _unused_name(rng: random.Random, used_names: set[tuple[str, str]]) -> tuple[str, str]:
    while True:
        first, last = rng.choice(FIRST), rng.choice(LAST)
        if (first, last) not in used_names:
            used_names.add((first, last))
            return first, last


def _insert_contacts(
    conn: Connection, rng: random.Random, stamp: datetime, org_ids: list[int]
) -> tuple[list[int], dict[int, list[int]]]:
    """80 contacts, a third at each status, five with no organization."""
    statuses = ["lead"] * 27 + ["qualified"] * 27 + ["customer"] * 26
    rng.shuffle(statuses)
    used_names: set[tuple[str, str]] = set()
    contacts_by_org: dict[int, list[int]] = {o: [] for o in org_ids}
    contact_ids: list[int] = []
    for i in range(80):
        first, last = _unused_name(rng, used_names)
        org_index = i % len(org_ids) if i < 75 else None
        if org_index is not None:
            org_id = org_ids[org_index]
            email = f"{first.lower()}.{last.lower()}@{_domain(ORGANIZATIONS[org_index][0])}"
        else:
            org_id = None
            email = f"{first.lower()}.{last.lower()}@freelance.example"
        cid = insert_id(
            conn,
            contacts.insert().values(
                first_name=first,
                last_name=last,
                email=email,
                email_key=email.lower(),
                phone=f"+1 555 {rng.randint(100, 999)} {rng.randint(1000, 9999)}",
                job_title=rng.choice(TITLES) if org_id else "Independent consultant",
                organization_id=org_id,
                status=statuses[i],
                created_at=stamp,
                updated_at=stamp,
            ),
        )
        contact_ids.append(cid)
        if org_id:
            contacts_by_org[org_id].append(cid)
    return contact_ids, contacts_by_org


def _plan_open_deals(rng: random.Random, today: date) -> list[dict]:
    """Open deals in each stage, exactly five of them past their close date."""
    plans: list[dict] = []
    late_left = LATE
    for stage, count in OPEN_COUNTS.items():
        for _ in range(count):
            if late_left and rng.random() < 0.3:
                late_left -= 1
                close = today - timedelta(days=rng.randint(2, 20))
            else:
                close = today + timedelta(days=rng.randint(5, 120))
            plans.append({"stage": stage, "close": close})
    for p in plans:
        if late_left == 0:
            break
        if p["close"] >= today:
            p["close"] = today - timedelta(days=rng.randint(2, 20))
            late_left -= 1
    return plans


def _plan_closed_deals(rng: random.Random, today: date) -> list[dict]:
    plans: list[dict] = []
    starts = rules.month_starts(today)
    # One win every month, and the rest spread over the second half of the year, for a rising trend
    won_months = list(range(12)) + [4, 5, 6, 7, 8, 8, 9, 9, 10, 10][: WON - 12]
    for m in won_months:
        lo, hi = _days_in(starts[m], today)
        # Won deals grow steadily in size through the year, from about $20,000 to about $70,000
        size = (20 + 4 * m + rng.randint(-6, 6)) * 1000 * 100
        plans.append({"stage": "won", "close": lo + timedelta(days=rng.randint(0, (hi - lo).days)), "value": size})
    for _ in range(LOST):
        m = rng.randint(1, 11)
        lo, hi = _days_in(starts[m], today)
        plans.append({"stage": "lost", "close": lo + timedelta(days=rng.randint(0, (hi - lo).days))})
    return plans


def _fill_in_deals(
    rng: random.Random, plans: list[dict], org_ids: list[int], contacts_by_org: dict[int, list[int]]
) -> list[dict]:
    """Gives each planned deal its organization, main contact, name and value."""
    names = DEAL_NAMES[:]
    rng.shuffle(names)
    for i, p in enumerate(plans):
        org_id = org_ids[(i * 7) % len(org_ids)]
        people = contacts_by_org[org_id]
        main = rng.choice(people) if people and rng.random() < 0.85 else None
        name = names[i % len(names)]
        if i >= len(names):
            name = f"{name}, phase 2"
        p.update(org=org_id, main=main, name=name, value=p.get("value") or _value(rng))
    return plans


def _stage_path(rng: random.Random, p: dict, today: date) -> tuple[list[str], date]:
    """The stages a deal passed through, and the day it reached the last one."""
    stage = p["stage"]
    if stage in rules.OPEN_STAGES:
        path = rules.OPEN_STAGES[: rules.OPEN_STAGES.index(stage) + 1]
        return path, min(today, p["close"]) - timedelta(days=rng.randint(1, 20))
    if stage == "won":
        return rules.OPEN_STAGES + ["won"], p["close"]
    return rules.OPEN_STAGES[: rng.randint(1, 4)] + ["lost"], p["close"]


def _plan_stage_history(rng: random.Random, deal_rows: list[dict], today: date, now: datetime) -> list[dict]:
    """Stage history for each deal, and its creation time."""
    stage_entries: list[dict] = []
    for p in deal_rows:
        path, last_change = _stage_path(rng, p, today)
        steps = len(path) - 1
        gap = rng.randint(6, 18)
        created_day = last_change - timedelta(days=gap * max(steps, 1))
        p["created"] = _at(created_day, rng, now)
        p["path"] = path
        for k in range(steps):
            day = last_change - timedelta(days=gap * (steps - 1 - k))
            stage_entries.append({"deal": p, "from": path[k], "to": path[k + 1], "at": _at(day, rng, now)})
    # Two stage changes happened this morning, so the dashboard looks lively
    recent_open = [
        e for e in stage_entries if e["deal"]["stage"] in ("negotiation", "proposal") and e["to"] == e["deal"]["stage"]
    ]
    for e, minutes in zip(recent_open[:2], (75, 260), strict=False):
        e["at"] = now - timedelta(minutes=minutes)
    return stage_entries


def _set_positions(deal_rows: list[dict]) -> None:
    """Each column of the board in close-date order."""
    for stage in rules.STAGES:
        column = sorted((p for p in deal_rows if p["stage"] == stage), key=lambda p: p["close"])
        for pos, p in enumerate(column, start=1):
            p["position"] = pos * rules.POSITION_STEP


def _insert_deals(conn: Connection, deal_rows: list[dict]) -> None:
    for p in deal_rows:
        p["id"] = insert_id(
            conn,
            deals.insert().values(
                name=p["name"],
                organization_id=p["org"],
                main_contact_id=p["main"],
                stage=p["stage"],
                value_cents=p["value"],
                probability=rules.usual_probability(p["stage"]),
                close_date=p["close"],
                position=p["position"],
                created_at=p["created"],
                updated_at=p["created"],
            ),
        )


def _stage_change_rows(stage_entries: list[dict], now: datetime) -> list[dict]:
    return [
        {
            "type": rules.STAGE_CHANGE,
            "contact_id": None,
            "deal_id": e["deal"]["id"],
            "description": rules.stage_change_text(e["from"], e["to"]),
            "occurred_at": e["at"],
            "follow_up_date": None,
            "done": False,
        }
        for e in stage_entries
    ]


def _activity_parent(
    rng: random.Random, i: int, deal_rows: list[dict], open_deals: list[dict], contact_ids: list[int]
) -> dict:
    """The deal or contact the i-th activity is about. Follow-ups are mostly on open deals."""
    has_follow_up = i < OVERDUE + UPCOMING
    on_deal = i % 3 != 2 if has_follow_up else i % 2 == 0
    if on_deal:
        target = rng.choice(open_deals if has_follow_up else deal_rows)
        return {"contact_id": None, "deal_id": target["id"]}
    return {"contact_id": rng.choice(contact_ids), "deal_id": None}


def _ordinary_activity(
    rng: random.Random, kind: str, today: date, now: datetime
) -> tuple[str, datetime, date | None, bool]:
    """An activity from the past 200 days. Any open follow-up is beyond the two-week window."""
    description = rng.choice(DESCRIPTIONS[kind])
    day = today - timedelta(days=int(rng.triangular(0, 200, 5)))
    occurred = _at(day, rng, now)
    if rng.random() >= 0.15:
        return description, occurred, None, False
    follow_up = occurred.date() + timedelta(days=rng.randint(2, 10))
    done = follow_up < today or rng.random() < 0.5
    if not done:
        # keep the follow-up counts exact: anything still open goes beyond the two-week window
        follow_up = today + timedelta(days=rng.randint(20, 40))
    return description, occurred, follow_up, done


def _activity_rows(
    rng: random.Random,
    count: int,
    deal_rows: list[dict],
    contact_ids: list[int],
    today: date,
    now: datetime,
) -> list[dict]:
    """Ordinary activities, with exactly 6 overdue and 8 upcoming follow-ups."""
    open_deals = [p for p in deal_rows if p["stage"] in rules.OPEN_STAGES]
    fu_texts = FOLLOW_UPS[:]
    rng.shuffle(fu_texts)
    rows: list[dict] = []
    for i in range(count):
        kind = rng.choice(rules.ACTIVITY_TYPES)
        parent = _activity_parent(rng, i, deal_rows, open_deals, contact_ids)
        if i < OVERDUE:
            follow_up = today - timedelta(days=[1, 2, 4, 6, 9, 12][i])
            details = (fu_texts[i], _at(follow_up - timedelta(days=rng.randint(3, 10)), rng, now), follow_up, False)
        elif i < OVERDUE + UPCOMING:
            follow_up = today + timedelta(days=[0, 1, 2, 3, 6, 8, 11, 13][i - OVERDUE])
            details = (fu_texts[i], _at(today - timedelta(days=rng.randint(1, 8)), rng, now), follow_up, False)
        else:
            details = _ordinary_activity(rng, kind, today, now)
        description, occurred, follow_up, done = details
        rows.append(
            {
                "type": kind,
                **parent,
                "description": description,
                "occurred_at": occurred,
                "follow_up_date": follow_up,
                "done": done,
            }
        )
    return rows


def reset(engine, today: date, now: datetime) -> None:
    """Empty and refill every table inside the existing database file, in one transaction."""
    if not db.has_tables(engine):
        db.create_all(engine)
    with engine.begin() as conn:
        db.clear_all(conn)
        seed(conn, today, now)


def main() -> None:
    parser = argparse.ArgumentParser(description="Fill the Accountable database with sample data.")
    parser.add_argument("--reset", action="store_true", help="replace all data with fresh sample data")
    args = parser.parse_args()
    settings = Settings.from_env()
    engine = db.make_engine(settings.db_path)
    if args.reset or not db.has_tables(engine):
        reset(engine, settings.today(), settings.now())
        print(f"Sample data loaded into {settings.db_path}")
    else:
        print(f"{settings.db_path} already has data. Use --reset to replace it with sample data.")
    engine.dispose()


if __name__ == "__main__":
    main()
