import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockFetch, renderWith } from "../test/render";
import { DeleteDialog } from "./DeleteDialog";

describe("DeleteDialog", () => {
  it("shows the counts from delete-impact and deletes", async () => {
    const fetch = mockFetch((method, path) => {
      if (method === "DELETE") return new Response(null, { status: 204 });
      if (path === "/api/contacts/7/delete-impact")
        return {
          name: "Jane Cho",
          blocked: false,
          message: "Delete Jane Cho? Their 6 activities will be deleted. 2 deals will be kept with no main contact.",
          counts: { activities: 6, deals: 2 },
        };
      return {};
    });
    const onClose = vi.fn();
    const onDeleted = vi.fn();
    renderWith(<DeleteDialog kind="contacts" id={7} onClose={onClose} onDeleted={onDeleted} />);
    expect(await screen.findByTestId("delete-message")).toHaveTextContent(
      "Delete Jane Cho? Their 6 activities will be deleted. 2 deals will be kept with no main contact.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete contact" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith("/api/contacts/7", expect.objectContaining({ method: "DELETE" }));
  });

  it("a blocked delete has no Delete button", async () => {
    mockFetch(() => ({
      name: "Acme Ltd",
      blocked: true,
      message: "Acme Ltd has 4 deals. Move or delete them first.",
      counts: { deals: 4, contacts: 0 },
    }));
    renderWith(<DeleteDialog kind="organizations" id={3} onClose={() => undefined} />);
    expect(await screen.findByText("Acme Ltd has 4 deals. Move or delete them first.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Can't delete this organization" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});
