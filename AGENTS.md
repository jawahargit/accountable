# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. It describes the whole product as it stands today, and it is the authority for what Accountable does
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: how code is written here. Follow it in every change
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: how every change is reviewed

## Changes

Each change has its own folder, `docs/changes/<branch name>/`, named after its git branch. It holds:

- `intent.md`: what the change is for and how we'll know it's done
- `plan.md`: how the change is built

Read only the current change's folder: the one named after the branch you're on. The other folders are history; the spec already describes what they did.

## Checks

`npm run check` must pass before a change is done. It fails if any of these fails:

- gitleaks over every branch's history and the working folder (the git-ignored `.env` is allowed)
- Prettier, ESLint (recommended TypeScript, React Hooks and accessibility rules) and tsc for the frontend
- ruff format, ruff check and ty for the backend
- A cyclomatic complexity of at most 15 per function (ESLint's `complexity`, ruff's C901)
- `npm test`, with at least 80% unit test coverage on each side (lines, statements, functions and branches for the frontend)

CI (`.github/workflows/ci.yml`) runs on every push to any branch: gitleaks first, then `npm run check`, with the Google Chrome on GitHub's runner. If it fails, it uploads the Playwright report. It uses no secrets.

`npm run check:quick` runs the same without the end-to-end tests. `npm run format` fixes the formatting. Fix what a check finds; don't weaken a rule or skip a check without asking.

## Hooks

- **Before each commit** (lefthook, `lefthook.yml`, installed by `npm install`): formats the staged files, then runs ESLint, tsc, ruff check, ty and gitleaks on them. No tests, so it stays quick. Don't skip it with `--no-verify`.
- **When Claude Code finishes a turn** (`.claude/hooks/check-on-stop.mjs`): runs `npm run check:quick` and sends any failure back to fix. It blocks once, then lets the turn end.
- **Before Claude Code changes a file** (`.claude/hooks/protect-env.mjs`): refuses any change to `.env` and its variants, by a file tool or by a shell command that names one. `.env.example` is allowed.

Update `docs/STATUS.md` when you finish a piece of work
