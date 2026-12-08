import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { isoDate } from "../lib/format";
import { jsonError, mockFetch, renderWith } from "../test/render";
import { DealForm } from "./DealForm";

const orgs = [
  { id: 1, name: "Acme" },
  { id: 2, name: "Globex" },
];
const people: Record<string, { id: number; name: string }[]> = {
  "1": [{ id: 11, name: "Jane Acme" }],
  "2": [
    { id: 21, name: "Hank Globex" },
    { id: 22, name: "Ivy Globex" },
  ],
};

function api(post?: (body: unknown) => unknown) {
  return mockFetch((method, path, body) => {
    if (method === "POST") return post ? post(body) : { id: 9 };
    if (path === "/api/organizations/options") return orgs;
    const m = path.match(/organization_id=(\d+)/);
    if (m) return { items: people[m[1]], total: people[m[1]].length, page: 1, page_size: 100 };
    return {};
  });
}

const contactOptions = () =>
  within(screen.getByLabelText("Main contact"))
    .getAllByRole("option")
    .map((o) => o.textContent);

describe("DealForm", () => {
  it("starts with the cursor in the Name field", async () => {
    api();
    renderWith(<DealForm open onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByLabelText(/^Name/)).toHaveFocus());
  });

  it("shows required-field and format errors", async () => {
    api();
    renderWith(<DealForm open onClose={() => undefined} />);
    await userEvent.type(screen.getByLabelText(/Value/), "lots");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText("Enter a name for the deal.")).toBeInTheDocument();
    expect(screen.getByText("Choose the organization this deal is with.")).toBeInTheDocument();
    expect(screen.getByText("Enter an amount in dollars, such as 48500 or 48,500.50.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/Probability/));
    await userEvent.type(screen.getByLabelText(/Probability/), "120");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText("Enter a whole number from 0 to 100.")).toBeInTheDocument();
  });

  it("limits the main contact to the organization's contacts and clears it when the organization changes", async () => {
    api();
    renderWith(<DealForm open onClose={() => undefined} />);
    expect(screen.getByLabelText("Main contact")).toBeDisabled();
    await screen.findByRole("option", { name: "Globex" });
    await userEvent.selectOptions(screen.getByLabelText(/Organization/), "2");
    await screen.findByRole("option", { name: "Ivy Globex" });
    expect(contactOptions()).toEqual(["No main contact", "Hank Globex", "Ivy Globex"]);
    await userEvent.selectOptions(screen.getByLabelText("Main contact"), "22");
    await userEvent.selectOptions(screen.getByLabelText(/Organization/), "1");
    await screen.findByRole("option", { name: "Jane Acme" });
    expect(contactOptions()).toEqual(["No main contact", "Jane Acme"]);
    expect(screen.getByLabelText("Main contact")).toHaveValue("");
  });

  it("starts at the column's stage with its usual probability, and follows stage changes", async () => {
    api();
    renderWith(<DealForm open stage="proposal" onClose={() => undefined} />);
    expect(screen.getByRole("heading", { name: "Add deal in Proposal" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Stage/)).toHaveValue("proposal");
    expect(screen.getByLabelText(/Probability/)).toHaveValue("40");
    await userEvent.selectOptions(screen.getByLabelText(/Stage/), "negotiation");
    expect(screen.getByLabelText(/Probability/)).toHaveValue("60");
  });

  it("sends dollars as cents and puts server errors under the right field", async () => {
    let sent: unknown;
    api((body) => {
      sent = body;
      return jsonError(
        422,
        "Ivy doesn't belong to this deal's organization. Choose one of its contacts.",
        "main_contact_id",
      );
    });
    renderWith(<DealForm open onClose={() => undefined} />);
    await screen.findByRole("option", { name: "Globex" });
    await userEvent.type(screen.getByLabelText(/^Name/), "Big deal");
    await userEvent.selectOptions(screen.getByLabelText(/Organization/), "2");
    await screen.findByRole("option", { name: "Ivy Globex" });
    await userEvent.selectOptions(screen.getByLabelText("Main contact"), "22");
    await userEvent.type(screen.getByLabelText(/Value/), "48,500.50");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    const error = await screen.findByText(
      "Ivy doesn't belong to this deal's organization. Choose one of its contacts.",
    );
    expect(error).toHaveAttribute("id", "d-contact-error");
    await waitFor(() =>
      expect(sent).toMatchObject({
        name: "Big deal",
        organization_id: 2,
        main_contact_id: 22,
        value_cents: 4_850_050,
        stage: "new",
        probability: 10,
      }),
    );
  });

  it("a new Won or Lost deal's close date starts at today and can't be in the future", async () => {
    let sent: unknown;
    api((body) => {
      sent = body;
      return { id: 9 };
    });
    const today = isoDate(new Date());
    renderWith(<DealForm open stage="won" onClose={() => undefined} />);
    expect(screen.getByLabelText(/Close date/)).toHaveValue(today);
    await screen.findByRole("option", { name: "Globex" });
    await userEvent.type(screen.getByLabelText(/^Name/), "Signed");
    await userEvent.selectOptions(screen.getByLabelText(/Organization/), "2");
    await userEvent.type(screen.getByLabelText(/Value/), "1000");
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    fireEvent.change(screen.getByLabelText(/Close date/), { target: { value: isoDate(tomorrow) } });
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText(/can't be in the future/)).toBeInTheDocument();
    expect(sent).toBeUndefined();
    fireEvent.change(screen.getByLabelText(/Close date/), { target: { value: today } });
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    await waitFor(() => expect(sent).toMatchObject({ stage: "won", close_date: today }));
  });

  it("moves an untouched close date to today when a new deal's stage becomes Won", async () => {
    api();
    renderWith(<DealForm open onClose={() => undefined} />);
    expect(screen.getByLabelText(/close date/i)).not.toHaveValue(isoDate(new Date()));
    await userEvent.selectOptions(screen.getByLabelText(/Stage/), "won");
    expect(screen.getByLabelText(/Close date/)).toHaveValue(isoDate(new Date()));
  });

  it("closing with unsaved changes asks first", async () => {
    api();
    const onClose = vi.fn();
    renderWith(<DealForm open onClose={onClose} />);
    await userEvent.type(screen.getByLabelText(/^Name/), "x");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("You have unsaved changes. Discard them?")).toBeInTheDocument();
  });
});

