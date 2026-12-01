# Mockups: dashboard and pipeline

Three design directions for the MVP, each following `docs/spec.md` and the brand skill. All three use the same sample figures, from `data.js`, so they differ only in design. "Today" is Wednesday 2 December 2026. Screenshots are 1440 pixels wide.

**Chosen: C, Midnight.** `docs/spec.md` describes it in full. Its page titles were changed to Instrument Sans to follow the brand; the serif stays for the wordmark and the dashboard greeting.

| | Dashboard | Pipeline |
|---|---|---|
| **A, Calm** | [HTML](a-calm-dashboard.html), [PNG](a-calm-dashboard.png) | [HTML](a-calm-pipeline.html), [PNG](a-calm-pipeline.png) |
| **B, Ledger** | [HTML](b-ledger-dashboard.html), [PNG](b-ledger-dashboard.png) | [HTML](b-ledger-pipeline.html), [PNG](b-ledger-pipeline.png) |
| **C, Midnight** | [HTML](c-midnight-dashboard.html), [PNG](c-midnight-dashboard.png) | [HTML](c-midnight-pipeline.html), [PNG](c-midnight-pipeline.png) |

## A, Calm

The spec as written: a white sidebar, five figure tiles, revenue line and deals-won bars side by side, then pipeline by stage as horizontal bars, follow-ups split into Overdue and Coming up, and recent activity. On the board, plain columns on a faint grey, white cards with value, probability and close date. Quiet and familiar; the color comes from the data.

## B, Ledger

Navigation moves to a floating bar across the top, which gives the board and charts the full width. The dashboard leads with revenue: the 12-month total in large type beside a wide line chart. The open pipeline is one segmented bar, each stage as wide as its value, with the figures for each stage under it. On the board, each column has a faint tint of its stage color, and each card has a thin probability bar. The densest of the three.

## C, Midnight (chosen)

A Midnight sidebar with the wordmark in Instrument Serif, and a greeting that says what needs attention. The figure tiles are solid Sea Green, Marigold and Coral, and the win rate has a ring. The pipeline is a tapering funnel. On the board, each column starts with a solid header in its stage color, and cards lead with the value in large type. The boldest of the three, still light mode where the work happens.

## Notes

- The mockups load the fonts from Google Fonts for convenience. The app serves them locally (spec concern 4).
- Each pipeline shows a card mid-drag and the place it will land.
- Won and Lost columns show the last 90 days, with "See all in Deals" (spec concern 1).
- To view one, open its HTML file in a browser from this folder.
