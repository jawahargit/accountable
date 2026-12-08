import { screen, within } from "@testing-library/react";

import type { Activity } from "../api/types";
import { renderWith } from "../test/render";
import { Timeline } from "./Timeline";

const base: Activity = {
  id: 1,
  type: "note",
  contact_id: 1,
  contact_name: "Jane",
  deal_id: null,
  deal_name: null,
  organization_name: null,
  description: "",
  occurred_at: "2026-11-01T09:00:00",
  follow_up_date: null,
  done: false,
  follow_up_state: null,
  created_at: "",
  updated_at: "",
};
const today = new Date(2026, 11, 2, 10, 0);

describe("Timeline", () => {
  it("lists entries newest first", () => {
    renderWith(
      <Timeline
        today={today}
        entries={[
          { ...base, id: 1, description: "oldest", occurred_at: "2026-10-01T09:00:00" },
          { ...base, id: 2, description: "newest", occurred_at: "2026-12-02T09:00:00" },
          { ...base, id: 3, description: "middle", occurred_at: "2026-11-15T09:00:00" },
        ]}
      />,
    );
    const texts = screen.getAllByTestId("timeline-entry").map((e) => e.querySelector(".t")!.textContent);
    expect(texts).toEqual(["newest", "middle", "oldest"]);
    expect(screen.getByText("Today, 09:00")).toBeInTheDocument();
  });

  it("stage changes have no buttons, other entries do", () => {
    renderWith(
      <Timeline
        today={today}
        entries={[
          {
            ...base,
            id: 1,
            type: "stage_change",
            description: "Moved from Proposal to Negotiation",
            deal_id: 4,
            contact_id: null,
          },
          { ...base, id: 2, type: "call", description: "Called" },
        ]}
      />,
    );
    const [, stage] = screen.getAllByTestId("timeline-entry").map((e) => e);
    const entries = screen.getAllByTestId("timeline-entry");
    const stageEntry = entries.find((e) => e.dataset.type === "stage_change")!;
    const callEntry = entries.find((e) => e.dataset.type === "call")!;
    expect(stage).toBeDefined();
    expect(within(stageEntry).queryAllByRole("button")).toHaveLength(0);
    expect(within(callEntry).getByRole("button", { name: 'Edit "Called"' })).toBeInTheDocument();
    expect(within(callEntry).getByRole("button", { name: 'Delete "Called"' })).toBeInTheDocument();
  });

  it("marks overdue follow-ups", () => {
    renderWith(
      <Timeline
        today={today}
        entries={[
          { ...base, id: 1, description: "Chase contract", follow_up_date: "2026-11-26", follow_up_state: "overdue" },
          { ...base, id: 2, description: "Demo", follow_up_date: "2026-12-08", follow_up_state: "upcoming" },
        ]}
      />,
    );
    const overdue = screen.getByText("Chase contract").closest("li")!;
    expect(overdue).toHaveClass("overdue");
    expect(within(overdue).getByText("6 days overdue")).toBeInTheDocument();
    expect(within(overdue).getByText("Overdue")).toBeInTheDocument();
    const upcoming = screen.getByText("Demo").closest("li")!;
    expect(upcoming).not.toHaveClass("overdue");
    expect(within(upcoming).getByText("8 Dec")).toBeInTheDocument();
    expect(within(upcoming).getByRole("checkbox")).not.toBeChecked();
  });
});
