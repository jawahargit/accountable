# Status

## How to run Accountable

You need [Node.js](https://nodejs.org) 24 or later and [uv](https://docs.astral.sh/uv/). Then, from the repo folder:

```
npm install
npm run dev
```

`npm install` also installs the git pre-commit hook (lefthook). Open <http://localhost:5173>. The first start creates `data/accountable.db` and fills it with sample data. Your changes are kept in that file between restarts.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the backend (port 8000) and the frontend (port 5173), on this computer only |
| `npm run seed` | Resets the data to fresh sample data. Works while the app is running; refresh the browser afterwards |
| `npm run check` | Every check: secrets (gitleaks), formatting, lint, types, complexity, then `npm test` with coverage. Must pass before a change is done |
| `npm run check:quick` | The same without the end-to-end tests, in about half a minute |
| `npm run format` | Fixes the formatting of the frontend (Prettier) and the backend (ruff) |
| `npm test` | Backend tests, then frontend tests, then the end-to-end tests in Chrome. They start their own servers on ports 8100 and 5174 with their own database (`data/test.db`), so they never touch your data |
| `npm run test:backend`, `npm run test:frontend`, `npm run test:e2e` | One kind of test at a time. The unit tests fail below 80% coverage |
| `npm run audit` | Checks the npm and Python libraries for known security problems. Needs the internet |

`npm run check` needs [gitleaks](https://github.com/gitleaks/gitleaks) (`brew install gitleaks` on a Mac). The end-to-end tests use the installed Google Chrome. If ports 8000 or 5173 (or 8100 and 5174 for the tests) are taken, the command stops with a message rather than using another port.

## Done

- Plan: `docs/changes/mvp/intent.md` updated from the interview (stage probabilities, delete rules, required links, meeting activities, closed deals final, duplicates blocked, 12-month dashboard, data volume and browsers).
- Design: `docs/spec.md` written: requirements, screens, design tokens from the brand skill, API, sample data and tests, with 10 concerns at the top.
- Design: three mockups of the dashboard and pipeline in `docs/mockups/` (A Calm, B Ledger, C Midnight), with screenshots. Chosen: C, Midnight; `docs/spec.md` updated to match, with page titles in Instrument Sans per the brand.
- Build: `docs/changes/mvp/plan.md` written: files that change, eight phases of work, risks, and the unit and end-to-end tests that prove it.
- Security: no sign-in in the MVP (comes in a later course session), but a security baseline added to `docs/changes/mvp/intent.md` (constraint and criterion 8), `docs/spec.md` (Security section) and `docs/changes/mvp/plan.md` (security.py from phase 1, risks, tests, `npm run audit`).
- **Build: the MVP, phases 1 to 8 of `docs/changes/mvp/plan.md`.**
  - Backend (`backend/`): FastAPI on SQLAlchemy Core and SQLite, every rule from the spec enforced on the server, the security baseline as one middleware plus `current_user`, sample data relative to today, and the test-only reset endpoint.
  - Frontend (`frontend/`): the Midnight design on the spec's tokens, with the dashboard, the drag-and-drop pipeline (mouse and keyboard), the three tables with server-side search, sort and paging, the record pages with timelines, and the forms.
  - Tests: 109 backend (pytest), 60 frontend (Vitest) and 44 end-to-end (Playwright in Chrome), all passing in `npm test`. The pipeline tests passed 40 runs out of 40. `npm run audit` found no known problems in either set of libraries.
  - Checked: the built app runs under the strict Content-Security-Policy with no console errors, both servers listen on loopback only, and screenshots at 1440 pixels were compared by eye with the mockup.
- Harness: docs reorganized for future changes. `docs/spec.md` now describes the whole product as it stands, with the problem statement and the build's differences from the plan folded in. Each change has its own folder, `docs/changes/<branch name>/`, with its `intent.md` and `plan.md`; the MVP's are in `docs/changes/mvp/`. `AGENTS.md` points to the spec first, and `docs/REVIEW.md` flags code the spec doesn't describe.
- Harness: `docs/STANDARDS.md` written: ten coding standards for this repo.
- Harness: CI, `.github/workflows/ci.yml`, listed in `AGENTS.md`: one `check` job on every push to any branch. It installs gitleaks (pinned, checksum verified) and scans every branch's history and the folder first, then sets up Node 24 and uv (`astral-sh/setup-uv@v10.4.2`, latest uv) and runs `npm run check` with the runner's Google Chrome. On failure it uploads `playwright-report/` and `test-results/`; Playwright writes the HTML report only when `CI` is set. No secrets. Checked locally: `CI=1 npm run check` passed and wrote the HTML report; the workflow YAML parses. Not yet run on GitHub.
- Harness: hooks, listed in `AGENTS.md`: a lefthook pre-commit hook (format the staged files, then lint, types and gitleaks), a Claude Code Stop hook that runs `npm run check:quick` and sends a failure back once, and a Claude Code hook that blocks changes to `.env`. Tested: the pre-commit hook re-formatted and re-staged a badly formatted file, and stopped a lint error, a type error and a fake key; the Stop hook let a clean tree stop, blocked with the failure on a badly formatted file, and let the turn end when already continuing; the `.env` hook blocked Write, Edit and MultiEdit on `.env` and its variants (and a live Write in a session), and shell commands naming one, and allowed `.env.example`, other files and `process.env` in a command. Fixed while testing: lefthook now uses the `doublestar` glob matcher, so files directly in `backend/` (such as `backend/__init__.py`) are formatted and checked too; the `.env` hook no longer blocks commands that mention `process.env`.
- Harness: `npm run check`, `npm run check:quick` and `npm run format`, listed in `AGENTS.md`. Fixing what the checks found:
  - Backend: ruff formatting; ty's type errors fixed (named text types in `schemas.py` in place of functions, `Industry` as a real `Literal` in `rules.py`, one `insert_id` helper for new rows, a `Month` type on the dashboard); `seed()` split into steps, with its sample data byte-for-byte the same as before.
  - Frontend: Prettier formatting; a shared `FormFooter` in place of four copies, and `RecordActions`, `DealMiniList` and `isNotFound` shared by the record pages; forms and record pages split below a complexity of 15; no refs written during render (`SearchBox`, `Board`); the deal card says it's a button; dialogs focus the field marked `data-autofocus` instead of using `autoFocus`.
  - Tests: frontend coverage from 47% to 92% of lines, with page tests on a small fake backend (`frontend/src/test/fakeApi.ts`). Now 109 backend tests (97% coverage), 104 frontend tests and 44 end-to-end tests, all passing in `npm run check`.

## Differences from the plan

- **The drag spike** proved `e2e/drag.ts` on the real board rather than a throwaway two-column page, because the board was built in the same session. It passed ten runs in a row; the spike test was then deleted and its checks live in `e2e/pipeline.spec.ts`.
- **Extra endpoints:** `GET /api/summary` (the sidebar's figures, lighter than the dashboard), and `GET /api/{organizations,contacts,deals}/options` (id and name lists for the pickers in forms, since list pages are capped at 100 rows).
- **Log activity on the dashboard** asks which deal or contact the activity is about, since every activity needs one.
- **End-to-end console check:** Chrome logs every 4xx answer as a console error. The tests allow 4xx (the server refusing a duplicate is expected) and fail on anything else, including 5xx.
- **Dev server address:** Vite resolves `localhost` to `127.0.0.1` first (in `vite.config.ts`). Without that, Node bound it to IPv6 `[::1]` only, and browsers that tried `127.0.0.1` couldn't connect. The test frontend passes `--bypass-lock` so `npm test` can run while `npm run dev` is open.
- **Close dates of Won and Lost deals:** the spec says a closed deal's close date is the actual one, so it can't be after today. The server refuses a future date on a Won or Lost deal, and the deal form starts a new Won or Lost deal at today. Without this, a deal added from the Won column defaulted to a month ahead and was left out of the dashboard's revenue and win rate (found in review against `docs/REVIEW.md`).
- **Sample data:** won deals grow steadily through the year, so the revenue line shows a trend rather than random spikes.

- **TypeScript 6.0, not 7.0:** typescript-eslint (8.75, the latest) works only with TypeScript up to 6.0, because TypeScript 7 has no JavaScript API yet. The frontend is pinned to `~6.0.3` for both tsc and ESLint; move back to 7 when typescript-eslint supports it.
- **ruff and FastAPI:** ruff's bugbear rule B008 is told that FastAPI's `Depends` and `Query` are safe as default arguments (they're FastAPI's own pattern), rather than switched off.
- **gitleaks** skips git-ignored folders that aren't the repo's own (installed libraries, builds, local databases, caches and test output) as well as `.env`; see `.gitleaks.toml`.

## Still to do

- **The hand check (criterion 9):** use every section and action in Chrome as a salesperson would, then a shorter pass in Edge, Safari and Firefox. Not yet done.
- **Another device on the network:** both servers listen on `127.0.0.1` / `localhost` only (checked with `lsof`), but nobody has yet tried to reach the app from a second device.
- The built JavaScript is one 1 MB file (Vite warns about it). Fine for a local app; split it by page when the app is deployed.
