import { render, screen } from "@testing-library/react";

import { App, makeQueryClient } from "./App";
import { fakeApi } from "./test/fakeApi";

describe("App", () => {
  it("opens on the dashboard, with the sidebar's figures", async () => {
    fakeApi();
    render(<App client={makeQueryClient()} />);
    expect(await screen.findByTestId("follow-ups")).toBeInTheDocument();
    expect(screen.getByRole("navigation")).toBeInTheDocument();
  });
});