describe("DealForm when editing", () => {
  it("keeps the organization and main contact once the choices load", async () => {
    let sent: unknown;
    api();
    mockFetch((method, path, body) => {
      if (method === "PATCH") {
        sent = body;
        return { id: 5 };
      }
      if (path === "/api/organizations/options") return orgs;
      const m = path.match(/organization_id=(\d+)/);
      if (m) return { items: people[m[1]], total: 2, page: 1, page_size: 100 };
      return {};
    });
    const deal = {
      id: 5,
      name: "Kept",
      organization_id: 2,
      organization_name: "Globex",
      main_contact_id: 22,
      main_contact_name: "Ivy Globex",
      stage: "proposal" as const,
      value_cents: 100_000,
      probability: 40,
      expected_cents: 40_000,
      close_date: "2027-01-10",
      late: false,
      position: 1,
      created_at: "",
      updated_at: "",
    };
    renderWith(<DealForm open deal={deal} onClose={() => undefined} />);
    await screen.findByRole("option", { name: "Ivy Globex" });
    await waitFor(() => expect(screen.getByLabelText("Main contact")).toHaveValue("22"));
    expect(screen.getByLabelText(/Organization/)).toHaveValue("2");
    await userEvent.click(screen.getByRole("button", { name: "Save deal" }));
    await waitFor(() => expect(sent).toMatchObject({ organization_id: 2, main_contact_id: 22, value_cents: 100_000 }));
  });
});
