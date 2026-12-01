# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design for the MVP. The intent decides what the product does and why; this spec decides how it works and how it looks. The look follows the brand skill in `.claude/skills/brand/SKILL.md`, which takes priority over general design guidance. The stack is in `docs/TECH_STACK.md`.

## Concerns

Each concern has the decision this spec takes, so the build can go ahead. Any of them can be changed before the build starts.

1. **The pipeline board with 1,000 deals.** Over a year, most deals end up Won or Lost, and those two columns could hold hundreds of cards each. That makes the board slow to draw and drag. **Decision:** the board shows every open deal, and the Won and Lost columns show deals closed in the last 90 days, with a "See all in Deals" link at the foot of each. Column totals count the cards shown.
2. **Six stages, five brand colors.** The brand gives Sea Green, Marigold and Coral for three things side by side, then Cerulean and Raspberry. Raspberry is also the alert color, which the app needs for late deals and overdue follow-ups. **Decision:** the four open stages take Sea Green, Marigold, Coral and Cerulean in that order. Won is Midnight and Lost is a neutral grey. Raspberry is kept for alerts only.
3. **Brand colors are too light for small text, and two white-text pairs fail contrast.** Sea Green, Marigold and Coral reach only 1.6 to 2.4:1 on white. White text on Cerulean (3.96:1) and Raspberry (3.62:1) misses the 4.5:1 that small text needs. The brand already says to darken colors for small text. **Decision:** the design tokens below include a darker text shade of each color, at least 4.5:1 on both white and the page background. Small white text sits on the darker Cerulean and Raspberry shades. Large fills, chart marks and badges with Midnight text use the brand colors as they are.
4. **No internet connection.** The brand fonts come from Google Fonts, which needs the internet. **Decision:** the fonts are installed as npm packages (Fontsource) and served by the app.
5. **Duplicates and empty emails.** The intent blocks two contacts with the same email, but doesn't say whether email is required. **Decision:** email is optional; when it's given, it must be unique. Names and emails are compared with spaces trimmed and capitals ignored, so `Acme Ltd` and `acme ltd ` count as the same.
6. **A deal's main contact from another organization.** Nothing stops a deal at Acme having a main contact from Globex. **Decision:** the main contact must belong to the deal's organization when it is chosen. The contact picker lists only that organization's contacts. If the deal's organization changes, the main contact is cleared.
7. **Close dates of won and lost deals.** The dashboard counts revenue won by month, so it needs the date a deal was won. **Decision:** when a deal moves to Won or Lost, its close date becomes today. It can be edited afterwards to correct it.
8. **Editing a closed deal.** Won and Lost are final, but a value or date might still be wrong. **Decision:** a Won or Lost deal can still be edited, except for its stage and its probability, which stay at 100% or 0%. It can be deleted.
9. **Stage-change entries.** The intent says activities can be edited and deleted, but the automatic "Moved from Proposal to Negotiation" entries are history. **Decision:** stage-change entries can't be edited or deleted. They go when their deal is deleted.
10. **Browsers.** The automated tests run in Chrome only. Edge, Safari and Firefox are checked by hand before the MVP is called done.

## Users and scope

One salesperson uses Accountable every day on their own laptop or desktop, in a browser. There is no sign-in. The rest of the sales team joins in a later intent.

In scope: the five sections, the four kinds of record, activities and follow-ups, sample data, the reset command, light mode on screens 1280 pixels wide and up (usable down to 1024).

Out of scope, from the intent: sign-in, user accounts or several users; dark mode or a phone layout; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Records

All records have an id and the date and time they were created and last changed. Dates without a time (close date, follow-up date) are calendar dates in the computer's local time zone.

### Organization

| Field | Rules |
|---|---|
| Name | Required, up to 200 characters, unique (see concern 5) |
| Website | Optional; if given, a web address. Shown as a link that opens in a new tab |
| Industry | Optional, chosen from a fixed list: Software, Manufacturing, Retail, Healthcare, Financial services, Professional services, Education, Logistics, Hospitality, Construction, Other |
| Notes | Optional, up to 5,000 characters |

### Contact

| Field | Rules |
|---|---|
| First name, last name | First name required; last name optional |
| Email | Optional; if given, a valid email address, unique (see concern 5) |
| Phone | Optional, free text |
| Job title | Optional |
| Organization | Optional |
| Status | Required: Lead, Qualified or Customer. New contacts start as Lead |

### Deal

| Field | Rules |
|---|---|
| Name | Required, up to 200 characters |
| Organization | Required |
| Main contact | Optional; must belong to the organization (see concern 6) |
| Stage | Required: New, Qualified, Proposal, Negotiation, Won or Lost |
| Value | Required, US dollars, 0 or more, whole cents |
| Probability of close | Whole percent, 0 to 100. Set from the stage unless changed by hand |
| Close date | Required. Expected for open deals, actual for Won and Lost |
| Position | The card's place within its column on the board |

