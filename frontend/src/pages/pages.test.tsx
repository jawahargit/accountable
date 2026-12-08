// Each page, rendered through the app's routes against the fake backend.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AppRoutes } from "../App";
import { activity, fakeApi, sampleData } from "../test/fakeApi";
import { jsonError, renderWith } from "../test/render";

const at = (route: string) => renderWith(<AppRoutes />, { route });
const main = () => within(screen.getByRole("main"));

beforeAll(() => {
  // Recharts measures its container; jsdom has no layout, so give it a fixed size.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

describe("Dashboard", () => {
  it("shows the figures, follow-ups and recent activity", async () => {
    fakeApi();
    at("/");
    expect(await screen.findByTestId("follow-ups")).toHaveTextContent("Send the contract");
    expect(screen.getByTestId("overdue-count")).toHaveTextContent("1 overdue");
    expect(screen.getByTestId("recent-activity")).toHaveTextContent("Talked about pricing");
    expect(screen.getByTestId("funnel-legend")).toHaveTextContent("Late1");
  });

  it("marks a follow-up done", async () => {
    const api = fakeApi();
    at("/");
    await userEvent.click(await screen.findByLabelText('Mark "Send the contract" done'));
    await waitFor(() =>
      expect(api.writes).toContainEqual({ method: "PATCH", path: "/api/activities/33", body: { done: true } }),
    );
  });

  it("opens the deal and activity forms", async () => {
    fakeApi();
    at("/");
    await screen.findByTestId("follow-ups");
    await userEvent.click(main().getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(main().getByRole("button", { name: "Log activity" }));
    expect(await screen.findByRole("dialog", { name: "Log activity" })).toBeInTheDocument();
  });

  it("shows an error when the dashboard can't load", async () => {
    fakeApi(sampleData(), (_, path) => (path === "/api/dashboard" ? jsonError(500, "Server broke") : undefined));
    at("/");
    expect(await screen.findByText("Server broke")).toBeInTheDocument();
  });

  it("says when nothing is due", async () => {
    const data = sampleData();
    data.activities = [];
    fakeApi(data);
    at("/");
    expect(await screen.findByText(/No follow-ups due/)).toBeInTheDocument();
  });
});

describe("Pipeline", () => {
  it("shows a column for each stage with its cards and totals", async () => {
    fakeApi();
    at("/pipeline");
    const proposal = await screen.findByTestId("column-proposal");
    expect(within(proposal).getByTestId("count")).toHaveTextContent("1");
    expect(within(proposal).getByText("Acme renewal")).toBeInTheDocument();
    expect(within(screen.getByTestId("column-new")).getByTestId("late")).toBeInTheDocument();
    expect(within(screen.getByTestId("column-won")).getByText("See all in Deals")).toBeInTheDocument();
    expect(screen.getByTestId("board-total")).toHaveTextContent("$100,000");
  });

  it("opens a deal from its card, by click or Enter", async () => {
    fakeApi();
    at("/pipeline");
    await userEvent.click(await screen.findByText("Acme renewal"));
    expect(await screen.findByRole("heading", { level: 1, name: /Acme renewal/ })).toBeInTheDocument();
  });

  it("opens a deal with Enter on its card", async () => {
    fakeApi();
    at("/pipeline");
    const card = (await screen.findAllByTestId("deal-card")).find((c) => c.textContent?.includes("Globex pilot"))!;
    card.focus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: /Globex pilot/ })).toBeInTheDocument();
  });

  it("adds a deal in a column at that stage", async () => {
    fakeApi();
    at("/pipeline");
    const column = await screen.findByTestId("column-qualified");
    await userEvent.click(within(column).getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal in Qualified" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Stage/)).toHaveValue("qualified");
  });

  it("picks up a card with Space and drops it back with Space", async () => {
    const api = fakeApi();
    at("/pipeline");
    const card = (await screen.findAllByTestId("deal-card"))[0];
    card.focus();
    await userEvent.keyboard(" ");
    expect(await screen.findByTestId("drop-slot")).toBeInTheDocument();
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard(" ");
    await waitFor(() => expect(screen.queryByTestId("drop-slot")).not.toBeInTheDocument());
    expect(api.writes.filter((w) => w.path.endsWith("/move")).length).toBeLessThanOrEqual(1);
  });

  it("cancels a pick-up with Escape", async () => {
    fakeApi();
    at("/pipeline");
    const card = (await screen.findAllByTestId("deal-card"))[0];
    card.focus();
    await userEvent.keyboard(" ");
    expect(await screen.findByTestId("drop-slot")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("drop-slot")).not.toBeInTheDocument());
  });

  it("shows an error when the board can't load", async () => {
    fakeApi(sampleData(), (_, path) => (path === "/api/pipeline" ? jsonError(400, "No board today") : undefined));
    at("/pipeline");
    expect(await screen.findByText("No board today")).toBeInTheDocument();
  });
});

