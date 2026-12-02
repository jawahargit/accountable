import { screen } from "@testing-library/react";

import { mockFetch, renderWith } from "../test/render";
import { Sidebar } from "./Sidebar";

describe("Sidebar", () => {
  beforeEach(() => {
    mockFetch(() => ({ open_deals: 22, open_value_cents: 84_550_000, open_expected_cents: 27_610_000 }));
  });

  it("shows the wordmark and the five sections", () => {
    renderWith(<Sidebar />);
    expect(screen.getByTestId("wordmark")).toHaveTextContent("Accountable.");
    for (const name of ["Dashboard", "Pipeline", "Deals", "Contacts", "Organizations"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });

  it("marks the current section", () => {
    renderWith(<Sidebar />, { route: "/contacts/12" });
    expect(screen.getByRole("link", { name: "Contacts" })).toHaveClass("active");
    expect(screen.getByRole("link", { name: "Contacts" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass("active");
  });

  it("marks the dashboard only on the home page", () => {
    renderWith(<Sidebar />, { route: "/" });
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveClass("active");
    expect(screen.getByRole("link", { name: "Pipeline" })).not.toHaveClass("active");
  });

  it("shows the expected revenue of open deals", async () => {
    renderWith(<Sidebar />);
    expect(await screen.findByText("$276,100")).toBeInTheDocument();
    expect(screen.getByTestId("sidebar-expected")).toHaveTextContent("Expected revenue, open deals");
  });
});