Usual probability by stage: New 10%, Qualified 20%, Proposal 40%, Negotiation 60%, Won 100%, Lost 0%.

- A new deal takes its stage's usual probability unless one is entered.
- When a deal changes stage, it takes the new stage's usual probability, even if one was set by hand.
- Changing the probability by hand keeps the stage.
- Won and Lost are final: a deal in either can't change stage (concern 8).
- A deal is **late** when it is open (not Won or Lost) and its close date is before today.
- **Expected revenue** of a deal is its value times its probability. Only open deals count towards expected revenue and the open pipeline.

### Activity

| Field | Rules |
|---|---|
| Type | Required: Note, Call, Email or Meeting. Stage-change entries have their own type, which can't be chosen in the form |
| Relates to | Exactly one contact or one deal |
| Description | Required, up to 5,000 characters |
| When | Required, a date and time; defaults to now |
| Follow-up date | Optional |
| Done | Only for activities with a follow-up date; starts as not done |

A **follow-up** is an activity with a follow-up date that isn't done. It is **overdue** when the date is before today, and **upcoming** when it is today or within the next 14 days.

## Rules for linked records

| Deleting | Is blocked when | What happens to linked records |
|---|---|---|
| Organization | It has any deals | Its contacts are kept, with no organization |
| Contact | Never | Its own activities are deleted. Deals where it was the main contact are kept, with no main contact |
| Deal | Never | Its activities, including stage-change entries, are deleted |
| Activity | It is a stage-change entry | Nothing else |

The delete dialog names the record and says, with counts, what will happen. For example: "Delete Jane Cho? Their 6 activities will be deleted. 2 deals will be kept with no main contact." When a delete is blocked, the dialog says why and has no Delete button: "Acme Ltd has 4 deals. Move or delete them first."

## Screens

### The app shell