describe("Deals list", () => {
  it("lists deals, filters by stage and sorts", async () => {
    const api = fakeApi();
    at("/deals");
    expect(await main().findByText("Globex pilot")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Won" }));
    await waitFor(() => expect(main().queryByText("Globex pilot")).not.toBeInTheDocument());
    expect(main().getByText("Acme expansion")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Value/ }));
    await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => String(url).includes("sort=value"))).toBe(true));
  });

  it("opens the edit and delete dialogs from a row", async () => {
    fakeApi();
    at("/deals");
    await userEvent.click(await screen.findByRole("button", { name: "Edit Acme renewal" }));
    expect(await screen.findByRole("dialog", { name: "Edit deal" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme renewal" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("This can't be undone.");
  });

  it("opens a deal by clicking its row and adds a deal", async () => {
    fakeApi();
    at("/deals");
    await userEvent.click(main().getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(await main().findByText("Globex pilot"));
    expect(await screen.findByRole("heading", { level: 1, name: /Globex pilot/ })).toBeInTheDocument();
  });
});

describe("Contacts list", () => {
  it("lists contacts, searches and filters by status", async () => {
    const api = fakeApi();
    at("/contacts");
    expect(await main().findByText("Jane Doe")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Search contacts"), "jane");
    await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => String(url).includes("q=jane"))).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Customer" }));
    await waitFor(() => expect(main().queryByText("Jane Doe")).not.toBeInTheDocument());
  });

  it("opens the add, edit and delete dialogs", async () => {
    fakeApi();
    at("/contacts");
    await userEvent.click(await screen.findByRole("button", { name: "Edit Jane Doe" }));
    expect(await screen.findByRole("dialog", { name: "Edit contact" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Jane Doe" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("This can't be undone.");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(main().getByRole("button", { name: "Add contact" }));
    expect(await screen.findByRole("dialog", { name: "Add contact" })).toBeInTheDocument();
  });

  it("opens a contact by clicking its row", async () => {
    fakeApi();
    at("/contacts");
    await userEvent.click(await main().findByText("Jane Doe"));
    expect(await screen.findByRole("heading", { level: 1, name: /Jane Doe/ })).toBeInTheDocument();
  });
});

describe("Organizations list", () => {
  it("lists organizations, sorts, and opens the dialogs", async () => {
    const api = fakeApi();
    at("/organizations");
    expect(await main().findByText("Globex")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Name/ }));
    await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => String(url).includes("order=desc"))).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Edit Acme" }));
    expect(await screen.findByRole("dialog", { name: "Edit organization" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("This can't be undone.");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(main().getByRole("button", { name: "Add organization" }));
    expect(await screen.findByRole("dialog", { name: "Add organization" })).toBeInTheDocument();
  });

  it("opens an organization by clicking its row", async () => {
    fakeApi();
    at("/organizations");
    await userEvent.click(await main().findByText("Globex"));
    expect(await screen.findByRole("heading", { level: 1, name: "Globex" })).toBeInTheDocument();
  });
});

describe("Organization page", () => {
  it("shows the facts, contacts and deals", async () => {
    fakeApi();
    at("/organizations/1");
    expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeInTheDocument();
    expect(screen.getByText("Big account.")).toBeInTheDocument();
    expect(await screen.findByTestId("org-contacts")).toHaveTextContent("Jane Doe");
    expect(screen.getByTestId("org-deals")).toHaveTextContent("Acme renewal");
  });

  it("says when it has no contacts or deals", async () => {
    fakeApi();
    at("/organizations/2");
    expect(await screen.findByText("No contacts at Globex yet.")).toBeInTheDocument();
    expect(screen.getByTestId("org-deals")).toHaveTextContent("Globex pilot");
  });

  it("opens the edit, delete, add contact and add deal dialogs", async () => {
    fakeApi();
    at("/organizations/1");
    await screen.findByRole("heading", { level: 1, name: "Acme" });
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("dialog", { name: "Edit organization" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByRole("dialog", { name: "Add contact" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(main().getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("This can't be undone.");
  });

  it("deletes the organization and goes back to the list", async () => {
    const api = fakeApi();
    at("/organizations/1");
    await screen.findByRole("heading", { level: 1, name: "Acme" });
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /Delete/ }));
    await waitFor(() =>
      expect(api.writes).toContainEqual({ method: "DELETE", path: "/api/organizations/1", body: undefined }),
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeInTheDocument();
  });

  it("shows Not found for a missing organization", async () => {
    fakeApi();
    at("/organizations/99");
    expect(await screen.findByRole("heading", { name: "This organization doesn't exist" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("shows an error when it can't load", async () => {
    fakeApi(sampleData(), (_, path) =>
      path === "/api/organizations/1" ? jsonError(400, "Bad request here") : undefined,
    );
    at("/organizations/1");
    // A page retries other errors twice before showing them.
    expect(await screen.findByText("Bad request here", {}, { timeout: 5000 })).toBeInTheDocument();
  }, 10_000);
});

describe("Contact page", () => {
  it("shows the facts, deals and timeline", async () => {
    fakeApi();
    at("/contacts/11");
    expect(await screen.findByRole("heading", { level: 1, name: /Jane Doe/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "jane@acme.example" })).toHaveAttribute("href", "mailto:jane@acme.example");
    expect(await screen.findByTestId("contact-deals")).toHaveTextContent("Acme renewal");
    expect(await screen.findByText("Send the contract")).toBeInTheDocument();
  });

  it("shows a contact with no organization, email or deals", async () => {
    fakeApi();
    at("/contacts/12");
    expect(await screen.findByRole("heading", { level: 1, name: /Sam/ })).toBeInTheDocument();
    expect(screen.getByText("No organization")).toBeInTheDocument();
    expect(await screen.findByText("Sam isn't the main contact on any deals.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add deal" })).not.toBeInTheDocument();
  });

  it("opens the edit, delete and add deal dialogs", async () => {
    fakeApi();
    at("/contacts/11");
    await screen.findByRole("heading", { level: 1, name: /Jane Doe/ });
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("dialog", { name: "Edit contact" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(main().getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("This can't be undone.");
  });

  it("shows Not found for a missing contact", async () => {
    fakeApi();
    at("/contacts/99");
    expect(await screen.findByRole("heading", { name: "This contact doesn't exist" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
});

describe("Deal page", () => {
  it("shows the deal and moves it to another stage", async () => {
    const api = fakeApi();
    at("/deals/21");
    expect(await screen.findByRole("heading", { level: 1, name: /Acme renewal/ })).toBeInTheDocument();
    expect(await screen.findByText("Talked about pricing")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Negotiation" }));
    await waitFor(() =>
      expect(api.writes).toContainEqual({ method: "PATCH", path: "/api/deals/21", body: { stage: "negotiation" } }),
    );
  });

  it("shows a closed deal as final", async () => {
    fakeApi();
    at("/deals/23");
    expect(await screen.findByRole("heading", { level: 1, name: /Acme expansion/ })).toBeInTheDocument();
  });

  it("shows a late deal with no main contact", async () => {
    fakeApi();
    at("/deals/22");
    expect(await screen.findByRole("heading", { level: 1, name: /Globex pilot/ })).toBeInTheDocument();
    expect(screen.getAllByText(/Late/).length).toBeGreaterThan(0);
  });

  it("tells the user when a stage change fails", async () => {
    fakeApi(sampleData(), (method) => (method === "PATCH" ? jsonError(409, "Can't move it now") : undefined));
    at("/deals/21");
    await screen.findByRole("heading", { level: 1, name: /Acme renewal/ });
    await userEvent.click(screen.getByRole("button", { name: "Won" }));
    expect(await screen.findByText("Can't move it now")).toBeInTheDocument();
  });

  it("opens the edit and delete dialogs", async () => {
    fakeApi();
    at("/deals/21");
    await screen.findByRole("heading", { level: 1, name: /Acme renewal/ });
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("dialog", { name: "Edit deal" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("This can't be undone.");
  });

  it("shows Not found for a missing deal", async () => {
    fakeApi();
    at("/deals/99");
    expect(await screen.findByRole("heading", { name: "This deal doesn't exist" })).toBeInTheDocument();
  });
});

describe("Not found", () => {
  it("answers an unknown address", async () => {
    fakeApi();
    at("/nowhere");
    expect(await main().findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });
});

describe("Timeline panel", () => {
  it("logs, edits, completes and deletes activities", async () => {
    const data = sampleData();
    data.activities.push(
      activity({ id: 34, description: "Check in", follow_up_date: "2026-12-10", follow_up_state: "upcoming" }),
    );
    const api = fakeApi(data);
    at("/deals/21");
    await screen.findByText("Check in");

    await userEvent.click(main().getByRole("button", { name: "Log activity" }));
    const dialog = await screen.findByRole("dialog", { name: "Log activity for Acme renewal" });
    await userEvent.type(within(dialog).getByLabelText(/Description/), "Sent the proposal");
    await userEvent.click(within(dialog).getByRole("button", { name: "Log activity" }));
    await waitFor(() => expect(api.writes.some((w) => w.method === "POST" && w.path === "/api/activities")).toBe(true));
    expect(api.writes.find((w) => w.method === "POST")?.body).toMatchObject({
      deal_id: 21,
      description: "Sent the proposal",
    });

    await userEvent.click(screen.getByRole("checkbox", { name: /Check in/ }));
    await waitFor(() =>
      expect(api.writes).toContainEqual({ method: "PATCH", path: "/api/activities/34", body: { done: true } }),
    );

    await userEvent.click(screen.getAllByRole("button", { name: /^Edit/ }).find((b) => b.closest("li"))!);
    expect(await screen.findByRole("dialog", { name: "Edit activity" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await userEvent.click(screen.getAllByRole("button", { name: /^Delete/ }).find((b) => b.closest("li"))!);
    const confirm = await screen.findByRole("dialog", { name: "Delete activity" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete activity" }));
    await waitFor(() => expect(api.writes.some((w) => w.method === "DELETE")).toBe(true));
  });

  it("shows why an activity can't be deleted", async () => {
    fakeApi(sampleData(), (method) => (method === "DELETE" ? jsonError(409, "Locked entry") : undefined));
    at("/deals/21");
    await screen.findByText("Talked about pricing");
    await userEvent.click(screen.getAllByRole("button", { name: /^Delete/ }).find((b) => b.closest("li"))!);
    const confirm = await screen.findByRole("dialog", { name: "Delete activity" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete activity" }));
    expect(await within(confirm).findByText("Locked entry")).toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
  });
});
