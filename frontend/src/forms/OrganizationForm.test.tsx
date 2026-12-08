import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { jsonError, mockFetch, renderWith } from "../test/render";
import { OrganizationForm } from "./OrganizationForm";

describe("OrganizationForm", () => {
  it("shows required-field and format errors", async () => {
    const fetch = mockFetch(() => ({}));
    renderWith(<OrganizationForm open onClose={() => undefined} />);
    await userEvent.click(screen.getByRole("button", { name: "Add organization" }));
    expect(await screen.findByText("Enter the organization's name.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Name/), "Acme");
    await userEvent.type(screen.getByLabelText("Website"), "javascript:alert(1)");
    await userEvent.click(screen.getByRole("button", { name: "Add organization" }));
    expect(await screen.findByText("Enter a web address starting with http:// or https://.")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalledWith("/api/organizations", expect.objectContaining({ method: "POST" }));
  });

  it("puts a server error under the right field", async () => {
    mockFetch((method) =>
      method === "POST" ? jsonError(409, "Another organization already has this name: Acme Ltd.", "name") : {},
    );
    renderWith(<OrganizationForm open onClose={() => undefined} />);
    await userEvent.type(screen.getByLabelText(/Name/), "acme ltd");
    await userEvent.click(screen.getByRole("button", { name: "Add organization" }));
    const error = await screen.findByText("Another organization already has this name: Acme Ltd.");
    expect(error).toHaveAttribute("id", "org-name-error");
  });

  it("saves and closes", async () => {
    const fetch = mockFetch((method) => (method === "POST" ? { id: 1, name: "Acme" } : {}));
    const onClose = vi.fn();
    renderWith(<OrganizationForm open onClose={onClose} />);
    await userEvent.type(screen.getByLabelText(/Name/), "  Acme  ");
    await userEvent.selectOptions(screen.getByLabelText("Industry"), "Retail");
    await userEvent.click(screen.getByRole("button", { name: "Add organization" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [, init] = fetch.mock.calls.find(([, i]) => (i as RequestInit)?.method === "POST")!;
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      name: "Acme",
      website: null,
      industry: "Retail",
      notes: null,
    });
  });

  it("closing with unsaved changes asks first", async () => {
    mockFetch(() => ({}));
    const onClose = vi.fn();
    renderWith(<OrganizationForm open onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1); // nothing typed: closes straight away
    onClose.mockClear();
    await userEvent.type(screen.getByLabelText(/Name/), "Half typed");
    await userEvent.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("You have unsaved changes. Discard them?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByLabelText(/Name/)).toHaveValue("Half typed");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