- A white sidebar on the left, 240 pixels wide, with the Accountable wordmark at the top and the five sections below it: Dashboard, Pipeline, Deals, Contacts, Organizations. Each has an icon. The current section has a Sea Green tint behind it, with its label in Midnight.
- The main area sits on the page background. Each page has a title, a short line under it where useful, and its main action at the top right. There is no bar or line across the top of the page.
- Each section has its own address (`/`, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`), so the browser's back button and refresh work.
- Small messages ("Deal saved", "Contact deleted") appear at the bottom right for a few seconds.

### Tables (Deals, Contacts, Organizations)

Every table works the same way:

- A search box at the top left. It searches as you type, after a short pause, across the table's text columns.
- Click a column heading to sort by it; click again to reverse. An arrow shows the sort.
- An **Add** button at the top right opens the form for a new record.
- Each row has edit and delete buttons at its right end. Clicking anywhere else on the row opens the record's page.
- 25 rows a page, with page controls and "Showing 26-50 of 312" at the foot. Search, sort and paging happen on the server, so they stay quick at the data volumes in the intent.
- When a search finds nothing, the table says so and offers to clear the search.

| Table | Columns (default sort first) |
|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open pipeline value |
| Contacts | Name, Organization, Job title, Email, Phone, Status. Status filter: All, Lead, Qualified, Customer |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date. Sorted by close date |

Organizations and contacts sort by name by default. On the Deals table, a late deal's close date is in Raspberry text with a "Late" badge.

### Forms

Forms open in a dialog over the current page. Required fields are marked. Errors show under the field they belong to, in words a salesperson understands: "Another contact already has this email: Jane Cho." Save is disabled while saving. Closing a form with unsaved changes asks first.

### Organization page

A header panel with the name, industry, website and notes, and Edit and Delete buttons. Below it, two panels side by side: **Contacts** (name, job title, status) and **Deals** (name, stage, value, close date), each with an Add button that fills in this organization.

### Contact page

A header panel with the name, status, job title, organization (a link), email (a `mailto:` link) and phone, and Edit and Delete buttons. Below it:

- **Deals**: deals where this contact is the main contact.
- **Timeline**: everything that has happened with this contact, newest first. It shows the contact's own activities and those on its deals, each marked with the deal's name. A **Log activity** button opens the activity form for this contact.

### Deal page

A header panel with the name, stage (a colored badge), value, probability, expected revenue, close date (with the Late badge when late), organization and main contact (links), and Edit and Delete buttons. Open deals have a stage selector here as well as on the board. Below it, the **Timeline**, newest first, with a **Log activity** button.

### Timeline entries

Each entry shows an icon for its type, the description, and when it happened ("Today, 14:20", "3 Nov 2026"). An entry with a follow-up shows its date with a Done checkbox; an overdue one shows in Raspberry. Edit and delete appear on hover. Stage-change entries are shorter, with no buttons: "Moved from Proposal to Negotiation".

### Pipeline

- Six columns side by side, left to right: New, Qualified, Proposal, Negotiation, Won, Lost. Each column header shows the stage name with its color, the number of deals, their total value and their expected revenue.
- Above the board, two figures: the total value and the expected revenue of all open deals.
- Each card shows the deal name, the organization, the value, the probability and the close date. A late card has a Raspberry "Late" badge and its close date in Raspberry text. It has no colored edge.
- Drag a card to another column to change its stage, or up and down to change its place. A card stays exactly where it is dropped, after a refresh too. The figures update the moment the card lands; if saving fails, the card goes back and a message says why.
- Won and Lost cards can be reordered within their column but not dragged out of it. Open cards can be dropped into Won or Lost.
- Each column has an **Add deal** button at its foot that opens the deal form at that stage.
- Clicking a card opens the deal's page.
- Dragging also works with the keyboard: Space to pick up, arrow keys to move, Space to drop.
- Won and Lost show the last 90 days of deals (concern 1).

### Dashboard

The landing page. A row of figure tiles across the top, then the charts, then the lists.

**Figure tiles:**

- Revenue won, last 12 months
- Deals won, last 12 months
- Open pipeline: total value of open deals
- Expected revenue: the total of open deals' expected revenue
- Win rate, last 12 months: deals won divided by deals won and lost

**Charts:**

- **Revenue won by month**: a line chart over the last 12 months including this one, in Sea Green with a light Sea Green fill under the line. Hovering a month shows the amount.
- **Deals won by month**: a bar chart over the same 12 months, in Marigold.
- **Pipeline by stage**: a funnel of horizontal bars, one per open stage, each in its stage color and as long as the value in that stage, labelled with the value, the number of deals and the expected revenue. Under it, one line on Won and Lost for the last 12 months.

**Lists:**

- **Follow-ups**: overdue first (oldest first, in Raspberry), then upcoming within the next 14 days (soonest first). Each shows the description, who or what it relates to (a link) and the date, with a checkbox to mark it done. It is gone from the list once done.
- **Recent activity**: the 10 latest activities across all records, stage changes included, with links to their contact or deal.

All dashboard figures come from the database each time the page opens, so they reflect a deal marked won or a follow-up added a moment ago.

## Design

### Colors

| Token | Value | Use |
|---|---|---|
| `page` | `#F0F4F5` | Page background |
| `panel` | `#FFFFFF` | Panels, cards, tables, sidebar, dialogs |
| `ink` | `#073B4C` Midnight | Text and icons |
| `ink-muted` | `#52707C` | Secondary text, column headings, empty states (5.3:1 on white) |
| `line` | `#E3EAEC` | Row dividers inside tables, form field outlines |
| `sea-green` | `#06D6A0` | Primary buttons (Midnight text), New stage, revenue line |
| `marigold` | `#FFC145` | Qualified stage, deals-won bars |
| `coral` | `#F78C6B` | Proposal stage |
| `cerulean` | `#118AB2` | Negotiation stage, information |
| `raspberry` | `#EF476F` | Late, overdue, delete |
| `won` | `#073B4C` Midnight | Won stage |
| `lost` | `#A3B4BA` | Lost stage |

Darker shades for small text and for fills behind small white text (concern 3), each at least 4.5:1 on white and on the page background:

| Token | Value |
|---|---|
| `sea-green-text` | `#047E5E` |
| `marigold-text` | `#956300` |
| `coral-text` | `#CD390B` |
| `cerulean-text` | `#0F789B` |
| `raspberry-text` | `#D91342` |

Badges use a pale tint of their color (about 15%) with the matching text shade, such as a Late badge in `raspberry-text` on a pale Raspberry tint.

### Type

| Use | Font | Size and weight |
|---|---|---|
| Page titles | Instrument Sans | 28px, semibold |
| Panel titles | Instrument Sans | 18px, semibold |
| Body, tables, forms | Instrument Sans | 14px, regular |
| Small labels, column headings | Instrument Sans | 12px, medium |
| Figure tiles | JetBrains Mono | 28px, medium |
| Money, percentages, dates in tables and cards | JetBrains Mono | 13px, regular |
| The tagline under the wordmark, empty-state quotes | Instrument Serif | 16px, italic |

Money is always shown with its currency: `$48,500` in tables and cards, `$1.2M` in figure tiles and chart axes, with the exact amount on hover.

### Surfaces and shape

- Panels and cards are white with 12px rounded corners and no outline. A soft shadow sets them off the page background. Cards being dragged lift with a stronger shadow.
- No border on one edge of a panel or card, and no line across the top of the page (from the brand).
- Gradients only as the light fill under the revenue line.
- Spacing on a 4px grid; 24px between panels, 16px to 24px inside them.
- Buttons have 8px rounded corners. Primary: Sea Green with Midnight text. Secondary: white with a `line` outline and Midnight text. Delete: `raspberry-text` with white text.
- Focus is shown with a 2px Cerulean ring on every control.

### Tone

Plain business English, short labels, no jargon, no exclamation marks. Buttons say what they do: "Add deal", "Log activity", "Delete contact". Empty states say what to do next: "No follow-ups due. Log an activity with a follow-up date to see it here."

## How it is built

The stack is in `docs/TECH_STACK.md`: React, TypeScript and Vite in `frontend/`, FastAPI with SQLAlchemy Core and SQLite in `backend/`.

Suggested libraries, all widely used:

| Need | Library |
|---|---|
| Routing | React Router |
| Fetching and caching data | TanStack Query |
| Tables | TanStack Table |
| Charts | Recharts |
| Drag and drop on the board | dnd-kit |
| Forms and validation | React Hook Form with Zod |
| Icons | Lucide |
| Fonts, served locally | Fontsource packages for the three brand fonts |

### API

JSON under `/api`. List endpoints take `q` (search), `sort`, `order`, `page` and `page_size`, and return the rows with the total count.

| Endpoints | What they do |
|---|---|
| `GET/POST /api/organizations`, `GET/PATCH/DELETE /api/organizations/{id}` | Organizations, with counts of contacts and open deals |
| `GET/POST /api/contacts`, `GET/PATCH/DELETE /api/contacts/{id}` | Contacts; the list also takes `status` |
| `GET/POST /api/deals`, `GET/PATCH/DELETE /api/deals/{id}` | Deals; a stage change through PATCH applies the probability rule and adds the stage-change entry |
| `POST /api/deals/{id}/move` | Moves a card to a stage and a place in its column, in one step |
| `GET /api/pipeline` | The board: each column's cards in order, with counts, totals and expected revenue |
| `GET /api/{contacts or deals}/{id}/timeline` | A record's timeline, newest first |
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | Log, edit, mark done and delete activities |
| `GET /api/{organizations, contacts or deals}/{id}/delete-impact` | What deleting would do, for the dialog |
| `GET /api/dashboard` | Every figure, chart series and list on the dashboard |

The server enforces every rule in this spec, including uniqueness, required links, final stages and blocked deletes, and returns a clear message when one is broken. The frontend checks the same rules in its forms, so the salesperson sees them before saving.

### Data

- One SQLite file, `data/accountable.db`, kept out of git. It is created and filled with sample data the first time the app starts.
- `npm run seed` deletes it and makes a fresh one with sample data.
- The tests use a database of their own, so they never touch this one.

### Sample data

Generated relative to the day it is created, so the dashboard always looks current:

- 25 organizations across at least 8 industries.
- 80 contacts: about a third each of Lead, Qualified and Customer, plus a few with no organization.
- 60 deals: open deals at every open stage with close dates spread over the next 4 months, 5 of them late; Won and Lost deals spread over the past 12 months, with more won than lost, enough to give every month a figure and a visible trend.
- 250 activities of all four types across contacts and deals, with stage-change entries that match each deal's history, 6 follow-ups overdue and 8 due in the next two weeks.
- Realistic but invented names, companies and amounts from $2,000 to $250,000.

## Quality

- **Speed:** with the data volumes in the intent, a table page, a search or a sort answers in under half a second, and the board and dashboard load in under a second on a normal laptop.
- **Browsers:** current desktop Chrome, Edge, Safari and Firefox (concern 10).
- **Accessibility:** text contrast at least 4.5:1, every action works with the keyboard, focus is always visible, form fields have labels, and color is never the only signal (late and overdue also have a badge or word).
- **Errors:** if the server can't be reached or a save fails, the page says so and keeps what the salesperson typed. No errors in the browser console during normal use.

## Tests

- **Backend unit tests (pytest):** probability rules, final stages, late and expected revenue, delete rules and blocked deletes, uniqueness, main contact must belong to the organization, dashboard figures against known data, card ordering.
- **Frontend unit tests (Vitest):** money and date formatting, form validation, table and board components.
- **End-to-end tests (Playwright, Chrome):** one for each success criterion in the intent: start on the dashboard; add, search, sort, edit and delete each record; status filter and linked records; drag cards between and within columns and refresh; log activities and follow-ups and mark one done; a deal marked Won changes the dashboard; reset brings back the sample data.

## Done when

Every success criterion in `docs/intent.md` is met, `npm test` passes, and someone has used every section and action in a real browser, checked each screen by eye against this spec and the chosen mockup, and seen no errors in the console.
