import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { jsonError, mockFetch, renderWith } from "../test/render";
import { ContactForm } from "./ContactForm";

describe("ContactForm", () => {
  it("shows required-field and format errors", async () => {
    mockFetch(() => []);
    renderWith(<ContactForm open onClose={() => undefined} />);
    expect(screen.getByLabelText(/Status/)).toHaveValue("lead"); // new contacts start as leads
    await userEvent.type(screen.getByLabelText("Email"), "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Enter a first name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address, such as jane@example.com.")).toBeInTheDocument();
  });

  it("shows a duplicate email from the server under the email field", async () => {
    mockFetch((method) =>
      method === "POST" ? jsonError(409, "Another contact already has this email: Jane Cho.", "email") : [],
    );
    renderWith(<ContactForm open onClose={() => undefined} />);
    await userEvent.type(screen.getByLabelText(/First name/), "J");
    await userEvent.type(screen.getByLabelText("Email"), "jane@acme.example");
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    const error = await screen.findByText("Another contact already has this email: Jane Cho.");
    expect(error).toHaveAttribute("id", "c-email-error");
  });

  it("keeps what was typed when the server can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_: unknown, init?: RequestInit) => {
        if (init?.method === "POST") throw new TypeError("Failed to fetch");
        return new Response("[]", { status: 200 });
      }),
    );
    renderWith(<ContactForm open onClose={() => undefined} />);
    await userEvent.type(screen.getByLabelText(/First name/), "Jane");
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach Accountable's server");
    expect(screen.getByLabelText(/First name/)).toHaveValue("Jane");
  });
});
