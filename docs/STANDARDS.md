# Coding standards

How code is written in this repo. Every change follows these, and the review checks them.

1. **Keep it simple and readable.** Write code for the next person to read. Clear names over clever tricks, small functions that do one thing, and no code "for later". If a block needs a long comment to explain what it does, rewrite it; comments explain why, not what.

2. **Types everywhere.** TypeScript stays in strict mode, with no `any`. Python functions have type hints on their arguments and return values. API requests and responses are described by Pydantic models on the backend and matching types on the frontend.

3. **Rules live on the server.** Every business rule in `docs/spec.md` is enforced by the backend, whatever the frontend does. The frontend checks the same rules in its forms so the user sees them early, but it is never the only guard.

4. **Treat all input as untrusted.** Validate every field before it is saved or shown. Database access goes through SQLAlchemy Core with bound parameters, never SQL built from strings. Never insert HTML from data into the page.

5. **No secrets or personal data in the repo.** Secrets go in `.env`, which git ignores. Databases, logs and real customer data are never committed, and logs never record request bodies.

6. **Handle errors on purpose.** Don't swallow exceptions. Errors the user can cause get a clear message in plain words, tied to the field they belong to. Stack traces, SQL and file paths never reach the browser.

7. **Every change comes with tests.** New behavior has unit tests (pytest or Vitest), and anything a user does end to end has a Playwright test. A bug fix starts with a test that fails without it. `npm test` passes before a change is merged, and tests never touch the real database.

8. **Don't hand-roll what a mature library does well.** Prefer popular, maintained libraries for tables, charts, forms, drag and drop and dates. Add a dependency only when it earns its place, pin it in the lock file, and keep `npm run audit` clean.

9. **One way of doing things.** Follow the patterns already in the codebase: the same folder layout, naming, data fetching, form handling and styling through the design tokens in `docs/spec.md`. Don't copy and paste a block a third time; pull it into a shared function or component.

10. **Small, focused changes.** One change, one purpose, on its own branch, with `docs/spec.md` updated to describe it. Commits say what changed and why. Leave the code a little cleaner than you found it, but keep unrelated refactors out of the change.
